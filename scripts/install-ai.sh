#!/bin/zsh
# 装 Dayboard 的 AI 自动分类：这台 Mac 每 2 分钟看一眼云端，有新记的、没分过的任务才叫本机 Claude 分。
# 用法：zsh scripts/install-ai.sh
# 卸载：zsh scripts/install-ai.sh --uninstall
set -e
ROOT="${0:A:h}/.."
ROOT="${ROOT:A}"
LABEL=local.dayboard.ai-sort
P=~/Library/LaunchAgents/$LABEL.plist

if [[ "$1" == "--uninstall" ]]; then
  launchctl bootout gui/$(id -u)/$LABEL 2>/dev/null || true
  rm -f $P
  echo "已卸载，不再自动分类。已经分好的任务不受影响。"
  exit 0
fi

mkdir -p "$ROOT/ai" ~/Library/LaunchAgents
ENVF="$ROOT/.env.local"
HAS='^SUPABASE_SECRET_KEY=sb_secret_'

if ! grep -q "$HAS" "$ENVF" 2>/dev/null; then
  read -s "KEY?粘贴 Supabase 的 secret key（sb_secret_ 开头，输入不显示），回车："
  echo
  [[ "$KEY" == sb_secret_* ]] || { echo "✗ 这不是 sb_secret_ 开头的 key"; exit 1; }
  printf '\nSUPABASE_SECRET_KEY=%s\n' "$KEY" >> "$ENVF"
  echo "✓ 已存进 dayboard/.env.local（不进 git）"
fi

cd "$ROOT"
OLD=$(node scripts/ai-sort.mjs check) || { echo "✗ 连不上云端，key 可能不对"; exit 1; }
echo "✓ 能连上云端"
if [[ "$OLD" -gt 0 ]]; then
  read "ANS?以前记的任务里有 $OLD 条还没分（在收集箱、没标签、没设四象限）。要不要也让 AI 分？[y/N] "
  if [[ "$ANS" == [yY]* ]]; then node scripts/ai-sort.mjs since all; else node scripts/ai-sort.mjs since now; fi
else
  node scripts/ai-sort.mjs since now
fi

cat > $P <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/zsh</string><string>$ROOT/scripts/ai-sort.sh</string></array>
  <key>StartInterval</key><integer>120</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$ROOT/ai/launchd.log</string>
  <key>StandardErrorPath</key><string>$ROOT/ai/launchd.log</string>
</dict>
</plist>
PLIST
launchctl bootout gui/$(id -u)/$LABEL 2>/dev/null || true
launchctl bootstrap gui/$(id -u) $P
echo "✓ 已安装：每 2 分钟看一次。分了什么记在 $ROOT/ai/sort.log"
