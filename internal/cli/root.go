package cli

import (
	"errors"
	"fmt"
	"maps"
	"os"
	"os/exec"
	"runtime"
	"slices"
	"strings"

	"github.com/DewTools/dewmono/internal/bundle"
	"github.com/DewTools/dewmono/internal/install"
	"github.com/spf13/cobra"
)

type options struct {
	dry, all, noFont, keep, auto bool
	use, mode                    string
}

func Root(version string) *cobra.Command {
	o := &options{}
	root := &cobra.Command{Use: "dewmono", Short: "Dew Mono fonts and themes", Version: version, SilenceErrors: true, SilenceUsage: true}
	root.CompletionOptions.DisableDefaultCmd = true
	root.PersistentFlags().BoolVar(&o.dry, "dry-run", false, "Show changes without writing files")
	theme := &cobra.Command{Use: "theme", Short: "Manage themes for editors, terminals and command-line tools"}
	font := &cobra.Command{Use: "font", Short: "Manage Cursive fonts independently of themes"}
	root.AddCommand(theme, font)
	add := func(parent *cobra.Command, use, short string, args cobra.PositionalArgs, run func(*install.Manager, string, []string) error) *cobra.Command {
		cmd := &cobra.Command{Use: use, Short: short, Args: args, RunE: func(cmd *cobra.Command, args []string) error {
			m, err := install.Open(cmd.OutOrStdout())
			if err != nil {
				return err
			}
			return run(m, cmd.Name(), args)
		}}
		parent.AddCommand(cmd)
		return cmd
	}
	add(root, "doctor", "Check installed files and settings", cobra.NoArgs, func(m *install.Manager, _ string, _ []string) error { return m.Doctor() })
	add(theme, "list", "List all palettes and tools", cobra.NoArgs, o.theme)
	setup := add(theme, "install [tools...]", "Install all six themes and choose one", cobra.ArbitraryArgs, o.theme)
	setup.Flags().StringVar(&o.use, "use", "", "Activate this palette without prompting")
	setup.Flags().BoolVar(&o.keep, "no-activate", false, "Keep current colors without prompting")
	setup.Flags().BoolVar(&o.all, "all", false, "Install for all detected tools")
	setup.Flags().BoolVar(&o.noFont, "no-font", false, "Skip font files and font settings")
	setup.MarkFlagsMutuallyExclusive("use", "no-activate")
	use := add(theme, "use <palette> [tools...]", "Switch managed tools to a palette or pair", cobra.MinimumNArgs(1), o.theme)
	sync := add(theme, "sync [tools...]", "Refresh automatic themes using the current appearance", cobra.ArbitraryArgs, o.theme)
	for _, cmd := range []*cobra.Command{use, setup} {
		cmd.Flags().BoolVar(&o.auto, "auto", false, "Use a pair (default, current or rime)")
	}
	for _, cmd := range []*cobra.Command{use, setup, sync} {
		cmd.Flags().StringVar(&o.mode, "mode", "", "Override detected appearance (light or dark)")
	}
	add(theme, "uninstall <tools...>", "Remove managed files and restore settings", cobra.MinimumNArgs(1), o.theme)
	add(theme, "update [tools...]", "Refresh themes from this CLI release", cobra.ArbitraryArgs, o.theme)
	add(font, "list", "Show installed Cursive families", cobra.NoArgs, o.font)
	for _, name := range []string{"install", "update", "uninstall"} {
		cmd := add(font, name, "Manage the standard Cursive family or its Nerd edition", cobra.NoArgs, o.font)
		cmd.Flags().BoolVar(&o.all, "nerd", false, "Use Cursive Nerd for terminal icons")
	}
	return root
}

func (o *options) font(m *install.Manager, action string, _ []string) error {
	if action == "list" {
		for _, family := range []string{"standard", "nerd"} {
			fmt.Fprintf(m.Out, "%-10s %s\n", family, m.FontStatus(family))
		}
		return nil
	}
	family := "standard"
	if o.all {
		family = "nerd"
	}
	if action == "uninstall" {
		delete(m.Fonts, family)
	} else {
		m.Fonts[family] = true
	}
	return m.Save([]string{"font-" + family}, o.dry)
}

func appearance(mode string) int {
	if mode == "" {
		mode = os.Getenv("DEWMONO_APPEARANCE")
	}
	if mode == "" {
		if runtime.GOOS == "darwin" {
			output, _ := exec.Command("defaults", "read", "-g", "AppleInterfaceStyle").Output()
			if strings.Contains(string(output), "Dark") {
				return 1
			}
			return 0
		}
		output, _ := exec.Command("gsettings", "get", "org.gnome.desktop.interface", "color-scheme").Output()
		mode = string(output)
	}
	if strings.Contains(mode, "light") {
		return 0
	}
	return 1
}

func (o *options) theme(m *install.Manager, action string, ids []string) error {
	tools := m.State.Tools
	if action == "list" {
		for _, p := range m.Palettes {
			fmt.Fprintf(m.Out, "%-20s %s\n", p.ID, accent.Render(p.Name))
		}
		fmt.Fprintln(m.Out, "\nTools")
		for _, id := range m.IDs() {
			status := ""
			if c, ok := tools[id]; ok {
				status = "installed  " + c.Theme
				if c.Pair != "" {
					status += " (auto)"
				}
			} else if m.Detected(id) {
				status = "detected"
			}
			fmt.Fprintf(m.Out, "%-14s %-18s %s\n", id, m.Bundle.Tools[id], status)
		}
		return nil
	}
	if action == "use" {
		o.use = ids[0]
		ids = ids[1:]
	}
	if o.mode != "" && o.mode != "light" && o.mode != "dark" {
		return errors.New("mode must be light or dark")
	}
	if action == "install" {
		if o.all && len(ids) > 0 {
			return errors.New("use either --all or explicit tool names")
		}
		if len(ids) == 0 {
			var items []item
			for _, id := range m.IDs() {
				label := m.Bundle.Tools[id]
				detected := m.Detected(id)
				if detected {
					label += "   detected"
					if o.all {
						ids = append(ids, id)
					}
				}
				items = append(items, item{id, label, detected})
			}
			if !o.all {
				selected, err := choose("Select tools", items, true)
				if err != nil {
					return err
				}
				ids = selected
			}
		}
	} else if len(ids) == 0 {
		ids = slices.Sorted(maps.Keys(tools))
	}
	if len(ids) == 0 {
		return errors.New("no tools selected")
	}
	for _, id := range ids {
		if _, ok := m.Bundle.Tools[id]; !ok {
			return fmt.Errorf("unknown tool %q, see dewmono theme list", id)
		}
		if _, ok := tools[id]; !ok && action != "install" {
			return fmt.Errorf("%s is not managed", id)
		}
	}
	if o.auto && o.use == "" {
		return errors.New("--auto requires a pair name (default, current or rime)")
	}
	if action == "install" && !o.keep && o.use == "" {
		var items []item
		for _, p := range m.Palettes {
			items = append(items, item{p.ID, p.Name, false})
		}
		items = append(items, item{"", "Keep current theme", false})
		selection, err := choose("Select a theme", items, false)
		if err != nil {
			return err
		}
		o.use = selection[0]
	}
	if o.auto {
		if _, ok := bundle.Pairs[o.use]; !ok {
			return errors.New("choose default, current or rime with --auto")
		}
	} else if o.use != "" {
		if _, ok := m.Lookup(o.use); !ok {
			return fmt.Errorf("unknown palette %q", o.use)
		}
	} else if action == "use" {
		return errors.New("missing palette")
	}
	if action == "sync" {
		ids = slices.DeleteFunc(ids, func(id string) bool { return tools[id].Pair == "" })
		if len(ids) == 0 {
			fmt.Fprintln(m.Out, "No automatic themes to sync")
			return nil
		}
	}
	mode := 0
	if action == "sync" || o.auto {
		mode = appearance(o.mode)
	}
	for _, id := range ids {
		c := tools[id]
		if action == "uninstall" {
			delete(tools, id)
			continue
		}
		if action == "install" && !o.noFont {
			c.Font = true
		}
		if o.use != "" {
			c.Theme = o.use
			c.Pair = ""
			if o.auto {
				c.Pair = o.use
			}
		}
		if c.Pair != "" && (o.auto || action == "sync") {
			c.Theme = bundle.Pairs[c.Pair][mode]
		}
		tools[id] = c
	}
	if err := m.Save(ids, o.dry); err != nil {
		return err
	}
	if !o.dry {
		fmt.Fprintf(m.Out, "%s  %s\n", accent.Render("✓ "+action), strings.Join(ids, ", "))
	}
	return nil
}
