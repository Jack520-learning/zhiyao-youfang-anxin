#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' "未找到 Node.js。请先安装 Node.js 20.19 或更高版本。"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' "未找到 npm。请重新安装 Node.js 20.19 或更高版本。"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  if ! npm install; then
    printf '%s\n' "依赖安装失败，请检查网络后重试。" >&2
    exit 1
  fi
fi

if ! npm run launch; then
  printf '%s\n' "网站启动失败，请根据上方提示处理后重试。" >&2
  exit 1
fi
