// Package install plans changes in memory before writing any user files.
package install

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"

	"github.com/DewTools/dewmono/internal/bundle"
)

type Choice struct {
	Theme string // An individual palette ID, or empty to keep the current theme.
	Pair  string
	Font  bool
}

type Record struct {
	Owners  []string
	Hash    string
	Backup  []byte `json:",omitempty"`
	Existed bool
	Edits   []Patch `json:",omitempty"`
}

type State struct {
	Tools      map[string]Choice
	Extensions map[string]bool
	Fonts      map[string]bool
	Files      map[string]Record
}

type Manager struct {
	*bundle.Bundle
	State
	Out                          io.Writer
	Home, Config, Data, StateDir string
	path                         string
	snapshot                     []byte
}

func env(name, fallback string) string {
	if p := os.Getenv(name); filepath.IsAbs(p) {
		return p
	}
	return fallback
}

func Open(out io.Writer) (*Manager, error) {
	b, err := bundle.Load()
	if err != nil {
		return nil, err
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	if !filepath.IsAbs(home) {
		return nil, errors.New("HOME must be absolute")
	}
	m := &Manager{Bundle: b, Home: home, Out: out,
		Config:   env("XDG_CONFIG_HOME", home+"/.config"),
		Data:     env("XDG_DATA_HOME", home+"/.local/share"),
		StateDir: env("XDG_STATE_HOME", home+"/.local/state") + "/dewmono",
		State:    State{Tools: map[string]Choice{}, Files: map[string]Record{}, Fonts: map[string]bool{}},
	}
	m.path = m.StateDir + "/state.json"
	m.snapshot, _, err = read(m.path)
	if err != nil {
		return nil, err
	}
	if m.snapshot != nil {
		if err = json.Unmarshal(m.snapshot, &m.State); err != nil {
			return nil, fmt.Errorf("read %s: %w", m.path, err)
		}
		if m.Files == nil || m.State.Tools == nil || m.Fonts == nil {
			return nil, errors.New("invalid installer state")
		}
	}
	if m.Extensions == nil {
		m.Extensions = map[string]bool{}
	}
	return m, nil
}

func read(path string) ([]byte, fs.FileMode, error) {
	info, err := os.Lstat(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, 0600, nil
	}
	if err != nil {
		return nil, 0, err
	}
	if !info.Mode().IsRegular() {
		return nil, 0, fmt.Errorf("%s is not a regular file, refusing to replace it", path)
	}
	data, err := os.ReadFile(path)
	return data, info.Mode().Perm(), err
}

func hash(b []byte) string { return fmt.Sprintf("%x", sha256.Sum256(b)) }

type target struct {
	Owners   []string
	Body     []byte
	Settings Settings
}
type plan struct {
	*Manager
	targets  map[string]*target
	assets   map[string][]byte
	selected []string
	notes    []string
	err      error
}

func (p *plan) add(owner, path string, body []byte, settings Settings) {
	if p.err != nil {
		return
	}
	path = filepath.Clean(path)
	if !filepath.IsAbs(path) || path == p.path {
		p.err = fmt.Errorf("invalid install path %q", path)
		return
	}
	if old := p.targets[path]; old != nil {
		if !bytes.Equal(old.Body, body) || (old.Settings == nil) != (settings == nil) {
			p.err = fmt.Errorf("conflicting files for %s", path)
			return
		}
		// Ghostty and cmux share a config. Either can opt out of font setup.
		for key, value := range settings {
			if current, ok := old.Settings[key]; ok && current != value {
				p.err = fmt.Errorf("%s is shared by %s and %s, select the same theme for both", path, strings.Join(old.Owners, ", "), owner)
				return
			}
			old.Settings[key] = value
		}
		old.Owners = append(old.Owners, owner)
	} else {
		p.targets[path] = &target{[]string{owner}, body, settings}
	}
}

func (p *plan) asset(owner, path, source string) {
	if p.err != nil {
		return
	}
	body, ok := p.assets[source]
	if !ok {
		var err error
		body, err = fs.ReadFile(p.Assets, source)
		if err != nil {
			p.err = err
			return
		}
		p.assets[source] = body
	}
	p.add(owner, path, body, nil)
}

func (p *plan) edit(owner, path string, s Settings) {
	if len(s) > 0 {
		p.add(owner, path, nil, s)
	}
}

func (p *plan) note(owner, msg string) {
	if owner == "preserved" || slices.Contains(p.selected, owner) {
		p.notes = append(p.notes, owner+"  "+msg)
	}
}

type write struct {
	path          string
	before, after []byte
	mode          fs.FileMode
}

func replace(path string, b []byte, mode fs.FileMode) error {
	if b == nil {
		return os.Remove(path)
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".dewmono-")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(b); err == nil {
		err = f.Chmod(mode)
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

func same(a, b []byte) bool { return (a == nil) == (b == nil) && bytes.Equal(a, b) }

func (p *plan) prepare(path string, actual []byte) ([]byte, error) {
	wanted := p.targets[path]
	last, managed := p.Files[path]
	base := actual
	if managed {
		if hash(actual) == last.Hash && actual != nil {
			base = last.Backup
			if last.Existed && base == nil {
				base = []byte{}
			}
		} else if actual == nil {
			if wanted != nil {
				base = last.Backup
			}
		} else if len(last.Edits) > 0 {
			var conflicts []string
			var err error
			base, conflicts, err = unapply(actual, last.Edits)
			if err != nil {
				return nil, err
			}
			if len(conflicts) > 0 {
				if wanted != nil {
					return nil, fmt.Errorf("user changed %v, leaving file alone", conflicts)
				}
				p.note("preserved", fmt.Sprintf("%s user edits to %v", path, conflicts))
			}
		} else {
			if wanted != nil {
				return nil, errors.New("managed file was edited, refusing to overwrite it")
			}
			p.note("preserved", path+" was edited")
			base = actual
		}
	}
	if wanted == nil {
		delete(p.Files, path)
		return base, nil
	}
	rec := Record{Owners: wanted.Owners, Existed: base != nil}
	next := wanted.Body
	if wanted.Settings != nil {
		var err error
		next, rec.Edits, err = apply(base, wanted.Settings)
		if err != nil {
			return nil, err
		}
		rec.Backup = base
	} else if base != nil {
		if !bytes.Equal(base, next) {
			return nil, errors.New("unmanaged file already exists")
		}
		// Identical user-owned assets (especially fonts) must survive uninstall.
		if !managed {
			return actual, nil
		}
		rec.Backup = base
	}
	rec.Hash = hash(next)
	p.Files[path] = rec
	return next, nil
}

func touches(owners, selected []string) bool {
	for _, o := range owners {
		if slices.Contains(selected, o) {
			return true
		}
	}
	return false
}

// Save handles installs, switching, updates and removal with the same diff.
// Unrelated tools may have local edits and must not be rewritten.
func (m *Manager) Save(selected []string, dry bool) error {
	p := &plan{Manager: m, targets: map[string]*target{}, assets: map[string][]byte{}, selected: selected}
	for _, tool := range slices.Sorted(maps.Keys(m.State.Tools)) {
		p.tool(tool, m.State.Tools[tool])
	}
	for _, family := range slices.Sorted(maps.Keys(m.Fonts)) {
		p.font("font-"+family, family)
	}
	if p.err != nil {
		return p.err
	}
	paths := map[string]bool{}
	for path, t := range p.targets {
		if touches(t.Owners, selected) {
			paths[path] = true
		}
	}
	for path, r := range m.Files {
		if touches(r.Owners, selected) {
			paths[path] = true
		}
	}
	var writes []write
	for _, path := range slices.Sorted(maps.Keys(paths)) {
		actual, mode, err := read(path)
		if err != nil {
			return err
		}
		next, err := p.prepare(path, actual)
		if err != nil {
			return fmt.Errorf("%s: %w", path, err)
		}
		if same(actual, next) {
			continue
		}
		writes = append(writes, write{path, actual, next, mode})
	}
	var hooks []extensionChange
	for _, w := range writes {
		for _, id := range []string{"vscode", "cursor"} {
			if w.path == filepath.Join(m.Data, "dewmono", id, "dewmono.vsix") {
				if hook := m.extension(id, w, dry); hook != nil {
					hooks = append(hooks, *hook)
				}
			}
		}
	}
	data, err := json.MarshalIndent(m.State, "", "  ")
	if err != nil {
		return err
	}
	if !bytes.Equal(m.snapshot, data) {
		writes = append(writes, write{m.path, m.snapshot, data, 0600})
	}
	if dry {
		fmt.Fprintln(m.Out, "Dry run, no files will change")
	}
	for _, w := range writes {
		if !dry {
			continue
		}
		action := "edit"
		if w.after == nil {
			action = "remove"
		} else if w.before == nil {
			action = "create"
		}
		fmt.Fprintf(m.Out, "  %-7s %s\n", action, w.path)
		if p.targets[w.path] != nil {
			for _, k := range slices.Sorted(maps.Keys(p.targets[w.path].Settings)) {
				fmt.Fprintf(m.Out, "          %s  %s\n", k, p.targets[w.path].Settings[k])
			}
		}
	}
	if !dry && len(writes) != 0 {
		if err = m.commit(writes, hooks); err != nil {
			return err
		}
	}
	for _, msg := range p.notes {
		fmt.Fprintln(m.Out, msg)
	}
	if len(writes) == 0 {
		fmt.Fprintln(m.Out, "Already up to date")
	}
	if dry || len(writes) == 0 {
		return nil
	}
	fonts, bat := false, false
	for _, w := range writes {
		fonts = fonts || strings.HasSuffix(w.path, ".ttf")
		bat = bat || strings.HasPrefix(w.path, m.batDir()+"/themes/")
	}
	if fonts && runtime.GOOS == "linux" {
		m.refresh("fc-cache", "-f", m.fontDir())
	}
	if bat {
		m.refresh("bat", "cache", "--build")
	}
	if len(writes) > 1 {
		fmt.Fprintln(m.Out, "Reload affected apps and open a new shell to pick up changed settings.")
	}
	return nil
}

func (m *Manager) refresh(name string, args ...string) {
	if err := exec.Command(name, args...).Run(); err != nil {
		fmt.Fprintf(m.Out, "Run %s %s after installation (%s)\n", name, strings.Join(args, " "), err)
	}
}

func (m *Manager) commit(writes []write, hooks []extensionChange) error {
	if err := os.MkdirAll(m.StateDir, 0700); err != nil {
		return err
	}
	lock, err := os.Open(m.StateDir)
	if err != nil {
		return err
	}
	defer lock.Close()
	if err = syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		return fmt.Errorf("another install may be running: %w", err)
	}
	for _, w := range writes {
		current, _, err := read(w.path)
		if err != nil {
			return err
		}
		if !same(w.before, current) {
			return fmt.Errorf("%s changed, retry the command", w.path)
		}
	}
	rollback := func(n int, err error) error {
		for j := n - 1; j >= 0; j-- {
			undo := writes[j]
			err = errors.Join(err, replace(undo.path, undo.before, undo.mode))
		}
		return err
	}
	for i, w := range writes {
		if err := replace(w.path, w.after, w.mode); err != nil {
			return rollback(i, err)
		}
	}
	for i, hook := range hooks {
		if err := hook.run(); err != nil {
			err = rollback(len(writes), err)
			for j := i - 1; j >= 0; j-- {
				err = errors.Join(err, hooks[j].undo())
			}
			return err
		}
	}
	return nil
}

func (m *Manager) Doctor() error {
	var problems []error
	for _, path := range slices.Sorted(maps.Keys(m.Files)) {
		data, _, err := read(path)
		if err != nil {
			problems = append(problems, err)
			continue
		}
		record := m.Files[path]
		if data == nil {
			problems = append(problems, fmt.Errorf("missing %s", path))
		} else if hash(data) != record.Hash {
			if len(record.Edits) > 0 {
				_, conflicts, e := unapply(data, record.Edits)
				if e == nil && len(conflicts) == 0 {
					continue
				}
			}
			problems = append(problems, fmt.Errorf("modified %s", path))
		}
	}
	fmt.Fprintf(m.Out, "%d managed tools, %d files checked\n", len(m.State.Tools), len(m.Files))
	return errors.Join(problems...)
}
