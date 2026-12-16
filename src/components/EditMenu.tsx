import { useState } from 'react'
import { LIST_COLORS } from '../store'
import { useIsMobile } from '../lib/useMedia'
import { TrashIcon } from '@phosphor-icons/react'
import { tone } from '../lib/palette'

export type MenuAt = { x: number; y: number }

/** 清单 / 标签 / 文件夹的「…」菜单：改名、选颜色、删除。点外面就保存关掉。 */
export function EditMenu({ at, name, color, onSave, onDelete, confirmText, onClose }: {
  at: MenuAt; name: string; color?: string
  onSave: (p: { name?: string; color?: string }) => void
  onDelete: () => void; confirmText: string; onClose: () => void
}) {
  const mobile = useIsMobile()
  const [v, setV] = useState(name)
  const done = () => { const n = v.trim(); if (n && n !== name) onSave({ name: n }); onClose() }
  const W = 236, H = color ? 164 : 120
  const left = Math.min(Math.max(8, at.x), window.innerWidth - W - 8)
  const top = Math.min(at.y, window.innerHeight - H - 8)
  return (
    <>
      <div className="fixed inset-0 z-[80]" onClick={done} onContextMenu={e => { e.preventDefault(); done() }} />
      <div className="fixed z-[81] rounded-2xl bg-surface border border-line p-2.5 fade-in" style={{ left, top, width: W, boxShadow: 'var(--shadow)' }}>
        <input value={v} onChange={e => setV(e.target.value)} autoFocus={!mobile}
          onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') done(); if (e.key === 'Escape') onClose() }}
          className="w-full h-9 px-3 rounded-xl bg-surface-2 outline-none text-[14px]" />
        {color && (
          <div className="flex justify-between px-1 pt-3 pb-1.5">
            {LIST_COLORS.map(c => (
              <button key={c} onClick={() => onSave({ color: c })} aria-label={`换成 ${c}`} aria-pressed={c === tone(color)}
                className="w-[22px] h-[22px] rounded-full pressable transition-transform"
                style={{ background: c, boxShadow: c === tone(color) ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${c}` : undefined }} />
            ))}
          </div>
        )}
        <button onClick={() => { if (confirm(confirmText)) { onDelete(); onClose() } }}
          className="w-full h-9 mt-1.5 rounded-xl text-[13px] text-red hover:bg-surface-2 flex items-center justify-center gap-1.5">
          <TrashIcon size={15} />删除
        </button>
      </div>
    </>
  )
}
