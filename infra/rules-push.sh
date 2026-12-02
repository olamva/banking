#!/bin/bash
# Upload the rules to the site.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"

. "$here/rules-lib.sh"

# The site can edit its own rules now, so this upload is no longer a one-way
# copy of a file only this machine writes. Stop rather than overwrite an edit
# made on the phone.
remote="$(remote_history)"
mine="$(local_history "$repo/rules")"

ahead="$(unseen_files "$remote" "$mine")"
if [ -n "$ahead" ]; then
  echo "the site holds rule edits that this machine does not:" >&2
  echo "$ahead" >&2
  echo "run \`pnpm rules:pull\` first" >&2
  exit 1
fi

(cd "$repo" && node --input-type=module -e 'await (await import("./src/core/rules.ts")).recordEdits()')
mine="$(local_history "$repo/rules")"

# The stamps say who holds newer versions. They say nothing about where each
# side stands in its own history, because a step through the stack rewrites the
# live file and writes no version. Ask the content when neither side is ahead,
# and only then: an ordinary edit here makes the files differ as well.
if [ -z "$(behind_files "$mine" "$remote")" ] && [ "${1:-}" != "--force" ]; then
  live="$(remote_live)"
  moved="$(live_diff "$live" "$repo/rules")"
  rm -rf "$live"
  if [ -n "$moved" ]; then
    echo "the site stands at another point in the rule history:" >&2
    echo "$moved" >&2
    echo "run \`pnpm rules:pull\` to take it, or \`pnpm rules:push --force\` to replace it" >&2
    exit 1
  fi
fi

# A merge can ship code that reads these rules. Wait until the site runs an
# image with the same inputs as origin/main. A revision this machine has not
# fetched is newer, so it counts as current.
read -ra inputs <<< "$(sed -n '/^    paths:/,/^  [a-z]/s/^      - //p' "$repo/.github/workflows/deploy.yml" | tr '\n' ' ')"
running_rev() {
  ssh "$HOST" "sudo podman container inspect --format '{{index .Config.Labels \"org.opencontainers.image.revision\"}}' systemd-banking" 2>/dev/null | grep -x '[0-9a-f]\{40\}' || true
}
image_current() {
  [ -n "$1" ] && { ! git -C "$repo" cat-file -e "$1^{commit}" 2>/dev/null || git -C "$repo" diff --quiet "$1" origin/main -- "${inputs[@]}"; }
}
git -C "$repo" fetch -q origin main || true
rev="$(running_rev)"
if [ -z "$rev" ]; then
  echo "warning: cannot read the revision of the site image, so this does not wait for a new one" >&2
elif ! image_current "$rev"; then
  echo "==> waiting up to 8 minutes for the site to run the image of origin/main"
  deadline=$((SECONDS + 480))
  until image_current "$(running_rev)"; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "the site does not run the image of origin/main after 8 minutes. Check the Deploy workflow, then run \`pnpm rules:push\` again." >&2
      exit 1
    fi
    sleep 15
  done
fi

# The rules never enter git. They reach the site only here, and every push
# re-sends them, so an edit on the Mac cannot drift out of step.
ssh "$HOST" "sudo -u banking mkdir -p $SITE/rules/.history $SITE/raw/receipts"
site_rsync -t "$repo"/rules/*.json "$HOST:$SITE/rules/"
# The versions go with them, or the site keeps a history that its own live file
# left behind, and undo there restores the state before this deploy.
if [ -d "$repo/rules/.history" ]; then
  site_rsync -rt --ignore-existing "$repo/rules/.history/" "$HOST:$SITE/rules/.history/"
  site_rsync -t --dirs --include='*.cursor' --exclude='*' \
    "$repo/rules/.history/" "$HOST:$SITE/rules/.history/"
fi

if [ -d "$repo/data/raw/receipts" ]; then
  sent="$(site_rsync -rt --ignore-existing --out-format='%n' \
    "$repo/data/raw/receipts/" "$HOST:$SITE/raw/receipts/")"
  echo "==> $(grep -c '[^/]$' <<< "$sent") new receipt files"
fi

echo "==> done"
