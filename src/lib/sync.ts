import { useEffect, useState } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { nanoid } from 'nanoid'
import { useStore, foldTags } from '../store'
import { syncOnce, type Snapshot, type SyncDb } from './merge'

/**
 * 云同步：整份数据存成一行 JSON，但按条合并（规则见 merge.ts），任何一台设备都不会盖掉别的设备。
 * 开发环境（npm run dev）永远不连云端，改代码、跑测试都碰不到真实数据。
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabase: SupabaseClient | null = !import.meta.env.DEV && url && key ? createClient(url, key) : null
export const syncConfigured = !!supabase

export type SyncStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'error'

const LS_SYNCED = 'dayboard-synced-at'   // 这台设备连上过云端的标记
const LS_DIRTY = 'dayboard-dirty'         // 本地有没推上去的改动
const LS_BACKUP = 'dayboard-backup'       // 第一次连云端前的本地副本，留最近 3 份
const DEVICE = (() => { try { let d = localStorage.getItem('dayboard-device'); if (!d) { d = nanoid(6); localStorage.setItem('dayboard-device', d) } return d } catch { return nanoid(6) } })()

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* 无痕模式 */ } },
}
const snapshot = () => { const s = useStore.getState(); return { tasks: s.tasks, lists: s.lists, folders: s.folders, tags: s.tags, reflections: s.reflections, deleted: s.deleted } as unknown as Snapshot }

let applyingRemote = false
let status: SyncStatus = supabase ? 'signed-out' : 'off'
let session: Session | null = null
const listeners = new Set<() => void>()
const setStatus = (s: SyncStatus) => { status = s; listeners.forEach(l => l()) }

function applyLocal(data: Snapshot) {
  applyingRemote = true
  useStore.setState({ tasks: data.tasks, lists: data.lists, folders: data.folders, tags: data.tags ?? [], reflections: data.reflections ?? {}, deleted: data.deleted ?? {} } as unknown as Partial<ReturnType<typeof useStore.getState>>)
  applyingRemote = false
}

function backup() {
  try {
    const all = JSON.parse(ls.get(LS_BACKUP) ?? '[]') as unknown[]
    ls.set(LS_BACKUP, JSON.stringify([{ at: new Date().toISOString(), data: snapshot() }, ...all].slice(0, 3)))
  } catch { /* 备份失败不影响同步 */ }
}

const db = (userId: string): SyncDb => ({
  read: async () => {
    const { data, error } = await supabase!.from('dayboard_state').select('data, updated_at').eq('user_id', userId).maybeSingle()
    if (error) throw error
    return data as { data: Snapshot; updated_at: string } | null
  },
  insert: async (data) => {
    const { error } = await supabase!.from('dayboard_state').insert({ user_id: userId, data, device: DEVICE, updated_at: new Date().toISOString() })
    if (error) throw error
  },
  replace: async (data, prevAt) => {
    const { data: rows, error } = await supabase!.from('dayboard_state')
      .update({ data, device: DEVICE, updated_at: new Date().toISOString() })
      .eq('user_id', userId).eq('updated_at', prevAt).select('user_id')
    if (error) throw error
    return (rows?.length ?? 0) > 0
  },
})

let running = false, again = false, edits = 0
let timer: number | null = null
let retry: number | null = null

async function sync() {
  if (!supabase || !session) return
  if (running) { again = true; return }
  running = true
  if (retry) { clearTimeout(retry); retry = null }
  setStatus('syncing')
  const seen = edits
  try {
    const firstLink = !ls.get(LS_SYNCED)
    if (firstLink) backup()
    await syncOnce(db(session.user.id), { getLocal: snapshot, applyLocal, firstLink, normalize: s => foldTags(s as never) as Snapshot })
    ls.set(LS_SYNCED, new Date().toISOString())
    if (edits === seen) ls.set(LS_DIRTY, '0')    // 同步途中又改了就保持脏标记，下面再来一轮
    setStatus('synced')
  } catch (e) {
    console.error('[sync]', e)
    setStatus('error')
    retry = window.setTimeout(sync, 15_000)      // 改动都还在本机，过一会儿再试
  } finally {
    running = false
    if (again || edits !== seen) { again = false; void sync() }
  }
}

let started = false
export function startSync() {
  if (!supabase || started) return
  started = true
  void navigator.storage?.persist?.()   // 请浏览器别在空间紧张时清掉本地数据

  // 本地每次改动 → 标脏 → 很快推上去
  useStore.subscribe((s, prev) => {
    if (applyingRemote) return
    if (s.tasks === prev.tasks && s.lists === prev.lists && s.folders === prev.folders && s.reflections === prev.reflections && s.deleted === prev.deleted) return
    edits++
    ls.set(LS_DIRTY, '1')
    if (!session) return
    if (timer) clearTimeout(timer)
    timer = window.setTimeout(sync, 400)
  })

  let channel: ReturnType<SupabaseClient['channel']> | null = null
  const onSession = (s: Session | null) => {
    session = s
    channel?.unsubscribe(); channel = null
    if (!s) { setStatus('signed-out'); return }
    void sync()
    // 另一台设备推了 → 实时收到
    channel = supabase!.channel('dayboard-' + s.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dayboard_state', filter: `user_id=eq.${s.user.id}` }, (p) => {
        const row = p.new as { device?: string } | undefined
        if (row && row.device !== DEVICE) void sync()
      })
      .subscribe()
  }
  supabase.auth.getSession().then(({ data }) => onSession(data.session))
  supabase.auth.onAuthStateChange((_e, s) => { if (s?.access_token !== session?.access_token) onSession(s) })

  // 切回来重新拉；切走、关页面前立刻推，不等防抖（手机切后台后可能马上被系统杀掉）
  document.addEventListener('visibilitychange', () => { void sync() })
  window.addEventListener('pagehide', () => { if (ls.get(LS_DIRTY) === '1') void sync() })
  window.addEventListener('online', () => { void sync() })
}

export async function signIn(email: string) {
  if (!supabase) return { error: '还没配置 Supabase' }
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
  return { error: error?.message ?? null }
}
/**
 * 从手机主屏幕图标打开时，邮件里的链接会跳到 Safari，登录不到这个图标里。
 * 所以允许把链接拷贝回来粘贴，直接用链接里的 token 登录。
 */
export async function signInWithLink(text: string) {
  if (!supabase) return { error: '还没配置 Supabase' }
  let token: string | null = null, type: string | null = null
  try { const u = new URL(text.trim()); token = u.searchParams.get('token'); type = u.searchParams.get('type') } catch { /* 下面统一报错 */ }
  if (!token) return { error: '这不是邮件里的登录链接' }
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: (type === 'signup' ? 'signup' : 'magiclink') })
  return { error: error?.message ?? null }
}
export async function signOut() { await supabase?.auth.signOut() }

/** 邮箱 + 密码登录：不用等邮件 */
export async function signInPassword(email: string, password: string) {
  if (!supabase) return { error: '还没配置 Supabase' }
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (!error) return { error: null }
  if (/invalid login credentials/i.test(error.message)) return { error: '邮箱或密码不对（还没设过密码的话，先用邮件链接登录一次再设）' }
  if (/not confirmed/i.test(error.message)) return { error: '这个邮箱还没验证过' }
  return { error: error.message }
}
/** 已登录时设置或修改密码，不需要邮件 */
export async function setPassword(password: string) {
  if (!supabase) return { error: '还没配置 Supabase' }
  const { error } = await supabase.auth.updateUser({ password })
  if (!error) return { error: null }
  if (/same/i.test(error.message)) return { error: '跟原来的密码一样' }
  if (/at least|weak|short/i.test(error.message)) return { error: '密码太短，至少 6 位' }
  return { error: error.message }
}

export function useSync() {
  const [, force] = useState(0)
  useEffect(() => { const l = () => force(x => x + 1); listeners.add(l); return () => { listeners.delete(l) } }, [])
  return { status, email: session?.user.email ?? null }
}
