import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { todayStr, humanDate, daysFromToday, fmtDate } from '../lib/time'
import { useViewDate } from '../lib/viewDate'
import { PlusIcon } from '@phosphor-icons/react'
import { ListChip, useListTyping } from './ListChip'
import { previewListColor } from '../store'

/** 键盘弹起时，可视区域底边离屏幕底边多远（iOS 键盘不会缩小布局视口） */
function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const h = () => setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    vv.addEventListener('resize', h); vv.addEventListener('scroll', h)
    return () => { vv.removeEventListener('resize', h); vv.removeEventListener('scroll', h) }
  }, [])
  return inset
}

/**
 * 手机每页右下角的加号：点开直接输入，回车加一条并继续输入。
 * 日程页加到正在看的那天（日视图、手机月视图选中的那天；周视图是今天），其他页加到收集箱。输入框常驻（只是隐藏），
 * 这样点按钮时能在同一次触摸里聚焦，iOS 才会弹出键盘。
 */
export function QuickCapture({ toToday }: { toToday: boolean }) {
  const addTask = useStore(s => s.addTask)
  const [open, setOpen] = useState(false)
  const [v, setV] = useState('')
  const [added, setAdded] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const inset = useKeyboardInset()
  const [chip, setChip] = useState<string | null>(null)
  const lists = useStore(s => s.lists)
  const tag = useListTyping({ text: v, setText: setV, ref: input, onPick: setChip, current: chip })
  const viewDate = useViewDate(s => s.date)
  const target = viewDate ?? todayStr()
  const dayLabel = Math.abs(daysFromToday(target)) <= 1 ? humanDate(target) : fmtDate(target, 'M月d日 EEE')

  const show = () => { setOpen(true); setAdded(0); input.current?.focus() }
  const hide = () => { const t = v.trim(); if (t) add(t); setV(''); setChip(null); setOpen(false); input.current?.blur() }
  const add = (t: string) => { const title = chip ? `${t} #${chip.replace(/\s+/g, '')}` : t; addTask(toToday ? { title, date: target } : { title }); setAdded(n => n + 1) }
  const submit = () => { const t = v.trim(); if (!t) return; add(t); setV('') }   // 清单胶囊留着，连着记的几条都放进同一个清单

  return (
    <>
      <button onClick={show} aria-label="添加任务"
        className={`absolute right-4 bottom-4 z-20 w-[52px] h-[52px] rounded-full bg-accent text-white flex items-center justify-center pressable transition-opacity ${open ? 'opacity-0 pointer-events-none' : ''}`}
        style={{ boxShadow: '0 4px 14px color-mix(in srgb, var(--accent) 40%, transparent)' }}>
        <PlusIcon size={24} weight="bold" />
      </button>
      <div className={`fixed inset-0 z-[60] ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
        <div onClick={hide} className={`absolute inset-0 bg-black/30 transition-opacity duration-150 ${open ? 'opacity-100' : 'opacity-0'}`} />
        <div className={`absolute left-0 right-0 bg-surface rounded-t-2xl px-4 pt-3 pb-3 transition-[opacity,transform] duration-200 ${open ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
          style={{ bottom: inset, boxShadow: 'var(--shadow)', paddingBottom: inset ? 12 : 'calc(12px + env(safe-area-inset-bottom))' }}>
          <div className="flex items-center justify-between h-6 mb-2 text-[12px]">
            <span className="flex items-center gap-1.5 text-ink-3">{toToday ? `添加到${dayLabel.length > 2 ? ' ' : ''}${dayLabel}` : '添加到收集箱'}
              {added > 0 && <span className="h-5 px-2 rounded-full bg-accent-soft text-accent font-medium flex items-center tabular-nums">已加 {added}</span>}</span>
            <button onClick={hide} className="text-accent font-medium h-full px-1">完成</button>
          </div>
          <div className="relative flex items-center gap-1.5 h-11 px-3 rounded-xl bg-surface-2">
          {chip && <ListChip name={chip} size="md" color={previewListColor(lists, chip)} onRemove={() => setChip(null)} />}
          <input ref={input} value={v} onChange={tag.onChange} onSelect={tag.track} enterKeyHint="done"
            onKeyDown={e => {
              if (tag.onKey(e)) return
              if (e.key === 'Backspace' && !v && chip) { setChip(null); return }
              if (e.key === 'Enter') submit(); if (e.key === 'Escape') hide()
            }}
            placeholder={chip ? '' : '准备做什么？'}
            className="flex-1 min-w-0 h-full bg-transparent outline-none text-[16px] placeholder:text-ink-3" />
          {tag.menu('above')}
          </div>
        </div>
      </div>
    </>
  )
}
