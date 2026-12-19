package install

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/pelletier/go-toml/v2"
	"github.com/tailscale/hujson"
)

// A patch remembers only the setting it owns. The original bytes of the file
// are also kept, so untouched configs can be restored byte for byte.
type Patch struct{ Key, Before, After string }
type Settings map[string]string

func quote(v any) string { b, _ := json.Marshal(v); return string(b) }

func jsonField(input, key, value string) (string, string, error) {
	if strings.TrimSpace(input) == "" {
		input = "{}"
	}
	doc, err := hujson.Parse([]byte(input))
	if err != nil {
		return "", "", err
	}
	if parent, _, nested := strings.Cut(key, "/"); nested && value != "" && doc.Find("/"+parent) == nil {
		if err := doc.Patch([]byte(quote([]any{map[string]any{"op": "add", "path": "/" + parent, "value": map[string]string{}}}))); err != nil {
			return "", "", err
		}
	}
	ptr := "/" + key
	old := ""
	if node := doc.Find(ptr); node != nil {
		raw, err := hujson.Standardize(node.Pack())
		if err != nil {
			return "", "", err
		}
		var buf bytes.Buffer
		if err = json.Compact(&buf, raw); err != nil {
			return "", "", err
		}
		old = buf.String()
	}
	if old == value {
		return input, old, nil
	}
	op := map[string]any{"op": "remove", "path": ptr}
	if value != "" {
		op["op"] = "add"
		op["value"] = json.RawMessage(value)
	}
	if err = doc.Patch([]byte(quote([]any{op}))); err != nil {
		return "", "", err
	}
	return string(doc.Pack()), old, nil
}

// Edit scalar TOML settings without re-serializing comments, tables or secrets.
func tomlField(input, key, value string) (string, string, error) {
	var root map[string]any
	if err := toml.Unmarshal([]byte(input), &root); err != nil {
		return "", "", err
	}
	table, name, has := strings.Cut(key, "/")
	if !has {
		name = table
		table = ""
	}
	start := 0
	if table != "" {
		line := regexp.MustCompile("(?m)^\\s*\\[" + regexp.QuoteMeta(table) + "\\][ \\t]*(?:#.*)?$")
		match := line.FindStringIndex(input)
		if match == nil {
			if value == "" {
				return input, "", nil
			}
			input += "\n[" + table + "]\n"
			start = len(input)
		} else {
			start = match[1]
			if start == len(input) {
				input += "\n"
			}
			start++
		}
	}
	end := len(input)
	if i := regexp.MustCompile("(?m)^[ \\t]*\\[").FindStringIndex(input[start:]); i != nil {
		end = start + i[0]
	}
	field := regexp.MustCompile("(?m)^[ \\t]*" + regexp.QuoteMeta(name) + "[ \\t]*=[ \\t]*(.+)$")
	old := ""
	if m := field.FindStringSubmatchIndex(input[start:end]); m != nil {
		old = input[start+m[2] : start+m[3]]
		if value == "" {
			input = input[:start+m[0]] + input[start+m[1]:]
		} else {
			input = input[:start+m[2]] + value + input[start+m[3]:]
		}
	} else if value != "" {
		input = input[:start] + name + " = " + value + "\n" + input[start:]
	}
	var check map[string]any
	if err := toml.Unmarshal([]byte(input), &check); err != nil {
		return "", "", err
	}
	return input, old, nil
}

func change(input, key, value string) (string, string, error) {
	kind, name, _ := strings.Cut(key, ":")
	switch kind {
	case "json":
		return jsonField(input, name, value)
	case "toml":
		return tomlField(input, name, value)
	case "line":
		re := regexp.MustCompile("(?m)^[ \\t]*" + regexp.QuoteMeta(name) + "[ \\t=].*$")
		matches := re.FindAllStringIndex(input, -1)
		if len(matches) > 1 && name != "font-family" {
			return "", "", fmt.Errorf("more than one %s setting", name)
		}
		if len(matches) > 0 {
			m := matches[0]
			return input[:m[0]] + value + input[m[1]:], input[m[0]:m[1]], nil
		}
		if value == "" {
			return input, "", nil
		}
		return input + "\n" + value + "\n", "", nil
	case "block", "before":
		// Never replace a marker we did not write.
		if strings.Contains(input, name+" >>> dewmono") {
			return "", "", fmt.Errorf("found an existing dewmono block")
		}
		block := "\n" + name + " >>> dewmono\n" + value + "\n" + name + " <<< dewmono\n"
		if kind == "before" {
			ret := regexp.MustCompile("(?m)^return[ \\t]+config[ \\t]*;?[ \\t]*(?:--.*)?$").FindStringIndex(input)
			if ret == nil {
				return "", "", fmt.Errorf("expected a final return config")
			}
			return input[:ret[0]] + block + input[ret[0]:], "", nil
		}
		return input + block, "", nil
	}
	return "", "", fmt.Errorf("unknown config edit %q", key)
}

func apply(input []byte, settings Settings) ([]byte, []Patch, error) {
	s := string(input)
	keys := make([]string, 0, len(settings))
	for key := range settings {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	var edits []Patch
	for _, key := range keys {
		value := settings[key]
		next, old, err := change(s, key, value)
		if err != nil {
			return nil, nil, fmt.Errorf("%s: %w", key, err)
		}
		if strings.HasPrefix(key, "block:") || strings.HasPrefix(key, "before:") {
			_, marker, _ := strings.Cut(key, ":")
			value = "\n" + marker + " >>> dewmono\n" + value + "\n" + marker + " <<< dewmono\n"
		}
		edits = append(edits, Patch{key, old, value})
		s = next
	}
	return []byte(s), edits, nil
}

func unapply(actual []byte, edits []Patch) ([]byte, []string, error) {
	s := string(actual)
	var conflicts []string
	for i := len(edits) - 1; i >= 0; i-- {
		p := edits[i]
		if strings.HasPrefix(p.Key, "block:") || strings.HasPrefix(p.Key, "before:") {
			if strings.Count(s, p.After) == 1 {
				s = strings.Replace(s, p.After, "", 1)
			} else {
				conflicts = append(conflicts, p.Key)
			}
			continue
		}
		next, current, err := change(s, p.Key, p.Before)
		if err != nil {
			return nil, nil, err
		}
		if current == p.After {
			s = next
		} else {
			conflicts = append(conflicts, p.Key)
		}
	}
	return []byte(s), conflicts, nil
}
