package main

import (
	"fmt"
	"os"

	"github.com/DewTools/dewmono/internal/cli"
)

var version = "dev"

func main() {
	if err := cli.Root(version).Execute(); err != nil {
		fmt.Fprintln(os.Stderr, "dewmono:", err)
		os.Exit(1)
	}
}
