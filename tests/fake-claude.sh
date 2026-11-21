#!/bin/bash
# Stand-in for the claude CLI in tests/run.sh, so the Claude reviewer is tested without a model call.
#   FAKE_CLAUDE_OUT     JSON file with the reviewer's answer ({"findings": [...]}); "<file>.<n>" wins for call n.
#                       Unset: an empty findings list.
#   FAKE_CLAUDE_CALLS   file that counts "-p" calls (args in <file>.args, prompt in <file>.prompt, cwd in <file>.cwd)
#   FAKE_CLAUDE_FAIL    space-separated call numbers that fail (exit 1, an error result)
case "$1" in
  --version) echo "0.0.0 (Claude Code fake)"; exit 0 ;;
  -p)
    calls="${FAKE_CLAUDE_CALLS:-/tmp/fake-claude-calls}"
    n=$(( $(cat "$calls" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$calls"
    cat > "$calls.prompt"
    printf '%s\n' "$*" > "$calls.args"
    pwd > "$calls.cwd"
    model=""; prev=""
    for a in "$@"; do [ "$prev" = "--model" ] && model="$a"; prev="$a"; done
    case " ${FAKE_CLAUDE_FAIL:-} " in *" $n "*) echo '{"type":"result","subtype":"error_during_execution","is_error":true,"result":"API Error: overloaded"}'; exit 1 ;; esac
    src="${FAKE_CLAUDE_OUT:-}"; [ -n "$src" ] && [ -f "$src.$n" ] && src="$src.$n"
    if [ -n "$src" ] && [ -f "$src" ]; then out=$(tr -d "\n" < "$src"); else out='{"findings":[]}'; fi
    printf '{"type":"system","subtype":"init"}\n{"type":"assistant","message":{"usage":{"input_tokens":2,"cache_creation_input_tokens":4000,"cache_read_input_tokens":0,"output_tokens":20}}}\n'
    printf '{"type":"result","subtype":"success","is_error":false,"num_turns":4,"total_cost_usd":0.25,"usage":{"input_tokens":10,"cache_creation_input_tokens":1000,"cache_read_input_tokens":5000,"output_tokens":300},"modelUsage":{"claude-%s-fake":{}},"structured_output":%s}\n' "$model" "$out"
    exit 0 ;;
esac
exit 64
