import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { addMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, format } from 'date-fns'
import { CaretRightIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useStore, type Task } from '../store'
import { Checkbox } from '../components/Checkbox'
import { TaskListChip } from '../components/ListChip'
import { useTaskMenu } from '../components/TaskMenu'
import { useSelectedId } from '../components/Selected'
import { InlineAdd, justDragged } from '../components/ScheduleBits'
import { useViewDate } from '../lib/viewDate'
import { prioColor } from '../lib/taskView'
import { fillOf, inkOf } from '../lib/palette'
import { todayStr, toDate, fmtDate, fmtMin, clamp, humanDate, daysFromToday, DATE_FMT } from '../lib/time'

/*
 * 月视图：照滴答清单的月视图（2026-12-17 她说「能不能模仿滴答清单的布局，来一个月视图？我其实用月视图用的挺多的」）。
 * 电脑：七列网格铺满，格子左上是日期，下面一条条彩色任务条（排了时间的在右边写开始时间），放不下就「还有 N 项」；
 *       点空白处就地添加，点日期进日视图，任务条能拖到别的格子。
 * 手机：网格里只放极小的色条字，点一天在下面列出这天的事。
 */

export const monthShift = (anchor: string, n: number) => format(addMonths(toDate(anchor), n), DATE_FMT)
export const monthDays = (anchor: string) => {
  const d = toDate(anchor)
  return eachDayOfInterval({ start: startOfWeek(startOfMonth(d), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(d), { weekStartsOn: 1 }) }).map(x => format(x, DATE_FMT))
}
/** 格子里的顺序照滴答：没定时间的在前，排了时间的按开始时间，做完的沉底 */
const sortDay = (a: Task, b: Task) => Number(a.done) - Number(b.done) || (a.startMin ?? -1) - (b.startMin ?? -1) || a.order - b.order
const shortTime = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const WEEK = ['一', '二', '三', '四', '五', '六', '日']

type Props = {
  anchor: string; tasks: Task[]; colorOf: (t: Task) => string; mobile: boolean
  onOpen: (id: string) => void; onDay: (d: string) => void
  addingDate: string | null; onStartAdd: (d: string) => void; onStopAdd: (d: string) => void; onAdd: (d: string, title: string) => void
}

export function MonthView(p: Props) {
  const days = useMemo(() => monthDays(p.anchor), [p.anchor])
  const byDay = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of p.tasks) if (t.date && t.date >= days[0] && t.date <= days[days.length - 1]) (m.get(t.date) ?? m.set(t.date, []).get(t.date)!).push(t)
    m.forEach(v => v.sort(sortDay))
    return m
  }, [p.tasks, days])
  return p.mobile ? <MonthMobile {...p} days={days} byDay={byDay} /> : <MonthDesktop {...p} days={days} byDay={byDay} />
}

/* ---------- 电脑 ---------- */
function MonthDesktop({ anchor, days, byDay, colorOf, onOpen, onDay, addingDate, onStartAdd, onStopAdd, onAdd }: Props & { days: string[]; byDay: Map<string, Task[]> }) {
  const month = anchor.slice(0, 7)
  const weeks = days.length / 7
  const gridRef = useRef<HTMLDivElement>(null)
  const [rowH, setRowH] = useState(0)
  const [open, setOpen] = useState<string | null>(null)   // 「还有 N 项」展开的那天
  useLayoutEffect(() => {
    const el = gridRef.current; if (!el) return
    const ro = new ResizeObserver(() => setRowH(el.clientHeight / weeks))
    ro.observe(el); return () => ro.disconnect()
  }, [weeks])
  useEffect(() => setOpen(null), [anchor])
  // 一格能放多高的任务条：减掉日期那行 28px 和底边 4px；每条 22px + 2px 间距
  const room = Math.max(0, rowH - 32)
  return (
    <div className="flex-1 min-w-0 flex flex-col bg-surface rounded-2xl overflow-hidden">
      <div className="grid grid-cols-7 shrink-0 h-8 items-center">
        {WEEK.map(w => <div key={w} className="text-center text-[12px] font-medium text-ink-3">周{w}</div>)}
      </div>
      <div ref={gridRef} className="relative flex-1 min-h-0 grid grid-cols-7" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {days.map((d, i) => (
          <MonthCell key={d} date={d} inMonth={d.startsWith(month)} tasks={byDay.get(d) ?? []} room={room} colorOf={colorOf} onOpen={onOpen} onDay={onDay}
            leftLine={i % 7 !== 0} topLine adding={addingDate === d} onStart={() => onStartAdd(d)} onStop={() => onStopAdd(d)} onAdd={t => onAdd(d, t)}
            onMore={() => setOpen(d)} />
        ))}
        {open && (
          <DayPopover date={open} tasks={byDay.get(open) ?? []} colorOf={colorOf} onOpen={onOpen} onDay={onDay} gridRef={gridRef}
            onAdd={t => onAdd(open, t)} onClose={() => setOpen(null)} />
        )}
      </div>
    </div>
  )
}

function DayLabel({ date, inMonth }: { date: string; inMonth: boolean }) {
  const isToday = date === todayStr()
  const text = fmtDate(date, 'd') === '1' ? fmtDate(date, 'M月d日') : fmtDate(date, 'd')
  return (
    <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full flex items-center justify-center text-[13px] tabular-nums transition-colors
      ${isToday ? 'bg-accent text-white font-semibold' : inMonth ? 'text-ink font-semibold group-hover/day:bg-surface-2' : 'text-ink-3 font-medium group-hover/day:bg-surface-2'}`}>{text}</span>
  )
}

function MonthCell({ date, inMonth, tasks, room, colorOf, onOpen, onDay, leftLine, topLine, adding, onStart, onStop, onAdd, onMore }: {
  date: string; inMonth: boolean; tasks: Task[]; room: number; colorOf: (t: Task) => string; onOpen: (id: string) => void; onDay: (d: string) => void
  leftLine: boolean; topLine: boolean; adding: boolean; onStart: () => void; onStop: () => void; onAdd: (t: string) => void; onMore: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` })
  const space = room - (adding ? 26 : 0)                       // 正在输入时给输入框留一行
  const overflow = tasks.length > Math.floor((space + 2) / 24)
  const shown = overflow ? tasks.slice(0, Math.max(0, Math.floor((space - 20) / 24))) : tasks   // 放不下时底下留 20px 给「还有 N 项」
  return (
    <div ref={setNodeRef} data-drop={`day:${date}`} data-cell={date}
      onClick={e => { if (e.target === e.currentTarget) onStart() }}   // 点空白处直接开始输入
      className={`relative min-h-0 min-w-0 flex flex-col gap-[2px] px-1 pb-1 overflow-hidden cursor-text transition-colors border-grid ${leftLine ? 'border-l' : ''} ${topLine ? 'border-t' : ''} ${isOver ? 'bg-accent-soft' : ''}`}>
      <div className="h-[28px] shrink-0 flex items-center pointer-events-none">
        <button onClick={() => onDay(date)} title="看这一天" className="group/day pointer-events-auto rounded-full"><DayLabel date={date} inMonth={inMonth} /></button>
      </div>
      {shown.map(t => <MonthChip key={t.id} id={`mchip:${t.id}`} task={t} color={colorOf(t)} onOpen={onOpen} dim={!inMonth} />)}
      {overflow && (
        <button onClick={onMore} className="shrink-0 h-[20px] px-1.5 text-left text-[11.5px] font-medium text-ink-2 hover:text-ink rounded hover:bg-surface-2 transition-colors">还有 {tasks.length - shown.length} 项</button>
      )}
      {adding && <InlineAdd onAdd={onAdd} onClose={onStop} placeholder="添加" className="shrink-0" />}
    </div>
  )
}

/** 一条任务：浅色底 + 圆勾 + 标题，排了时间的右边写开始时间（滴答月视图的样子） */
function MonthChip({ id, task, color, onOpen, dim }: { id: string; task: Task; color: string; onOpen: (id: string) => void; dim?: boolean }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const active = useSelectedId() === task.id
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (!justDragged()) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className="shrink-0 flex items-center gap-1.5 rounded-md px-1.5 h-[22px] text-[12px] cursor-grab active:cursor-grabbing drag-touch"
      style={{ background: fillOf(color, task.done ? 8 : 20), opacity: isDragging ? 0.3 : dim ? 0.55 : 1, boxShadow: active ? `inset 0 0 0 1.5px ${color}` : undefined }}>
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? inkOf(color)} size={12} />
      <span className={`flex-1 min-w-0 truncate ${task.done ? 'text-ink-3' : 'font-semibold'}`} style={task.done || !task.title ? undefined : { color: inkOf(color) }}>{task.title || '新任务'}</span>
      {task.startMin !== null && <span className="shrink-0 text-[11px] tabular-nums" style={{ color: task.done ? 'var(--text-3)' : `color-mix(in oklab, ${color} 45%, var(--text-2))` }}>{shortTime(task.startMin)}</span>}
    </div>
  )
}

/** 「还有 N 项」点开：盖在那一格上面的一张小卡，列出这天全部 */
function DayPopover({ date, tasks, colorOf, onOpen, onDay, onAdd, onClose, gridRef }: { date: string; tasks: Task[]; colorOf: (t: Task) => string; onOpen: (id: string) => void; onDay: (d: string) => void; onAdd: (t: string) => void; onClose: () => void; gridRef: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const grid = gridRef.current, cell = grid?.querySelector<HTMLElement>(`[data-cell="${date}"]`)
    if (!grid || !cell) return
    const width = Math.max(cell.offsetWidth + 16, 248)
    setPos({ width, left: clamp(cell.offsetLeft - 8, 6, grid.clientWidth - width - 6), top: clamp(cell.offsetTop - 6, 6, Math.max(6, grid.clientHeight - 360)) })
  }, [date, gridRef])
  useEffect(() => {
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('pointerdown', down); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key) }
  }, [onClose])
  if (!pos) return null
  return (
    <div ref={ref} className="absolute z-30 bg-surface rounded-xl p-1.5 flex flex-col gap-[2px] max-h-[360px] overflow-y-auto fade-in"
      style={{ ...pos, boxShadow: 'var(--shadow)', border: '1px solid var(--border)' }}>
      <div className="h-8 flex items-center gap-1 pl-1.5 pr-0.5 shrink-0">
        <button onClick={() => onDay(date)} className="text-[13px] font-semibold hover:text-accent flex items-center gap-1">{fmtDate(date, 'M月d日 EEE')}<CaretRightIcon size={11} weight="bold" className="text-ink-3" /></button>
        <div className="flex-1" />
        <button onClick={onClose} aria-label="收起" className="w-7 h-7 rounded-full flex items-center justify-center text-ink-3 hover:bg-surface-2"><XIcon size={13} weight="bold" /></button>
      </div>
      {tasks.map(t => <MonthChip key={t.id} id={`pop:${t.id}`} task={t} color={colorOf(t)} onOpen={onOpen} />)}
      {adding
        ? <InlineAdd onAdd={onAdd} onClose={() => setAdding(false)} placeholder="添加" className="shrink-0" />
        : <button onClick={() => setAdding(true)} className="shrink-0 h-[24px] px-1.5 text-left text-[12px] text-ink-3 hover:text-ink-2 flex items-center gap-1"><PlusIcon size={12} weight="bold" />添加</button>}
    </div>
  )
}

/* ---------- 手机 ---------- */
function MonthMobile({ anchor, days, byDay, colorOf, onOpen, onDay, addingDate, onStartAdd, onStopAdd, onAdd }: Props & { days: string[]; byDay: Map<string, Task[]> }) {
  const month = anchor.slice(0, 7)
  const today = todayStr()
  const [picked, setPicked] = useState(today.startsWith(month) ? today : `${month}-01`)
  useEffect(() => { setPicked(p => p.startsWith(month) ? p : today.startsWith(month) ? today : `${month}-01`) }, [month]) // eslint-disable-line
  useEffect(() => { useViewDate.getState().set(picked); return () => useViewDate.getState().set(null) }, [picked])   // 右下角大加号加到选中的这天
  const list = byDay.get(picked) ?? []
  const near = Math.abs(daysFromToday(picked)) <= 1
  return (
    <div className="pb-24">
      <div className="bg-surface rounded-2xl px-1 pt-1.5 pb-2">
        <div className="grid grid-cols-7 h-6 items-center">
          {WEEK.map(w => <div key={w} className="text-center text-[11px] font-medium text-ink-3">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {days.map(d => <MobileCell key={d} date={d} inMonth={d.startsWith(month)} picked={d === picked} tasks={byDay.get(d) ?? []} colorOf={colorOf} onPick={() => setPicked(d)} />)}
        </div>
      </div>

      <div className="flex items-end gap-2 mt-5 mb-2 px-1">
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-medium text-ink-3 h-5">{fmtDate(picked, 'EEEE')}{near && <span className="text-accent ml-2">{humanDate(picked)}</span>}</div>
          <h2 className="text-[20px] font-semibold leading-tight">{fmtDate(picked, 'M月d日')}</h2>
        </div>
        <button onClick={() => onDay(picked)} className="h-8 px-3 rounded-full bg-surface text-[13px] font-semibold text-accent flex items-center gap-1 pressable">时间线<CaretRightIcon size={12} weight="bold" /></button>
      </div>
      <section className="card overflow-hidden">
        {list.length === 0 && addingDate !== picked && <div className="px-4 pt-4 pb-1 text-[14px] text-ink-3">这天没有安排</div>}
        {list.map(t => <MobileRow key={t.id} task={t} color={colorOf(t)} onOpen={onOpen} />)}
        <div className="px-2.5 pb-2.5 pt-1">
          {addingDate === picked
            ? <InlineAdd onAdd={t => onAdd(picked, t)} onClose={() => onStopAdd(picked)} placeholder="添加到这天" className="h-9 !text-[14px] !px-3 !rounded-xl" />
            : <button onClick={() => onStartAdd(picked)} className="h-9 w-full px-3 rounded-xl text-[14px] text-ink-3 flex items-center gap-2"><PlusIcon size={14} weight="bold" />添加</button>}
        </div>
      </section>
    </div>
  )
}

/** 手机格子：日期居中，下面最多三条极小的色条字，多的写 +N（滴答手机版的样子）。
 *  格子 78px 高，日期 + 三条 + 「+N」放不下，所以超过三条时只放两条，给「+N」腾地方，不压到下一行的日期 */
function MobileCell({ date, inMonth, picked, tasks, colorOf, onPick }: { date: string; inMonth: boolean; picked: boolean; tasks: Task[]; colorOf: (t: Task) => string; onPick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` })
  const isToday = date === todayStr()
  const shown = tasks.slice(0, tasks.length > 3 ? 2 : 3)
  return (
    <button ref={setNodeRef} data-drop={`day:${date}`} onClick={onPick}
      className={`h-[78px] min-w-0 flex flex-col items-stretch gap-[2px] px-[2px] rounded-lg transition-colors ${isOver ? 'bg-accent-soft' : ''}`}
      style={{ opacity: inMonth ? 1 : 0.45 }}>
      <span className={`mx-auto w-[26px] h-[26px] shrink-0 rounded-full flex items-center justify-center text-[14px] font-semibold tabular-nums
        ${isToday ? 'bg-accent text-white' : picked ? 'bg-surface-3 text-ink' : 'text-ink'}`}>{fmtDate(date, 'd')}</span>
      {shown.map(t => {
        const c = colorOf(t)
        return (
          <span key={t.id} className="h-[14px] shrink-0 rounded-[3px] px-[2px] text-[10px] leading-[14px] whitespace-nowrap overflow-hidden text-left font-medium"
            style={{ background: fillOf(c, t.done ? 8 : 22), color: t.done ? 'var(--text-3)' : inkOf(c) }}>{t.title || '新任务'}</span>
        )
      })}
      {tasks.length > shown.length && <span className="text-[9.5px] leading-[11px] text-ink-3 text-center tabular-nums">+{tasks.length - shown.length}</span>}
    </button>
  )
}

function MobileRow({ task, color, onOpen }: { task: Task; color: string; onOpen: (id: string) => void }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `mrow:${task.id}` })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (!justDragged()) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className="flex items-center gap-3 h-11 pl-4 pr-3.5 drag-touch active:bg-surface-2/70"
      style={{ opacity: isDragging ? 0.3 : 1 }}>
      <i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color, opacity: task.done ? 0.35 : 1 }} />
      <span className={`flex-1 min-w-0 truncate text-[14.5px] ${task.done ? 'text-ink-3' : ''}`}>{task.title || <span className="text-ink-3">新任务</span>}</span>
      {task.startMin !== null && <span className="shrink-0 text-[12.5px] text-ink-3 tabular-nums">{fmtMin(task.startMin)}</span>}
      <TaskListChip listId={task.listId} />
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? color} size={20} />
    </div>
  )
}
