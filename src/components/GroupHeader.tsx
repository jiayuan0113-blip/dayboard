import { CaretRightIcon } from '@phosphor-icons/react'

/** iOS 分组标题：卡片上方一行，小箭头折叠，右侧可挂一个蓝字动作（如「顺延」） */
export function GroupHeader({ label, count, open, onToggle, action, tight = false, color }: {
  label: string; count: number; open: boolean; onToggle: () => void
  action?: { text: string; onClick: () => void }; tight?: boolean; color?: string
}) {
  return (
    <div className={`flex items-center px-1 ${tight ? 'h-[28px]' : 'h-[34px] mt-2'}`}>
      <button onClick={onToggle} className="flex items-center gap-1.5 min-w-0 flex-1 text-left h-full">
        <CaretRightIcon size={11} weight="bold" className={`text-ink-3 shrink-0 transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
        <span className="text-[13px] font-semibold truncate" style={{ color: color ?? 'var(--text-2)' }}>{label}</span>
        <span className="text-[12px] text-ink-3 tabular-nums">{count}</span>
      </button>
      {action && <button onClick={action.onClick} className="text-[13px] font-medium text-accent hover:opacity-80 shrink-0">{action.text}</button>}
    </div>
  )
}
