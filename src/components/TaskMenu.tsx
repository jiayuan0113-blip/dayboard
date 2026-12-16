import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useStore, type Task } from '../store'
import { todayStr, shiftDate } from '../lib/time'

/** 右键菜单 + 删除后的撤销提示。任何地方删任务都走 removeTask，保证能撤销。 */
type Ctx = { openMenu: (e: React.MouseEvent, taskId: string) => void; removeTask: (id: string, after?: () => void) => void }
const MenuCtx = createContext<Ctx>({ openMenu: () => {}, removeTask: () => {} })
export const useTaskMenu = () => useContext(MenuCtx)

export function TaskMenuProvider({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const [toast, setToast] = useState<{ task: Task } | null>(null)
  const timer = useRef<number | null>(null)
  const { tasks, updateTask, deleteTask, addTask, toggleDone } = useStore()

  const removeTask = useCallback((id: string, after?: () => void) => {
    const t = useStore.getState().tasks.find(t => t.id === id)
    if (!t) return
    deleteTask(id); after?.()
    if (t.title.trim()) {
      setToast({ task: t })
      if (timer.current) clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setToast(null), 6000)
    }
  }, [deleteTask])
  const undo = () => { if (toast) { addTask(toast.task); setToast(null) } }

  const openMenu = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault(); e.stopPropagation()
    setMenu({ x: Math.min(e.clientX, window.innerWidth - 180), y: Math.min(e.clientY, window.innerHeight - 200), id })
  }, [])
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', key); window.addEventListener('blur', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', key); window.removeEventListener('blur', close) }
  }, [menu])

  const task = menu ? tasks.find(t => t.id === menu.id) : null
  const item = (label: string, fn: () => void, danger = false) => (
    <button onPointerDown={e => e.stopPropagation()} onClick={() => { fn(); setMenu(null) }}
      className={`w-full text-left px-3 h-8 rounded-md text-[13px] hover:bg-surface-2 ${danger ? 'text-red' : ''}`}>{label}</button>
  )

  return (
    <MenuCtx.Provider value={{ openMenu, removeTask }}>
      {children}
      {menu && task && (
        <div className="fixed z-[100] w-[168px] p-1 rounded-xl bg-surface border border-line fade-in" style={{ left: menu.x, top: menu.y, boxShadow: 'var(--shadow)' }}>
          {item(task.done ? '标为未完成' : '标为完成', () => toggleDone(task.id))}
          {item('今天', () => updateTask(task.id, { date: todayStr() }))}
          {item('明天', () => updateTask(task.id, { date: shiftDate(task.date && task.date >= todayStr() ? task.date : todayStr(), 1) }))}
          {task.date && item('不安排日期', () => updateTask(task.id, { date: null, startMin: null }))}
          {task.startMin !== null && item('改为不定时间', () => updateTask(task.id, { startMin: null }))}
          <div className="h-px bg-line my-1" />
          {item('删除', () => removeTask(task.id), true)}
        </div>
      )}
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-[72px] md:bottom-6 z-[100] flex items-center gap-3 pl-4 pr-2 h-11 rounded-full bg-ink text-bg text-[13px] fade-in" style={{ boxShadow: 'var(--shadow)' }}>
          <span className="truncate max-w-[200px]">已删除「{toast.task.title}」</span>
          <button onClick={undo} className="h-8 px-3 rounded-full font-medium text-accent hover:bg-white/10">撤销</button>
        </div>
      )}
    </MenuCtx.Provider>
  )
}
