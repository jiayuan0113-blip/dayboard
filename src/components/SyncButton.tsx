import { useEffect, useState } from 'react'
import { CloudIcon } from '@phosphor-icons/react'
import { setPassword, signIn, signInPassword, signInWithLink, signOut, useSync } from '../lib/sync'

const LABEL: Record<string, string> = { off: '未开启云同步', 'signed-out': '未登录', syncing: '同步中…', synced: '已同步', error: '同步出错' }
const DOT: Record<string, string> = { off: 'var(--text-3)', 'signed-out': 'var(--text-3)', syncing: 'var(--orange)', synced: 'var(--green)', error: 'var(--red)' }

const field = 'w-full h-9 px-3 rounded-lg bg-surface-2 outline-none text-[14px] placeholder:text-ink-3'

/** 登录表单：默认邮箱 + 密码；邮件链接留作备用（没设过密码、忘了密码时用） */
function LoginForm() {
  const [mode, setMode] = useState<'password' | 'link'>('password')
  const [input, setInput] = useState('')
  const [pw, setPw] = useState('')
  const [link, setLink] = useState('')
  const [sent, setSent] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const login = async () => {
    if (!input.includes('@')) { setMsg('邮箱格式不对'); return }
    if (!pw) { setMsg('请输入密码'); return }
    setMsg('登录中…')
    const { error } = await signInPassword(input.trim(), pw)
    setMsg(error)
  }
  const send = async () => {
    if (!input.includes('@')) { setMsg('邮箱格式不对'); return }
    setMsg('发送中…')
    const { error } = await signIn(input.trim())
    if (error) { setMsg(`发送失败：${error}`); return }
    setSent(true); setMsg('登录链接已发到邮箱，没看到就翻一下垃圾邮件')
  }
  const useLink = async () => {
    setMsg('登录中…')
    const { error } = await signInWithLink(link)
    setMsg(error ? `登录失败：${error}` : null)
  }
  return (
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (mode === 'password') login(); else send() }}>
      <p className="text-[12px] text-ink-2 leading-5">手机和电脑用同一个账号，数据就是同一份。第一次登录不会清掉这台设备上的数据。</p>
      <input value={input} onChange={e => setInput(e.target.value)} placeholder="邮箱" type="email" name="email" autoComplete="username" autoCapitalize="off" className={field} />
      {mode === 'password' ? (
        <>
          <input value={pw} onChange={e => setPw(e.target.value)} placeholder="密码" type="password" name="password" autoComplete="current-password" className={field} />
          <button type="submit" className="w-full h-9 rounded-lg bg-accent text-white text-[13px] font-medium pressable">登录</button>
          <button type="button" onClick={() => { setMode('link'); setMsg(null) }} className="w-full text-[12px] text-ink-3 h-6">没设过密码？用邮件链接登录</button>
        </>
      ) : (
        <>
          <button type="submit" className="w-full h-9 rounded-lg bg-accent text-white text-[13px] font-medium pressable">发送登录链接</button>
          {sent && (
            <>
              <p className="text-[12px] text-ink-2 leading-5">在浏览器里用的，直接点邮件里的链接。从主屏幕图标打开的，长按链接拷贝，粘贴到这里：</p>
              <input value={link} onChange={e => setLink(e.target.value)} placeholder="粘贴登录链接" className={field} />
              <button type="button" onClick={useLink} disabled={!link.trim()} className="w-full h-9 rounded-lg bg-surface-2 text-[13px] font-medium disabled:opacity-50 pressable">用这个链接登录</button>
            </>
          )}
          <button type="button" onClick={() => { setMode('password'); setMsg(null) }} className="w-full text-[12px] text-ink-3 h-6">用密码登录</button>
        </>
      )}
      {msg && <p className="text-[12px] text-ink-2 leading-5">{msg}</p>}
    </form>
  )
}

/** 已登录时设置/修改密码：之后别的设备就能用密码登录 */
function PasswordForm({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const save = async () => {
    if (pw.length < 6) { setMsg('至少 6 位'); return }
    setMsg('保存中…')
    const { error } = await setPassword(pw)
    if (error) { setMsg(error); return }
    setPw(''); setOpen(false); setMsg('密码已设好，其他设备用邮箱 + 这个密码登录')
  }
  return (
    <div className="space-y-2">
      {open ? (
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); save() }}>
          {/* 让钥匙串/密码管理器把新密码记在这个邮箱名下 */}
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <input value={pw} onChange={e => setPw(e.target.value)} placeholder="新密码（至少 6 位）" type="password" name="new-password" autoComplete="new-password" autoFocus className={field} />
          <button type="submit" className="w-full h-9 rounded-lg bg-accent text-white text-[13px] font-medium pressable">保存密码</button>
        </form>
      ) : (
        <button onClick={() => { setOpen(true); setMsg(null) }} className="w-full h-9 rounded-lg bg-surface-2 text-[13px] text-ink pressable">设置密码</button>
      )}
      {msg && <p className="text-[12px] text-ink-2 leading-5">{msg}</p>}
    </div>
  )
}

/** 底部提示条：没登录或同步失败时一直显示，否则手机上根本看不出数据没有备份 */
export function SyncBanner() {
  const { status } = useSync()
  const [open, setOpen] = useState(false)
  useEffect(() => { if (status !== 'signed-out') setOpen(false) }, [status])
  if (status !== 'signed-out' && status !== 'error') return null
  return (
    <div className="shrink-0 border-t border-line bg-surface">
      <div className="flex items-center gap-2 h-9 px-4 text-[12px]">
        <i className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: status === 'error' ? 'var(--red)' : 'var(--orange)' }} />
        <span className="flex-1 truncate text-ink-2">{status === 'error' ? '同步失败，改动保留在本机，会自动重试' : '未登录：数据只存在这台设备上'}</span>
        {status === 'signed-out' && <button onClick={() => setOpen(o => !o)} className="text-accent font-medium shrink-0 h-full">{open ? '收起' : '登录'}</button>}
      </div>
      {open && <div className="px-4 pb-3"><LoginForm /></div>}
    </div>
  )
}

/** 云朵按钮：点开看同步状态、登录、退出 */
export function SyncButton({ compact = false }: { compact?: boolean }) {
  const { status, email } = useSync()
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)} title={LABEL[status]}
        className={`relative flex items-center justify-center rounded-xl text-ink-2 hover:bg-surface-2 pressable ${compact ? 'w-8 h-8' : 'w-11 h-11'}`}>
        <CloudIcon size={compact ? 20 : 23} />
        <i className="absolute right-1.5 bottom-1.5 w-2 h-2 rounded-full border-2 border-surface" style={{ background: DOT[status] }} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setOpen(false)} />
          <div className={`absolute z-[91] w-[260px] p-4 rounded-2xl bg-surface border border-line fade-in ${compact ? 'right-0 top-10' : 'left-14 bottom-0'}`} style={{ boxShadow: 'var(--shadow)' }}>
            <div className="flex items-center gap-2 text-[14px] font-semibold"><i className="w-2 h-2 rounded-full" style={{ background: DOT[status] }} />{LABEL[status]}</div>
            {status === 'off' && <p className="text-[12px] text-ink-2 mt-2 leading-5">数据目前只存在这台设备上。配置 Supabase 后就能在手机和电脑之间同步。</p>}
            {status === 'signed-out' && <div className="mt-3"><LoginForm /></div>}
            {email && (
              <div className="mt-3 space-y-2">
                <p className="text-[12px] text-ink-2 truncate">{email}</p>
                <PasswordForm email={email} />
                <button onClick={() => { signOut(); setOpen(false) }} className="w-full h-9 rounded-lg bg-surface-2 text-[13px] text-ink-2 pressable">退出登录</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
