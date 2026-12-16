#!/bin/sh
# Links this repo's mod into the Herdr app home, so edits here apply live.
# Refuses to replace anything that is not already a link to this repo.
set -eu
K=$(cd "$(dirname "$0")" && pwd)
H=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
link() {
  src=$K/$1; dst=$H/$1
  if [ -L "$dst" ]; then
    [ "$(readlink "$dst")" = "$src" ] && { echo "ok $1"; return 0; }
    echo "skip $1: links elsewhere ($(readlink "$dst"))" >&2; return 0
  fi
  if [ -e "$dst" ]; then echo "skip $1: exists and is not a link" >&2; return 0; fi
  mkdir -p "$(dirname "$dst")"; ln -s "$src" "$dst"; echo "linked $1"
}
for m in "$K"/mods/*/; do link "mods/$(basename "$m")"; done
