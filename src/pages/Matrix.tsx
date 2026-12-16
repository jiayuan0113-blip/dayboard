import { useState } from 'react'
import type { CSSProperties } from 'react'
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin, MeasuringStrategy, type DragEndEvent } from '@dnd-kit/core'
import { useStore, type Task } from '../store'
import { Checkbox } from '../components/Checkbox'
import { QuickAdd } from '../components/QuickAdd'
import { groupByDate } from '../lib/taskView'
import { GroupHeader } from '../components/GroupHeader'
import { TaskMeta } from '../components/TaskRow'
import { PlusIcon } from '@phosphor-icons/react'
import { useSelectedId } from '../components/Selected'
import { useIsMobile } from '../lib/useMedia'
import { lastPointer, dropTargetAt } from '../lib/dnd'
import { useTaskMenu } from '../components/TaskMenu'

let lastDragEnd = 0
const QUADS = [
  { id: 'q1', title: '重要且紧急', color: 'var(--red)', important: true, urgent: true },
  { id: 'q2', title: '重要不紧急', color: 'var(--orange)', important: true, urgent: false },
  { id: 'q3', title: '不重要但紧急', color: 'var(--blue)', important: false, urgent: true },
  { id: 'q4', title: '不重要不紧急', color: 'var(--green)', important: false, urgent: false },
]

export default function Matrix({ onOpen }: { onOpen: (id: string) => void }) {
  const mobile = useIsMobile()
  const tasks = useStore(s => s.tasks)
  const update = useStore(s => s.updateTask)
  const addTask = useStore(s => s.addTask)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }))
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null); lastDragEnd = Date.now()
    const target = dropTargetAt(lastPointer())?.dataset.drop ?? (e.over ? String(e.over.id).replace('panel:', '') : null)
    const q = QUADS.find(q => q.id === target)
    if (q) update(String(e.active.id), { important: q.important, urgent: q.urgent })
  }
  const activeTask = activeId ? tasks.find(t => t.id === activeId) : null

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} autoScroll={false} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={e => { setActiveId(String(e.active.id)); navigator.vibrate?.(10) }} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="flex flex-col h-full">
        <header className="shrink-0 px-4 md:px-6 pt-5 md:pt-7 pb-3 safe-top">
          <div className="text-[13px] font-medium text-ink-3 h-5">{tasks.filter(t => !t.done).length} 件没做完</div>
          <h1 className="text-[26px] md:text-[28px] leading-tight font-semibold tracking-tight">四象限</h1>
        </header>
        <div className="flex-1 min-h-0 relative flex flex-col">
        <div className={`flex-1 min-h-0 px-4 md:px-6 pb-4 md:pb-6 gap-3 md:gap-4 ${mobile ? 'overflow-y-auto flex flex-col pb-24' : 'grid grid-cols-2 grid-rows-2'}`}>
          {QUADS.map(q => (
            <Quadrant key={q.id} q={q} onOpen={onOpen}
              tasks={tasks.filter(t => !t.done && t.important === q.important && t.urgent === q.urgent)}
              onAdd={title => addTask({ title, important: q.important, urgent: q.urgent })} mobile={mobile} />
          ))}
        </div>
        {mobile && activeTask && <DropPanel tasks={tasks} />}
        </div>
      </div>
      <DragOverlay dropAnimation={null} style={{ pointerEvents: 'none' }}>
        {activeTask && <div className="rounded-xl px-3.5 h-[44px] flex items-center text-[14px] bg-surface" style={{ boxShadow: 'var(--shadow)' }}>{activeTask.title}</div>}
      </DragOverlay>
    </DndContext>
  )
}

/** 手机上四个象限竖着排，拖的时候够不到屏幕外的：拿起任务就铺开四格，手指落在哪格就进哪格 */
function DropPanel({ tasks }: { tasks: Task[] }) {
  return (
    <div className="absolute inset-0 z-30 grid grid-cols-2 grid-rows-2 gap-3 px-4 pb-4 bg-bg fade-in">
      {QUADS.map(q => <DropTile key={q.id} q={q} count={tasks.filter(t => !t.done && t.important === q.important && t.urgent === q.urgent).length} />)}
    </div>
  )
}
function DropTile({ q, count }: { q: typeof QUADS[number]; count: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `panel:${q.id}` })
  return (
    <div ref={setNodeRef} data-drop={q.id} className="rounded-2xl flex flex-col items-center justify-center gap-1 bg-surface transition-[box-shadow,transform] duration-150"
      style={{ boxShadow: isOver ? `inset 0 0 0 2.5px ${q.color}` : undefined, transform: isOver ? 'scale(1.02)' : undefined }}>
      <span className="serif text-[30px] leading-none" style={{ color: q.color }}>{count}</span>
      <span className="text-[13px] font-semibold text-ink-2">{q.title}</span>
    </div>
  )
}

function Quadrant({ q, tasks, onOpen, onAdd, mobile }: { q: typeof QUADS[number]; tasks: Task[]; onOpen: (id: string) => void; onAdd: (t: string) => void; mobile: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: q.id, disabled: mobile })
  const [adding, setAdding] = useState(false)
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const groups = groupByDate(tasks, false)
  return (
    <section ref={setNodeRef} data-drop={q.id}
      className={`group/q card flex flex-col min-h-0 overflow-hidden transition-shadow ${mobile ? 'shrink-0 min-h-[120px]' : ''}`}
      style={isOver ? { boxShadow: `inset 0 0 0 2.5px ${q.color}` } : undefined}>
      {/* 卡头：彩色标题 + 数量，加号悬停才出现（手机常显） */}
      <div className="flex items-center h-[46px] pl-4 pr-2 shrink-0">
        <span className="text-[15px] font-semibold flex-1 truncate" style={{ color: q.color }}>{q.title}</span>
        <span className="text-[13px] text-ink-3 tabular-nums mr-1">{tasks.length || ''}</span>
        <button title="添加任务" onClick={() => setAdding(v => !v)}
          className={`w-8 h-8 rounded-full flex items-center justify-center text-ink-2 hover:text-ink hover:bg-surface-2 ${mobile || adding ? '' : 'opacity-0 group-hover/q:opacity-100'}`}>
          <PlusIcon size={17} weight="bold" />
        </button>
      </div>
      {adding && <div className="px-3 pb-2"><QuickAdd onAdd={onAdd} autoFocus onBlur={() => setAdding(false)} placeholder="添加任务" className="h-9" onCard /></div>}
      <div className={`flex-1 pb-2 ${mobile ? '' : 'overflow-y-auto min-h-0'}`}>
        {tasks.length === 0 && !adding && <div className="text-[13px] text-ink-3 text-center pt-6 pb-6">没有任务</div>}
        {groups.map(g => (
          <div key={g.key}>
            <div className="px-3"><GroupHeader tight label={g.label} count={g.items.length} open={!shut[g.key]} onToggle={() => setShut(c => ({ ...c, [g.key]: !c[g.key] }))} /></div>
            {!shut[g.key] && <div>{g.items.map(t => <Card key={t.id} task={t} ring={q.id === 'q4' ? undefined : q.color} onOpen={onOpen} />)}</div>}
          </div>
        ))}
      </div>
    </section>
  )
}
function Card({ task, ring, onOpen }: { task: Task; ring?: string; onOpen: (id: string) => void }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id })
  const active = useSelectedId() === task.id
  const style: CSSProperties = { opacity: isDragging ? 0.3 : 1 }
  return (
    <div ref={setNodeRef} {...listeners} {...attributes}
      onClick={() => { if (Date.now() - lastDragEnd > 250) onOpen(task.id) }}
      onContextMenu={e => openMenu(e, task.id)}
      className={`flex items-center gap-3 h-[42px] pl-4 cursor-pointer active:cursor-grabbing drag-touch transition-colors ${active ? 'bg-surface-2' : 'hover:bg-surface-2/70'}`}
      style={style}>
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={ring} size={18} />
      <div className="min-w-0 flex-1 h-full flex items-center gap-2 pr-3.5">
        <span className="text-[14px] flex-1 truncate">{task.title || <span className="text-ink-3">新任务</span>}</span>
        <TaskMeta task={task} compact />
      </div>
    </div>
  )
}
