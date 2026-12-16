#!/bin/zsh
# launchd 每 2 分钟跑一次：云端没变就立刻退出；有新记的任务才叫本机 Claude 分。
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "${0:A:h}/.." || exit 1
mkdir -p ai
LOG=ai/sort.log

# 同一时间只跑一个；锁超过 15 分钟当作上次崩了
if ! mkdir ai/.lock 2>/dev/null; then
  if [[ -n $(find ai/.lock -maxdepth 0 -mmin +15 2>/dev/null) ]]; then rmdir ai/.lock; mkdir ai/.lock || exit 0; else exit 0; fi
fi
trap 'rmdir ai/.lock 2>/dev/null' EXIT

# 日志超过 1MB 只留最后 200KB（断网时每轮都会记一行错）
if [[ -f $LOG && $(stat -f%z $LOG) -gt 1000000 ]]; then tail -c 200000 $LOG > $LOG.tmp && mv $LOG.tmp $LOG; fi

node scripts/ai-sort.mjs run >> $LOG 2>&1
