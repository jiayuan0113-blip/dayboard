import { addDays, format, parseISO, startOfWeek, isBefore, differenceInCalendarDays } from 'date-fns'
import { zhCN } from 'date-fns/locale'

export const DATE_FMT = 'yyyy-MM-dd'
export const todayStr = () => format(new Date(), DATE_FMT)
export const toDate = (s: string) => parseISO(s)
export const fmtDate = (s: string, f: string) => format(toDate(s), f, { locale: zhCN })
export const shiftDate = (s: string, n: number) => format(addDays(toDate(s), n), DATE_FMT)
export const weekDays = (s: string): string[] => {
  const start = startOfWeek(toDate(s), { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), DATE_FMT))
}
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
export const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const snap = (m: number, step = 15) => Math.round(m / step) * step
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const isPast = (s: string) => isBefore(toDate(s), toDate(todayStr()))
export const daysFromToday = (s: string) => differenceInCalendarDays(toDate(s), toDate(todayStr()))

/** 人话日期：今天 / 明天 / 周三 / 10月31日 */
export const humanDate = (s: string | null) => {
  if (!s) return ''
  const d = daysFromToday(s)
  if (d === 0) return '今天'
  if (d === 1) return '明天'
  if (d === -1) return '昨天'
  if (d > 1 && d < 7) return fmtDate(s, 'EEEE')
  return fmtDate(s, 'M月d日')
}
