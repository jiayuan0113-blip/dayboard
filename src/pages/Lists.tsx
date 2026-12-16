import { useMemo, useState } from 'react'
import { useStore, type Task } from '../store'
import { EditMenu, type MenuAt } from '../components/EditMenu'
import { TaskRow } from '../components/TaskRow'
import { QuickAdd } from '../components/QuickAdd'
import { SunIcon, CalendarDotsIcon, TrayIcon, StackIcon, FolderSimpleIcon, FolderSimplePlusIcon, DotsThreeIcon, ListBulletsIcon, CaretLeftIcon, CaretRightIcon, PlusIcon, CheckCircleIcon, type Icon } from '@phosphor-icons/react'
import { GroupHeader } from '../components/GroupHeader'
import { groupByDate } from '../lib/taskView'
import { todayStr, daysFromToday } from '../lib/time'
import { useIsMobile } from '../lib/useMedia'
import { SyncButton } from '../components/SyncButton'
import { tone } from '../lib/palette'

type Sel = { kind: 'smart'; id: 'today' | 'week' | 'inbox' | 'all' } | { kind: 'list'; id: string }
const SMART: { id: 'today' | 'week' | 'inbox' | 'all'; label: string; Icon: Icon; color: string }[] = [
  { id: 'today', label: '今天', Icon: SunIcon, color: 'var(--blue)' },
  { id: 'week', label: '最近7天', Icon: CalendarDotsIcon, color: 'var(--red)' },
  { id: 'inbox', label: '收集箱', Icon: TrayIcon, color: 'var(--indigo)' },
  { id: 'all', label: '全部', Icon: StackIcon, color: 'var(--text-2)' },
]

/** 未来 n 天内（含今天）；没完成的过期任务也算进来，跟滴答一样 */
const inDays = (t: Task, n: number) => {
  if (!t.date) return false
  const d = daysFromToday(t.date)
  return d < n && (d >= 0 || !t.done)
}

export default function Lists({ onOpen }: { onOpen: (id: string) => void }) {
  const mobile = useIsMobile()
  const { tasks, lists, folders, addTask, addList, addFolder, updateList, deleteList, updateFolder, deleteFolder, updateTask } = useStore()
  const [sel, setSel] = useState<Sel | null>(() => mobile ? null : { kind: 'smart', id: 'today' })
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [shut, setShut] = useState<Record<string, boolean>>({ done: true })
  const [edit, setEdit] = useState<{ kind: 'list' | 'folder'; id: string; at: MenuAt } | null>(null)

  const filter = (t: Task) => {
    if (!sel) return false
    if (sel.kind === 'list') return t.listId === sel.id
    if (sel.id === 'today') return inDays(t, 1)
    if (sel.id === 'week') return inDays(t, 7)
    if (sel.id === 'inbox') return t.listId === null
    return true
  }
  const visible = useMemo(() => tasks.filter(filter).sort((a, b) => {
    if (a.date !== b.date) { if (!a.date) return 1; if (!b.date) return -1; return a.date < b.date ? -1 : 1 }
    if ((a.startMin ?? 9e9) !== (b.startMin ?? 9e9)) return (a.startMin ?? 9e9) - (b.startMin ?? 9e9)
    return a.order - b.order
  }), [tasks, sel]) // eslint-disable-line
  const undone = visible.filter(t => !t.done), done = visible.filter(t => t.done)
  const groups = useMemo(() => groupByDate(undone, true), [visible]) // eslint-disable-line
  const toggleGroup = (k: string) => setShut(c => ({ ...c, [k]: !c[k] }))
  const countFor = (f: (t: Task) => boolean) => tasks.filter(t => !t.done && f(t)).length

  const titleOf = () => sel?.kind === 'list' ? lists.find(l => l.id === sel.id)?.name ?? '' : SMART.find(s => s.id === sel?.id)?.label ?? ''
  const colorOfSel = () => sel?.kind === 'list' ? tone(lists.find(l => l.id === sel.id)?.color) : SMART.find(s => s.id === sel?.id)?.color
  const add = (title: string) => {
    if (!sel) return
    if (sel.kind === 'list') addTask({ title, listId: sel.id })
    else if (sel.id === 'today') addTask({ title, date: todayStr() })
    else if (sel.id === 'week') addTask({ title, date: todayStr() })
    else addTask({ title })
  }
  const smartCount = (id: string) => countFor(t => id === 'today' ? inDays(t, 1) : id === 'week' ? inDays(t, 7) : id === 'inbox' ? t.listId === null : true)
  /** 一行清单 / 文件夹 / 标签：手机上是白卡片里的一行（带右箭头），电脑侧栏是平铺的一行 */
  const navItem = (key: string, active: boolean, onClick: () => void, left: React.ReactNode, count?: number, onMore?: (at: MenuAt) => void, indent = 0) => (
    <div key={key} onClick={onClick} onContextMenu={onMore ? e => { e.preventDefault(); onMore({ x: e.clientX, y: e.clientY }) } : undefined}
      className={`group relative flex items-center gap-3 cursor-pointer text-ink ${mobile ? 'h-[48px] pr-3 text-[16px] active:bg-surface-2' : `h-[36px] mx-2 rounded-lg pr-2 text-[14px] ${active ? 'bg-surface' : 'hover:bg-surface-2/70'}`}`}
      style={{ paddingLeft: (mobile ? 14 : 10) + indent }}>
      {left}
      {count !== undefined && count > 0 && <span className={`text-[13px] tabular-nums text-ink-3 ${onMore && !mobile ? 'group-hover:hidden' : ''}`}>{count}</span>}
      {onMore && <button onClick={e => { e.stopPropagation(); const r = e.currentTarget.parentElement!.getBoundingClientRect(); onMore({ x: r.right - 236, y: r.bottom + 4 }) }} aria-label="编辑" className={`w-6 h-6 -mr-0.5 rounded-full items-center justify-center text-ink-3 hover:text-ink hover:bg-surface-2 ${mobile ? 'flex' : 'hidden group-hover:flex'}`}><DotsThreeIcon size={18} weight="bold" /></button>}
      {mobile && !onMore && <CaretRightIcon size={14} weight="bold" className="text-ink-3 shrink-0" />}
    </div>
  )
  const listIcon = (color: string) => <ListBulletsIcon size={mobile ? 21 : 18} weight="duotone" className="shrink-0" style={{ color }} />
  const group = (children: React.ReactNode) => mobile ? <div className="card overflow-hidden mx-4 [&>*+*]:border-t [&>*+*]:border-line">{children}</div> : <div>{children}</div>
  const userLists = (folderId: string | null, indent = 0) => lists.filter(l => l.folderId === folderId).map(l => navItem(l.id,
    sel?.kind === 'list' && sel.id === l.id, () => setSel({ kind: 'list', id: l.id }),
    <>{listIcon(tone(l.color))}<span className="flex-1 truncate">{l.name}</span></>,
    countFor(t => t.listId === l.id), at => setEdit({ kind: 'list', id: l.id, at }), indent,
  ))

  const nav = (
    <div className="flex flex-col h-full">
      {mobile
        ? <div className="px-4 pt-5 pb-3 safe-top flex items-end"><h1 className="text-[26px] leading-tight font-semibold tracking-tight flex-1">合集</h1><SyncButton compact /></div>
        : <div className="h-4 shrink-0" />}
      <div className="flex-1 overflow-y-auto pb-24 md:pb-4">
        {/* 四个智能清单做成 2×2 的卡片：大数字在右上，选中的那张铺满自己的颜色 */}
        <div className={`grid grid-cols-2 ${mobile ? 'gap-3 px-4' : 'gap-2 px-3'}`}>
          {SMART.map(({ id, label, Icon, color }) => {
            const on = !mobile && sel?.kind === 'smart' && sel.id === id
            return (
              <button key={id} onClick={() => setSel({ kind: 'smart', id })}
                className={`text-left rounded-2xl pressable transition-colors ${mobile ? 'p-3.5 h-[84px]' : 'p-2.5 h-[68px]'} ${on ? '' : 'bg-surface hover:brightness-[0.98]'}`}
                style={on ? { background: color } : undefined}>
                <div className="flex items-start justify-between">
                  <Icon size={mobile ? 26 : 22} weight={on ? 'fill' : 'duotone'} style={{ color: on ? '#fff' : color }} />
                  <span className={`serif leading-none ${mobile ? 'text-[28px]' : 'text-[22px]'} ${on ? 'text-white' : 'text-ink'}`}>{smartCount(id)}</span>
                </div>
                <div className={`font-semibold mt-auto ${mobile ? 'text-[15px] mt-2.5' : 'text-[13px] mt-1.5'} ${on ? 'text-white' : 'text-ink-2'}`}>{label}</div>
              </button>
            )
          })}
        </div>

        <div className={`flex items-center ${mobile ? 'h-11 mt-5 px-5 text-[17px] font-semibold' : 'h-8 mt-5 pl-[18px] pr-2 text-[12px] font-semibold text-ink-3'}`}>
          <span className="flex-1">我的清单</span>
          <button title="新建文件夹" onClick={() => { const n = prompt('新文件夹名称'); if (n?.trim()) addFolder(n.trim()) }} className="w-7 h-7 rounded-full flex items-center justify-center text-ink-3 hover:text-ink hover:bg-surface-2"><FolderSimplePlusIcon size={mobile ? 20 : 16} /></button>
          <button title="新建清单" onClick={() => { const n = prompt('新清单名称'); if (!n?.trim()) return; const f = folders.length ? prompt(`放进哪个文件夹？留空不放\n${folders.map(f => f.name).join(' / ')}`) : null; addList(n.trim(), folders.find(x => x.name === f?.trim())?.id ?? null) }} className="w-7 h-7 rounded-full flex items-center justify-center text-accent hover:bg-surface-2"><PlusIcon size={mobile ? 20 : 16} weight="bold" /></button>
        </div>
        {group(<>
          {userLists(null)}
          {folders.map(f => (
            <div key={f.id} className="[&>*+*]:border-t [&>*+*]:border-line md:[&>*+*]:border-t-0">
              {navItem(f.id, false, () => setCollapsed(c => ({ ...c, [f.id]: !c[f.id] })),
                <><FolderSimpleIcon size={mobile ? 21 : 18} weight="duotone" className="text-ink-2 shrink-0" /><span className="flex-1 truncate">{f.name}</span><CaretRightIcon size={11} weight="bold" className={`text-ink-3 shrink-0 transition-transform duration-150 ${collapsed[f.id] ? '' : 'rotate-90'}`} /></>,
                countFor(t => lists.some(l => l.folderId === f.id && l.id === t.listId)), at => setEdit({ kind: 'folder', id: f.id, at }))}
              {!collapsed[f.id] && userLists(f.id, mobile ? 30 : 18)}
            </div>
          ))}
        </>)}

      </div>
    </div>
  )

  const main = sel && (
    <div className="flex flex-col h-full">
      <div className="shrink-0 px-4 md:px-6 pt-3 md:pt-7 pb-3 safe-top">
        {mobile && <button onClick={() => setSel(null)} className="h-8 -ml-1.5 pr-2 flex items-center gap-0.5 text-accent text-[16px]"><CaretLeftIcon size={20} weight="bold" />合集</button>}
        <div className="flex items-end gap-3">
          <h1 className="text-[26px] md:text-[28px] leading-tight font-semibold tracking-tight flex-1 truncate" style={{ color: colorOfSel() }}>{titleOf()}</h1>
          <span className="text-[15px] text-ink-3 tabular-nums pb-1.5">{undone.length || ''}</span>
        </div>
      </div>
      <div className="px-4 md:px-6 pb-1"><QuickAdd onAdd={add} placeholder={`添加任务至 "${sel.kind === 'smart' ? '收集箱' : titleOf()}"`} /></div>
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-24 md:pb-8">
        {undone.length === 0 && done.length === 0 && (
          <div className="flex flex-col items-center gap-2 text-ink-3 py-20">
            <CheckCircleIcon size={44} weight="duotone" style={{ color: colorOfSel() }} />
            <span className="text-[14px]">这里还没有任务</span>
          </div>
        )}
        {groups.map(g => (
          <div key={g.key}>
            <GroupHeader label={g.label} count={g.items.length} open={!shut[g.key]} onToggle={() => toggleGroup(g.key)} color={g.key === 'a-overdue' ? 'var(--red)' : undefined}
              action={g.key === 'a-overdue' ? { text: '顺延', onClick: () => g.items.forEach(t => updateTask(t.id, { date: todayStr() })) } : undefined} />
            {!shut[g.key] && <div className="card overflow-hidden">{g.items.map(t => <TaskRow key={t.id} task={t} onOpen={onOpen} showList={sel.kind !== 'list'} />)}</div>}
          </div>
        ))}
        {done.length > 0 && (
          <div>
            <GroupHeader label="已完成" count={done.length} open={!shut.done} onToggle={() => toggleGroup('done')} />
            {!shut.done && <div className="card overflow-hidden">{done.map(t => <TaskRow key={t.id} task={t} onOpen={onOpen} showList={sel.kind !== 'list'} />)}</div>}
          </div>
        )}
      </div>
    </div>
  )

  const editMenu = (() => {
    if (!edit) return null
    const close = () => setEdit(null)
    if (edit.kind === 'list') {
      const l = lists.find(x => x.id === edit.id); if (!l) return null
      return <EditMenu at={edit.at} name={l.name} color={l.color} onSave={p => updateList(l.id, p)} onClose={close}
        onDelete={() => { deleteList(l.id); if (sel?.kind === 'list' && sel.id === l.id) setSel({ kind: 'smart', id: 'inbox' }) }}
        confirmText={`删除清单「${l.name}」？里面的任务会移到收集箱`} />
    }
    const f = folders.find(x => x.id === edit.id); if (!f) return null
    return <EditMenu at={edit.at} name={f.name} onSave={p => p.name && updateFolder(f.id, { name: p.name })} onClose={close}
      onDelete={() => deleteFolder(f.id)} confirmText={`删除文件夹「${f.name}」？里面的清单会保留`} />
  })()

  if (mobile) return <div className="h-full">{sel ? main : nav}{editMenu}</div>
  return (
    <div className="flex h-full">
      <aside className="w-[244px] shrink-0 border-r border-line bg-bg">{nav}</aside>
      <div className="flex-1 min-w-0">{main}</div>
      {editMenu}
    </div>
  )
}
