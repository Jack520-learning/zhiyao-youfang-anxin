#!/bin/zsh
set -e

cd "$(dirname "$0")"

pause_on_error() {
  printf '%s\n' "$1" >&2
  printf '%s' "按回车键关闭窗口..."
  read -r _
}

if ! command -v node >/dev/null 2>&1; then
  pause_on_error "未找到 Node.js，请先安装 Node.js 20.19 或更高版本。"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  pause_on_error "未找到 npm，请重新安装 Node.js 20.19 或更高版本。"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  if ! npm install; then
    pause_on_error "依赖安装失败，请检查网络后重试。"
    exit 1
  fi
fi

if ! npm run launch; then
  pause_on_error "网站启动失败，请根据上方提示处理后重试。"
  exit 1
fi
