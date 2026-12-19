package install

import (
	"fmt"
	"os/exec"
	"strings"
)

const extensionID = "dewtools.dewmono-themes"

type extensionChange struct {
	run, undo func() error
}

// Let each editor maintain its own extension index. Never remove an extension
// the user already had before installing the bundle.
func (m *Manager) extension(id string, w write, dry bool) *extensionChange {
	program := map[string]string{"vscode": "code", "cursor": "cursor"}[id]
	remove := w.after == nil
	if remove && !m.Extensions[id] {
		return nil
	}
	install := []string{"--install-extension", w.path, "--force"}
	uninstall := []string{"--uninstall-extension", extensionID}
	args := install
	if remove {
		args = uninstall
	}
	fmt.Fprintln(m.Out, program, strings.Join(args, " "))
	if dry {
		return nil
	}
	bin, lookupErr := exec.LookPath(program)
	var list []byte
	if lookupErr == nil {
		list, lookupErr = exec.Command(bin, "--list-extensions").Output()
	}
	if lookupErr != nil {
		fmt.Fprintln(m.Out, "  Editor CLI unavailable. Complete this step in the Extensions view.")
		if remove {
			delete(m.Extensions, id)
		}
		return nil
	}
	installed := false
	for _, line := range strings.Fields(string(list)) {
		if strings.EqualFold(line, extensionID) {
			installed = true
			break
		}
	}
	if installed && !m.Extensions[id] {
		fmt.Fprintln(m.Out, "  Keeping existing extension", extensionID)
		return nil
	}
	if remove {
		delete(m.Extensions, id)
		if !installed {
			return nil
		}
	} else {
		m.Extensions[id] = true
	}
	run := func(args []string) error {
		output, err := exec.Command(bin, args...).CombinedOutput()
		if err != nil {
			return fmt.Errorf("%s: %w %s", program, err, output)
		}
		return nil
	}
	return &extensionChange{
		run: func() error { return run(args) },
		undo: func() error {
			if !installed {
				return run(uninstall)
			}
			// The previous VSIX is available after the file rollback.
			if w.before != nil {
				return run(install)
			}
			return fmt.Errorf("restore the previous %s extension manually", program)
		},
	}
}
