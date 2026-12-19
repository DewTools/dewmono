package cli

import (
	"errors"
	"fmt"
	"os"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/term"
)

var accent = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.AdaptiveColor{Light: "#086535", Dark: "#A3FF00"})

type item struct {
	id, label string
	selected  bool
}
type picker struct {
	title        string
	items        []item
	multi, done  bool
	cursor, rows int
}

func (p picker) Init() tea.Cmd { return nil }
func (p picker) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		p.rows = max(3, msg.Height-6)
	case tea.KeyMsg:
		switch msg.String() {
		case "ctrl+c", "q", "esc":
			return p, tea.Quit
		case "j", "down":
			p.cursor = (p.cursor + 1) % len(p.items)
		case "k", "up":
			p.cursor = (p.cursor + len(p.items) - 1) % len(p.items)
		case " ":
			if p.multi {
				p.items[p.cursor].selected = !p.items[p.cursor].selected
			}
		case "enter":
			if !p.multi {
				p.items[p.cursor].selected = true
			}
			for _, i := range p.items {
				if i.selected {
					p.done = true
					return p, tea.Quit
				}
			}
		}
	}
	return p, nil
}
func (p picker) View() string {
	if p.done {
		return ""
	}
	var out strings.Builder
	fmt.Fprintf(&out, "\n  %s    %s\n\n", accent.Render("Dew Mono"), p.title)
	start := max(0, p.cursor-p.rows+1)
	for n := start; n < min(len(p.items), start+p.rows); n++ {
		i := p.items[n]
		label := i.label
		if p.multi {
			if i.selected {
				label = "●  " + label
			} else {
				label = "○  " + label
			}
		}
		if n == p.cursor {
			label = accent.Render("› " + label)
		} else {
			label = "  " + label
		}
		fmt.Fprintln(&out, " ", label)
	}
	out.WriteString("\n  ↑↓ move   ")
	if p.multi {
		out.WriteString("space toggle   ")
	}
	out.WriteString("enter select   esc cancel\n")
	return out.String()
}
func choose(title string, items []item, multi bool) ([]string, error) {
	if !term.IsTerminal(os.Stdin.Fd()) || !term.IsTerminal(os.Stderr.Fd()) {
		return nil, errors.New("no interactive terminal, specify tools and --use <theme> or --no-activate")
	}
	model, err := tea.NewProgram(picker{title: title, items: items, multi: multi, rows: 10}, tea.WithOutput(os.Stderr)).Run()
	if err != nil {
		return nil, err
	}
	p := model.(picker)
	if !p.done {
		return nil, errors.New("cancelled before making changes")
	}
	var ids []string
	for _, i := range p.items {
		if i.selected {
			ids = append(ids, i.id)
		}
	}
	return ids, nil
}
