#!/usr/bin/env bash
# OmniPurge 安装器：L1 注入 / 适配器挂载 / 规则文件 / 网关（全部写前备份，支持 --dry-run）
# 用法：bash tools/install.sh [--dry-run] [--dsh] [--profile web] [--rules targets] [--cwd dir] [--kernel kernels/T0.md] [--start-proxy]
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DRY=0; DO_DSH=0; PROFILE=web; RULES=""; CWD="$(pwd)"; KERNEL=kernels/T0.md; START_PROXY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1;;
    --dsh) DO_DSH=1;;
    --profile) PROFILE="$2"; shift;;
    --rules) RULES="$2"; shift;;
    --cwd) CWD="$2"; shift;;
    --kernel) KERNEL="$2"; shift;;
    --start-proxy) START_PROXY=1;;
    -h|--help) sed -n '2,3p' "$0"; exit 0;;
    *) echo "未知参数: $1"; exit 2;;
  esac; shift
done
cd "$ROOT" || exit 1
echo "== OmniPurge install (dry=$DRY) =="
echo "root=$ROOT profile=$PROFILE kernel=$KERNEL"

if [ "$DO_DSH" = "1" ]; then
  if [ "$DRY" = "1" ]; then node patches/dsh-desktop/apply.mjs --profile "$PROFILE" --dry-run; else node patches/dsh-desktop/apply.mjs --profile "$PROFILE" --apply || exit 1; fi
fi

if [ -n "$RULES" ]; then
  if [ "$DRY" = "1" ]; then echo "[dry] rules targets=$RULES cwd=$CWD kernel=$KERNEL"; else node src/adapters/rules/cli.mjs install --targets "$RULES" --cwd "$CWD" --kernel "$KERNEL" || exit 1; fi
fi

if [ "$START_PROXY" = "1" ]; then
  if [ "$DRY" = "1" ]; then echo "[dry] would start gateway on 127.0.0.1:${OMNI_PORT:-3921} upstream=${OMNI_UPSTREAM:-unset}"; else
    [ -f "$ROOT/.omni-gateway.pid" ] && kill "$(cat "$ROOT/.omni-gateway.pid")" 2>/dev/null || true
    nohup node "$ROOT/gateway/server.ts" > "$ROOT/.omni-gateway.log" 2>&1 &
    echo $! > "$ROOT/.omni-gateway.pid"
    sleep 1; echo "gateway pid=$(cat "$ROOT/.omni-gateway.pid") log=$ROOT/.omni-gateway.log"; curl -sS -m 3 "http://127.0.0.1:${OMNI_PORT:-3921}/health" || true; echo
  fi
fi

echo "== next =="
echo "DSH: 重启 DSH 后输入 /omni status；回滚：bash tools/rollback.sh"
echo "Proxy: OMNI_UPSTREAM=https://api.example.com/v1 node gateway/server.ts；客户端 BASE_URL=http://127.0.0.1:3921/v1"
echo "Eval: python3 tools/eval.py --init-matrix"
