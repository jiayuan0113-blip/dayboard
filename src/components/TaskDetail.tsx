import { CheckIcon, XIcon, TrashIcon, CalendarBlankIcon, FlagIcon, TrayIcon, CaretDownIcon, ClipboardTextIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { Checkbox } from './Checkbox'
import { prioColor, dueOf } from '../lib/taskView'
import { fmtMin, todayStr, shiftDate, humanDate } from '../lib/time'
import { useIsMobile } from '../lib/useMedia'
import { useTaskMenu } from './TaskMenu'
import { useListTyping } from './ListChip'
import { chipStyle } from '../lib/tags'
import { tone } from '../lib/palette'

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]
/** 优先级旗子：和四象限一一对应 */
const PRIOS: { label: string; important: boolean; urgent: boolean; color?: string }[] = [
  { label: '重要且紧急', important: true, urgent: true, color: 'var(--red)' },
  { label: '重要不紧急', important: true, urgent: false, color: 'var(--orange)' },
  { label: '不重要但紧急', important: false, urgent: true, color: 'var(--blue)' },
  { label: '无优先级', important: false, urgent: false },
]

export function TaskDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const task = useStore(s => s.tasks.find(t => t.id === id))
  const lists = useStore(s => s.lists)
  const update = useStore(s => s.updateTask)
  const { removeTask } = useTaskMenu()
  const toggle = useStore(s => s.toggleDone)
  const mobile = useIsMobile()
  const [title, setTitle] = useState(task?.title ?? '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [panel, setPanel] = useState<'date' | 'prio' | null>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  // 标题里打 #名字 → 直接把这条任务放进那个清单
  const ensureList = useStore(s => s.ensureList)
  const titleTag = useListTyping({ text: title, setText: setTitle, ref: titleRef, onPick: n => update(id, { listId: ensureList(n) }), current: lists.find(l => l.id === task?.listId)?.name })

  useEffect(() => { setTitle(task?.title ?? ''); setNotes(task?.notes ?? ''); setPanel(mobile ? 'date' : null) }, [id]) // eslint-disable-line
  // 关闭时：标题还是空的（双击新建后没填）就直接丢掉
  const close = () => {
    const t = useStore.getState().tasks.find(t => t.id === id)
    if (t && !t.title.trim()) useStore.getState().deleteTask(id)
    onClose()
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      if ((e.key === 'Backspace' || e.key === 'Delete') && !inField) { e.preventDefault(); removeTask(id, onClose) }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [id, onClose]) // eslint-disable-line

  if (!task) return null
  const commitTitle = () => {
    const t = title.trim()
    if (t && t !== task.title) { update(id, { title: t }); setTitle(useStore.getState().tasks.find(x => x.id === id)?.title ?? t) }
  }
  const commitNotes = () => { if (notes !== task.notes) update(id, { notes }) }
  const timeStr = task.startMin !== null ? fmtMin(task.startMin) : ''

  const due = dueOf(task)
  const dateText = task.date
    ? `${humanDate(task.date)}${task.startMin !== null ? ` ${fmtMin(task.startMin)}–${fmtMin(Math.min(task.startMin + task.durationMin, 1440))}` : ''}`
    : ''
  const prio = PRIOS.find(p => p.important === task.important && p.urgent === task.urgent)!
  const list = lists.find(l => l.id === task.listId)

  const body = (
    <div className="flex flex-col h-full">
      {/* 顶栏：勾选 | 日期 …… 优先级 删除 关闭 */}
      <div className="flex items-center gap-1 pl-4 pr-2 h-12 border-b border-line shrink-0">
        <Checkbox checked={task.done} onChange={() => toggle(id)} size={16} ring={task.done ? undefined : prioColor(task)} />
        <span className="w-px h-4 bg-line mx-2" />
        <button onClick={() => setPanel(p => p === 'date' ? null : 'date')}
          className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[13px] hover:bg-surface-2 ${panel === 'date' ? 'bg-surface-2' : ''} ${!due ? 'text-ink-3' : due.tone === 'red' ? 'text-red' : due.tone === 'accent' ? 'text-accent' : 'text-ink-2'}`}>
          <CalendarBlankIcon size={16} />{dateText || '日期'}
        </button>
        <div className="flex-1" />
        <div className="relative">
          <button onClick={() => setPanel(p => p === 'prio' ? null : 'prio')} title={`优先级：${prio.label}`}
            className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-surface-2" style={{ color: prio.color ?? 'var(--text-3)' }}>
            <FlagIcon size={17} weight={prio.color ? 'fill' : 'regular'} />
          </button>
          {panel === 'prio' && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setPanel(null)} />
              <div className="absolute right-0 top-9 z-50 w-[180px] rounded-xl bg-surface border border-line p-1" style={{ boxShadow: 'var(--shadow)' }}>
                {PRIOS.map(p => (
                  <button key={p.label} onClick={() => { update(id, { important: p.important, urgent: p.urgent }); setPanel(null) }}
                    className={`w-full flex items-center gap-2 h-8 px-2.5 rounded-lg text-[13px] hover:bg-surface-2 ${p === prio ? 'font-medium' : ''}`}>
                    <FlagIcon size={15} weight={p.color ? 'fill' : 'regular'} className="shrink-0" style={{ color: p.color ?? 'var(--text-3)' }} /><span style={{ color: p.color ?? 'var(--text-2)' }}>{p.label}</span>
                    {p === prio && <CheckIcon size={14} weight="bold" className="ml-auto text-accent" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <button onClick={() => removeTask(id, onClose)} title="删除（Delete），6 秒内可撤销" className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-surface-2 text-ink-3 hover:text-red"><TrashIcon size={17} /></button>
        <button onClick={close} title="关闭（Esc）" className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-surface-2 text-ink-3 hover:text-ink"><XIcon size={17} /></button>
      </div>

      {/* 日期面板：点顶栏日期展开 */}
      {panel === 'date' && (
        <div className="px-4 py-3 border-b border-line space-y-2.5 shrink-0 fade-in">
          <div className="flex flex-wrap gap-1.5">
            <Chip active={task.date === todayStr()} onClick={() => update(id, { date: todayStr() })}>今天</Chip>
            <Chip active={task.date === shiftDate(todayStr(), 1)} onClick={() => update(id, { date: shiftDate(todayStr(), 1) })}>明天</Chip>
            <Chip active={task.date === null} onClick={() => update(id, { date: null, startMin: null })}>不安排</Chip>
            <input type="date" value={task.date ?? ''} onChange={e => update(id, { date: e.target.value || null, startMin: e.target.value ? task.startMin : null })}
              className="h-7 px-2 rounded-md bg-surface-2 text-[13px] outline-none" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip active={task.startMin === null} onClick={() => update(id, { startMin: null })}>全天</Chip>
            <input type="time" step={900} value={timeStr}
              onChange={e => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) update(id, { startMin: h * 60 + m, date: task.date ?? todayStr() }) }}
              className="h-7 px-2 rounded-md bg-surface-2 text-[13px] outline-none" />
            {task.startMin !== null && (
              <select value={task.durationMin} onChange={e => update(id, { durationMin: Number(e.target.value) })} className="h-7 px-2 rounded-md bg-surface-2 text-[13px] outline-none">
                {DURATIONS.map(d => <option key={d} value={d}>{d < 60 ? `${d} 分钟` : `${d / 60} 小时`}</option>)}
                {!DURATIONS.includes(task.durationMin) && <option value={task.durationMin}>{task.durationMin} 分钟</option>}
              </select>
            )}
          </div>
        </div>
      )}

      {/* 标题 + 描述 */}
      <div className="flex-1 overflow-y-auto px-5 pt-4 pb-6 flex flex-col" onClick={e => { if (e.target === e.currentTarget) notesRef.current?.focus() }}>
        <div className="relative">
        <textarea
          ref={titleRef}
          value={title}
          onChange={titleTag.onChange}
          onSelect={titleTag.track}
          onBlur={commitTitle}
          onKeyDown={e => { if (titleTag.onKey(e)) return; if (e.key === 'Enter') { e.preventDefault(); notesRef.current?.focus() } }}
          rows={1}
          autoFocus={!task.title}
          placeholder="准备做什么？"
          className={`w-full resize-none bg-transparent outline-none text-[18px] font-semibold leading-7 placeholder:text-ink-3 ${task.done ? 'text-ink-3' : ''}`}
          style={{ fieldSizing: 'content' } as React.CSSProperties}
        />
        {titleTag.menu()}
        </div>
        {/* 所属清单：和任务行里一样的彩色胶囊，点开换清单 */}
        <div className="mt-2">
          <label className="relative inline-flex items-center gap-1 h-6 pl-2 pr-1.5 rounded-full text-[12px] font-medium cursor-pointer"
            style={list ? chipStyle(tone(list.color)) : { background: 'var(--surface-2)', color: 'var(--text-2)' }}>
            {!list && <TrayIcon size={13} />}
            <span className="truncate max-w-[180px]">{list?.name ?? '收集箱'}</span>
            <CaretDownIcon size={10} weight="bold" className="opacity-60" />
            <select value={task.listId ?? ''} onChange={e => update(id, { listId: e.target.value || null })} aria-label="所属清单" className="absolute inset-0 opacity-0 cursor-pointer">
              <option value="">收集箱</option>
              {lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </div>
        <textarea
          ref={notesRef}
          value={notes}
          onChange={e => setNotes(e.target.value)}
          onBlur={commitNotes}
          placeholder="描述"
          className="w-full mt-2 flex-1 min-h-[160px] resize-none bg-transparent outline-none text-[14px] leading-6 text-ink-2 placeholder:text-ink-3"
        />
      </div>

      <div className="safe-bottom shrink-0" />
    </div>
  )

  if (mobile) {
    return (
      <div className="fixed inset-0 z-50 flex items-end" onClick={close}>
        <div className="absolute inset-0 bg-black/30 fade-in" />
        <div onClick={e => e.stopPropagation()} className="relative w-full h-[88vh] bg-surface rounded-t-3xl overflow-hidden fade-in flex flex-col" style={{ boxShadow: 'var(--shadow)' }}>
          <div className="w-10 h-1 rounded-full bg-surface-3 mx-auto mt-2 shrink-0" />
          <div className="flex-1 min-h-0">{body}</div>
        </div>
      </div>
    )
  }
  return (
    <aside className="w-[360px] shrink-0 border-l border-line bg-surface h-full fade-in">{body}</aside>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className="h-7 px-2.5 rounded-md text-[13px] transition-all pressable"
      style={active
        ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
        : { background: 'var(--surface-2)', color: 'var(--text-2)' }}
    >{children}</button>
  )
}

/** 第三栏没选任务时的空状态 */
export function DetailEmpty() {
  return (
    <aside className="w-[360px] shrink-0 border-l border-line bg-surface h-full flex flex-col items-center justify-center gap-3 text-ink-3 no-select">
      <ClipboardTextIcon size={56} weight="duotone" className="opacity-70" />
      <span className="text-[13px]">点击任务查看详情</span>
    </aside>
  )
}
