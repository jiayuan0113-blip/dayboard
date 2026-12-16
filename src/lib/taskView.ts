import type { Task } from '../store'
import { daysFromToday, fmtDate, nowMin } from './time'

/** 勾选框边框色，照滴答的优先级配色：重要且紧急红、重要橙、紧急蓝、其余灰 */
export const prioColor = (t: Pick<Task, 'important' | 'urgent'>) =>
  t.important && t.urgent ? 'var(--red)' : t.important ? 'var(--orange)' : t.urgent ? 'var(--blue)' : undefined

/**
 * 行尾的时间提示，照滴答的倒计时写法：过期1小时 / 今天 / 剩余16小时 / 剩余1天 / 过期76天。
 * compact=true 是四象限卡片里的短写：14 天 / 1 小时 / 今天。
 * 有具体时间的按分钟算：没开始算「剩余」到开始，结束了才算「过期」。
 */
export const dueOf = (t: Task, compact = false): { text: string; tone: 'red' | 'accent' | 'muted' } | null => {
  if (!t.date) return null
  const d = daysFromToday(t.date)
  if (t.done) return { text: d === 0 ? '今天' : fmtDate(t.date, 'M月d日'), tone: 'muted' }
  const say = (n: number, unit: string, late: boolean) =>
    ({ text: compact ? `${n} ${unit}` : `${late ? '过期' : '剩余'}${n}${unit}`, tone: late ? 'red' as const : 'accent' as const })
  if (t.startMin !== null) {
    const base = d * 1440, cur = nowMin()   // 以今天 0 点为原点的分钟数
    const toStart = base + t.startMin - cur, sinceEnd = cur - (base + t.startMin + t.durationMin)
    if (sinceEnd > 0) return sinceEnd < 60 ? say(sinceEnd, '分钟', true) : sinceEnd < 1440 ? say(Math.floor(sinceEnd / 60), '小时', true) : say(Math.floor(sinceEnd / 1440), '天', true)
    if (toStart <= 0) return { text: '进行中', tone: 'accent' }
    return toStart < 60 ? say(toStart, '分钟', false) : toStart < 1440 ? say(Math.floor(toStart / 60), '小时', false) : say(Math.floor(toStart / 1440), '天', false)
  }
  if (d < 0) return say(-d, '天', true)
  if (d === 0) return { text: '今天', tone: 'accent' }
  return say(d, '天', false)
}

export type Group = { key: string; label: string; items: Task[] }

const byTime = (a: Task, b: Task) =>
  (a.date ?? '9') < (b.date ?? '9') ? -1 : (a.date ?? '9') > (b.date ?? '9') ? 1
    : (a.startMin ?? 9e9) - (b.startMin ?? 9e9) || a.order - b.order

/**
 * 按日期分组。daily=true 时未来 7 天每天一组（清单页），
 * 否则只分 今天 / 明天 / 最近7天（四象限卡片里地方小）。
 */
export function groupByDate(tasks: Task[], daily: boolean): Group[] {
  const map = new Map<string, Group>()
  const put = (key: string, label: string, t: Task) => {
    if (!map.has(key)) map.set(key, { key, label, items: [] })
    map.get(key)!.items.push(t)
  }
  for (const t of [...tasks].sort(byTime)) {
    if (!t.date) { put('z-none', '无日期', t); continue }
    const d = daysFromToday(t.date)
    if (d < 0) put('a-overdue', '已过期', t)
    else if (d === 0) put(`b-${t.date}`, `今天, ${fmtDate(t.date, 'EEE')}`, t)
    else if (d === 1) put(`b-${t.date}`, `明天, ${fmtDate(t.date, 'EEE')}`, t)
    else if (d < 7) daily ? put(`b-${t.date}`, fmtDate(t.date, 'M月d日, EEE'), t) : put('c-week', '最近7天', t)
    else put('y-later', '以后', t)
  }
  return [...map.values()].sort((a, b) => a.key < b.key ? -1 : 1)
}
