package install

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/DewTools/dewmono/internal/bundle"
	"github.com/pelletier/go-toml/v2"
)

const editorFont = "Dew Mono Cursive"
const terminalFont = "Dew Mono Cursive Nerd"

func exists(path string) bool { _, err := os.Stat(path); return err == nil }
func first(paths ...string) string {
	for _, path := range paths {
		if exists(path) {
			return path
		}
	}
	return paths[0]
}
func (m *Manager) Detected(id string) bool {
	name := map[string]string{"vscode": "code", "neovim": "nvim", "iterm2": "iTerm", "ohmyzsh": "omz"}[id]
	if name == "" {
		name = id
	}
	if _, err := exec.LookPath(name); err == nil {
		return true
	}
	if id == "ohmyzsh" {
		return exists(env("ZSH", m.Home+"/.oh-my-zsh"))
	}
	app := map[string]string{"vscode": "Visual Studio Code", "iterm2": "iTerm"}[id]
	if app == "" {
		app = m.Bundle.Tools[id]
	}
	return exists("/Applications/"+app+".app") || exists(m.Config+"/"+name)
}

func (m *Manager) fontDir() string {
	if runtime.GOOS == "darwin" {
		return m.Home + "/Library/Fonts"
	}
	return m.Data + "/fonts/DewMono"
}
func (p *plan) font(owner, family string) {
	dir := "DewMonoCursive"
	if family == "nerd" {
		dir += "Nerd"
	}
	for _, style := range []string{"Regular", "Italic", "Bold", "BoldItalic"} {
		name := dir + "-" + style + ".ttf"
		p.asset(owner, p.fontDir()+"/"+name, "ttf/"+dir+"/"+name)
	}
	err := fs.WalkDir(p.Assets, "licenses", func(path string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			p.asset(owner, p.Data+"/dewmono/"+path, path)
		}
		return err
	})
	if err != nil {
		p.err = err
	}
}

func (m *Manager) batDir() string {
	return env("BAT_CONFIG_DIR", m.Config+"/bat")
}

func (p *plan) tool(id string, c Choice) {
	home, config := p.Home, p.Config
	root := config + "/" + id
	share := p.Data + "/dewmono/" + id
	active := c.Theme != ""
	key := "dewmono-" + c.Theme
	pal, _ := p.Lookup(c.Theme)
	label := "Dew Mono " + pal.Name
	pair := bundle.Pairs[c.Pair]
	light, _ := p.Lookup(pair[0])
	dark, _ := p.Lookup(pair[1])
	automatic := c.Pair != ""
	settings := Settings{}
	all := func(format, dir, suffix string) {
		for _, palette := range p.Palettes {
			name := "dewmono-" + palette.ID
			p.asset(id, dir+"/"+name+suffix, format+"/"+name)
		}
	}
	if c.Font {
		switch id {
		case "vscode", "cursor", "zed":
			p.font(id, "standard")
			p.font(id, "nerd")
		case "xcode", "neovim":
			p.font(id, "standard")
		case "ghostty", "cmux", "rex", "iterm2", "wezterm", "alacritty", "kitty":
			p.font(id, "nerd")
		}
	}
	switch id {
	case "ghostty", "cmux":
		root = config + "/ghostty"
		all("ghostty", root+"/themes", "")
		mac := home + "/Library/Application Support/com.mitchellh.ghostty"
		path := first(root+"/config", root+"/config.ghostty", mac+"/config.ghostty", mac+"/config")
		if active {
			settings["line:theme"] = "theme = " + key
		}
		if automatic {
			settings["line:theme"] = "theme = light:dewmono-" + light.ID + ",dark:dewmono-" + dark.ID
		}
		if c.Font {
			settings["line:font-family"] = "font-family = " + terminalFont
		}
		p.edit(id, path, settings)
	case "iterm2":
		all("iterm2", share, ".itermcolors")
		const separate = "Use Separate Colors for Light and Dark Mode"
		var profiles []map[string]any
		var current map[string]any
		for _, palette := range p.Palettes {
			data, err := fs.ReadFile(p.Assets, "profile/dewmono-"+palette.ID)
			if err != nil {
				p.err = err
				return
			}
			var profile map[string]any
			if err = json.Unmarshal(data, &profile); err != nil {
				p.err = err
				return
			}
			// A dynamic profile inherits the default profile's appearance
			// setting. In iTerm2 3.7 this can hide all unsuffixed colors.
			profile[separate] = false
			if c.Font {
				profile["Normal Font"] = "Dew-Mono-Cursive-Nerd 13"
			}
			profiles = append(profiles, profile)
			if c.Theme == palette.ID {
				current = maps.Clone(profile)
			}
		}
		if current != nil {
			current["Name"] = "Dew Mono"
			current["Guid"] = "b20afe7f-17d4-45de-94fd-8352d7f0b8d5"
			if automatic {
				current[separate] = true
				for i, palette := range p.Palettes {
					var suffix string
					switch palette.ID {
					case light.ID:
						suffix = " (Light)"
					case dark.ID:
						suffix = " (Dark)"
					default:
						continue
					}
					for key, color := range profiles[i] {
						if strings.HasSuffix(key, " Color") {
							current[key+suffix] = color
						}
					}
				}
			}
			profiles = append(profiles, current)
		}
		path := home + "/Library/Application Support/iTerm2/DynamicProfiles/DewMono.json"
		p.add(id, path, []byte(quote(map[string]any{"Profiles": profiles})), nil)
		if active {
			p.note(id, "Select the Dew Mono profile. If colors stay unchanged, restart iTerm2.")
		}
	case "rex":
		all("iterm2", share, ".itermcolors")
		action := "Choose a file in " + share
		if active {
			action = "Import " + share + "/" + key + ".itermcolors"
		}
		action += " using Import Theme File"
		if c.Font {
			action += " and set the profile font to " + terminalFont
		}
		p.note(id, action)
	case "kitty":
		root = env("KITTY_CONFIG_DIRECTORY", root)
		all(id, root+"/themes", ".conf")
		if automatic {
			for mode, palette := range map[string]string{"light": light.ID, "dark": dark.ID, "no-preference": c.Theme} {
				p.asset(id, root+"/"+mode+"-theme.auto.conf", "kitty/dewmono-"+palette)
			}
			p.note(id, "Restart Kitty to enable automatic theme switching")
		} else if active {
			settings["block:#"] = "include themes/" + key + ".conf"
		}
		if c.Font {
			settings["line:font_family"] = "font_family " + terminalFont
		}
		p.edit(id, root+"/kitty.conf", settings)
	case "wezterm":
		path := first(root+"/wezterm.lua", home+"/.wezterm.lua")
		for _, palette := range p.Palettes {
			p.asset(id, root+"/colors/Dew Mono "+palette.Name+".toml", "wezterm/dewmono-"+palette.ID)
		}
		lines := []string{}
		if automatic {
			lines = append(lines, "local gui = require('wezterm').gui",
				"config.color_scheme = gui and gui.get_appearance():find('Light') and "+
					quote("Dew Mono "+light.Name)+" or "+quote("Dew Mono "+dark.Name))
		} else if active {
			lines = append(lines, "config.color_scheme = "+quote(label))
		}
		if c.Font {
			lines = append(lines, "config.font = require('wezterm').font("+quote(terminalFont)+")")
		}
		if len(lines) > 0 {
			block := strings.Join(lines, "\n")
			rec, managed := p.Files[path]
			if (!exists(path) && !managed) || (managed && !rec.Existed && len(rec.Edits) == 0) {
				p.add(id, path, []byte("local config = {}\n"+block+"\nreturn config\n"), nil)
			} else if data, _ := os.ReadFile(path); strings.Contains(string(data), "return config") {
				p.edit(id, path, Settings{"before:--": block})
			} else {
				p.add(id, share+"/apply.lua", []byte(block+"\n"), nil)
				p.note(id, "Adapt "+share+"/apply.lua to your custom config in "+path)
			}
		}
	case "alacritty":
		all(id, root+"/themes", ".toml")
		if active {
			data, err := fs.ReadFile(p.Assets, id+"/"+key)
			var theme struct{ Colors map[string]map[string]string }
			if err == nil {
				err = toml.Unmarshal(data, &theme)
			}
			if err != nil {
				p.err = err
				return
			}
			for group, colors := range theme.Colors {
				for name, val := range colors {
					settings["toml:colors."+group+"/"+name] = quote(val)
				}
			}
		}
		if c.Font {
			settings["toml:font.normal/family"] = quote(terminalFont)
		}
		p.edit(id, first(root+"/alacritty.toml", config+"/alacritty.toml", home+"/.alacritty.toml"), settings)
	case "tmux":
		all(id, root+"/themes", ".conf")
		if active {
			p.edit(id, first(home+"/.tmux.conf", root+"/tmux.conf"), Settings{"block:#": "source-file " + quote(root+"/themes/"+key+".conf")})
			p.note(id, "Reload your tmux configuration or restart the server")
		}
	case "zellij":
		root = env("ZELLIJ_CONFIG_DIR", root)
		all(id, root+"/themes", ".kdl")
		if active {
			p.edit(id, root+"/config.kdl", Settings{"line:theme": "theme " + quote(key)})
		}
	case "vscode", "cursor":
		app := "Code"
		if id == "cursor" {
			app = "Cursor"
		}
		root = config + "/" + app
		if runtime.GOOS == "darwin" {
			root = home + "/Library/Application Support/" + app
		}
		p.asset(id, share+"/dewmono.vsix", "vscode/dewmono.vsix")
		if active {
			settings["json:workbench.colorTheme"] = quote(label)
			settings["json:window.autoDetectColorScheme"] = quote(automatic)
			if automatic {
				settings["json:workbench.preferredDarkColorTheme"] = quote("Dew Mono " + dark.Name)
				settings["json:workbench.preferredLightColorTheme"] = quote("Dew Mono " + light.Name)
			}
		}
		if c.Font {
			settings["json:editor.fontFamily"] = quote("'" + editorFont + "', monospace")
			settings["json:terminal.integrated.fontFamily"] = quote(terminalFont)
		}
		p.edit(id, root+"/User/settings.json", settings)
	case "zed":
		all(id, root+"/themes", ".json")
		if active {
			settings["json:theme"] = quote(label)
		}
		if automatic {
			settings["json:theme"] = quote(map[string]string{"mode": "system", "light": "Dew Mono " + light.Name, "dark": "Dew Mono " + dark.Name})
		}
		if c.Font {
			settings["json:buffer_font_family"] = quote(editorFont)
			settings["json:terminal/font_family"] = quote(terminalFont)
		}
		p.edit(id, root+"/settings.json", settings)
	case "xcode":
		dir := home + "/Library/Developer/Xcode/UserData/FontAndColorThemes"
		for _, palette := range p.Palettes {
			p.asset(id, dir+"/Dew Mono "+palette.Name+".xcworkspacecolortheme", "xcode/dewmono-"+palette.ID)
		}
		if active {
			p.note(id, "Select "+label+" in Xcode 27 Settings → Themes")
		}
		if c.Font {
			p.note(id, "Choose "+editorFont+" in the Xcode font palette")
		}
	case "neovim":
		root = config + "/" + os.Getenv("NVIM_APPNAME")
		if os.Getenv("NVIM_APPNAME") == "" {
			root = config + "/nvim"
		}
		all(id, root+"/colors", ".lua")
		lines := []string{}
		if c.Font {
			lines = append(lines, "vim.o.guifont = 'Dew Mono Cursive'")
		}
		if active {
			lines = append(lines, "vim.o.background = "+quote(map[bool]string{true: "dark", false: "light"}[pal.Dark]), "vim.cmd.colorscheme("+quote(key)+")")
		}
		if len(lines) > 0 {
			p.add(id, root+"/after/plugin/dewmono.lua", []byte(strings.Join(lines, "\n")+"\n"), nil)
		}
	case "pi":
		root = env("PI_CODING_AGENT_DIR", home+"/.pi/agent")
		all(id, root+"/themes", ".json")
		if automatic {
			key = "dewmono-" + light.ID + "/dewmono-" + dark.ID
		}
		if active {
			p.edit(id, root+"/settings.json", Settings{"json:theme": quote(key)})
		}
	case "opencode":
		root = env("OPENCODE_CONFIG_DIR", root)
		all(id, root+"/themes", ".json")
		if active {
			path := first(root+"/cli.json", root+"/cli.jsonc", root+"/tui.json", root+"/tui.jsonc")
			if strings.HasPrefix(filepath.Base(path), "cli.") {
				settings["json:theme/name"] = quote(key)
				settings["json:theme/mode"] = quote(map[bool]string{true: "dark", false: "light"}[pal.Dark])
			} else {
				settings["json:theme"] = quote(key)
			}
			p.edit(id, path, settings)
		}
	case "codex":
		root = env("CODEX_HOME", home+"/.codex")
		all("textmate", root+"/themes", ".tmTheme")
		if active {
			p.edit(id, root+"/config.toml", Settings{"toml:tui/theme": quote(key)})
		}
	case "bat", "delta":
		for _, palette := range p.Palettes {
			p.asset(id, p.batDir()+"/themes/Dew Mono "+palette.Name+".tmTheme", "textmate/dewmono-"+palette.ID)
		}
		if !active {
			return
		}
		if id == "bat" {
			line := "--theme=" + quote(label)
			if automatic {
				line = "--theme-light=" + quote("Dew Mono "+light.Name) + "\n--theme-dark=" + quote("Dew Mono "+dark.Name)
			}
			p.edit(id, env("BAT_CONFIG_PATH", p.batDir()+"/config"), Settings{"block:#": line})
		} else {
			p.edit(id, env("GIT_CONFIG_GLOBAL", first(home+"/.gitconfig", config+"/git/config")), Settings{"block:#": "[delta]\n    syntax-theme = " + quote(label)})
		}
	case "starship":
		all(id, root+"/themes", ".toml")
		if active {
			body, err := fs.ReadFile(p.Assets, id+"/"+key)
			if err != nil {
				p.err = err
				return
			}
			_, colors, _ := strings.Cut(string(body), "\n")
			colors, _, _ = strings.Cut(colors, "[directory]")
			p.edit(id, env("STARSHIP_CONFIG", config+"/starship.toml"), Settings{"toml:palette": quote(key), "block:#": strings.TrimSpace(colors)})
		}
	case "bash", "zsh", "ohmyzsh":
		rc := env("ZDOTDIR", home) + "/.zshrc"
		shell := id
		if id == "bash" {
			rc = home + "/.bashrc"
		}
		if id == "ohmyzsh" {
			shell = "zsh"
			root = env("ZSH_CUSTOM", env("ZSH", home+"/.oh-my-zsh")+"/custom")
			all(shell, root+"/themes", ".zsh-theme")
			if active {
				if contents, _ := os.ReadFile(rc); strings.Contains(string(contents), "ZSH_THEME=") {
					p.edit(id, rc, Settings{"line:ZSH_THEME": "ZSH_THEME=" + quote(key)})
				} else {
					p.edit(id, rc, Settings{"block:#": "source " + shellQuote(root+"/themes/"+key+".zsh-theme")})
				}
			}
		} else {
			all(shell, share, "."+shell)
			if _, omz := p.State.Tools["ohmyzsh"]; active && !(id == "zsh" && omz) {
				p.edit(id, rc, Settings{"block:#": "source " + shellQuote(share+"/"+key+"."+shell)})
			}
		}
	default:
		p.err = fmt.Errorf("unknown tool %q", id)
	}
}

func shellQuote(s string) string { return "'" + strings.ReplaceAll(s, "'", "'\\''") + "'" }

func (m *Manager) FontStatus(family string) string {
	name := "DewMonoCursive"
	if family == "nerd" {
		name += "Nerd"
	}
	for _, style := range []string{"Regular", "Italic", "Bold", "BoldItalic"} {
		if !exists(m.fontDir() + "/" + name + "-" + style + ".ttf") {
			return "not installed"
		}
	}
	if m.Fonts[family] {
		return "installed independently"
	}
	return "installed"
}
