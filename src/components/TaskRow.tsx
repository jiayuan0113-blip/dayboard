import { useStore, type Task } from '../store'
import { Checkbox } from './Checkbox'
import { useTaskMenu } from './TaskMenu'
import { dueOf, prioColor } from '../lib/taskView'
import { useSelectedId } from './Selected'
import { TaskListChip } from './ListChip'

const TONE = { red: 'text-red', accent: 'text-accent', muted: 'text-ink-3' } as const

/** 行尾：清单胶囊（在收集箱就不显示）+ 倒计时（过期红 / 其余蓝） */
export function TaskMeta({ task, showList = true, compact = false }: { task: Task; showList?: boolean; compact?: boolean }) {
  const due = dueOf(task, compact)
  if (!due && !(showList && task.listId)) return null
  return (
    <span className="shrink-0 flex items-center gap-1.5 text-[11.5px] tabular-nums">
      {showList && <TaskListChip listId={task.listId} />}
      {due && <span className={TONE[due.tone]}>{due.text}</span>}
    </span>
  )
}

/** 卡片里的一行任务：圆形勾选框；行与行之间不画线，靠行高和悬停底色分开（2026-12-16 她问「这个中间需要线来分割吗」后去掉） */
export function TaskRow({ task, onOpen, showList = true }: { task: Task; onOpen: (id: string) => void; showList?: boolean; compact?: boolean }) {
  const toggle = useStore(s => s.toggleDone)
  const { openMenu } = useTaskMenu()
  const active = useSelectedId() === task.id
  return (
    <div
      onClick={() => onOpen(task.id)}
      onContextMenu={e => openMenu(e, task.id)}
      className={`flex items-center gap-3 h-[44px] pl-3.5 cursor-pointer transition-colors ${active ? 'bg-surface-2' : 'hover:bg-surface-2/70'}`}
    >
      <Checkbox checked={task.done} onChange={() => toggle(task.id)} ring={task.done ? undefined : prioColor(task)} size={19} />
      <div className="min-w-0 flex-1 h-full flex items-center gap-2 pr-3.5">
        <span className={`flex-1 truncate text-[14.5px] ${task.done ? 'text-ink-3' : 'text-ink'}`}>{task.title || <span className="text-ink-3">新任务</span>}</span>
        <TaskMeta task={task} showList={showList} />
      </div>
    </div>
  )
}
