// Package bundle reads the same palette catalog as the landing page.
package bundle

import (
	"archive/zip"
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"slices"
)

//go:embed data
var files embed.FS

type Palette struct {
	ID, Name, Cursor string
	Dark             bool
}

type Bundle struct {
	Tools    map[string]string
	Palettes []Palette
	Assets   fs.FS
}

func Load() (*Bundle, error) {
	var b Bundle
	catalog, err := files.ReadFile("data/catalog.json")
	if err != nil {
		return nil, err
	}
	if err = json.Unmarshal(catalog, &b); err != nil {
		return nil, err
	}
	data, err := files.ReadFile("data/themes.zip")
	if err != nil {
		return nil, fmt.Errorf("build the offline bundle with make cli: %w", err)
	}
	archive, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, err
	}
	b.Assets = archive
	return &b, nil
}

func (b *Bundle) Lookup(id string) (Palette, bool) {
	for _, p := range b.Palettes {
		if p.ID == id {
			return p, true
		}
	}
	return Palette{}, false
}

func (b *Bundle) IDs() []string {
	ids := make([]string, 0, len(b.Tools))
	for id := range b.Tools {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	return ids
}

var Pairs = map[string][2]string{
	"default": {"paper", "carbon"},
	"current": {"current-light", "current-dark"},
	"rime":    {"rime-light", "rime-dark"},
}
