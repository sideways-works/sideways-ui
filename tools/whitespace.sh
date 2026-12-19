#!/usr/bin/env bash
# Whitespace in the files Biome doesn't format (YAML, Markdown, shell, HTML
# and the hooks): no trailing whitespace, a final newline, and no tabs
# indenting YAML. Prints each problem and fails if there is one. The GFM
# spec text keeps its trailing spaces, and the editor's corpus its line
# endings, spaces and missing final newline: they are part of what each tests.
set -euo pipefail
cd "${BUILD_WORKSPACE_DIRECTORY:-$(git rev-parse --show-toplevel)}"
bad=0
while IFS= read -r -d '' f; do
  [ -s "$f" ] || continue
  if grep -nE '[[:blank:]]+$' "$f" | sed "s|^|$f:|; s|$| (trailing whitespace)|" | grep .; then bad=1; fi
  if [ "$(tail -c1 "$f" | od -An -c | tr -d ' ')" != '\n' ]; then echo "$f: no newline at the end"; bad=1; fi
  case "$f" in
    *.yaml | *.yml) if grep -nP '^\t' "$f" | sed "s|^|$f:|; s|$| (tab indent)|" | grep .; then bad=1; fi ;;
  esac
done < <(git ls-files -z -- '*.yaml' '*.yml' '*.md' '*.sh' '*.html' 'tools/hooks/*' \
  ':!:**/generated/**' ':!:test/editor/corpus/**')
exit "$bad"
