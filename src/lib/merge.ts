/**
 * 同步的核心规则，不碰网络也不碰界面。原则：任何一边的数据都不能被另一边整份盖掉。
 * 按条合并：同一条取 updatedAt 新的，只在一边有的都留下，删除靠墓碑（deleted）传播。
 */
type Rec = { id: string; updatedAt?: string }
export type Snapshot = {
  tasks: (Rec & { createdAt?: string; title?: string; important?: boolean; urgent?: boolean; done?: boolean; startMin?: number | null; listId?: string | null })[]
  lists: Rec[]
  folders: Rec[]
  tags?: Rec[]       // 旧版本写的云端数据没有这一项
  reflections: Record<string, { updatedAt?: string }>
  deleted: Record<string, string>
  claimed?: boolean   // 云端这份已经是真实数据，不再当作没动过的初始数据
}

function mergeRecs<T extends Rec>(a: T[], b: T[], deleted: Record<string, string>): T[] {
  const remote = new Map(b.map(r => [r.id, r]))
  const out: T[] = []
  for (const l of a) {
    const r = remote.get(l.id)
    remote.delete(l.id)
    out.push(r && (r.updatedAt ?? '') >= (l.updatedAt ?? '') ? r : l)   // 一样新时信云端
  }
  out.push(...remote.values())
  return out.filter(r => !(deleted[r.id] && deleted[r.id] >= (r.updatedAt ?? '')))
}

export function merge(local: Snapshot, remote: Snapshot): Snapshot {
  const deleted = { ...(remote.deleted ?? {}) }
  for (const [id, at] of Object.entries(local.deleted ?? {})) if (at > (deleted[id] ?? '')) deleted[id] = at
  const reflections = { ...(remote.reflections ?? {}) }
  for (const [k, v] of Object.entries(local.reflections ?? {})) if ((v.updatedAt ?? '') > (reflections[k]?.updatedAt ?? '')) reflections[k] = v
  return {
    tasks: mergeRecs(local.tasks ?? [], remote.tasks ?? [], deleted),
    lists: mergeRecs(local.lists ?? [], remote.lists ?? [], deleted),
    folders: mergeRecs(local.folders ?? [], remote.folders ?? [], deleted),
    tags: mergeRecs(local.tags ?? [], remote.tags ?? [], deleted),
    reflections, deleted,
  }
}

/** 初始数据的特征：所有任务同一时刻生成，而且从没被新版本改过 */
export const looksSeed = (s: Snapshot) =>
  (s.tasks ?? []).length > 0 && new Set(s.tasks.map(t => t.createdAt)).size === 1 && s.tasks.every(t => !t.updatedAt)

const seedKey = (s: Snapshot) => s.tasks.map(t => [t.title, t.important, t.urgent, t.done, t.startMin, t.listId].join('|')).sort().join('\n')

/** 这台设备第一次连上云端 */
export function mergeFirstLink(local: Snapshot, remote: Snapshot): Snapshot {
  if (!remote.claimed && looksSeed(remote)) {
    // 云端还是注册时的初始数据：本地动过就以本地为准，没动过就直接用云端
    return looksSeed(local) && seedKey(local) === seedKey(remote) ? remote : local
  }
  return looksSeed(local) ? remote : merge(local, remote)
}

/** 排除键顺序和数组顺序的影响（数据库存 jsonb 后键的顺序会变） */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, canon(x)]))
  return v
}
export const sameData = (a: Snapshot, b: Snapshot) => {
  const pick = (s: Snapshot) => JSON.stringify(canon({ tasks: s.tasks ?? [], lists: s.lists ?? [], folders: s.folders ?? [], tags: s.tags ?? [], reflections: s.reflections ?? {}, deleted: s.deleted ?? {} }))
  return pick(a) === pick(b)
}

export type SyncDb = {
  read: () => Promise<{ data: Snapshot; updated_at: string } | null>
  insert: (data: Snapshot) => Promise<void>
  /** 只有云端还停在 prevAt 时才写入；被别的设备抢先就返回 false */
  replace: (data: Snapshot, prevAt: string) => Promise<boolean>
}
export type SyncIO = {
  getLocal: () => Snapshot; applyLocal: (s: Snapshot) => void; firstLink: boolean
  /** 合并后、写回前整理一遍数据（比如把旧版本设备写进来的标签折进清单）；必须重复跑结果不变 */
  normalize?: (s: Snapshot) => Snapshot
}

/** 一次完整同步：读云端 → 合并 → 更新本地 → 写回；写的时候被抢先就重来，不覆盖对方 */
export async function syncOnce(db: SyncDb, io: SyncIO) {
  for (let i = 0; i < 4; i++) {
    const row = await db.read()
    const local = io.getLocal()   // 必须在 await 之后取，等网络时新加的不能丢
    if (!row) { await db.insert({ ...local, claimed: !looksSeed(local) }); return }
    const raw = io.firstLink ? mergeFirstLink(local, row.data) : merge(local, row.data)
    const merged = io.normalize ? io.normalize(raw) : raw
    if (!sameData(merged, local)) io.applyLocal(merged)
    if (sameData(merged, row.data)) return
    if (await db.replace({ ...merged, claimed: true }, row.updated_at)) return
  }
  throw new Error('同步冲突重试过多')
}
