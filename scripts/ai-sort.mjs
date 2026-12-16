#!/usr/bin/env node
// Dayboard 的 AI 自动分类，跑在这台 Mac 上：不接 API，用本机的 Claude 命令行。
// launchd 每 2 分钟跑一次 scripts/ai-sort.sh，它再调这里。
//
//   node scripts/ai-sort.mjs check            只读：现在一共有几条没分的（安装时用）
//   node scripts/ai-sort.mjs run              有没分的就叫 Claude 分好写回云端；云端没变或没有就直接退出，不花额度
//   node scripts/ai-sort.mjs since now|all    从现在起只分新记的 / 以前记的没分的也算上
//   加 --file 某.json   不连云端，读写这个本地文件（测试用，文件格式 { data, updated_at }）
//   加 --dry            只打印 Claude 的分法，不写回
//
// 「要分」= 没完成、AI 没分过（没有 aiAt），并且缺清单（在收集箱）或缺四象限（没设重要紧急、她也没亲手定过 quadAt）。
// 只补缺的那一样：她用 # 定了清单就只分四象限，在四象限里新建的就只挑清单。每条只分一次，分错了她改回来，不会再被改。
// 连云端要 .env.local 里的 SUPABASE_SECRET_KEY（scripts/install-ai.sh 会让她自己处理，不经别人手）。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.join(ROOT, 'ai')
const PROMPT = path.join(ROOT, 'scripts', 'ai-sort-prompt.md')
const FRESH_MS = 60_000   // 记下或改动不到 1 分钟的先不分，可能还在打字
const BATCH = 30          // 一次最多分 30 条，多的下一轮接着分

const argv = process.argv.slice(2)
const cmd = argv[0]
const flag = n => argv.includes(`--${n}`)
const FILE = flag('file') ? path.resolve(argv[argv.indexOf('--file') + 1]) : null
const DRY = flag('dry')
const STATE = FILE ? FILE + '.state.json' : path.join(DIR, 'state.json')
fs.mkdirSync(DIR, { recursive: true })

const readState = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')) } catch { return {} } }
const writeState = s => fs.writeFileSync(STATE, JSON.stringify(s, null, 2))
const log = (...a) => console.log(new Date().toLocaleString('zh-CN', { hour12: false }), ...a)

function env() {
  const out = {}
  for (const f of ['.env.local', '.env']) {
    const p = path.join(ROOT, f)
    if (!fs.existsSync(p)) continue
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/)
      if (m && !(m[1] in out)) out[m[1]] = m[2]
    }
  }
  return out
}

/** 云端那一行（这个项目只有她一个用户，所以只有一行） */
async function cloud() {
  const E = env()
  if (!E.SUPABASE_SECRET_KEY) { console.error('✗ .env.local 里没有 SUPABASE_SECRET_KEY，先跑 scripts/install-ai.sh'); process.exit(1) }
  if (!E.VITE_SUPABASE_URL) { console.error('✗ .env.local 里没有 VITE_SUPABASE_URL'); process.exit(1) }
  const { createClient } = await import('@supabase/supabase-js')
  const T = () => createClient(E.VITE_SUPABASE_URL, E.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).from('dayboard_state')
  const one = rows => { if (rows.length !== 1) throw new Error(`云端有 ${rows.length} 行，预期只有 1 行`); return rows[0] }
  return {
    stamp: async () => { const { data, error } = await T().select('user_id, updated_at'); if (error) throw error; return one(data) },
    read: async () => { const { data, error } = await T().select('user_id, data, updated_at'); if (error) throw error; return one(data) },
    /** 只有云端还停在 prevAt 时才写，和网页同步用的是同一个规矩；被抢先就返回 null */
    write: async (uid, data, prevAt) => {
      const { data: rows, error } = await T().update({ data, device: 'mac-ai', updated_at: new Date().toISOString() })
        .eq('user_id', uid).eq('updated_at', prevAt).select('updated_at')
      if (error) throw error
      return rows?.length ? rows[0].updated_at : null
    },
  }
}

/** 测试用：读写本地 JSON 文件，不碰云端 */
function local() {
  const load = () => JSON.parse(fs.readFileSync(FILE, 'utf8'))
  return {
    stamp: async () => ({ user_id: 'file', updated_at: load().updated_at }),
    read: async () => ({ user_id: 'file', ...load() }),
    write: async (_uid, data, prevAt) => {
      if (load().updated_at !== prevAt) return null
      const at = new Date().toISOString()
      fs.writeFileSync(FILE, JSON.stringify({ data, updated_at: at }, null, 2))
      return at
    },
  }
}

const stampOf = t => t.updatedAt ?? t.createdAt ?? ''
const needsList = t => t.listId == null
const needsQuad = t => !t.important && !t.urgent && !t.quadAt   // 两个都 false 又没 quadAt = 还没分；她亲手选了「不重要不紧急」会有 quadAt
function unsorted(data, since) {
  const deleted = data.deleted ?? {}
  return (data.tasks ?? []).filter(t => !t.done && t.title?.trim() && !t.aiAt && !deleted[t.id] && (t.createdAt ?? '') >= since
    && (needsList(t) || needsQuad(t)))
}

function buildPrompt(data, batch) {
  const folderName = Object.fromEntries((data.folders ?? []).map(f => [f.id, f.name]))
  const listName = Object.fromEntries((data.lists ?? []).map(l => [l.id, l.name]))
  const lists = (data.lists ?? []).map(l => ({ id: l.id, name: l.name, folder: folderName[l.folderId] ?? undefined }))
  // 她自己分过的任务当例子；AI 分的、她后来没改过的不算，免得照着自己学。
  // 这一批要分的不放进去；只写她定了的那几样（两个都 false 又没 quadAt 的，分不清是她选的还是没分，就不写四象限）
  const inBatch = new Set(batch.map(t => t.id))
  const examples = (data.tasks ?? [])
    .filter(t => t.title?.trim() && !inBatch.has(t.id) && (t.listId || !needsQuad(t)) && (!t.aiAt || stampOf(t) > t.aiAt))
    .sort((a, b) => stampOf(b).localeCompare(stampOf(a))).slice(0, 40)
    .map(t => ({ title: t.title, list: listName[t.listId] ?? undefined, ...(needsQuad(t) ? {} : { important: !!t.important, urgent: !!t.urgent }) }))
  // 她已经定了的那一样带上（fixed），AI 照抄，也能拿来帮着判断另一样
  const tasks = batch.map(t => ({
    id: t.id, title: t.title, notes: t.notes?.slice(0, 200) || undefined, date: t.date ?? undefined,
    fixed: needsList(t) && needsQuad(t) ? undefined
      : needsList(t) ? { important: !!t.important, urgent: !!t.urgent } : { listId: t.listId },
  }))
  const today = new Date().toLocaleDateString('sv-SE')
  return fs.readFileSync(PROMPT, 'utf8') + '\n```json\n' + JSON.stringify({ today, lists, examples, tasks }, null, 1) + '\n```\n'
}

function askClaude(prompt) {
  // 不给任何工具、不连 MCP、不留会话记录：只读题、只出 JSON
  const r = spawnSync('claude', ['-p', '--output-format', 'text', '--effort', 'low', '--strict-mcp-config', '--no-session-persistence', '--tools', ''],
    { input: prompt, cwd: DIR, encoding: 'utf8', timeout: 5 * 60_000, maxBuffer: 10 << 20 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`claude 退出码 ${r.status}：${(r.stderr || r.stdout || '').trim().slice(0, 400)}`)
  return r.stdout
}

/** 只收合法的值：清单 id 必须存在；没给到的任务按原样（只记一笔分过了）。2026-12-16 起标签并进清单，不再分标签 */
function parse(out, batch, data) {
  if (process.env.AI_SORT_DEBUG) console.error(out)
  const m = out.match(/\[[\s\S]*\]/)
  if (!m) throw new Error('Claude 没给出 JSON：' + out.slice(0, 300))
  const arr = JSON.parse(m[0])
  const lists = new Set((data.lists ?? []).map(l => l.id))
  const res = new Map(batch.map(t => [t.id, { listId: null, important: false, urgent: false }]))
  for (const r of Array.isArray(arr) ? arr : []) {
    if (!r || !res.has(r.id)) continue
    res.set(r.id, {
      listId: lists.has(r.listId) ? r.listId : null,
      important: r.important === true, urgent: r.urgent === true,
    })
  }
  return res
}

/** 写回：期间她改过的那条就不动；被别的设备抢先写了就重读再来 */
async function apply(db, seen, res) {
  for (let i = 0; i < 4; i++) {
    const row = await db.read()
    const at = new Date().toISOString()
    let n = 0
    const tasks = (row.data.tasks ?? []).map(t => {
      const r = res.get(t.id)
      if (!r || seen.get(t.id) !== stampOf(t) || t.aiAt || !(needsList(t) || needsQuad(t))) return t
      n++
      // 只补缺的：她定了的清单、四象限原样留着
      const patch = {}
      if (needsList(t)) patch.listId = r.listId
      if (needsQuad(t)) { patch.important = r.important; patch.urgent = r.urgent }
      return { ...t, ...patch, aiAt: at, updatedAt: at }
    })
    if (!n) return { n, at: row.updated_at }
    const newAt = await db.write(row.user_id, { ...row.data, tasks }, row.updated_at)
    if (newAt) return { n, at: newAt }
  }
  throw new Error('写回时一直被别的设备抢先，下一轮再试')
}

function describe(data, batch, res) {
  const listName = Object.fromEntries((data.lists ?? []).map(l => [l.id, l.name]))
  return batch.map(t => {
    const r = res.get(t.id)
    const imp = needsQuad(t) ? r.important : t.important, urg = needsQuad(t) ? r.urgent : t.urgent
    const q = imp ? (urg ? '重要紧急' : '重要不紧急') : (urg ? '不重要但紧急' : '不重要不紧急')
    const list = needsList(t) ? (listName[r.listId] ?? '收集箱') : `${listName[t.listId]}（她定的）`
    return `  ${t.title} → ${list}，${q}${needsQuad(t) ? '' : '（她定的）'}`
  }).join('\n')
}

const db = FILE ? local() : await cloud()

if (cmd === 'check') {
  console.log(unsorted((await db.read()).data, '').length)
} else if (cmd === 'since') {
  const st = readState()
  st.since = argv[1] === 'all' ? '' : new Date().toISOString()
  delete st.lastSeenAt   // 下一轮重新看一遍
  writeState(st)
  console.log(st.since ? '从现在起只分新记的任务' : '以前记的、没分的也会分')
} else if (cmd === 'run') {
  const st = readState()
  if (st.since == null) { st.since = new Date().toISOString(); writeState(st) }
  // 连着失败 3 次，就改成一小时试一次，免得一直花额度
  if (st.failures >= 3 && Date.now() - Date.parse(st.failedAt) < 3600_000) process.exit(0)
  try {
    const s = await db.stamp()
    if (s.updated_at === st.lastSeenAt && !st.waiting) process.exit(0)   // 云端没变：不读数据，不叫 Claude
    const row = await db.read()
    const all = unsorted(row.data, st.since)
    const nowMs = Date.now()
    const batch = all.filter(t => nowMs - Date.parse(stampOf(t)) >= FRESH_MS).slice(0, BATCH)
    st.waiting = all.length > batch.length   // 还有太新的或超过一批的，下一轮接着看
    if (!batch.length) { st.lastSeenAt = row.updated_at; writeState(st); process.exit(0) }

    log(`有 ${batch.length} 条要分`)
    const res = parse(askClaude(buildPrompt(row.data, batch)), batch, row.data)
    console.log(describe(row.data, batch, res))
    if (DRY) process.exit(0)
    const { n, at } = await apply(db, new Map(batch.map(t => [t.id, stampOf(t)])), res)
    st.lastSeenAt = at
    st.failures = 0
    writeState(st)
    log(`已写回 ${n} 条`)
  } catch (e) {
    st.failures = (st.failures ?? 0) + 1
    st.failedAt = new Date().toISOString()
    writeState(st)
    log('✗', e.message)
    process.exit(1)
  }
} else {
  console.error('用法：node scripts/ai-sort.mjs check | run | since now|all  [--file x.json] [--dry]')
  process.exit(1)
}
