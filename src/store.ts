import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import { todayStr, shiftDate } from './lib/time'
import { parseTags } from './lib/tags'
import { PICK_ORDER, tone } from './lib/palette'

export type Task = {
  id: string
  title: string
  notes: string
  listId: string | null
  done: boolean
  completedAt: string | null
  date: string | null        // yyyy-MM-dd；null = 未安排日期
  startMin: number | null    // 距 0 点的分钟数；null = 全天 / 不定时间
  durationMin: number
  important: boolean
  urgent: boolean
  createdAt: string
  order: number
  quadAt?: string            // 她自己定过四象限的时间（四象限里新建、拖动、详情里改优先级）。两个都是 false 时靠它分清「她选了不重要不紧急」和「还没分」，AI 只给没有它的任务分四象限
  tags?: string[]            // 旧版的标签；2026-12-16 起并进清单，升级和同步时由 foldTags 清掉
  updatedAt?: string         // 同步合并用：每次改动盖一个时间；旧数据没有
}
export type Folder = { id: string; name: string; order: number; updatedAt?: string }
export type List = { id: string; name: string; folderId: string | null; color: string; order: number; updatedAt?: string }
export type Tag = { id: string; name: string; color: string; order: number; updatedAt?: string }
export type Reflection = { date: string; good: string; blocked: string; tomorrow: string; updatedAt: string }

type State = {
  tasks: Task[]
  folders: Folder[]
  lists: List[]
  tags: Tag[]                       // 旧版的标签定义，只为同步兼容保留，迁移后永远是空的
  reflections: Record<string, Reflection>
  deleted: Record<string, string>   // 墓碑：id → 删除时间，让删除能同步到别的设备
  addTask: (p: Partial<Task> & { title: string }) => Task
  updateTask: (id: string, patch: Partial<Task>) => void
  deleteTask: (id: string) => void
  toggleDone: (id: string) => void
  addFolder: (name: string) => void
  addList: (name: string, folderId: string | null, color?: string) => void
  updateList: (id: string, patch: Partial<List>) => void
  deleteList: (id: string) => void
  updateFolder: (id: string, patch: Partial<Folder>) => void
  deleteFolder: (id: string) => void
  saveReflection: (date: string, patch: Partial<Reflection>) => void
  /** 按名字找清单，没有就新建；返回清单 id（输入框里 # 选中清单时用） */
  ensureList: (name: string) => string
}

export const LIST_COLORS = PICK_ORDER   // 取自《印象·日出》，按「相邻差得远」排；旧数据的 iOS 色显示时由 tone() 换掉

// 第一次打开时的示例数据（全部虚构）：以今天为基准往前往后排，任何一天打开都能看到完整的样子
const seed = () => {
  const d = (n: number) => shiftDate(todayStr(), n) // 今天 + n 天
  const folders: Folder[] = [{ id: 'f_personal', name: 'Personal', order: 0 }]
  const lists: List[] = [
    { id: 'l_work', name: 'Work', folderId: null, color: '#3f7dae', order: 0 },
    { id: 'l_side', name: 'Side project', folderId: null, color: '#ca5841', order: 1 },
    { id: 'l_health', name: 'Health', folderId: 'f_personal', color: '#58905a', order: 2 },
    { id: 'l_learn', name: 'Learning', folderId: 'f_personal', color: '#a4802b', order: 3 },
    { id: 'l_life', name: 'Life', folderId: 'f_personal', color: '#ac5d7e', order: 4 },
  ]
  let n = 0
  const mk = (title: string, p: Partial<Task> = {}): Task => ({
    id: nanoid(8), title, notes: '', listId: null, done: false, completedAt: null,
    date: null, startMin: null, durationMin: 60, important: false, urgent: false,
    createdAt: new Date().toISOString(), order: n++, ...p,
  })
  const did = (title: string, date: string, p: Partial<Task> = {}) => mk(title, { date, done: true, completedAt: `${date}T12:00:00`, ...p })
  const tasks: Task[] = [
    // 前天、昨天
    did('Draft Q1 roadmap', d(-2), { listId: 'l_work', startMin: 10 * 60, durationMin: 90 }),
    did('Review onboarding survey results', d(-2), { listId: 'l_work' }),
    did('Gym 7pm', d(-2), { listId: 'l_health', startMin: 19 * 60, durationMin: 60 }),
    did('1:1 with design lead', d(-1), { listId: 'l_work', startMin: 11 * 60, durationMin: 30 }),
    did('Write release notes', d(-1), { listId: 'l_side' }),
    did('Read 30 pages', d(-1), { listId: 'l_learn' }),
    mk('Clean up photo library', { date: d(-1), listId: 'l_life' }),
    // 今天
    did('Morning run 5k', d(0), { listId: 'l_health', startMin: 7 * 60, durationMin: 45 }),
    did('Sprint planning', d(0), { listId: 'l_work', startMin: 9 * 60 + 30, durationMin: 60 }),
    did('Reply to vendor emails', d(0), { listId: 'l_work' }),
    mk('Prototype weekly review screen', { date: d(0), startMin: 14 * 60, durationMin: 120, listId: 'l_side' }),
    mk('Gym 7pm', { date: d(0), startMin: 19 * 60, durationMin: 60, listId: 'l_health' }),
    mk('Buy groceries', { date: d(0), listId: 'l_life' }),
    // 之后几天
    mk('Team offsite', { date: d(1), startMin: 13 * 60, durationMin: 240, listId: 'l_work' }),
    mk('Customer interview prep', { date: d(2), startMin: 10 * 60, durationMin: 90, listId: 'l_work', important: true }),
    mk('Movie night', { date: d(2), startMin: 20 * 60, durationMin: 120, listId: 'l_life' }),
    mk('Farmers market', { date: d(3), startMin: 9 * 60, durationMin: 90, listId: 'l_life' }),
    mk('Online course: SQL basics', { date: d(3), startMin: 14 * 60, durationMin: 120, listId: 'l_learn' }),
    // 今天再多两件，日视图的时间线看得出空闲和「现在」
    mk('Code review: offline mode', { date: d(0), startMin: 11 * 60, durationMin: 30, listId: 'l_side' }),
    mk('Lunch with Sam', { date: d(0), startMin: 12 * 60 + 30, durationMin: 45, listId: 'l_life' }),
    // 前后三周零散的事，月视图不至于只有中间一行
    did('Quarterly report draft', d(-15), { listId: 'l_work', startMin: 10 * 60, durationMin: 120 }),
    did('Yoga class', d(-14), { listId: 'l_health', startMin: 18 * 60 + 30, durationMin: 60 }),
    did('Ship v0.3', d(-11), { listId: 'l_side' }),
    did('Team retro', d(-10), { listId: 'l_work', startMin: 16 * 60, durationMin: 60 }),
    did('Read: Shape Up ch. 3', d(-9), { listId: 'l_learn' }),
    did('Gym', d(-8), { listId: 'l_health', startMin: 19 * 60, durationMin: 60 }),
    did('Weekly planning', d(-7), { listId: 'l_work', startMin: 9 * 60 + 30, durationMin: 45 }),
    did('Call parents', d(-7), { listId: 'l_life', startMin: 20 * 60, durationMin: 30 }),
    did('Design review', d(-6), { listId: 'l_work', startMin: 14 * 60, durationMin: 60 }),
    did('Swim 1km', d(-5), { listId: 'l_health', startMin: 7 * 60 + 30, durationMin: 45 }),
    did('Write blog draft', d(-4), { listId: 'l_side' }),
    did('Laundry', d(-4), { listId: 'l_life' }),
    did('Customer call: onboarding', d(-3), { listId: 'l_work', startMin: 11 * 60, durationMin: 45 }),
    did('Gym', d(-3), { listId: 'l_health', startMin: 19 * 60, durationMin: 60 }),
    mk('Yoga class', { date: d(4), startMin: 18 * 60 + 30, durationMin: 60, listId: 'l_health' }),
    mk('Weekly planning', { date: d(5), startMin: 9 * 60 + 30, durationMin: 45, listId: 'l_work' }),
    mk('Hike with friends', { date: d(6), startMin: 8 * 60, durationMin: 240, listId: 'l_life' }),
    mk('Design review', { date: d(7), startMin: 14 * 60, durationMin: 60, listId: 'l_work' }),
    mk('Gym', { date: d(8), startMin: 19 * 60, durationMin: 60, listId: 'l_health' }),
    mk('Demo day rehearsal', { date: d(9), startMin: 15 * 60, durationMin: 90, listId: 'l_work' }),
    mk('Pay rent', { date: d(10), listId: 'l_life', urgent: true }),
    mk('Ship v0.4', { date: d(11), listId: 'l_side', important: true }),
    mk('Team retro', { date: d(12), startMin: 16 * 60, durationMin: 60, listId: 'l_work' }),
    mk('Flight to Lisbon', { date: d(13), startMin: 9 * 60, durationMin: 180, listId: 'l_life' }),
    mk('Birthday dinner', { date: d(15), startMin: 19 * 60, durationMin: 120, listId: 'l_life' }),
    // 四象限里没定日期的
    mk('Plan Q1 OKRs', { listId: 'l_work', important: true, urgent: true }),
    mk('Renew passport', { listId: 'l_life', important: true, urgent: true }),
    mk('Set up personal website', { listId: 'l_side', important: true }),
    mk('Write a post on habit tracking', { listId: 'l_side', important: true }),
    mk('Learn SQL window functions', { listId: 'l_learn', important: true }),
    mk('Book dentist appointment', { listId: 'l_life', urgent: true }),
    mk('Pay electricity bill', { listId: 'l_life', urgent: true }),
    mk('Try a new pasta recipe', { listId: 'l_life' }),
    mk('Sort out old receipts'),
  ]
  const at = new Date().toISOString()
  const reflections: Record<string, Reflection> = {
    [d(-2)]: { date: d(-2), good: 'Roadmap draft is out for comments', blocked: 'Too many small meetings in the afternoon', tomorrow: '1:1 with design lead', updatedAt: at },
    [d(-1)]: { date: d(-1), good: 'Shipped the release notes on time', blocked: 'Did not get to the photo library', tomorrow: 'Sprint planning', updatedAt: at },
    [d(0)]: { date: d(0), good: 'Ran 5k before work', blocked: 'Prototype scope is still fuzzy', tomorrow: 'Team offsite', updatedAt: at },
  }
  return { folders, lists, tasks, reflections }
}

const now = () => new Date().toISOString()

const bare = (n: string) => n.toLowerCase().replace(/\s+/g, '')
/** 按名字找清单：不分大小写、不管空格（打 #sideproject 也能对上「Side project」） */
export const findList = (lists: List[], name: string) => lists.find(l => bare(l.name) === bare(name))
/** 新清单的颜色：先挑还没人用的，用完了再轮 */
export const nextListColor = (lists: List[]) => LIST_COLORS.find(c => !lists.some(l => tone(l.color) === c)) ?? LIST_COLORS[lists.length % LIST_COLORS.length]
/** 输入框里选中的清单胶囊该显示什么颜色：已有的用它的，还没建的用新建时会分到的 */
export const previewListColor = (lists: List[], name: string) => tone(findList(lists, name)?.color) ?? nextListColor(lists)
const makeList = (lists: List[], name: string): List => ({ id: nanoid(6), name, folderId: null, color: nextListColor(lists), order: Date.now(), updatedAt: now() })

/**
 * 标题里的 #名字 = 放进这个清单（2026-12-16 标签并进清单）。
 * 拆掉 #名字，按名字找清单，没有就新建。打了好几个以最后一个为准。
 */
function absorbList<T extends Partial<Task>>(p: T, lists: List[]): { p: T; lists: List[] } {
  if (!p.title?.includes('#')) return { p, lists }
  const r = parseTags(p.title)
  if (!r.tags.length) return { p, lists }
  const name = r.tags[r.tags.length - 1]
  const hit = findList(lists, name)
  const l = hit ?? makeList(lists, name)
  return { p: { ...p, title: r.title, listId: l.id }, lists: hit ? lists : [...lists, l] }
}

/**
 * 2026-12-16 标签并进清单：带标签、还在收集箱的任务，放进和第一个标签同名的清单（没有就用标签的名字和颜色新建）；
 * 所有任务去掉 tags，标签本身留墓碑删掉。
 * 新建清单的 id 由标签 id 算出来（l_ + 标签 id），电脑和手机各自迁移也会得到同一个清单，不会重复。
 * 本地数据升级时跑一次，每次同步合并后也跑一次（防旧版本的设备又写进标签）。没有标签时原样返回。
 */
export function foldTags<S extends { tasks: Task[]; lists: List[]; tags?: Tag[]; deleted?: Record<string, string> }>(st: S): S {
  const defs = st.tags ?? []
  if (!defs.length && !st.tasks.some(t => t.tags)) return st
  const at = now()
  let lists = st.lists
  const listFor = (name: string) => {
    const hit = findList(lists, name)
    if (hit) return hit.id
    const g = defs.find(d => bare(d.name) === bare(name))
    const l: List = { id: 'l_' + (g?.id ?? bare(name)), name: g?.name ?? name, folderId: null, color: g?.color ?? nextListColor(lists), order: Date.now() + lists.length, updatedAt: at }
    lists = [...lists, l]
    return l.id
  }
  const tasks = st.tasks.map(t => {
    if (!t.tags) return t
    const { tags, ...rest } = t
    return { ...rest, listId: t.listId ?? (tags.length ? listFor(tags[0]) : null), updatedAt: at }
  })
  const deleted = { ...(st.deleted ?? {}) }
  for (const g of defs) deleted[g.id] = at
  return { ...st, tasks, lists, tags: [], deleted }
}
const without = (d: Record<string, string>, id: string) => { if (!(id in d)) return d; const c = { ...d }; delete c[id]; return c }

/** 这次改动里她亲手定了重要 / 紧急，就记一笔，AI 不再改四象限 */
const quadStamp = (p: Partial<Task>) => ('important' in p || 'urgent' in p) ? { quadAt: now() } : {}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...seed(),
      tags: [],
      deleted: {},
      addTask: (raw) => {
        const { p, lists } = absorbList(raw, get().lists)
        const task: Task = {
          id: nanoid(8), notes: '', listId: null, done: false, completedAt: null,
          date: null, startMin: null, durationMin: 60, important: false, urgent: false,
          createdAt: new Date().toISOString(), order: Date.now(), ...p, ...quadStamp(raw), updatedAt: now(),
        }
        set({ tasks: [...get().tasks, task], lists, deleted: without(get().deleted, task.id) })  // 撤销删除时要摘掉墓碑
        return task
      },
      updateTask: (id, raw) => {
        const cur = get().tasks.find(t => t.id === id)
        if (!cur) return
        const { p, lists } = absorbList(raw, get().lists)
        set({ tasks: get().tasks.map(t => t.id === id ? { ...t, ...p, ...quadStamp(raw), updatedAt: now() } : t), lists })
      },
      deleteTask: (id) => set({ tasks: get().tasks.filter(t => t.id !== id), deleted: { ...get().deleted, [id]: now() } }),
      toggleDone: (id) => set({
        tasks: get().tasks.map(t => t.id === id
          ? { ...t, done: !t.done, completedAt: !t.done ? new Date().toISOString() : null, updatedAt: now() }
          : t),
      }),
      addFolder: (name) => set({ folders: [...get().folders, { id: nanoid(6), name, order: Date.now(), updatedAt: now() }] }),
      addList: (name, folderId, color) => set({
        lists: [...get().lists, { id: nanoid(6), name, folderId, color: color ?? nextListColor(get().lists), order: Date.now(), updatedAt: now() }],
      }),
      ensureList: (name) => {
        const hit = findList(get().lists, name)
        if (hit) return hit.id
        const l = makeList(get().lists, name.trim())
        set({ lists: [...get().lists, l] })
        return l.id
      },
      updateList: (id, patch) => set({ lists: get().lists.map(l => l.id === id ? { ...l, ...patch, updatedAt: now() } : l) }),
      deleteList: (id) => set({
        lists: get().lists.filter(l => l.id !== id),
        tasks: get().tasks.map(t => t.listId === id ? { ...t, listId: null, updatedAt: now() } : t),
        deleted: { ...get().deleted, [id]: now() },
      }),
      updateFolder: (id, patch) => set({ folders: get().folders.map(f => f.id === id ? { ...f, ...patch, updatedAt: now() } : f) }),
      deleteFolder: (id) => set({
        folders: get().folders.filter(f => f.id !== id),
        lists: get().lists.map(l => l.folderId === id ? { ...l, folderId: null, updatedAt: now() } : l),
        deleted: { ...get().deleted, [id]: now() },
      }),
      saveReflection: (date, patch) => {
        const prev = get().reflections[date] ?? { date, good: '', blocked: '', tomorrow: '', updatedAt: '' }
        set({ reflections: { ...get().reflections, [date]: { ...prev, ...patch, updatedAt: new Date().toISOString() } } })
      },
    }),
    {
      name: 'dayboard-v1',
      version: 4,
      migrate: (persisted, v) => {
        let st = persisted as Partial<State>
        if (v < 2) st = { ...st, ...seed() }
        if (v < 3) {
          // 补上「Work」「Life」两个清单，把对应任务归进去；不动其他数据
          const lists = [...(st.lists ?? [])]
          if (!lists.some(l => l.id === 'l_work')) lists.push({ id: 'l_work', name: 'Work', folderId: null, color: '#5ac8fa', order: Date.now() })
          if (!lists.some(l => l.id === 'l_life')) lists.push({ id: 'l_life', name: 'Life', folderId: null, color: '#af52de', order: Date.now() + 1 })
          const to: Record<string, string> = { 'Team offsite': 'l_work', 'Movie night': 'l_life' }
          st = { ...st, lists, tasks: (st.tasks ?? []).map(t => to[t.title] && !t.listId ? { ...t, listId: to[t.title] } : t) }
        }
        if (v < 4 && st.tasks && st.lists) st = foldTags(st as State)
        return st
      },
    },
  ),
)

export const useListColor = (listId: string | null) =>
  useStore(s => tone(s.lists.find(l => l.id === listId)?.color) ?? 'var(--accent)')
