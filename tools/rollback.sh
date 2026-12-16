#!/usr/bin/env bash
# OmniPurge 一键回滚：恢复备份并校验 SHA，同时停掉本地网关
# 用法：bash tools/rollback.sh [--latest|--all|<manifest.json>]
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
if [ -f "$ROOT/.omni-gateway.pid" ]; then kill "$(cat "$ROOT/.omni-gateway.pid")" 2>/dev/null || true; rm -f "$ROOT/.omni-gateway.pid"; echo 'gateway stopped'; fi
MODE="${1:---latest}"
if [ "$MODE" != "--latest" ] && [ "$MODE" != "--all" ]; then
  [ -f "$MODE" ] || { echo "manifest not found: $MODE"; exit 2; }
  node src/core/backup/index.mjs restore "$MODE"; exit $?
fi
if [ ! -d "$ROOT/.backups" ]; then echo 'no backups found'; exit 0; fi
LIST="$(ls -1dt "$ROOT"/.backups/*/manifest.json 2>/dev/null | head -50)"
[ -n "$LIST" ] || { echo 'no backups found'; exit 0; }
COUNT=0; FOUND=0
for M in $LIST; do
  LABEL="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('label',''))" "$M" 2>/dev/null || true)"
  case "$LABEL" in *dryrun*) continue;; esac
  echo "-- restore $M ($LABEL)"
  node src/core/backup/index.mjs restore "$M" || exit 1
  FOUND=$((FOUND+1)); COUNT=$((COUNT+1))
  [ "$MODE" = "--latest" ] && break
done
if [ "$FOUND" = "0" ]; then echo 'no install backups to restore'; exit 0; fi
echo "rollback done: $COUNT manifest(s)"
