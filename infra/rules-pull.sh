#!/bin/bash
# Bring the rules the site holds back to this machine, and commit them.
#
# The site writes rules/ on its volume when somebody edits a rule on the page.
# `pnpm rules:push` refuses to overwrite those, and `pnpm rules:pull` is what it
# tells you to run.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"

. "$here/rules-lib.sh"

remote="$(remote_history)"

if [ -z "$remote" ]; then
  echo "the site holds no rule history yet — nothing to pull" >&2
  exit 0
fi

local="$(local_history "$repo/rules")"
history="$repo/rules/.history"
mkdir -p "$history"

take="$RULE_FILES"
if [ "${1:-}" = "--force" ]; then
  for f in $RULE_FILES; do
    [ -n "$(printf '%s\n' "$remote" | stamps "$f" json)" ] || continue
    for s in $(only_stamps "$local" "$remote" "$f"); do
      : > "$history/$s-$f.dropped"
      rm -f "$history/$s-$f.json"
    done
    for s in $(comm -12 <(printf '%s\n' "$local" | stamps "$f" dropped) <(printf '%s\n' "$remote" | stamps "$f" json)); do
      rm -f "$history/$s-$f.dropped"
    done
  done
else
  take="" both="" same=""
  live="$(remote_live)"
  dirty="$(unrecorded_diff "$repo/rules" "$live")"
  for f in $RULE_FILES; do
    theirs="$(only_stamps "$remote" "$local" "$f")"
    mine="$(only_stamps "$local" "$remote" "$f")"
    grep -qx "  $f.json" <<< "$dirty" && mine+=" live"
    if [ -n "$theirs" ] && [ -n "$mine" ]; then both+="  $f.json"$'\n'
    elif [ -n "$theirs" ]; then take+=" $f"
    elif [ -z "$mine" ]; then same+=" $f"
    fi
  done
  moved="$(RULE_FILES="$same" live_diff "$live" "$repo/rules")"
  rm -rf "$live"
  if [ -n "$both" ]; then
    echo "the site and this machine both changed these rule files:" >&2
    printf '%s' "$both" >&2
    echo "pass --force to take the site copy, then apply this machine's edits again from \`git -C rules log -p\`" >&2
    exit 1
  fi
  if [ -n "$moved" ]; then
    echo "this machine stands at another point in the rule history:" >&2
    echo "$moved" >&2
    echo "pass --force to take the site copy, or run \`pnpm rules:push --force\` to keep this one" >&2
    exit 1
  fi
  (cd "$repo" && node --input-type=module -e 'await (await import("./src/core/rules.ts")).recordEdits()')
fi

if [ -z "$take" ]; then
  echo "==> the site holds no rule edits that this machine lacks"
  exit 0
fi

echo "==> download$(printf ' %s.json' $take)"
site_rsync -rt --ignore-existing "$HOST:$SITE/rules/.history/" "$history/"
for f in $take; do
  site_rsync -ct "$HOST:$SITE/rules/$f.json" "$repo/rules/" 2>/dev/null || true
  site_rsync -ct "$HOST:$SITE/rules/.history/$f.cursor" "$history/" 2>/dev/null || true
done

# rules/ is a git repo on this machine with no remote. An edit there is only
# durable once it is committed, and .history is ignored inside it.
if git -C "$repo/rules" rev-parse --git-dir >/dev/null 2>&1; then
  git -C "$repo/rules" add -A
  git -C "$repo/rules" diff --cached --quiet ||
    git -C "$repo/rules" commit -q -m "chore: pull the rules from the site"
fi

echo "==> rebuild"
pnpm --dir "$repo" sb1 rebuild
