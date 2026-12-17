import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CaretDownIcon, PlusIcon } from '@phosphor-icons/react'
import { useStore, type Task } from '../store'
import { Checkbox } from '../components/Checkbox'
import { TaskListChip } from '../components/ListChip'
import { useTaskMenu } from '../components/TaskMenu'
import { useSelectedId } from '../components/Selected'
import { InlineAdd, TitleInput, justDragged, fmtDur } from '../components/ScheduleBits'
import { prioColor } from '../lib/taskView'
import { iconFor } from '../lib/taskIcon'
import { fillOf, inkOf } from '../lib/palette'
import { todayStr, weekDays, fmtDate, fmtMin, nowMin, clamp } from '../lib/time'
import { useMedia } from '../lib/useMedia'

/*
 * 日视图：照 Structured 的时间线（2026-12-17 她说「不是纯时间线，而是左边是一条竖线，右边是小圆点，把不同的任务框出来」）。
 * 左边一条竖线串起彩色胶囊，胶囊越长事情越久；右边是时间和标题，最右一个空心圈用来勾掉。
 * 两件事之间空出来的时间写成「空闲 x 小时」：电脑上悬停出 +，手机上直接点这一行，就在那段里加一件（右下角大 + 不带时间，所以这条捷径留着，只是不画 +，2026-12-17 她嫌每段都有 + 太多）。
 * 不定时间的事单独一张卡，手机上能收起。
 * 按小时铺格子、拖着画块这些留给周视图。
 */

const RAIL = 'w-12 shrink-0'
const ceil15 = (m: number) => Math.ceil(m / 15) * 15

type Props = {
  date: string; tasks: Task[]; colorOf: (t: Task) => string; mobile: boolean
  onOpen: (id: string) => void; onPick: (d: string) => void
  onCreate: (min: number, dur: number) => void; editingId: string | null; onEditDone: () => void
  adding: boolean; onStartAdd: () => void; onStopAdd: () => void; onAddLoose: (title: string) => void
}

type Row =
  | { kind: 'task'; t: Task; live: boolean }
  | { kind: 'gap'; from: number; to: number; now: number | null }
  | { kind: 'now'; now: number; next: number | null }
  | { kind: 'end'; from: number; now: number | null }

export function DayLine(p: Props) {
  const { date, tasks, colorOf } = p
  const wide = useMedia('(min-width: 1024px)')
  const isToday = date === todayStr()
  const now = isToday ? nowMin() : null
  const dayTasks = useMemo(() => tasks.filter(t => t.date === date), [tasks, date])
  const timed = useMemo(() => dayTasks.filter(t => t.startMin !== null).sort((a, b) => a.startMin! - b.startMin! || b.durationMin - a.durationMin), [dayTasks])
  const loose = useMemo(() => dayTasks.filter(t => t.startMin === null).sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order), [dayTasks])

  // 一行一行排出来：任务、任务之间的空闲、现在这一刻、最后一件之后
  const rows = useMemo(() => {
    const out: Row[] = []
    if (!timed.length) return out
    if (now !== null && now < timed[0].startMin!) out.push({ kind: 'now', now, next: timed[0].startMin })
    let end = -1
    for (const t of timed) {
      const s = t.startMin!
      if (end >= 0 && s - end >= 15) out.push({ kind: 'gap', from: end, to: s, now: now !== null && now >= end && now < s ? now : null })
      out.push({ kind: 'task', t, live: now !== null && now >= s && now < s + t.durationMin })
      end = Math.max(end, s + t.durationMin)
    }
    out.push({ kind: 'end', from: Math.min(end, 24 * 60), now: now !== null && now >= end ? now : null })
    return out
  }, [timed, now])

  // 打开今天时，「现在」在屏幕外才往下滚，滚到它停在屏幕中间偏上；看得见就不动，免得顶上的日期条和不定时间被滚走
  useEffect(() => {
    if (!isToday) return
    const el = document.querySelector<HTMLElement>('[data-now]'), box = el?.closest<HTMLElement>('.overflow-y-auto')
    if (!el || !box) return
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect()
    if (r.bottom > b.bottom - 40) box.scrollBy({ top: r.top - (b.top + box.clientHeight * 0.45) })
  }, [date]) // eslint-disable-line

  const looseCard = (
    <LooseCard date={date} tasks={loose} colorOf={colorOf} onOpen={p.onOpen} collapsible={!wide}
      adding={p.adding} onStart={p.onStartAdd} onStop={p.onStopAdd} onAdd={p.onAddLoose} />
  )
  // 空着的一天：默认排在下一个整点（今天）或早上 9 点
  const firstSlot = now !== null ? Math.min(23 * 60, (Math.floor(now / 60) + 1) * 60) : 9 * 60

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5 lg:items-start pb-24 md:pb-6">
      <div className="min-w-0">
        <WeekStrip date={date} tasks={tasks} colorOf={colorOf} onPick={p.onPick} />
        {!wide && <div className="mt-3">{looseCard}</div>}
        <section className="card mt-3 py-2.5 pl-1.5 md:pl-2.5">
          {rows.length === 0 ? (
            <Slot date={date} min={firstSlot} className="flex items-center gap-3 pr-4 min-h-[72px] rounded-2xl">
              <div className={`${RAIL} self-stretch relative`}><div className="absolute left-1/2 top-3 bottom-3 -translate-x-1/2 border-l-2 border-dashed border-line" /></div>
              <div className="flex-1 text-[14px] text-ink-3">这天还没有排时间的事</div>
              <button onClick={() => p.onCreate(firstSlot, 60)} className="h-8 px-3 rounded-full flex items-center gap-1 text-[13px] font-semibold text-accent bg-accent-soft pressable tabular-nums shrink-0"><PlusIcon size={12} weight="bold" />{fmtMin(firstSlot)} 加一件</button>
            </Slot>
          ) : rows.map((r, i) => {
            const first = i === 0, last = i === rows.length - 1
            if (r.kind === 'task') return (
              <TaskLine key={r.t.id} task={r.t} color={colorOf(r.t)} first={first} last={last} live={r.live}
                onOpen={p.onOpen} editing={p.editingId === r.t.id} onEditDone={p.onEditDone} />
            )
            if (r.kind === 'now') return (
              <div key="now" data-now className="flex items-center gap-3 pr-4 h-10">
                <div className={`${RAIL} self-stretch relative flex items-center justify-center`}>
                  <div className="absolute left-1/2 top-1/2 bottom-0 -translate-x-1/2 border-l-2 border-dashed border-line" />
                  <i className="relative w-2.5 h-2.5 rounded-full bg-red ring-[3px] ring-surface" />
                </div>
                <span className="text-[12.5px] tabular-nums"><span className="text-red font-semibold">现在 {fmtMin(r.now)}</span>{r.next !== null && <span className="text-ink-3">，下一件 {fmtMin(r.next)} 开始</span>}</span>
              </div>
            )
            if (r.kind === 'gap') {
              const start = r.now !== null ? clamp(ceil15(r.now), r.from, r.to - 15) : r.from
              return (
                <Slot key={`gap${r.from}`} date={date} min={start} className="group flex items-center gap-3 pr-4 h-11 rounded-2xl" now={r.now !== null}
                  onTap={p.mobile ? () => p.onCreate(start, Math.min(60, r.to - start)) : undefined}>
                  <div className={`${RAIL} self-stretch relative flex items-center justify-center`}>
                    <div className="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 border-l-2 border-dashed border-line" />
                    {r.now !== null && <i className="relative w-2.5 h-2.5 rounded-full bg-red ring-[3px] ring-surface" />}
                  </div>
                  <span className="flex-1 text-[12.5px] text-ink-3 tabular-nums">
                    {r.now !== null ? <><span className="text-red font-semibold">现在 {fmtMin(r.now)}</span>，空闲到 {fmtMin(r.to)}</> : `空闲 ${fmtDur(r.to - r.from)}`}
                  </span>
                  {!p.mobile && <AddAt label={fmtMin(start)} onClick={() => p.onCreate(start, Math.min(60, r.to - start))} />}
                </Slot>
              )
            }
            const start = r.now !== null ? Math.min(ceil15(r.now), 23 * 60 + 45) : Math.min(r.from, 23 * 60 + 45)
            return (
              <Slot key="end" date={date} min={start} className="group flex items-center gap-3 pr-4 h-11 rounded-2xl" now={r.now !== null}
                onTap={p.mobile && start < 24 * 60 - 15 ? () => p.onCreate(start, Math.min(60, 24 * 60 - start)) : undefined}>
                <div className={`${RAIL} self-stretch relative flex items-center justify-center`}>
                  <div className="absolute left-1/2 top-0 h-1/2 -translate-x-1/2 border-l-2 border-dashed border-line" />
                  {r.now !== null ? <i className="relative w-2.5 h-2.5 rounded-full bg-red ring-[3px] ring-surface" /> : <i className="relative w-2 h-2 rounded-full bg-line" />}
                </div>
                <span className="flex-1 text-[12.5px] text-ink-3 tabular-nums">
                  {r.now !== null ? <><span className="text-red font-semibold">现在 {fmtMin(r.now)}</span>，之后没有安排</> : `${fmtMin(r.from)} 之后没有安排`}
                </span>
                {!p.mobile && start < 24 * 60 - 15 && <AddAt label={fmtMin(start)} onClick={() => p.onCreate(start, Math.min(60, 24 * 60 - start))} />}
              </Slot>
            )
          })}
        </section>
      </div>
      {wide && <div className="sticky top-0">{looseCard}</div>}
    </div>
  )
}

/** 一周日期条：每天下面一串彩色小点，一个点一件事（照 Structured 的头部） */
function WeekStrip({ date, tasks, colorOf, onPick }: { date: string; tasks: Task[]; colorOf: (t: Task) => string; onPick: (d: string) => void }) {
  const today = todayStr()
  const days = weekDays(date)
  return (
    <div className="grid grid-cols-7 gap-1 no-select max-w-[560px]">
      {days.map(d => {
        const sel = d === date, isT = d === today
        const items = tasks.filter(t => t.date === d).sort((a, b) => Number(a.done) - Number(b.done) || (a.startMin ?? -1) - (b.startMin ?? -1))
        return (
          <button key={d} onClick={() => onPick(d)} aria-pressed={sel}
            className={`flex flex-col items-center gap-1 pt-1.5 pb-2 rounded-2xl transition-colors ${sel ? 'bg-surface' : 'hover:bg-surface/60'}`}>
            <span className={`text-[11px] font-medium ${isT ? 'text-accent' : 'text-ink-3'}`}>{fmtDate(d, 'EEEEE')}</span>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-[15px] font-semibold tabular-nums ${sel ? 'bg-accent text-white' : isT ? 'text-accent' : 'text-ink'}`}>{fmtDate(d, 'd')}</span>
            <span className="h-2 flex items-center">
              {items.slice(0, 5).map((t, i) => (
                <i key={t.id} className="w-2 h-2 rounded-full ring-[1.5px] ring-bg" style={{ background: colorOf(t), opacity: t.done ? 0.35 : 1, marginLeft: i ? -2 : 0 }} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** 一件排了时间的事：竖线上一颗胶囊，右边时间和标题，最右空心圈 */
function TaskLine({ task, color, first, last, live, onOpen, editing, onEditDone }: { task: Task; color: string; first: boolean; last: boolean; live: boolean; onOpen: (id: string) => void; editing: boolean; onEditDone: () => void }) {
  const toggle = useStore(s => s.toggleDone)
  const update = useStore(s => s.updateTask)
  const del = useStore(s => s.deleteTask)
  const { openMenu } = useTaskMenu()
  const active = useSelectedId() === task.id
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `line:${task.id}`, disabled: editing })
  const s = task.startMin!, e = Math.min(s + task.durationMin, 24 * 60)
  const capH = clamp(Math.round(44 + (task.durationMin - 15) * 0.6), 44, 140)   // 15 分钟一个圆，越久越长
  const lineColor = `color-mix(in oklab, ${color} 40%, var(--surface))`
  const listName = useStore(st => st.lists.find(l => l.id === task.listId)?.name)
  const Glyph = iconFor(task.id, task.title, listName)
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} {...(live ? { 'data-now': true } : {})}
      onClick={() => { if (!justDragged() && !editing) onOpen(task.id) }}
      onContextMenu={ev => openMenu(ev, task.id)}
      className={`group flex items-stretch gap-3 pr-3 md:pr-4 rounded-2xl transition-colors drag-touch ${editing ? '' : 'cursor-grab active:cursor-grabbing'} ${active ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
      style={{ opacity: isDragging ? 0.3 : 1 }}>
      <div className={`${RAIL} relative flex items-center justify-center py-1`}>
        <div className="absolute left-1/2 -translate-x-1/2 w-[3px]" style={{ top: first ? '50%' : 0, bottom: last ? '50%' : 0, background: lineColor }} />
        <div className="relative w-11 rounded-full flex items-center justify-center"
          style={{ height: capH, background: task.done ? fillOf(color, 24) : color, boxShadow: live ? `0 0 0 3px var(--surface), 0 0 0 5px ${color}` : undefined }}>
          <Glyph size={21} weight="fill" style={{ color: task.done ? inkOf(color) : 'white', opacity: task.done ? 0.7 : 1 }} />
        </div>
      </div>
      <div className="flex-1 min-w-0 flex flex-col justify-center py-2">
        <div className="text-[12.5px] tabular-nums text-ink-3 flex items-center gap-1.5 flex-wrap">
          <span>{fmtMin(s)} – {fmtMin(e)}（{fmtDur(task.durationMin)}）</span>
          {live && <span className="text-red font-semibold">进行中</span>}
          <TaskListChip listId={task.listId} />
        </div>
        {editing
          ? <TitleInput className="text-[15px] font-semibold leading-snug mt-0.5"
              onSave={t => { if (t) update(task.id, { title: t }); else del(task.id); onEditDone() }} />
          : <div className={`text-[15px] font-semibold leading-snug mt-0.5 line-clamp-2 ${task.done ? 'text-ink-3 font-medium' : ''} ${task.title ? '' : 'text-ink-3'}`}>{task.title || '新任务'}</div>}
      </div>
      <div className="flex items-center pl-1"><Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? color} size={22} /></div>
    </div>
  )
}

/** 能放任务的一段空当：拖进来就排在这个时间 */
function Slot({ date, min, className, now, onTap, children }: { date: string; min: number; className: string; now?: boolean; onTap?: () => void; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${date}:${min}` })
  return (
    <div ref={setNodeRef} data-drop={`slot:${date}:${min}`} {...(now ? { 'data-now': true } : {})} onClick={onTap}
      className={`${className} transition-colors ${isOver ? 'bg-accent-soft' : onTap ? 'active:bg-surface-2' : ''}`}>{children}</div>
  )
}

/** 在这段空当加一件：电脑上悬停才出来，写着从几点开始 */
function AddAt({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="h-7 px-2.5 rounded-full flex items-center gap-1 text-[12.5px] font-semibold text-accent bg-accent-soft pressable tabular-nums transition-opacity opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0">
      <PlusIcon size={12} weight="bold" />{label}
    </button>
  )
}

/** 不定时间的事：一张卡，拖进来就去掉时间 */
function LooseCard({ date, tasks, colorOf, onOpen, adding, onStart, onStop, onAdd, collapsible }: { date: string; tasks: Task[]; colorOf: (t: Task) => string; onOpen: (id: string) => void; adding: boolean; onStart: () => void; onStop: () => void; onAdd: (t: string) => void; collapsible: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `allday:${date}` })
  // 手机上能收起（2026-12-17 她要的），记住上次是收着还是开着
  const [openPref, setOpenPref] = useState(() => { try { return localStorage.getItem('dayboard-loose') !== 'closed' } catch { return true } })
  const toggle = () => setOpenPref(o => { try { localStorage.setItem('dayboard-loose', o ? 'closed' : 'open') } catch { /* 无痕模式 */ } return !o })
  const open = !collapsible || openPref || adding
  const left = tasks.filter(t => !t.done)
  const head = (
    <>
      <span className="text-[15px] font-semibold">不定时间</span>
      <span className="text-[13px] text-ink-3 tabular-nums">{tasks.length || ''}</span>
      {!open && left.length > 0 && (
        <span className="flex items-center ml-1">
          {left.slice(0, 6).map((t, i) => <i key={t.id} className="w-2 h-2 rounded-full ring-[1.5px] ring-surface" style={{ background: colorOf(t), marginLeft: i ? -2 : 0 }} />)}
        </span>
      )}
    </>
  )
  return (
    <section ref={setNodeRef} data-drop={`allday:${date}`} className={`card overflow-hidden transition-shadow ${isOver ? 'ring-2 ring-accent/50' : ''}`}>
      {collapsible ? (
        <button onClick={toggle} aria-expanded={open} className={`w-full flex items-center gap-2 px-4 text-left ${open ? 'pt-3.5 pb-1' : 'py-3'}`}>
          {head}
          <span className="flex-1" />
          <CaretDownIcon size={14} weight="bold" className={`text-ink-3 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        </button>
      ) : <div className="flex items-baseline gap-2 px-4 pt-3.5 pb-1">{head}</div>}
      {open && <>
      {tasks.map(t => <LooseRow key={t.id} task={t} color={colorOf(t)} onOpen={onOpen} />)}
      <div className="px-2.5 pb-2.5 pt-1">
        {adding
          ? <InlineAdd onAdd={onAdd} onClose={onStop} placeholder="打算做、但不定时间的事" className="h-9 !text-[14px] !px-3 !rounded-xl" />
          : <button onClick={onStart} className="h-9 w-full px-3 rounded-xl text-[14px] text-ink-3 hover:bg-surface-2 hover:text-ink-2 flex items-center gap-2 transition-colors"><PlusIcon size={14} weight="bold" />添加</button>}
      </div>
      </>}
    </section>
  )
}
function LooseRow({ task, color, onOpen }: { task: Task; color: string; onOpen: (id: string) => void }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const active = useSelectedId() === task.id
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `loose:${task.id}` })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (!justDragged()) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className={`flex items-center gap-3 h-11 pl-4 pr-3.5 cursor-grab active:cursor-grabbing drag-touch transition-colors ${active ? 'bg-surface-2' : 'hover:bg-surface-2/70'}`}
      style={{ opacity: isDragging ? 0.3 : 1 }}>
      <i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color, opacity: task.done ? 0.35 : 1 }} />
      <span className={`flex-1 min-w-0 truncate text-[14.5px] ${task.done ? 'text-ink-3' : ''}`}>{task.title || <span className="text-ink-3">新任务</span>}</span>
      <TaskListChip listId={task.listId} />
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? color} size={20} />
    </div>
  )
}
