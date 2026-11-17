#!/bin/bash
# Stand-in for the codex CLI in tests/run.sh, so the review gate is tested without a model call.
#   FAKE_CODEX_LOGIN   exit code of "login status" (default 0)
#   FAKE_CODEX_OUT     file copied to the -o path on "exec"; "<file>.<n>" wins for call number n
#   FAKE_CODEX_CALLS   file that counts "exec" calls
#   FAKE_CODEX_SLEEP   seconds an "exec" takes (default 0)
#   FAKE_CODEX_FAIL    space-separated call numbers that fail as an upstream error does (exit 1, no output)
case "$1" in
  --version) echo "codex-cli 0.0.0-fake"; exit 0 ;;
  login) exit "${FAKE_CODEX_LOGIN:-0}" ;;
  exec)
    n=$(( $(cat "$FAKE_CODEX_CALLS" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$FAKE_CODEX_CALLS"
    out=""; prev=""
    for a in "$@"; do [ "$prev" = "-o" ] && out="$a"; prev="$a"; done
    cat > "${FAKE_CODEX_CALLS}.prompt"
    printf '%s\n' "$*" > "${FAKE_CODEX_CALLS}.args"
    sleep "${FAKE_CODEX_SLEEP:-0}"
    case " ${FAKE_CODEX_FAIL:-} " in *" $n "*) echo '{"type":"error","message":"Incomplete response returned, reason: upstream_recovery_failed"}'; exit 1 ;; esac
    src="$FAKE_CODEX_OUT"; [ -f "$FAKE_CODEX_OUT.$n" ] && src="$FAKE_CODEX_OUT.$n"
    [ -n "$out" ] && cp "$src" "$out"
    echo '{"type":"turn.completed","usage":{"input_tokens":1000,"output_tokens":200}}'
    exit 0 ;;
esac
exit 64
