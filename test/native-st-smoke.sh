#!/usr/bin/env bash
set -euo pipefail
# Run only against an isolated checkout of official SillyTavern, never a user's installation.
: "${SILLY_TAVERN_TEST_ROOT:?set to isolated SillyTavern clone}"
: "${SILVER_GRIMOIRE_TEST_ROOT:?set to compatible receiver clone}"
bridge=$(cd "$(dirname "$0")/.." && pwd)
st=$(cd "$SILLY_TAVERN_TEST_ROOT" && pwd)
# An existing plugin means this checkout may not be ours; do not overwrite it.
[ ! -e "$st/plugins/Silver-Tavern-Bridge" ] || { echo 'Use a fresh isolated SillyTavern clone'; exit 1; }
work=$(mktemp -d); pid='';
cleanup(){ if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -f "$st/plugins/Silver-Tavern-Bridge"; rm -rf "$work"; }
trap cleanup EXIT
ln -s "$bridge" "$st/plugins/Silver-Tavern-Bridge"
cp "$st/default/config.yaml" "$work/config.yaml"
sed -i 's/^enableServerPlugins: false/enableServerPlugins: true/;s/^enableServerPluginsAutoUpdate: true/enableServerPluginsAutoUpdate: false/' "$work/config.yaml"
sed -i '/^browserLaunch:/,/^# Server port/ s/^  enabled: true/  enabled: false/' "$work/config.yaml"
mkdir -p "$work/data/default-user/chats/Fixture" "$work/data/default-user/extensions/Silver-Tavern-Bridge/client"
cp "$bridge/manifest.json" "$work/data/default-user/extensions/Silver-Tavern-Bridge/manifest.json"
cp "$bridge/client/extension.js" "$work/data/default-user/extensions/Silver-Tavern-Bridge/client/extension.js"
printf '%s\n' '{"chat_metadata":{}}' '{"name":"Fixture","mes":"Synthetic native chat"}' >"$work/data/default-user/chats/Fixture/one.jsonl"
port=${ST_TEST_PORT:-18801}
(cd "$st" && exec node server.js --configPath "$work/config.yaml" --dataRoot "$work/data" --port "$port") >"$work/server.log" 2>&1 & pid=$!
for _ in $(seq 1 90); do if curl -m 2 -sf "http://127.0.0.1:$port/api/plugins/silver-tavern-bridge/" >/dev/null; then break; fi; if ! kill -0 "$pid" 2>/dev/null; then tail -30 "$work/server.log"; exit 1; fi; sleep 1; done
if ! curl -m 2 -sf "http://127.0.0.1:$port/api/plugins/silver-tavern-bridge/" >/dev/null; then tail -30 "$work/server.log"; exit 1; fi
ST_TEST_URL="http://127.0.0.1:$port" node "$bridge/test/native-ui.mjs"
