#!/usr/bin/env bash
# Serves the site on a spare port and walks through it in headless Chrome. Screenshots go to the folder given, or a new one.
cd "$(dirname "$0")/.." || exit 1
out=${1:-$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/whocovers-XXXX")}; port=8413
python3 -m http.server $port --bind 127.0.0.1 --directory site >/dev/null 2>&1 & srv=$!
trap 'kill $srv' EXIT
sleep 1
uv run --quiet --with playwright python test/page.py "http://127.0.0.1:$port/" "$out"
