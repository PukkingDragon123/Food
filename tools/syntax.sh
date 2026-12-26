#!/bin/sh
# quick parse of every changed source file before a browser is asked to load it
cd "$(dirname "$0")/.." && for f in $(git diff --name-only --diff-filter=AM HEAD -- 'src/*.js'; git ls-files -o --exclude-standard -- 'src/*.js'); do node --input-type=module --check < "$f" || echo "^^ $f"; done
