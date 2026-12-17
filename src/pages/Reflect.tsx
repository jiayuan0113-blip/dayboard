import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useStore, type Task, type Reflection } from '../store'
import { TaskRow } from '../components/TaskRow'
import {
  ThumbsUpIcon, BarricadeIcon, TargetIcon, ArrowRightIcon, CaretLeftIcon, CaretRightIcon,
  NotebookIcon, ListChecksIcon, CalendarPlusIcon, CheckCircleIcon,
} from '@phosphor-icons/react'
import { startOfMonth, endOfMonth, eachDayOfInterval, format, getISODay } from 'date-fns'
import { todayStr, shiftDate, fmtDate, humanDate, weekDays, daysFromToday, toDate, DATE_FMT } from '../lib/time'
import { useIsMobile } from '../lib/useMedia'

/**
 * 反思按「回顾的那天」存：reflections[D] 写的是 D 这天，tomorrow 字段是 D 的第二天最重要的一件事。
 * 她一般第二天早上起来写（2026-12-17 她说的），所以页面默认打开昨天，第三问就成了「今天最重要的一件事」。
 */
type Key = 'good' | 'blocked' | 'tomorrow'
const PROMPTS: { key: Key; hint: string; color: string; Icon: typeof ThumbsUpIcon }[] = [
  { key: 'good', hint: '哪怕只有一件小事', color: 'var(--green)', Icon: ThumbsUpIcon },
  { key: 'blocked', hint: '时间不够、没想清楚，还是不想做', color: 'var(--orange)', Icon: BarricadeIcon },
  { key: 'tomorrow', hint: '只写一件', color: 'var(--blue)', Icon: TargetIcon },
]
/** 昨天 / 今天 / 明天，再远就写几月几日 */
const rel = (d: string) => {
  const n = daysFromToday(d)
  return n === 0 ? '今天' : n === 1 ? '明天' : n === -1 ? '昨天' : fmtDate(d, 'M月d日')
}

/** 某天的完成情况：完成 = 那天勾掉的 + 排在那天且已完成的；没做 = 排在那天还没勾的 */
function dayStats(tasks: Task[], d: string) {
  const done = tasks.filter(t => t.done && ((t.completedAt && t.completedAt.slice(0, 10) === d) || t.date === d))
  const undone = tasks.filter(t => !t.done && t.date === d)
  const total = done.length + undone.length
  return { done, undone, total, rate: total ? done.length / total : 0 }
}
const written = (r?: Reflection) => !!r && !!(r.good || r.blocked || r.tomorrow)

/** 连着写了几天反思：从这天往前数。昨天的反思今天早上才写、今天的明天早上才写，这两天还空着不算断 */
function streakOf(reflections: Record<string, Reflection>, date: string) {
  let d = date
  const pending = shiftDate(todayStr(), -1)
  while (!written(reflections[d]) && d >= pending) d = shiftDate(d, -1)
  let n = 0
  while (written(reflections[d])) { n++; d = shiftDate(d, -1) }
  return n
}

export default function Reflect({ onOpen }: { onOpen: (id: string) => void }) {
  const mobile = useIsMobile()
  const home = shiftDate(todayStr(), -1)
  const [date, setDate] = useState(home)
  const tasks = useStore(s => s.tasks)
  const reflections = useStore(s => s.reflections)
  const save = useStore(s => s.saveReflection)
  const update = useStore(s => s.updateTask)
  const addTask = useStore(s => s.addTask)
  const r = reflections[date]
  const [draft, setDraft] = useState({ good: r?.good ?? '', blocked: r?.blocked ?? '', tomorrow: r?.tomorrow ?? '' })
  const timer = useRef<number | null>(null)
  useEffect(() => { const x = reflections[date]; setDraft({ good: x?.good ?? '', blocked: x?.blocked ?? '', tomorrow: x?.tomorrow ?? '' }) }, [date]) // eslint-disable-line
  const edit = (k: Key, v: string) => {
    const next = { ...draft, [k]: v }; setDraft(next)
    if (timer.current) clearTimeout(timer.current)
    timer.current = window.setTimeout(() => save(date, next), 400)
  }

  const today = todayStr()
  const isToday = date === today
  const { done, undone, total, rate } = useMemo(() => dayStats(tasks, date), [tasks, date])
  const week = useMemo(() => weekDays(date).map(d => ({ d, ...dayStats(tasks, d) })), [tasks, date])
  const weekSoFar = week.filter(w => w.d <= today)
  const weekDone = weekSoFar.reduce((n, w) => n + w.done.length, 0)
  const weekTotal = weekSoFar.reduce((n, w) => n + w.total, 0)
  // 默认看昨天，周一打开看到的是上周，数字卡的名字跟着变
  const weekLabel = week.some(w => w.d === today) ? '本周完成' : week.some(w => w.d === shiftDate(today, -7)) ? '上周完成' : '那周完成'
  const streak = useMemo(() => streakOf(reflections, date), [reflections, date])
  const history = Object.values(reflections)
    .filter(x => x.date !== date && written(x))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14)

  // 没做的挪去哪天：看过去的日子挪到今天，看今天或以后挪到下一天
  const moveTo = date < today ? today : shiftDate(date, 1)
  const moveLabel = rel(moveTo)
  // 第三问「下一天最重要的一件事」一键变成下一天的任务；已经有同名任务就显示已加。下一天已经过去了就不给加
  const next = shiftDate(date, 1)
  const focus = draft.tomorrow.trim()
  const focusAdded = !!focus && tasks.some(t => t.date === next && t.title.trim() === focus)
  const nextLabel = rel(next)
  // 问题跟着看的那天走：看昨天 → 昨天做得好的 / 昨天卡住的地方 / 今天最重要的一件事
  const dayWord = Math.abs(daysFromToday(date)) <= 1 && date <= today ? rel(date) : ''
  const labels: Record<Key, string> = { good: `${dayWord}做得好的`, blocked: `${dayWord}卡住的地方`, tomorrow: `${nextLabel}最重要的一件事` }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto">
        {/* 手机一栏；电脑（≥1024）铺开：上面主卡加两个数字，中间左边回顾这天的任务、右边写几句，下面左边月历、右边以前写的 */}
        <div className="max-w-[640px] lg:max-w-[1160px] mx-auto px-4 md:px-6 lg:px-10 pb-28 md:pb-16 safe-top">
          {/* 标题：大日期；一周小圆环在手机上另起一行，电脑上并排 */}
          <header className="flex flex-wrap items-end gap-x-3 lg:gap-x-8 pt-5 md:pt-7 pb-4 lg:pb-6">
            <div className="flex-1 min-w-0 lg:flex-none">
              <div className="text-[13px] font-medium text-ink-3 h-5 flex items-center gap-2">
                {fmtDate(date, 'EEEE')}
                {Math.abs(daysFromToday(date)) <= 1 && <span className="text-accent">{humanDate(date)}</span>}
              </div>
              <h1 className="text-[26px] md:text-[28px] leading-tight font-semibold tracking-tight tabular-nums">{fmtDate(date, 'M月d日')}</h1>
            </div>
            <div className="order-last w-full mt-3 lg:order-none lg:w-[400px] lg:mt-0 lg:ml-auto grid grid-cols-7 gap-1 no-select">
            {week.map(w => {
              const sel = w.d === date, isT = w.d === today, future = w.d > today
              return (
                <button key={w.d} onClick={() => setDate(w.d)} aria-pressed={sel}
                  className={`flex flex-col items-center gap-1.5 py-2 rounded-2xl transition-colors ${sel ? 'bg-surface' : 'hover:bg-surface/60'}`}>
                  <span className={`text-[11px] font-medium ${sel ? 'text-ink' : 'text-ink-3'}`}>{fmtDate(w.d, 'EEEEE')}</span>
                  <Ring size={34} stroke={3.5} value={future ? 0 : w.rate}>
                    <span className={`text-[12px] font-semibold tabular-nums ${isT ? 'text-accent' : sel ? 'text-ink' : 'text-ink-2'}`}>{fmtDate(w.d, 'd')}</span>
                  </Ring>
                </button>
              )
            })}
            </div>
            <div className="flex items-center gap-1.5 pb-1 no-select">
              {date !== home && <button onClick={() => setDate(home)} className="h-8 px-3 rounded-full bg-surface text-accent text-[13px] font-semibold pressable">回到昨天</button>}
              <div className="flex items-center rounded-full bg-surface h-8">
                <button onClick={() => setDate(shiftDate(date, -7))} aria-label="上一周" className="w-8 h-8 flex items-center justify-center text-ink-2 hover:text-ink"><CaretLeftIcon size={15} weight="bold" /></button>
                <button onClick={() => setDate(shiftDate(date, 7))} aria-label="下一周" className="w-8 h-8 flex items-center justify-center text-ink-2 hover:text-ink"><CaretRightIcon size={15} weight="bold" /></button>
              </div>
            </div>
          </header>

          <div className="lg:grid lg:grid-cols-2 lg:gap-x-6">
            {/* 第一行：主卡（底图是《印象·日出》原画，太阳露在右边，左边压一层底色托住字）+ 两个数字 */}
            <div className="lg:col-span-2 grid gap-3 lg:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <section className="relative isolate overflow-hidden rounded-[24px] px-5 py-5 lg:px-7 min-h-[148px] lg:min-h-[212px] flex items-center gap-4" style={{ background: 'var(--hero)' }}>
            <div className="absolute inset-0 -z-10 hero-art" style={{ backgroundImage: 'url(/sunrise.jpg)', backgroundSize: '150% auto', backgroundPosition: '39% 25%' }} />
            <div className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--bg) 86%, transparent) 0%, color-mix(in oklab, var(--bg) 62%, transparent) 40%, transparent 66%)' }} />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-ink-2">{isToday ? '今天' : humanDate(date)}完成</div>
              {total === 0
                ? <div className="text-[22px] font-semibold mt-1.5">没有安排任务</div>
                : <div className="serif text-[56px] lg:text-[68px] leading-none mt-1">{Math.round(rate * 100)}<span className="text-[22px] text-ink-2 ml-1">%</span></div>}
              {total > 0 && (
                <div className="text-[14px] text-ink-2 mt-2">
                  {undone.length === 0 ? `${done.length} 件全部完成` : `完成 ${done.length} 件，还差 ${undone.length} 件`}
                </div>
              )}
            </div>
              </section>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:grid-rows-2 lg:gap-4">
                <StatCard icon={<NotebookIcon size={17} weight="duotone" />} color="var(--purple)" label="连续反思" n={streak} unit="天" />
                <StatCard icon={<ListChecksIcon size={17} weight="duotone" />} color="var(--blue)" label={weekLabel} n={weekDone} unit={weekTotal ? `/ ${weekTotal} 件` : '件'} />
              </div>
            </div>

            {/* 第一步：过一遍这天的任务。没做的放前面，一键挪走 */}
            <div className="lg:[&>*:first-child]:mt-8">
          {undone.length > 0 && (
            <Section title="没做" count={undone.length} color="var(--orange)"
              action={undone.length > 1 ? { text: `全部挪到${moveLabel}`, onClick: () => undone.forEach(t => update(t.id, { date: moveTo })) } : undefined}>
              {undone.map(t => (
                <div key={t.id} className="relative flex items-center group">
                  <div className="flex-1 min-w-0"><TaskRow task={t} onOpen={onOpen} showList={!mobile} /></div>
                  <button onClick={() => update(t.id, { date: moveTo })} title={`挪到${moveLabel}`}
                    className={`h-7 px-2.5 rounded-full flex items-center gap-1 text-[12.5px] font-semibold text-accent bg-accent-soft pressable transition-opacity ${mobile ? 'shrink-0 mr-3' : 'absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
                    <ArrowRightIcon size={12} weight="bold" />{moveLabel}
                  </button>
                </div>
              ))}
            </Section>
          )}
          {done.length > 0 && (
            <Section title="完成" count={done.length} color="var(--green)">
              {done.map(t => <TaskRow key={t.id} task={t} onOpen={onOpen} />)}
            </Section>
          )}
              {total === 0 && <div className="hidden lg:flex card mt-8 h-[132px] items-center justify-center text-[14px] text-ink-3">这天没有安排任务</div>}
            </div>

            {/* 第二步：写几句。三个问题各一张卡 */}
            <div className="lg:[&>*:first-child]:mt-8">
              <h2 className="text-[17px] font-semibold mt-7 mb-2 px-1">写几句</h2>
              <div className="space-y-3">
            {PROMPTS.map(({ key, hint, color, Icon }) => (
              <label key={key} className="card block px-4 pt-3.5 pb-3">
                <div className="flex items-center gap-2 mb-1" style={{ color }}>
                  <Icon size={20} weight="duotone" className="shrink-0" />
                  <span className="text-[15px] font-semibold">{labels[key]}</span>
                </div>
                <textarea value={draft[key]} onChange={e => edit(key, e.target.value)} rows={1}
                  className="w-full resize-none bg-transparent outline-none text-[15px] leading-[1.6] placeholder:text-ink-3 min-h-[26px]"
                  style={{ fieldSizing: 'content' } as React.CSSProperties} placeholder={hint} />
                {key === 'tomorrow' && focus && (focusAdded || next >= today) && (
                  <div className="flex justify-end pt-1">
                    {focusAdded
                      ? <span className="h-8 flex items-center gap-1.5 text-[13px] font-medium text-green"><CheckCircleIcon size={16} weight="fill" />已在{nextLabel}的任务里</span>
                      : <button type="button" onClick={e => { e.preventDefault(); addTask({ title: focus, date: next, important: true }) }}
                          className="h-8 px-3 rounded-full bg-accent text-white text-[13px] font-semibold flex items-center gap-1.5 pressable">
                          <CalendarPlusIcon size={15} weight="bold" />加进{nextLabel}的任务
                        </button>}
                  </div>
                )}
              </label>
            ))}
              </div>
            </div>

            {/* 这个月：彩色点阵，点哪天看哪天 */}
            <div className="lg:[&>*:first-child]:mt-10">
              <MonthDots date={date} tasks={tasks} reflections={reflections} onPick={setDate} />
            </div>

            {/* 以前写的 */}
            {history.length > 0 && (
              <div className="lg:[&>*:first-child]:mt-10">
                <h2 className="text-[17px] font-semibold mt-7 mb-2 px-1">以前写的</h2>
                <section className="card overflow-hidden">
                {history.map((h, i) => (
                  <button key={h.date} onClick={() => setDate(h.date)}
                    className="w-full flex items-center gap-3 text-left pl-4 hover:bg-surface-2/70 transition-colors">
                    <div className="w-10 shrink-0 text-center py-3">
                      <div className="serif text-[22px] leading-none">{fmtDate(h.date, 'd')}</div>
                      <div className="text-[11px] text-ink-3 mt-1">{fmtDate(h.date, 'M月')}</div>
                    </div>
                    <div className={`flex-1 min-w-0 flex items-center gap-2 self-stretch pr-4 ${i < history.length - 1 ? 'border-b border-line' : ''}`}>
                      <div className="flex-1 min-w-0">
                        <div className="text-[14.5px] truncate">{h.good || h.tomorrow || h.blocked}</div>
                        <div className="text-[12px] text-ink-3 mt-0.5">{fmtDate(h.date, 'EEEE')}</div>
                      </div>
                      <CaretRightIcon size={13} weight="bold" className="text-ink-3 shrink-0" />
                    </div>
                  </button>
                ))}
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** 完成率圆环：底圈 + 绿色进度，一圈满了就是全完成 */
function Ring({ size, stroke, value, track = 'var(--surface-2)', color = 'var(--green)', children }: { size: number; stroke: number; value: number; track?: string; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - value)} className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none" />}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

/** 白底小数字卡：左上彩色图标和名字，下面一个彩色大数字 */
function StatCard({ icon, color, label, n, unit }: { icon: ReactNode; color: string; label: string; n: number; unit: string }) {
  return (
    <div className="card px-4 pt-3 pb-3.5 lg:px-5 lg:pt-4 lg:pb-4 flex flex-col justify-between">
      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><span className="flex" style={{ color }}>{icon}</span>{label}</div>
      <div className="flex items-baseline gap-1 mt-2">
        <span className="serif text-[34px] leading-none" style={{ color }}>{n}</span>
        <span className="text-[13px] font-medium text-ink-3">{unit}</span>
      </div>
    </div>
  )
}

/** 卡片上方的分组标题 + 白卡片里的一组任务 */
function Section({ title, count, color, action, children }: { title: string; count: number; color: string; action?: { text: string; onClick: () => void }; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="flex items-center gap-1.5 px-1 mb-2">
        <i className="w-2 h-2 rounded-full mr-1" style={{ background: color }} />
        <span className="text-[17px] font-semibold">{title}</span>
        <span className="text-[15px] text-ink-3 tabular-nums">{count}</span>
        <div className="flex-1" />
        {action && <button onClick={action.onClick} className="text-[13px] font-semibold text-accent hover:opacity-80">{action.text}</button>}
      </div>
      <div className="card overflow-hidden rows">{children}</div>
    </section>
  )
}

/** 这个月的点阵：全做完深绿，做了一半以上浅绿，不到一半橙色，没安排灰色 */
function MonthDots({ date, tasks, reflections, onPick }: { date: string; tasks: Task[]; reflections: Record<string, Reflection>; onPick: (d: string) => void }) {
  const today = todayStr()
  const days = useMemo(() => eachDayOfInterval({ start: startOfMonth(toDate(date)), end: endOfMonth(toDate(date)) }).map(d => format(d, DATE_FMT)), [date])
  const stats = useMemo(() => days.map(d => ({ d, ...dayStats(tasks, d) })), [days, tasks])
  const lead = getISODay(toDate(days[0])) - 1
  const wrote = days.filter(d => written(reflections[d])).length
  const fill = (s: { d: string; total: number; rate: number }) =>
    s.d > today || s.total === 0 ? undefined
      : s.rate === 1 ? 'var(--green)'
      : s.rate >= 0.5 ? 'color-mix(in srgb, var(--green) 55%, var(--surface))'
      : 'var(--orange)'
  return (
    <>
      <div className="flex items-baseline gap-2 mt-7 mb-2 px-1">
        <h2 className="text-[17px] font-semibold">{fmtDate(date, 'M月')}</h2>
        {wrote > 0 && <span className="text-[13px] text-ink-3">写了 {wrote} 天</span>}
      </div>
      <section className="card px-3 pt-3 pb-3.5">
        <div className="grid grid-cols-7 gap-y-2 justify-items-center">
          {['一', '二', '三', '四', '五', '六', '日'].map(w => <span key={w} className="text-[11px] font-medium text-ink-3 h-4">{w}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {stats.map(s => {
            const bg = fill(s), sel = s.d === date
            return (
              <button key={s.d} onClick={() => onPick(s.d)} aria-label={fmtDate(s.d, 'M月d日')}
                className={`w-[30px] h-[30px] rounded-full flex items-center justify-center text-[12px] font-semibold tabular-nums pressable ${bg ? 'text-white' : s.d === today ? 'text-accent' : 'text-ink-3'}`}
                style={{ background: bg ?? (s.d > today ? 'transparent' : 'var(--surface-2)'), boxShadow: sel ? '0 0 0 2px var(--surface), 0 0 0 4px var(--text)' : undefined }}>
                {fmtDate(s.d, 'd')}
              </button>
            )
          })}
        </div>
      </section>
    </>
  )
}
