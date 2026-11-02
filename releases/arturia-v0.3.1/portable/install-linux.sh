#!/bin/sh
# Linux launcher for both an extracted addon ZIP and this source repository.
set -eu

usage() {
    cat <<'EOF'
Usage: sh install-linux.sh [--game GAME_DIRECTORY] [--mode install|check|uninstall]
                           [--addon arturia|lavinia|zumama]

An extracted addon ZIP selects its own AI. A source checkout requires --addon.
Without --game, look beside this script and in its two parent directories,
including each directory's app/ subdirectory. Stop the game service first.
Requires Node.js 22+. Set NODE_BIN to use a specific Node executable.

Examples:
  sh ./install-linux.sh --game "/srv/Stronghold-Protocol"
  sh ./install-linux.sh --mode check --game "/srv/Stronghold-Protocol"
  sh ./install-linux.sh --mode uninstall --game "/srv/Stronghold-Protocol"
  sh ./install-linux.sh --addon lavinia --game "/srv/Stronghold-Protocol"
EOF
}

fail() { printf '%s\n' "$*" >&2; exit 1; }
game_arg= mode=install addon=
while [ "$#" -gt 0 ]; do
    case "$1" in
        --game|--mode|--addon)
            [ "$#" -ge 2 ] || fail "Missing value for $1 (use --help)."
            [ -n "$2" ] || fail "Empty value for $1."
            case "$1" in
                --game) game_arg=$2 ;;
                --mode) mode=$2 ;;
                --addon) addon=$2 ;;
            esac
            shift 2 ;;
        --help|-h) usage; exit 0 ;;
        *) fail "Unknown argument: $1 (use --help)." ;;
    esac
done
case "$mode" in install|check|uninstall) ;; *) fail "Unknown mode: $mode." ;; esac
case "$addon" in ''|arturia|lavinia|zumama) ;; *) fail "Unknown addon: $addon." ;; esac

script_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
if [ -f "$script_dir/addon.json" ] && [ -f "$script_dir/install.mjs" ]; then
    [ -z "$addon" ] || fail "An extracted addon selects its own AI; omit --addon."
    entry=$script_dir/install.mjs
elif [ -f "$script_dir/catalog.json" ] && [ -d "$script_dir/addons" ]; then
    [ -n "$addon" ] || fail "Source checkout: choose --addon arturia, lavinia or zumama."
    entry=$script_dir/addons/$addon/install.mjs
    [ -f "$entry" ] || fail "Missing addon installer: $entry"
else
    fail "Put install-linux.sh beside the extracted addon's install.mjs and addon.json, or in the source repository root."
fi

game_root=
find_game() {
    for candidate in "$1" "$1/app"; do
        if [ -f "$candidate/server/match/bot.js" ] &&
           [ -f "$candidate/shared/protocol.js" ] && [ -f "$candidate/package.json" ]; then
            game_root=$(CDPATH= cd -P "$candidate" && pwd)
            return 0
        fi
    done
    return 1
}
if [ -n "$game_arg" ]; then
    # An explicitly supplied path must never fall back to a different installation.
    find_game "$game_arg" || fail "Game not found: $game_arg"
else
    parent=$(dirname "$script_dir")
    for location in "$script_dir" "$parent" "$(dirname "$parent")"; do
        if find_game "$location"; then break; fi
    done
    [ -n "$game_root" ] || fail "Game not found; use --game /path/to/Stronghold-Protocol."
fi

usable_node() { "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1; }
node_bin=
if [ -n "${NODE_BIN:-}" ]; then
    usable_node "$NODE_BIN" || fail "NODE_BIN must point to a working Node.js 22+ executable."
    node_bin=$NODE_BIN
else
    game_parent=$(dirname "$game_root")
    for candidate in "$game_root/node/bin/node" "$game_root/node/node" \
        "$game_parent/node/bin/node" "$game_parent/node/node"; do
        if usable_node "$candidate"; then node_bin=$candidate; break; fi
    done
    if [ -z "$node_bin" ]; then
        candidate=$(command -v node || true)
        if [ -n "$candidate" ] && usable_node "$candidate"; then node_bin=$candidate; fi
    fi
    [ -n "$node_bin" ] || fail "Node.js 22+ not found. Install Node.js or set NODE_BIN."
fi

printf 'Game: %s\nNode: %s\nMode: %s\n' "$game_root" "$node_bin" "$mode"
exec "$node_bin" "$entry" "$mode" "$game_root"
