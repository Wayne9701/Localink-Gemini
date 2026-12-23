#!/bin/sh
set -eu
umask 077
p="$HOME/.localink-gemini-personal"
src=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
[ -d "$p/Shared" ] && [ -f "$p/config.json" ] && [ -d "$p/app" ] && [ ! -L "$p" ] && [ ! -L "$p/app" ] || { echo "Expected existing personal profile; stop."; exit 1; }
[ ! -e "$p/app.previous" ] && [ ! -L "$p/app.previous" ] || { echo "Existing backup; stop and review it first."; exit 2; }
tmp=$(mktemp -d "$p/.upgrade.XXXXXXXX")
HOME="$tmp" sh "$src/install.sh"
# User stops only this personal gateway before running; no launchctl or service change here.
mv "$p/app" "$p/app.previous"
if ! mv "$tmp/.localink-gemini-personal/app" "$p/app"; then mv "$p/app.previous" "$p/app"; exit 1; fi
[ -e "$p/providers.json" ] || cp -n "$src/providers.example.json" "$p/providers.json"
echo "App updated. Shared and config.json preserved. app.previous retained. No service started. Private staging folder (may remove after verification): $tmp"
