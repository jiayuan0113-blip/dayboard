import { useState, type RefObject } from 'react'
import { useStore, previewListColor } from '../store'
import { chipStyle, tagTokenAt, takeDoneTags } from '../lib/tags'
import { XIcon, PlusIcon } from '@phosphor-icons/react'
import { tone } from '../lib/palette'

/** 清单胶囊：浅色底、同色压深的字（2026-12-16 她要「清单可以像标签一样 不要单纯是一个文字」） */
export function ListChip({ name, color, onRemove, size = 'sm' }: { name: string; color: string; onRemove?: () => void; size?: 'sm' | 'md' }) {
  return (
    <span className={`inline-flex items-center gap-0.5 shrink-0 rounded-full font-medium max-w-[120px] ${size === 'sm' ? 'h-[18px] px-1.5 text-[11px]' : 'h-6 pl-2 pr-1.5 text-[12px]'}`} style={chipStyle(color)}>
      <span className="truncate">{name}</span>
      {onRemove && (
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={e => { e.stopPropagation(); onRemove() }} aria-label={`去掉 ${name}`}
          className="w-4 h-4 -mr-0.5 rounded-full flex items-center justify-center opacity-60 hover:opacity-100"><XIcon size={10} weight="bold" /></button>
      )}
    </span>
  )
}

/** 任务所在清单的胶囊；在收集箱就什么都不显示 */
export function TaskListChip({ listId }: { listId: string | null }) {
  const list = useStore(s => s.lists.find(l => l.id === listId))
  return list ? <ListChip name={list.name} color={tone(list.color)} /> : null
}

type Field = HTMLInputElement | HTMLTextAreaElement

/**
 * 输入框里的 # 选清单：
 * - 打 # 就弹出已有清单，接着打字会多一行「新建」；上下键选，回车或 Tab 选中，Esc 关掉
 * - 选中、或者打完名字按空格，就从文字里拿出来交给 onPick（变成胶囊或直接改任务的清单）
 * - 中文输入法拼字时不动
 */
export function useListTyping({ text, setText, ref, onPick, current }: {
  text: string; setText: (v: string) => void; ref: RefObject<Field | null>; onPick: (name: string) => void; current?: string | null
}) {
  const lists = useStore(s => s.lists)
  const [caret, setCaret] = useState(0)
  const [idx, setIdx] = useState(0)
  const [closedAt, setClosedAt] = useState<string | null>(null)
  const tok = tagTokenAt(text, caret)
  const q = tok?.query ?? '', ql = q.toLowerCase().replace(/\s+/g, '')
  const flat = (n: string) => n.toLowerCase().replace(/\s+/g, '')

  type Item = { name: string; color: string; isNew?: boolean }
  let items: Item[] = []
  if (tok && closedAt !== text) {
    items = lists
      .filter(l => flat(l.name).includes(ql) && l.name !== current)
      .sort((a, b) => Number(!flat(a.name).startsWith(ql)) - Number(!flat(b.name).startsWith(ql)) || a.order - b.order)
      .slice(0, 6).map(l => ({ name: l.name, color: tone(l.color) }))
    if (q && !lists.some(l => flat(l.name) === ql)) items.push({ name: q, color: previewListColor(lists, q), isNew: true })
  }
  const cur = Math.min(idx, Math.max(items.length - 1, 0))
  /** 打完按空格时：名字对得上就用那个清单；只有一个清单的名字里含这几个字也用那个（打 #side 空格 → 「Side project」）；都不是才算新清单 */
  const resolve = (n: string) => {
    const exact = lists.find(l => flat(l.name) === flat(n))
    if (exact) return exact.name
    const hits = lists.filter(l => flat(l.name).includes(flat(n)))
    return hits.length === 1 ? hits[0].name : n
  }

  const place = (c: number) => requestAnimationFrame(() => { const el = ref.current; if (el && document.activeElement === el) el.setSelectionRange(c, c) })
  const pick = (name: string) => {
    onPick(name); setIdx(0)
    if (!tok) return
    const head = text.slice(0, tok.start), after = text.slice(caret).replace(/^\S*/, '').trimStart()
    setText(head + after); setCaret(head.length); place(head.length)
  }

  const onChange = (e: React.ChangeEvent<Field>) => {
    let v = e.target.value, c = e.target.selectionStart ?? v.length
    if (!(e.nativeEvent as InputEvent).isComposing) {
      const r = takeDoneTags(v, c)
      if (r.tags.length) { onPick(resolve(r.tags[r.tags.length - 1])); v = r.text; c = Math.min(r.caret, v.length); place(c) }
    }
    setText(v); setCaret(c)
  }
  const track = () => setCaret(ref.current?.selectionStart ?? text.length)

  /** 先给它处理按键；返回 true 表示已经处理了（包括输入法拼字中的回车） */
  const onKey = (e: React.KeyboardEvent): boolean => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return true
    if (!items.length) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setIdx((cur + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length); return true }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[cur].name); return true }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setClosedAt(text); return true }
    return false
  }

  const menu = (placement: 'below' | 'above' = 'below') => items.length > 0 && (
    <div className={`absolute left-0 z-50 min-w-[180px] w-full max-w-[280px] rounded-xl bg-surface border border-line p-1 fade-in ${placement === 'below' ? 'top-full mt-1' : 'bottom-full mb-1'}`} style={{ boxShadow: 'var(--shadow)' }}>
      {items.map((t, i) => (
        <button key={(t.isNew ? '+' : '') + t.name} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(t.name)} onMouseEnter={() => setIdx(i)}
          className={`w-full flex items-center gap-2 h-8 px-2.5 rounded-lg text-[13px] text-left ${i === cur ? 'bg-surface-2' : ''}`}>
          {t.isNew ? <PlusIcon size={13} weight="bold" className="shrink-0" /> : <i className="w-2 h-2 mx-[2.5px] rounded-full shrink-0" style={{ background: t.color }} />}
          <span className="truncate flex-1">{t.name}</span>
          {t.isNew && <span className="text-[11px] text-ink-3">新建清单</span>}
        </button>
      ))}
    </div>
  )
  return { onChange, onKey, track, menu }
}
