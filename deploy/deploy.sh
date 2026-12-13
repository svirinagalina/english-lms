#!/usr/bin/env bash
# Deploys the LMS. Safe to re-run.
#
# Note on --delete: the built client lives in server/public on the remote but is
# produced by the client build, not tracked in server/. It must be excluded from
# the server sync, otherwise each deploy wipes it and the image fails to build.
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/lms_deploy}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-91.239.6.107}"
APP_DIR="${APP_DIR:-/opt/srv3/lms}"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE="$SSH_USER@$SSH_HOST"
SSH_CMD="ssh -i $SSH_KEY -o BatchMode=yes -o StrictHostKeyChecking=accept-new"

# This script ships whatever this checkout holds, so a checkout on an old
# branch rolls production back: on 2026-10-30 a branch started on 10-22 went
# out and a week of main (board icons, the shared-screen window, …)
# disappeared. Refuse unless HEAD contains the latest origin/main.
# STALE_OK=1 overrides (only for a deliberate rollback).
if [ "${STALE_OK:-0}" != "1" ]; then
  if ! git -C "$PROJECT_ROOT" fetch -q origin main 2>/dev/null; then
    echo "!! Could not fetch origin/main to check this checkout is up to date. Fix the connection, or run with STALE_OK=1."
    exit 1
  fi
  if ! git -C "$PROJECT_ROOT" merge-base --is-ancestor origin/main HEAD; then
    BEHIND=$(git -C "$PROJECT_ROOT" rev-list --count HEAD..origin/main)
    echo "!! This checkout ($(git -C "$PROJECT_ROOT" rev-parse --abbrev-ref HEAD)) is missing $BEHIND commit(s) of origin/main."
    echo "!! Deploying it would take them off the site. Merge origin/main into this branch first:"
    echo "!!   git fetch origin && git merge origin/main"
    echo "!! (STALE_OK=1 deploys anyway — only for a deliberate rollback.)"
    exit 1
  fi
fi

# A deploy restarts the server and drops every call in progress (it cut a
# lesson on 2026-10-05). Refuse while anyone was in a call in the last 3
# minutes — call pages report to the diag log every 30 s. FORCE=1 overrides.
#
# No answer is not "no lesson" (2026-12-13: srv3 was switched off, the check's
# ssh failed silently, and the deploy went ahead): if the server can't be
# reached or the log can't be read, refuse too. Only a running app with no
# recent call lines — or no app running at all — lets the deploy go on.
if [ "${FORCE:-0}" != "1" ]; then
  # Run on the server. The two newest month files: in the first minutes of a
  # month the last calls are still in the previous one. DIAG-READ is printed
  # only after the log was read.
  read -r -d '' LESSON_PROBE <<'PROBE' || true
if [ "$(docker inspect -f '{{.State.Running}}' srv3-lms-app 2>/dev/null)" != true ]; then echo APP-NOT-RUNNING; exit 0; fi
docker exec srv3-lms-app sh -c 'cd /app/diag || exit 4
files=$(ls diag-*.log 2>/dev/null | tail -2)
[ -z "$files" ] || cat $files | grep -v diag-thumb | grep " call=" | tail -200
exit 0' || exit 3
echo DIAG-READ
PROBE
  if CALL_LINES=$($SSH_CMD -o ConnectTimeout=15 "$REMOTE" "$LESSON_PROBE"); then PROBE_STATUS=0; else PROBE_STATUS=$?; fi
  if [ "$PROBE_STATUS" = 255 ]; then
    echo "!! Could not reach the server to check whether a lesson is on. Nothing was deployed."
    echo "!! Try again when 'ssh $REMOTE' works, or run with FORCE=1 if you know no lesson is on."
    exit 1
  fi
  case "$CALL_LINES" in
    *APP-NOT-RUNNING*)
      echo "==> The app is not running on the server, so no lesson can be on." ;;
    *DIAG-READ*)
      # Call pages report every 30 s with "peers":N — someone alone in a
      # forgotten tab (peers 0) is not a lesson.
      if ! BUSY=$(printf '%s\n' "$CALL_LINES" | python3 -c '
import sys, re, datetime
now = datetime.datetime.now(datetime.timezone.utc)
for line in sys.stdin:
    m = re.match(r"(\S+?)(?:\.\d+)?Z ", line)
    p = re.search(r"\"peers\":(\d+)", line)
    if not m or not p: continue
    try:
        t = datetime.datetime.fromisoformat(m.group(1)).replace(tzinfo=datetime.timezone.utc)
    except ValueError:
        continue
    if (now - t).total_seconds() < 180 and int(p.group(1)) > 0:
        print(line[:24]); break
'); then
        echo "!! Could not read the call log to check whether a lesson is on. Nothing was deployed."
        echo "!! Run with FORCE=1 if you know no lesson is on."
        exit 1
      fi
      if [ -n "$BUSY" ]; then
        echo "!! A lesson is in progress (someone was in a call with others at $BUSY UTC). Deploying now would drop it."
        echo "!! Wait until the lesson ends, or run with FORCE=1."
        exit 1
      fi ;;
    *)
      echo "!! The server answered, but its call log could not be read (status $PROBE_STATUS). Nothing was deployed."
      echo "!! Run with FORCE=1 if you know no lesson is on."
      exit 1 ;;
  esac
fi

echo "==> Building the client"
npm --prefix "$PROJECT_ROOT/client" run build

echo "==> Uploading server"
rsync -az --delete -e "$SSH_CMD" \
  --exclude node_modules --exclude .env --exclude .env.example --exclude public --exclude diag --exclude uploads \
  "$PROJECT_ROOT/server/" "$REMOTE:$APP_DIR/"

echo "==> Uploading built client"
rsync -az --delete -e "$SSH_CMD" \
  "$PROJECT_ROOT/client/dist/" "$REMOTE:$APP_DIR/public/"

echo "==> Rebuilding and restarting"
$SSH_CMD "$REMOTE" 'cd /opt/srv3 && docker compose up -d --build lms-app'

echo "==> Health check"
sleep 5
curl -fsS --max-time 20 https://lms.advent-academy.online/api/health && echo " — OK"
