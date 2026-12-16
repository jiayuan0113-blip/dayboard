import { useRef, useState } from 'react'
import { PlusIcon } from '@phosphor-icons/react'
import { ListChip, useListTyping } from './ListChip'
import { useStore, previewListColor } from '../store'

/**
 * 加任务的输入框。打 #名字 选清单：选中或按空格后变成框里的彩色胶囊，退格键删掉。
 * onAdd 拿到的是「标题 #清单名」（清单名去掉空格），由 store 按名字找清单、没有就建。
 */
export function QuickAdd({ onAdd, placeholder = '添加任务', autoFocus = false, className = '', onBlur, onCard = false }: { onAdd: (title: string) => void; placeholder?: string; autoFocus?: boolean; className?: string; onBlur?: () => void; onCard?: boolean }) {
  const [v, setV] = useState('')
  const [chip, setChip] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  const lists = useStore(s => s.lists)
  const tag = useListTyping({ text: v, setText: setV, ref, onPick: setChip, current: chip })
  const submit = () => { const t = v.trim(); if (!t) return; onAdd(chip ? `${t} #${chip.replace(/\s+/g, '')}` : t); setV(''); setChip(null) }
  return (
    <div className={`relative flex items-center gap-2 rounded-xl ${onCard ? 'bg-surface-2' : 'bg-surface'} px-3 h-10 focus-within:ring-2 focus-within:ring-accent/40 transition-shadow ${className}`}>
      <PlusIcon size={16} weight="bold" className="text-accent shrink-0" />
      {chip && <ListChip name={chip} color={previewListColor(lists, chip)} onRemove={() => setChip(null)} />}
      <input
        ref={ref}
        value={v}
        onChange={tag.onChange}
        onSelect={tag.track}
        onKeyDown={e => {
          if (tag.onKey(e)) return
          if (e.key === 'Backspace' && !v && chip) { setChip(null); return }
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') { setV(''); setChip(null); onBlur?.() }
        }}
        onBlur={() => { if (!v.trim() && !chip) onBlur?.() }}
        placeholder={chip ? '' : placeholder}
        autoFocus={autoFocus}
        className="flex-1 bg-transparent outline-none text-[14.5px] placeholder:text-ink-3 min-w-0"
      />
      {tag.menu()}
    </div>
  )
}
