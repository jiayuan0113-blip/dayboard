import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors,
  useDraggable, useDroppable, pointerWithin, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { useStore, type Task } from '../store'
import { todayStr, weekDays, shiftDate, fmtDate, fmtMin, nowMin, snap, clamp, humanDate, daysFromToday } from '../lib/time'
import { differenceInCalendarDays, parseISO, startOfYear } from 'date-fns'
import { useIsMobile, useMedia } from '../lib/useMedia'
import { useSelectedId } from '../components/Selected'
import { lastPointer, dropTargetAt } from '../lib/dnd'
import { Segmented } from '../components/Segmented'
import { QuickAdd } from '../components/QuickAdd'
import { TaskListChip } from '../components/ListChip'
import { Checkbox } from '../components/Checkbox'
import { prioColor } from '../lib/taskView'
import { useTaskMenu } from '../components/TaskMenu'
import { CaretLeftIcon, CaretRightIcon, TrayIcon, XIcon, PlusIcon } from '@phosphor-icons/react'
import { tone, inkOf, fillOf } from '../lib/palette'
import { InlineAdd, TitleInput, justDragged, markDragEnd } from '../components/ScheduleBits'
import { DayLine } from './DayLine'
import { MonthView, monthDays, monthShift } from './MonthView'
import { useViewDate } from '../lib/viewDate'

type Mode = 'day' | 'week' | 'month'
const MODES: { value: Mode; label: string }[] = [{ value: 'day', label: '日' }, { value: 'week', label: '周' }, { value: 'month', label: '月' }]

// 一小时的高度：桌面照滴答压紧，一屏看完整天；手机留够手指拖拽的空间
const HOUR_PX = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches ? 48 : 36
const GUTTER = 48
const MIN_COL = 140 // 周视图每列保底宽度，不够就横向滚动；140 让 1440 宽的屏幕开着「未安排」也放得下七天
// 周数照滴答：一年里第一个完整的周一开始的那周算第 1 周
const weekNo = (monday: string) => {
  const d = parseISO(monday), jan1 = startOfYear(d)
  const firstMonday = (8 - jan1.getDay()) % 7 + 1          // 1 月里第一个周一是几号
  return Math.floor((differenceInCalendarDays(d, jan1) - (firstMonday - 1)) / 7) + 1
}

type Props = { onOpen: (id: string) => void }

export default function Schedule({ onOpen }: Props) {
  const mobile = useIsMobile()
  const wide = useMedia('(min-width: 1280px)')
  const selectedId = useSelectedId()
  // 没手动选过时：手机看今天一天，电脑看一周排计划；选过就按选的来（每台设备各记各的）
  const [mode, setModeRaw] = useState<Mode>(() => {
    try { const v = localStorage.getItem('dayboard-mode'); if (v === 'day' || v === 'week' || v === 'month') return v } catch { /* 无痕模式 */ }
    return window.matchMedia('(max-width: 767px)').matches ? 'day' : 'week'
  })
  const setMode = (m: Mode) => { setModeRaw(m); try { localStorage.setItem('dayboard-mode', m) } catch { /* 无痕模式 */ } }
  const [anchor, setAnchor] = useState(todayStr())
  // 告诉手机右下角的大加号现在看的是哪天：日视图就是这天；手机月视图由 MonthView 自己报选中的那天；周视图没有
  useEffect(() => {
    const set = useViewDate.getState().set
    if (mode === 'day') set(anchor)
    else if (mode === 'week' || !mobile) set(null)
  }, [mode, anchor, mobile])
  useEffect(() => () => useViewDate.getState().set(null), [])
  // 宽屏默认常驻「未安排」，排计划就是从右往左拖；手动开关过就记住
  const [trayPref, setTrayPref] = useState<boolean | null>(() => {
    try { const v = localStorage.getItem('dayboard-tray'); return v === '1' ? true : v === '0' ? false : null } catch { return null }
  })
  const [mobileTray, setMobileTray] = useState(false)
  const showTray = mobile ? mobileTray : (trayPref ?? wide)
  const setShowTray = (f: (v: boolean) => boolean) => {
    if (mobile) { setMobileTray(f); return }
    const next = f(showTray); setTrayPref(next)
    try { localStorage.setItem('dayboard-tray', next ? '1' : '0') } catch { /* 无痕模式 */ }
  }
  const trayVisible = showTray && (mobile || !selectedId)   // 电脑上点开任务，详情顶替这一栏
  const [addingDate, setAddingDate] = useState<string | null>(null) // 哪一天的全天行正在就地输入
  const [editingId, setEditingId] = useState<string | null>(null)    // 刚画出来的任务块，正在就地起名
  const tasks = useStore(s => s.tasks)
  const lists = useStore(s => s.lists)
  const update = useStore(s => s.updateTask)
  const addTask = useStore(s => s.addTask)
  const [activeId, setActiveId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const startPointer = useRef<{ x: number; y: number } | null>(null)
  const [trayHidden, setTrayHidden] = useState(false)
  const [, tick] = useState(0)

  const days = useMemo(() => mode === 'day' ? [anchor] : mode === 'week' ? weekDays(anchor) : monthDays(anchor), [mode, anchor])
  // 色块颜色就是清单的颜色，还在收集箱的用中性暖灰（2026-12-16 标签并进清单，她说「ai 自动归类到不同清单来换颜色」）
  const colorOf = (t: Task) => tone(lists.find(l => l.id === t.listId)?.color) ?? 'var(--text-3)'

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  useEffect(() => { if (mode === 'week') scrollRef.current?.scrollTo({ top: 7 * HOUR_PX }) }, [mode])
  useEffect(() => { const i = setInterval(() => tick(x => x + 1), 60_000); return () => clearInterval(i) }, [])
  // 周视图放不下七天时，横向滚到今天那一列（前面留半列看到昨天）
  useEffect(() => {
    const box = scrollRef.current; if (!box || mode !== 'week') return
    const col = box.querySelector<HTMLElement>(`[data-col="${todayStr()}"]`)
    box.scrollTo({ left: col ? Math.max(0, col.offsetLeft - GUTTER - col.offsetWidth / 2) : 0 })
  }, [mode, anchor])

  const tray = tasks.filter(t => !t.done && t.date === null).sort((a, b) => a.order - b.order)
  const activeTask = activeId ? tasks.find(t => t.id === activeId) : null

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id).split(':')[1])
    const ae = e.activatorEvent as MouseEvent | TouchEvent   // 按下那一刻的位置，抓取偏移才准
    const t = 'touches' in ae ? ae.touches[0] : ae
    startPointer.current = t ? { x: t.clientX, y: t.clientY } : lastPointer()
    navigator.vibrate?.(10)
    if (mobile && String(e.active.id).startsWith('tray:')) setTrayHidden(true)   // 抽屉占了七成屏幕，拿起任务就让开，露出时间线
  }
  // 自动滚动只滚时间线；手指还在顶部全天行时不滚，否则一拿起来时间线就往 0 点跑
  const canAutoScroll = (el: Element) => {
    if (el !== scrollRef.current) return false
    const p = lastPointer(), head = headRef.current?.getBoundingClientRect()
    return !(p && head && p.y <= head.bottom)
  }
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null); setTrayHidden(false); markDragEnd()
    const { active, over } = e
    const p = lastPointer()
    const target = dropTargetAt(p)?.dataset.drop ?? (over ? String(over.id) : null)
    if (!target) return
    const [kind, taskId] = String(active.id).split(':')
    const [overKind, overDate, overMin] = target.split(':')
    if (overKind === 'tray') { update(taskId, { date: null, startMin: null }); return }
    if (overKind === 'allday') { update(taskId, { date: overDate, startMin: null }); return }
    if (overKind === 'day') { update(taskId, { date: overDate }); return }                    // 月视图换一天，时间不动
    if (overKind === 'slot') { update(taskId, { date: overDate, startMin: Number(overMin) }); return } // 日视图的空当
    if (overKind === 'col') {
      const col = document.querySelector<HTMLElement>(`[data-col="${overDate}"]`)
      if (!col) return
      const rect = col.getBoundingClientRect()
      // 时间块保持手指抓住的位置不变；全天条和抽屉里的任务以手指位置为开始时间
      const init = active.rect.current.initial
      const grab = kind === 'block' && init && startPointer.current ? startPointer.current.y - init.top : 10
      const y = (p?.y ?? rect.top) - grab - rect.top
      const startMin = clamp(snap(y / HOUR_PX * 60), 0, 24 * 60 - 15)
      update(taskId, { date: overDate, startMin })
    }
  }

  const title = mode === 'day' ? fmtDate(anchor, 'M月d日') : mode === 'week' ? fmtDate(days[0], 'M月') : fmtDate(anchor, 'M月')
  const near = Math.abs(daysFromToday(anchor)) <= 1
  const subtitle = mode === 'day'
    ? <>{fmtDate(anchor, 'EEEE')}{near && <span className="text-accent ml-2">{humanDate(anchor)}</span>}</>
    : mode === 'week'
      ? <>{fmtDate(days[0], 'yyyy年')}<span className="ml-2">第{weekNo(days[0])}周</span>{days.includes(todayStr()) && <span className="text-accent ml-2">本周</span>}</>
      : <>{fmtDate(anchor, 'yyyy年')}{anchor.slice(0, 7) === todayStr().slice(0, 7) && <span className="text-accent ml-2">本月</span>}</>
  const go = (n: number) => setAnchor(mode === 'month' ? monthShift(anchor, n) : shiftDate(anchor, n * step))
  const navGroup = (
    <div className="flex items-center rounded-full bg-surface no-select h-8">
      <button onClick={() => go(-1)} aria-label="往前" className="w-8 h-8 flex items-center justify-center text-ink-2 hover:text-ink"><CaretLeftIcon size={15} weight="bold" /></button>
      <button onClick={() => setAnchor(todayStr())} className="px-1 h-8 text-[13px] font-semibold whitespace-nowrap">今天</button>
      <button onClick={() => go(1)} aria-label="往后" className="w-8 h-8 flex items-center justify-center text-ink-2 hover:text-ink"><CaretRightIcon size={15} weight="bold" /></button>
    </div>
  )
  const openDay = (d: string) => { setAnchor(d); setMode('day') }
  const trayButton = (
    <button onClick={() => setShowTray(v => !v)} aria-label="未安排"
      className={`h-8 px-3 rounded-full text-[13px] font-semibold flex items-center gap-1.5 pressable ${showTray ? 'bg-accent text-white' : 'bg-surface text-ink-2'}`}>
      <TrayIcon size={16} weight={showTray ? 'fill' : 'regular'} />{!mobile && '未安排'}{tray.length > 0 && <span className="tabular-nums">{tray.length}</span>}
    </button>
  )
  const step = mode === 'day' ? 1 : 7
  const minWidth = mode === 'week' ? GUTTER + 8 + MIN_COL * 7 : undefined

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} autoScroll={{ canScroll: canAutoScroll, threshold: { x: 0.1, y: 0.15 }, layoutShiftCompensation: false }}
      onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => { setActiveId(null); setTrayHidden(false) }}>
      <div className="flex flex-col h-full">
        {mobile ? (
          <header className="px-4 pt-2 pb-3 safe-top">
            <div className="flex items-center gap-2 h-10">{navGroup}<div className="flex-1" /><Segmented value={mode} options={MODES} onChange={setMode} />{trayButton}</div>
            <div className="text-[13px] font-medium text-ink-3 h-5 mt-1">{subtitle}</div>
            <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{title}</h1>
          </header>
        ) : (
          <header className="flex items-end gap-3 px-6 pt-7 pb-4">
            <div className="mr-auto min-w-0">
              <div className="text-[13px] font-medium text-ink-3 h-5">{subtitle}</div>
              <h1 className="text-[28px] leading-tight font-semibold tracking-tight whitespace-nowrap">{title}</h1>
            </div>
            <div className="flex items-center gap-2 pb-1">
              <Segmented value={mode} options={MODES} onChange={setMode} />
              {navGroup}
              <button onClick={() => { const t = todayStr(); if (!days.includes(t)) setAnchor(t); setAddingDate(t) }} title="添加到今天"
                className="w-8 h-8 rounded-full bg-accent text-white flex items-center justify-center pressable"><PlusIcon size={17} weight="bold" /></button>
              {trayButton}
            </div>
          </header>
        )}

        <div className="flex flex-1 min-h-0 relative gap-4 px-2 md:px-6 pb-2 md:pb-6">
          {mode === 'week' ? (
            <>
            {/* 一个容器同时管横竖滚动：表头和全天行贴顶，左侧时间刻度贴左，横滑时始终看得到时间 */}
            <div ref={scrollRef} className="flex-1 min-w-0 overflow-auto relative isolate bg-surface rounded-2xl">
              <div className="flex flex-col" style={{ minWidth }}>
                <div ref={headRef} className="sticky top-0 z-40 bg-surface">
                  <div className="flex pr-2 h-8 items-end pb-0.5">
                    <div className="sticky left-0 z-10 shrink-0 bg-surface h-full" style={{ width: GUTTER }} />
                    {days.map(d => (
                      <div key={d} className={`flex-1 text-center text-[12px] font-medium ${d === todayStr() ? 'text-accent' : 'text-ink-3'}`}>{fmtDate(d, 'EEE')}</div>
                    ))}
                  </div>
                  <div className="flex border-b border-grid pr-2">
                    <div className="sticky left-0 z-10 shrink-0 bg-surface" style={{ width: GUTTER }} />
                    {days.map(d => (
                      <AllDayCell key={d} date={d} onOpen={onOpen}
                        tasks={tasks.filter(t => t.date === d && t.startMin === null).sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order)}
                        onAdd={title => addTask({ title, date: d })} colorOf={colorOf} isToday={d === todayStr()}
                        adding={addingDate === d} onStart={() => setAddingDate(d)} onStop={() => setAddingDate(x => x === d ? null : x)} />
                    ))}
                  </div>
                </div>
                <div className="flex pr-2 no-select" style={{ height: 24 * HOUR_PX }}>
                  <div className="sticky left-0 z-30 shrink-0 bg-surface no-select" style={{ width: GUTTER }}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <div key={h} className="absolute right-1.5 text-[10.5px] text-ink-3 tabular-nums -translate-y-1/2" style={{ top: h * HOUR_PX }}>{h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}</div>
                    ))}
                  </div>
                  {days.map(d => (
                    <DayColumn key={d} date={d} onOpen={onOpen} colorOf={colorOf}
                      tasks={tasks.filter(t => t.date === d && t.startMin !== null)}
                      onCreate={(min, dur) => { const t = addTask({ title: '', date: d, startMin: min, durationMin: dur }); setEditingId(t.id) }}
                      onResize={(id, dur) => update(id, { durationMin: dur })}
                      editingId={editingId} onEditDone={() => setEditingId(null)} />
                  ))}
                </div>
              </div>
            </div>
            </>
          ) : mode === 'day' ? (
            <div key="day" ref={scrollRef} className="flex-1 min-w-0 overflow-y-auto overscroll-contain">
              <DayLine date={anchor} tasks={tasks} colorOf={colorOf} mobile={mobile} onOpen={onOpen} onPick={setAnchor}
                onCreate={(min, dur) => { const t = addTask({ title: '', date: anchor, startMin: min, durationMin: dur }); setEditingId(t.id) }}
                editingId={editingId} onEditDone={() => setEditingId(null)}
                adding={addingDate === anchor} onStartAdd={() => setAddingDate(anchor)} onStopAdd={() => setAddingDate(x => x === anchor ? null : x)}
                onAddLoose={title => addTask({ title, date: anchor })} />
            </div>
          ) : mobile ? (
            <div key="month" ref={scrollRef} className="flex-1 min-w-0 overflow-y-auto overscroll-contain">
              <MonthView anchor={anchor} tasks={tasks} colorOf={colorOf} mobile onOpen={onOpen} onDay={openDay}
                addingDate={addingDate} onStartAdd={setAddingDate} onStopAdd={d => setAddingDate(x => x === d ? null : x)} onAdd={(d, title) => addTask({ title, date: d })} />
            </div>
          ) : (
            <MonthView anchor={anchor} tasks={tasks} colorOf={colorOf} mobile={false} onOpen={onOpen} onDay={openDay}
              addingDate={addingDate} onStartAdd={setAddingDate} onStopAdd={d => setAddingDate(x => x === d ? null : x)} onAdd={(d, title) => addTask({ title, date: d })} />
          )}

          {trayVisible && (
            <Tray tasks={tray} onOpen={onOpen} onAdd={title => addTask({ title })} mobile={mobile} hidden={trayHidden} onClose={() => setShowTray(() => false)} />
          )}
        </div>
      </div>
      <DragOverlay dropAnimation={null} style={{ pointerEvents: 'none' }}>
        {activeTask && (
          <div className="rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-white" style={{ background: colorOf(activeTask), boxShadow: 'var(--shadow)' }}>{activeTask.title || '新任务'}</div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

/* ---------- 全天行 ---------- */
function AllDayCell({ date, tasks, onOpen, onAdd, colorOf, isToday, adding, onStart, onStop }: { date: string; tasks: Task[]; onOpen: (id: string) => void; onAdd: (t: string) => void; colorOf: (t: Task) => string; isToday: boolean; adding: boolean; onStart: () => void; onStop: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `allday:${date}` })
  return (
    <div ref={setNodeRef} data-drop={`allday:${date}`}
      onClick={e => { if (e.target === e.currentTarget) onStart() }}  // 点空白处直接开始输入
      className={`group/cell flex-1 min-w-0 min-h-[44px] px-1 pt-1 pb-1.5 flex flex-col gap-[3px] transition-colors cursor-text ${isOver ? 'bg-accent-soft' : ''} border-l border-grid`}>
      <div className="h-6 flex items-center px-1 pointer-events-none">
        <span className={`min-w-[26px] h-[26px] px-1 rounded-full flex items-center justify-center text-[15px] font-semibold tabular-nums ${isToday ? 'bg-accent text-white' : 'text-ink'}`}>{fmtDate(date, 'd')}</span>
      </div>
      {tasks.map(t => <AllDayChip key={t.id} task={t} color={colorOf(t)} onOpen={onOpen} />)}
      {adding
        ? <InlineAdd onAdd={onAdd} onClose={onStop} placeholder="添加" />
        : (
          <button onClick={onStart} className="text-left text-[12px] text-ink-3 hover:text-ink-2 px-1.5 h-[22px] rounded flex items-center gap-1 opacity-0 group-hover/cell:opacity-100 transition-opacity">
            <PlusIcon size={12} weight="bold" />添加
          </button>
        )}
    </div>
  )
}
function AllDayChip({ task, color, onOpen }: { task: Task; color: string; onOpen: (id: string) => void }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `allday:${task.id}` })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (!justDragged()) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className="flex items-center gap-1.5 rounded-md px-1.5 h-[24px] text-[12px] cursor-grab active:cursor-grabbing drag-touch"
      style={{ background: fillOf(color, task.done ? 8 : 20), opacity: isDragging ? 0.3 : 1 }}>
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? inkOf(color)} size={12} />
      <span className={`truncate ${task.done ? 'text-ink-3' : 'font-semibold'}`} style={task.done || !task.title ? undefined : { color: inkOf(color) }}>{task.title || '新任务'}</span>
    </div>
  )
}

/* ---------- 时间线 ---------- */
function layout(tasks: Task[]) {
  const sorted = [...tasks].sort((a, b) => (a.startMin! - b.startMin!) || (b.durationMin - a.durationMin))
  const out: { t: Task; lane: number; lanes: number }[] = []
  let cluster: { t: Task; lane: number }[] = []; let clusterEnd = -1; const laneEnds: number[] = []
  const flush = () => { const n = laneEnds.length; cluster.forEach(c => out.push({ ...c, lanes: n })); cluster = []; laneEnds.length = 0 }
  for (const t of sorted) {
    const s = t.startMin!, e = s + t.durationMin
    if (s >= clusterEnd && cluster.length) flush()
    let lane = laneEnds.findIndex(end => end <= s)
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(e) } else laneEnds[lane] = e
    cluster.push({ t, lane }); clusterEnd = Math.max(clusterEnd, e)
  }
  if (cluster.length) flush()
  return out
}

function DayColumn({ date, tasks, onOpen, onCreate, onResize, colorOf, editingId, onEditDone }: { date: string; tasks: Task[]; onOpen: (id: string) => void; onCreate: (min: number, dur: number) => void; onResize: (id: string, dur: number) => void; colorOf: (t: Task) => string; editingId: string | null; onEditDone: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${date}` })
  const isToday = date === todayStr()
  const laid = useMemo(() => layout(tasks), [tasks])
  const colRef = useRef<HTMLDivElement | null>(null)
  // 拖拽画块：a 是按下的位置，b 是当前位置（分钟）
  const [draft, setDraft] = useState<{ a: number; b: number } | null>(null)
  const draftRef = useRef<{ a: number; b: number } | null>(null)
  // 触屏：长按 LONG_PRESS 毫秒后进入画块；期间手指滑动超过阈值就当成滚动
  const LONG_PRESS = 400
  const pressTimer = useRef<number | null>(null)
  const pressStart = useRef<{ x: number; y: number } | null>(null)
  const touchDrawing = useRef(false)

  const minAt = (clientY: number) => { const r = colRef.current!.getBoundingClientRect(); return clamp(snap((clientY - r.top) / HOUR_PX * 60), 0, 24 * 60) }
  const begin = (m: number, b = m) => { draftRef.current = { a: m, b }; setDraft(draftRef.current) }
  const clearPress = () => { if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null } pressStart.current = null }

  // 画块进行中要拦住浏览器的触屏滚动。只在长按触发后才挂非 passive 的 touchmove：
  // 常驻挂着会让每一次滑动都先等 JS，滚起来一顿一顿的
  const blockScroll = useRef<((e: TouchEvent) => void) | null>(null)
  const lockScroll = () => {
    if (blockScroll.current) return
    blockScroll.current = (e: TouchEvent) => e.preventDefault()
    window.addEventListener('touchmove', blockScroll.current, { passive: false })
  }
  const unlockScroll = () => {
    if (!blockScroll.current) return
    window.removeEventListener('touchmove', blockScroll.current)
    blockScroll.current = null
  }
  useEffect(() => unlockScroll, []) // eslint-disable-line

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-block]')) return                  // 按在任务块上是拖块，不是画块
    if (e.pointerType === 'touch') {
      const el = e.currentTarget, pid = e.pointerId, m = Math.min(minAt(e.clientY), 24 * 60 - 30)
      pressStart.current = { x: e.clientX, y: e.clientY }
      pressTimer.current = window.setTimeout(() => {
        pressTimer.current = null; touchDrawing.current = true; lockScroll()
        navigator.vibrate?.(15)
        try { el.setPointerCapture(pid) } catch { /* 已松手 */ }
        begin(m, m + 30)                                                           // 先给个 30 分钟的块，拖动再拉长
      }, LONG_PRESS)
      return
    }
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    begin(Math.min(minAt(e.clientY), 24 * 60 - 15))
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pressStart.current && pressTimer.current) {
      const dx = e.clientX - pressStart.current.x, dy = e.clientY - pressStart.current.y
      if (Math.hypot(dx, dy) > 10) clearPress()                                     // 长按前就滑开了：这是滚动
      return
    }
    if (!draftRef.current) return
    const b = minAt(e.clientY)
    if (b !== draftRef.current.b) { draftRef.current = { ...draftRef.current, b }; setDraft(draftRef.current) }
  }
  const onPointerUp = () => {
    clearPress(); touchDrawing.current = false; unlockScroll()
    const d = draftRef.current; draftRef.current = null; setDraft(null)
    if (!d) return
    const s = Math.min(d.a, d.b), e = Math.max(d.a, d.b)
    if (e - s >= 15) onCreate(s, e - s)                                             // 鼠标没拖出距离就当作误点
  }
  const ds = draft ? Math.min(draft.a, draft.b) : 0, de = draft ? Math.max(draft.a, draft.b) : 0
  return (
    <div ref={el => { setNodeRef(el); colRef.current = el }} data-col={date} data-drop={`col:${date}`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onContextMenu={e => { if (touchDrawing.current || pressTimer.current) e.preventDefault() }}
      onDoubleClick={e => { if ((e.target as HTMLElement).closest('[data-block]')) return; onCreate(clamp(minAt(e.clientY), 0, 23 * 60), 60) }}
      className={`relative flex-1 min-w-0 border-l border-grid transition-colors ${isOver ? 'bg-accent-soft/40' : ''} ${draft ? 'cursor-row-resize' : 'cursor-cell'}`}
      style={{ WebkitTouchCallout: 'none' } as React.CSSProperties}>
      {Array.from({ length: 24 }, (_, h) => (
        <div key={h} className="absolute left-0 right-0 border-t border-grid" style={{ top: h * HOUR_PX }} />
      ))}
      {laid.map(({ t, lane, lanes }) => <Block key={t.id} task={t} lane={lane} lanes={lanes} color={colorOf(t)} onOpen={onOpen} onResize={onResize} editing={editingId === t.id} onEditDone={onEditDone} />)}
      {draft && de > ds && (
        <div className="absolute left-[2px] right-[2px] rounded-md border-[1.5px] border-dashed border-accent bg-accent-soft pointer-events-none z-20 px-1.5 pt-0.5"
          style={{ top: ds / 60 * HOUR_PX, height: (de - ds) / 60 * HOUR_PX }}>
          <div className="text-[11px] font-semibold text-accent tabular-nums">{fmtMin(ds)} – {fmtMin(de)}</div>
        </div>
      )}
      {isToday && <NowLine />}
    </div>
  )
}
function NowLine() {
  const top = nowMin() / 60 * HOUR_PX
  return (
    <div className="absolute left-0 right-0 pointer-events-none z-20" style={{ top }}>
      <div className="absolute -left-1 -top-[4px] w-2 h-2 rounded-full bg-red" />
      <div className="border-t-[1.5px] border-red" />
    </div>
  )
}
function Block({ task, lane, lanes, color, onOpen, onResize, editing, onEditDone }: { task: Task; lane: number; lanes: number; color: string; onOpen: (id: string) => void; onResize: (id: string, d: number) => void; editing: boolean; onEditDone: () => void }) {
  const toggle = useStore(s => s.toggleDone)
  const update = useStore(s => s.updateTask)
  const del = useStore(s => s.deleteTask)
  const { openMenu } = useTaskMenu()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `block:${task.id}` })
  const top = task.startMin! / 60 * HOUR_PX
  const h = Math.max(task.durationMin / 60 * HOUR_PX - 1, 18)
  const width = `calc(${100 / lanes}% - 4px)`
  const left = `calc(${(100 / lanes) * lane}% + 2px)`
  const end = task.startMin! + task.durationMin
  const showTime = h >= 34           // 高度够才显示时间段
  const twoLines = h >= 64           // 高度够标题折两行

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault()
    const y0 = e.clientY, d0 = task.durationMin
    const move = (ev: PointerEvent) => onResize(task.id, clamp(snap(d0 + (ev.clientY - y0) / HOUR_PX * 60), 15, 24 * 60 - task.startMin!))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); markDragEnd() }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  return (
    <div ref={setNodeRef} {...listeners} {...attributes} data-block
      onClick={() => { if (!justDragged() && !editing) onOpen(task.id) }}
      onDoubleClick={e => e.stopPropagation()}
      onContextMenu={e => openMenu(e, task.id)}
      className={`absolute rounded-lg overflow-hidden drag-touch group ${editing ? '' : 'cursor-grab active:cursor-grabbing'}`}
      style={{
        top, height: h, width, left,
        background: fillOf(color, task.done ? 8 : 20),
        opacity: isDragging ? 0.3 : 1, zIndex: isDragging ? 30 : 10,
      }}>
      <div className={`px-1.5 flex items-start gap-1 ${h < 26 ? 'pt-[2px]' : 'pt-1'}`}>
        <div className="pt-[2px]"><Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task) ?? inkOf(color)} size={12} /></div>
        <div className="min-w-0">
          {editing ? (
            <TitleInput className="text-[12px] font-semibold leading-4"
              onSave={t => { if (t) { update(task.id, { title: t }); onEditDone() } else { del(task.id); onEditDone() } }} />
          ) : (
            <div className={`text-[12px] font-semibold leading-4 ${twoLines ? 'line-clamp-2' : 'truncate'} ${task.done ? 'text-ink-3 font-medium' : ''} ${task.title ? '' : 'text-ink-3'}`} style={task.done || !task.title ? undefined : { color: inkOf(color) }}>{task.title || '新任务'}</div>
          )}
          {showTime && <div className="text-[11px] leading-4 tabular-nums" style={{ color: task.done ? 'var(--text-3)' : `color-mix(in oklab, ${color} 45%, var(--text-2))` }}>{fmtMin(task.startMin!)} – {fmtMin(Math.min(end, 24 * 60))}</div>}
        </div>
      </div>
      <div onPointerDown={startResize} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
        className="absolute bottom-0 left-0 right-0 h-2.5 cursor-ns-resize touch-none opacity-0 group-hover:opacity-100 flex justify-center items-end pb-[3px]">
        <div className="w-6 h-[3px] rounded-full" style={{ background: inkOf(color), opacity: .5 }} />
      </div>
    </div>
  )
}

/* ---------- 未安排抽屉 ---------- */
function Tray({ tasks, onOpen, onAdd, mobile, hidden, onClose }: { tasks: Task[]; onOpen: (id: string) => void; onAdd: (t: string) => void; mobile: boolean; hidden: boolean; onClose: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'tray', disabled: hidden })
  const inner = (
    <div ref={setNodeRef} data-drop="tray" className={`flex flex-col h-full transition-colors ${isOver ? 'bg-accent-soft/40' : ''}`}>
      <div className="flex items-center justify-between pl-4 pr-2 pt-4 pb-2.5">
        <div className="flex items-baseline gap-2"><span className="text-[17px] font-semibold">未安排</span><span className="text-[14px] text-ink-3 tabular-nums">{tasks.length || ''}</span></div>
        {mobile && <button onClick={onClose} aria-label="关闭" className="w-8 h-8 rounded-full flex items-center justify-center bg-surface-2 text-ink-2"><XIcon size={15} weight="bold" /></button>}
      </div>
      <div className="px-3 pb-2"><QuickAdd placeholder="记一件事" onAdd={onAdd} onCard /></div>
      <div className="flex-1 overflow-y-auto pb-4">
        {tasks.length === 0 && <div className="text-[13px] text-ink-3 text-center py-8">都排进日程了</div>}
        {tasks.map(t => <TrayItem key={t.id} task={t} onOpen={onOpen} />)}
      </div>
    </div>
  )
  if (mobile) {
    return (
      <div className={`absolute inset-0 z-40 flex items-end ${hidden ? 'invisible pointer-events-none' : ''}`} onClick={onClose}>
        <div className="absolute inset-0 bg-black/30 fade-in" />
        <div onClick={e => e.stopPropagation()} className="relative w-full h-[70%] bg-surface rounded-t-3xl fade-in overflow-hidden" style={{ boxShadow: 'var(--shadow)' }}>{inner}</div>
      </div>
    )
  }
  return <aside className="w-[268px] shrink-0 bg-surface rounded-2xl overflow-hidden fade-in">{inner}</aside>
}
function TrayItem({ task, onOpen }: { task: Task; onOpen: (id: string) => void }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `tray:${task.id}` })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (!justDragged()) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className="flex items-center gap-3 h-[44px] pl-4 cursor-grab active:cursor-grabbing drag-touch hover:bg-surface-2/70 transition-colors"
      style={{ opacity: isDragging ? 0.3 : 1 }}>
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={prioColor(task)} size={18} />
      <div className="flex-1 min-w-0 h-full flex items-center gap-2 pr-3.5">
        <span className="text-[14px] truncate flex-1">{task.title}</span>
        <TaskListChip listId={task.listId} />
      </div>
    </div>
  )
}
