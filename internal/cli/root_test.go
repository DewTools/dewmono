package cli

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/DewTools/dewmono/internal/bundle"
	"github.com/DewTools/dewmono/internal/install"
	tea "github.com/charmbracelet/bubbletea"
)

func sandbox(t *testing.T) string {
	t.Helper()
	home := t.TempDir()
	for _, key := range strings.Fields("XDG_CONFIG_HOME XDG_DATA_HOME XDG_STATE_HOME ZSH ZSH_CUSTOM ZDOTDIR KITTY_CONFIG_DIRECTORY OPENCODE_CONFIG_DIR CODEX_HOME PI_CODING_AGENT_DIR NVIM_APPNAME BAT_CONFIG_DIR BAT_CONFIG_PATH GIT_CONFIG_GLOBAL STARSHIP_CONFIG ZELLIJ_CONFIG_DIR") {
		t.Setenv(key, "")
	}
	t.Setenv("HOME", home)
	t.Setenv("PATH", home+"/bin")
	if _, err := bundle.Load(); err != nil {
		t.Fatal(err)
	}
	return home
}

func execute(args ...string) (string, error) {
	var out bytes.Buffer
	root := Root("test")
	root.SetOut(&out)
	root.SetArgs(args)
	err := root.Execute()
	return out.String(), err
}
func run(t *testing.T, args ...string) string {
	t.Helper()
	out, err := execute(args...)
	if err != nil {
		t.Fatalf("%v: %s\n%s", args, err, out)
	}
	return out
}

func write(t *testing.T, path, body string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(body), 0600); err != nil {
		t.Fatal(err)
	}
}
func read(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}
func missing(t *testing.T, paths ...string) {
	t.Helper()
	for _, path := range paths {
		if _, err := os.Stat(path); !errors.Is(err, fs.ErrNotExist) {
			t.Fatalf("expected no %s, got %v", path, err)
		}
	}
}

func TestAllTools(t *testing.T) {
	home := sandbox(t)
	b, _ := bundle.Load()
	if len(b.Tools) != 23 || len(b.Palettes) != 6 {
		t.Fatal("incomplete launch catalog")
	}
	ids := b.IDs()
	run(t, append([]string{"theme", "install", "--no-font", "--no-activate"}, ids...)...)
	missing(t, home+"/.bashrc", home+"/.config/ghostty/config", home+"/.config/zed/settings.json")
	for _, palette := range b.Palettes {
		run(t, "theme", "use", palette.ID)
		m, err := install.Open(&bytes.Buffer{})
		if err != nil {
			t.Fatal(err)
		}
		for _, id := range ids {
			if c := m.State.Tools[id]; c.Theme != palette.ID || c.Font {
				t.Errorf("%s: wrong choice %+v", id, c)
			}
			count := 0
			for _, r := range m.Files {
				for _, owner := range r.Owners {
					if id == owner {
						count++
					}
				}
			}
			if count < 6 && id != "vscode" && id != "cursor" {
				t.Errorf("%s only %d files", id, count)
			}
		}
		if !strings.Contains(read(t, home+"/.config/ghostty/config"), "theme = dewmono-"+palette.ID) {
			t.Error("wrong Ghostty theme")
		}
		if !strings.Contains(read(t, home+"/.config/zed/settings.json"), "Dew Mono "+palette.Name) {
			t.Error("wrong Zed theme")
		}
		run(t, "doctor")
	}
	if !strings.Contains(run(t, "theme", "update"), "Already up to date") {
		t.Error("update rewrote files")
	}
	run(t, append([]string{"theme", "uninstall"}, ids...)...)
	if err := filepath.WalkDir(home, func(path string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() && d.Name() != "state.json" {
			t.Errorf("uninstall left %s", path)
		}
		return err
	}); err != nil {
		t.Fatal(err)
	}
}

func TestDryRunAndConflicts(t *testing.T) {
	home := sandbox(t)
	args := []string{"theme", "install", "ghostty", "--use", "carbon"}
	if out := run(t, append(args, "--dry-run")...); !strings.Contains(out, "font-family") {
		t.Error("dry run omitted activation")
	}
	for _, bad := range [][]string{{"theme", "install", "ghostty", "--use", "bogus"}, {"theme", "install", "oops", "--use", "carbon"}, append(args, "--no-activate")} {
		if _, err := execute(bad...); err == nil {
			t.Errorf("accepted %v", bad)
		}
	}
	missing(t, home+"/.config", home+"/.local", home+"/Library")
	custom := home + "/.config/ghostty/themes/dewmono-paper"
	write(t, custom, "mine")
	if _, err := execute(args...); err == nil {
		t.Fatal("overwrote an existing file")
	}
	missing(t, home+"/.config/ghostty/config", home+"/.local")
	if read(t, custom) != "mine" {
		t.Error("lost custom theme")
	}
}

func TestUndoAndSync(t *testing.T) {
	home := sandbox(t)
	path := home + "/.config/ghostty/config"
	before := "font-size = 15\nfont-family = Mono\ntheme = Old\n"
	write(t, path, before)
	run(t, "theme", "install", "ghostty", "pi", "codex", "--use", "current", "--auto", "--mode", "light")
	if !strings.Contains(read(t, path), "light:dewmono-current-light,dark:dewmono-current-dark") {
		t.Error("missing native pair")
	}
	if !strings.Contains(read(t, home+"/.pi/agent/settings.json"), "dewmono-current-light/dewmono-current-dark") {
		t.Error("missing Pi pair")
	}
	run(t, "theme", "sync", "--mode", "dark")
	if !strings.Contains(read(t, home+"/.codex/config.toml"), "dewmono-current-dark") {
		t.Error("sync failed")
	}
	run(t, "theme", "uninstall", "ghostty")
	if got := read(t, path); got != before {
		t.Errorf("wanted exact restoration: %q", got)
	}
	run(t, "theme", "install", "ghostty", "--use", "paper")
	write(t, path, "font-size = 20\nfont-family = Other\ntheme = dewmono-paper\n")
	if _, err := execute("doctor"); err == nil {
		t.Error("doctor missed edit")
	}
	if _, err := execute("theme", "use", "carbon"); err == nil {
		t.Error("overwrote user changes")
	}
	run(t, "theme", "uninstall", "ghostty")
	if got := read(t, path); got != "font-size = 20\nfont-family = Other\ntheme = Old\n" {
		t.Errorf("lost changes: %q", got)
	}
}

func TestSharedFilesAndSettings(t *testing.T) {
	home := sandbox(t)
	t.Setenv("XDG_CONFIG_HOME", home+"/custom")
	file := home + "/custom/zed/settings.json"
	write(t, file, "{\n// preserve\n\"theme\": \"Old\", \"terminal\":{\"font_size\":15},\n}\n")
	run(t, "font", "install")
	run(t, "theme", "install", "zed", "neovim", "bat", "delta", "--use", "carbon")
	data := read(t, file)
	if !strings.Contains(data, "// preserve") || !strings.Contains(data, "Dew Mono Cursive Nerd") {
		t.Errorf("wrong settings %s", data)
	}
	write(t, file, strings.Replace(data, "15", "18", 1))
	run(t, "theme", "uninstall", "zed", "bat")
	if got := read(t, file); !strings.Contains(got, "Old") || !strings.Contains(got, "18") || strings.Contains(got, "Dew Mono") {
		t.Error(got)
	}
	run(t, "doctor")
	run(t, "theme", "uninstall", "neovim", "delta")
	if !strings.Contains(run(t, "font", "list"), "installed independently") {
		t.Error("removed shared font")
	}
	run(t, "font", "uninstall")
	if !strings.Contains(run(t, "doctor"), "0 files") {
		t.Error("managed files remain")
	}
}

func TestPicker(t *testing.T) {
	p := picker{items: []item{{id: "a"}, {id: "b"}}, multi: true, rows: 4}
	for _, key := range []tea.KeyType{tea.KeyDown, tea.KeySpace, tea.KeyEnter} {
		next, _ := p.Update(tea.KeyMsg{Type: key})
		p = next.(picker)
	}
	if !p.done || !p.items[1].selected || p.items[0].selected {
		t.Error(fmt.Sprint(p))
	}
	cancel, _ := picker{}.Update(tea.KeyMsg{Type: tea.KeyEsc})
	if cancel.(picker).done {
		t.Fatal("cancel installed themes")
	}
}

func TestSharedGhosttyConfig(t *testing.T) {
	home := sandbox(t)
	path := home + "/.config/ghostty/config"
	before := "font-family = Existing\ntheme = Original\n"
	write(t, path, before)
	run(t, "theme", "install", "ghostty", "--use", "paper", "--no-font")
	run(t, "theme", "install", "cmux", "--use", "paper")
	if _, err := execute("theme", "use", "carbon", "ghostty"); err == nil {
		t.Error("accepted competing choices in one config")
	}
	run(t, "theme", "use", "current-dark")
	run(t, "theme", "uninstall", "cmux")
	if got := read(t, path); got != "font-family = Existing\ntheme = dewmono-current-dark\n" {
		t.Error(got)
	}
	run(t, "theme", "uninstall", "ghostty")
	if got := read(t, path); got != before {
		t.Error(got)
	}
}

func TestExistingFont(t *testing.T) {
	home := sandbox(t)
	run(t, "font", "install", "--nerd")
	m, err := install.Open(&bytes.Buffer{})
	if err != nil {
		t.Fatal(err)
	}
	var path string
	for name := range m.Files {
		if strings.HasSuffix(name, "-Regular.ttf") {
			path = name
			break
		}
	}
	if path == "" || !strings.HasPrefix(path, home) {
		t.Fatal("missing font")
	}
	data := read(t, path)
	run(t, "font", "uninstall", "--nerd")
	write(t, path, data)
	run(t, "theme", "install", "kitty", "--use", "rime-dark")
	run(t, "theme", "update")
	run(t, "theme", "uninstall", "kitty")
	if got := read(t, path); got != data {
		t.Fatal("pre-existing font changed")
	}
}

func TestEditorFailureRollsBack(t *testing.T) {
	home := sandbox(t)
	// Cursor succeeds first. The failing VS Code install must undo it.
	for _, name := range []string{"code", "cursor"} {
		bin := home + "/bin/" + name
		write(t, bin, `#!/bin/sh
case "$1" in
    --list-extensions) exit 0 ;;
    --install-extension) [ "$0" != "$HOME/bin/code" ] || exit 1 ;;
esac
echo "$1" >> "$HOME/events"
`)
		if err := os.Chmod(bin, 0700); err != nil {
			t.Fatal(err)
		}
	}
	path := home + "/.config/ghostty/config"
	const original = "font-size = 13\n"
	write(t, path, original)
	if _, err := execute("theme", "install", "vscode", "ghostty", "cursor", "--use", "paper"); err == nil {
		t.Fatal("ignored editor failure")
	}
	if got := read(t, home+"/events"); got != "--install-extension\n--uninstall-extension\n" {
		t.Error(got)
	}
	if got := read(t, path); got != original {
		t.Error(got)
	}
	missing(t, home+"/.local/state/dewmono/state.json", home+"/.local/share/dewmono/vscode/dewmono.vsix", home+"/.config/ghostty/themes/dewmono-carbon")
}

func TestITermProfileAppearance(t *testing.T) {
	home := sandbox(t)
	path := home + "/Library/Application Support/iTerm2/DynamicProfiles/DewMono.json"
	const separate = "Use Separate Colors for Light and Dark Mode"
	profiles := func() map[string]map[string]any {
		t.Helper()
		var config struct{ Profiles []map[string]any }
		if err := json.Unmarshal([]byte(read(t, path)), &config); err != nil {
			t.Fatal(err)
		}
		byName := map[string]map[string]any{}
		for _, profile := range config.Profiles {
			name := profile["Name"].(string)
			if name != "Dew Mono" && profile[separate] != false {
				t.Errorf("%s would inherit the default profile's appearance", name)
			}
			byName[name] = profile
		}
		if len(byName) != 7 {
			t.Fatalf("expected 7 profiles, got %d", len(byName))
		}
		return byName
	}
	run(t, "theme", "install", "iterm2", "--use", "rime", "--auto", "--mode", "light", "--no-font")
	all := profiles()
	active := all["Dew Mono"]
	if active[separate] != true || active["Normal Font"] != nil {
		t.Fatal("expected an automatic profile without font overrides")
	}
	for _, mode := range []string{"Light", "Dark"} {
		count := 0
		for key, value := range all["Dew Mono Rime "+mode] {
			if strings.HasSuffix(key, " Color") {
				count++
				if !reflect.DeepEqual(active[key+" ("+mode+")"], value) {
					t.Errorf("wrong %s %s", mode, key)
				}
			}
		}
		if count != 24 {
			t.Errorf("%s has %d colors", mode, count)
		}
	}
	run(t, "theme", "use", "carbon", "iterm2")
	all = profiles()
	fixed := all["Dew Mono"]
	if fixed[separate] != false || fixed["Guid"] != active["Guid"] ||
		!reflect.DeepEqual(fixed["Background Color"], all["Dew Mono Carbon"]["Background Color"]) {
		t.Fatal("switching to a fixed theme failed")
	}
	run(t, "theme", "uninstall", "iterm2")
	missing(t, path)
}

func TestTerminalPairs(t *testing.T) {
	home := sandbox(t)
	kitty := home + "/.config/kitty/"
	wez := home + "/.wezterm.lua"
	original := "local config = {}\nconfig.font_size = 12\nreturn config\n"
	write(t, wez, original)
	run(t, "theme", "install", "kitty", "wezterm", "--no-font", "--use", "rime", "--auto", "--mode", "light")
	for mode, value := range map[string]string{"light": "light", "dark": "dark", "no-preference": "light"} {
		if read(t, kitty+mode+"-theme.auto.conf") != read(t, kitty+"themes/dewmono-rime-"+value+".conf") {
			t.Errorf("wrong Kitty variant for %s", mode)
		}
	}
	if data := read(t, wez); !strings.Contains(data, "gui.get_appearance()") || !strings.Contains(data, "Dew Mono Rime Dark") {
		t.Error(data)
	}
	run(t, "theme", "use", "paper")
	missing(t, kitty+"dark-theme.auto.conf", kitty+"light-theme.auto.conf", kitty+"no-preference-theme.auto.conf")
	run(t, "theme", "uninstall", "kitty", "wezterm")
	if got := read(t, wez); got != original {
		t.Error(got)
	}
}
