import { useRef, useState } from 'react'

/* 日程页三个视图（日 / 周 / 月）共用的小零件 */

// 拖完松手那一下浏览器还会补一个 click，250ms 内的点击不当成「打开任务」
let lastDragEnd = 0
export const markDragEnd = () => { lastDragEnd = Date.now() }
export const justDragged = () => Date.now() - lastDragEnd < 250

/** 就地输入：回车加一条并继续输入，Esc 或点别处收起；收起时有字就顺手存掉 */
export function InlineAdd({ onAdd, onClose, placeholder, className = '' }: { onAdd: (t: string) => void; onClose: () => void; placeholder: string; className?: string }) {
  const [v, setV] = useState('')
  const submit = () => { const t = v.trim(); if (t) onAdd(t); setV(''); return !!t }
  return (
    <input autoFocus value={v} onChange={e => setV(e.target.value)} placeholder={placeholder}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); submit() }
        if (e.key === 'Escape') { submit(); onClose() }
      }}
      onBlur={() => { submit(); onClose() }}
      onPointerDown={e => e.stopPropagation()}
      className={`w-full h-[24px] rounded-md px-1.5 text-[12px] bg-surface-2 outline-none ring-2 ring-accent/40 placeholder:text-ink-3 fade-in ${className}`} />
  )
}

/** 新建的块就地起名：回车保存，Esc 或留空就把块删掉 */
export function TitleInput({ onSave, className = '' }: { onSave: (title: string) => void; className?: string }) {
  const [v, setV] = useState('')
  const done = useRef(false)
  const finish = (t: string) => { if (done.current) return; done.current = true; onSave(t.trim()) }
  return (
    <input autoFocus value={v} onChange={e => setV(e.target.value)} placeholder="任务名称"
      onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); finish(v) } if (e.key === 'Escape') finish('') }}
      onBlur={() => finish(v)}
      className={`w-full bg-transparent outline-none placeholder:text-ink-3 ${className}`} />
  )
}

/** 时长说成人话：45 分钟 / 1 小时 / 1 小时 30 分 */
export const fmtDur = (m: number) => {
  const h = Math.floor(m / 60), r = m % 60
  if (!h) return `${r} 分钟`
  return r ? `${h} 小时 ${r} 分` : `${h} 小时`
}
