#!/bin/sh
set -eu
umask 077
src=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
profile="$HOME/.localink-gemini-personal"
command -v node >/dev/null && command -v npm >/dev/null || { echo "Required: Node 22+, npm 10+"; exit 1; }
node -e 'if (+process.versions.node.split(".")[0]<22)process.exit(1)'
npmversion=$(npm --version); [ "${npmversion%%.*}" -ge 10 ] || { echo "npm 10+ required"; exit 1; }
[ "$(uname -s)" = Darwin ] || { echo "This installer is verified on macOS only."; exit 1; }
if [ "${1:-}" = "--check" ]; then
  [ ! -e "$profile" ] && [ ! -L "$profile" ] || { echo "Existing personal profile. No changes; use README recovery."; exit 2; }
  echo "Prerequisites OK; installed nothing. Browser eligibility, identity and HTTPS still require personal verification."; exit 0
fi
[ "$#" -eq 0 ] || { echo "Usage: sh install.sh [--check]"; exit 2; }
# Must be new: no upgrade, no overwriting of a pre-existing profile, no access to an existing Localink runtime.
mkdir "$profile" || { echo "Existing profile; stopped without modifying it."; exit 2; }
trap 'echo "Install incomplete: only the new personal profile was used. If needed, rename it and retry. No service was started." >&2' EXIT
mkdir "$profile/app" "$profile/Shared" "$profile/npm-cache"
cp -R "$src/vendor/upstream" "$profile/app/upstream-tmp"
mkdir "$profile/app/vendor"
mv "$profile/app/upstream-tmp" "$profile/app/vendor/upstream"
cp "$src/manage.mjs" "$src/owner.mjs" "$src/bridge.mjs" "$src/bridge-test.mjs" "$src/mock-provider.mjs" "$src/build-core.mjs" "$src/LICENSE" "$src/gateway.mjs" "$src/test.mjs" "$src/doctor.mjs" "$src/package.json" "$src/package-lock.json" "$profile/app/"
cp "$src/config.example.json" "$profile/config.json"
cp "$src/providers.example.json" "$profile/providers.json"
printf '%s\n' 'Localink personal acceptance: change this line to a phrase of your own, and ask Gemini to read it.' > "$profile/Shared/hello.txt"
export npm_config_cache="$profile/npm-cache"
(cd "$profile/app" && npm ci --ignore-scripts --no-audit --no-fund && node build-core.mjs && node test.mjs "$profile/app/vendor/build" && node bridge-test.mjs)
trap - EXIT
echo "Installed and local self-test passed. No service/tunnel was started. Complete HTTPS and OAuth in README."
