# Which side holds the newer rules. Sourced by rules-push.sh and rules-pull.sh.
#
# rules/.history holds one file for each version, named <epoch-ms>-<file>.json.
# A new version always takes the time it was written, so the newest stamp only
# moves forward. Comparing it on each side therefore says which side is ahead,
# without reading a rule. The live file holds the version at the cursor, which
# sits below the newest one while a reader steps back through the stack.

RULE_FILES="categories giro payees branches labels countries items item-categories prices logos budgets trips family subscriptions not-subscriptions"

HOST="${BANKING_SSH:-banking}"
SITE=/srv/banking

site_rsync() {
  rsync --rsync-path="sudo -u banking rsync" "$@"
}

# Read names on stdin, print the newest stamp for one rule file, or nothing.
newest_stamp() {
  sed -n "s/^\([0-9]\{1,\}\)-$1\.json\$/\1/p" | sort -n | tail -1
}

# The site may hold no history yet. That is a first deploy, not a fault.
remote_history() {
  ssh "$HOST" "sudo -u banking ls $SITE/rules/.history 2>/dev/null || true"
}

local_history() {
  ls "$1/.history" 2>/dev/null || true
}

# The live rule files as the site holds them, in a new temporary directory.
# The caller removes it. A file the site lacks is skipped, not a fault.
remote_live() {
  local dir
  dir="$(mktemp -d)"
  site_rsync -t --dirs --include='*.json' --exclude='*' \
    "$HOST:$SITE/rules/" "$dir/" 2>/dev/null || true
  printf '%s\n' "$dir"
}

# Print one line for each rule file that differs between two directories of live
# files. The cursor is not a stamp: a move through the history rewrites the live
# file and writes no version, so equal stamps do not mean equal rules. Only ask
# this when neither side holds a newer version, or an ordinary edit answers yes.
live_diff() {
  local a="$1" b="$2" f
  for f in $RULE_FILES; do
    [ -f "$a/$f.json" ] && [ -f "$b/$f.json" ] || continue
    cmp -s "$a/$f.json" "$b/$f.json" || printf '  %s\n' "$f.json"
  done
}

unrecorded_diff() {
  local mine="$1" other="$2" f v
  for f in $RULE_FILES; do
    [ -f "$mine/$f.json" ] && [ -f "$other/$f.json" ] || continue
    cmp -s "$mine/$f.json" "$other/$f.json" && continue
    for v in "$mine"/.history/*-"$f".json; do
      cmp -s "$v" "$mine/$f.json" && continue 2
    done
    printf '  %s\n' "$f.json"
  done
}

stamps() {
  sed -nE "s/^([0-9]+)-$1\.($2)\$/\1/p" | sort -u
}

only_stamps() {
  comm -23 <(printf '%s\n' "$1" | stamps "$3" json) <(printf '%s\n' "$2" | stamps "$3" 'json|dropped')
}

unseen_files() {
  local f
  for f in $RULE_FILES; do
    [ -z "$(only_stamps "$1" "$2" "$f")" ] || printf '  %s\n' "$f.json"
  done
}

when() {
  [ -n "$1" ] && [ "$1" != "0" ] || { echo "never"; return; }
  date -r "$(($1 / 1000))" -u +%Y-%m-%dT%H:%MZ
}

# Print one line for each rule file where $1's stamps are newer than $2's.
# Both arguments are newline-separated file names.
behind_files() {
  local ahead="$1" behind="$2" f a b
  for f in $RULE_FILES; do
    a="$(printf '%s\n' "$ahead" | newest_stamp "$f")"
    b="$(printf '%s\n' "$behind" | newest_stamp "$f")"
    [ -n "$a" ] || continue
    if [ "${a:-0}" -gt "${b:-0}" ]; then
      printf '  %-20s %s, other side %s\n' "$f.json" "$(when "$a")" "$(when "$b")"
    fi
  done
}
