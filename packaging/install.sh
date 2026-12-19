#!/bin/sh
# Rendered by scripts/package_cli.py. A complete function keeps a truncated
# download from starting the installer.
dewmono_run() (
  set -eu
  case "$(uname -s)" in
    Darwin) os=darwin ;;
    Linux) os=linux ;;
    *) echo "Dew Mono supports macOS and Linux" >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    arm64|aarch64) arch=arm64 ;;
    x86_64|amd64) arch=amd64 ;;
    *) echo "Dew Mono requires ARM64 or x86-64" >&2; exit 1 ;;
  esac
  file=dewmono-$os-$arch
  case "$file" in
    @HASHES@
    *) exit 1 ;;
  esac
  work=$(mktemp -d "${TMPDIR:-/tmp}/dewmono.XXXXXXXX")
  trap 'rm -f "$work/dewmono"; rmdir "$work"' EXIT
  curl -fsSL --proto '=https' --proto-redir '=https' -o "$work/dewmono" \
    "https://github.com/DewTools/dewmono/releases/download/@TAG@/$file"
  if command -v sha256sum >/dev/null; then
    actual=$(sha256sum "$work/dewmono")
  else
    actual=$(shasum -a 256 "$work/dewmono")
  fi
  [ "${actual%% *}" = "$expected" ] || { echo "Dew Mono checksum mismatch" >&2; exit 1; }
  chmod 700 "$work/dewmono"
  if [ "$#" -eq 0 ]; then
    mkdir -p "$HOME/.local/bin"
    dest="$HOME/.local/bin/dewmono"
    if [ -e "$dest" ] || [ -L "$dest" ]; then
      echo "$dest already exists. Move it before installing a new copy." >&2
      exit 1
    fi
    mv "$work/dewmono" "$dest"
    echo "Installed $dest"
  elif [ -t 2 ] && ( : </dev/tty ) 2>/dev/null; then
    "$work/dewmono" "$@" </dev/tty
  else
    "$work/dewmono" "$@" </dev/null
  fi
)
dewmono_run "$@"
