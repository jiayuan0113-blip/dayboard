/** iOS 提醒事项式圆形勾选框：没勾时圈用优先级色（没有就灰），勾上后用同一个颜色填满 */
export function Checkbox({ checked, onChange, ring, size = 20 }: { checked: boolean; onChange: () => void; color?: string; ring?: string; size?: number }) {
  const c = ring ?? 'var(--accent)'
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onChange() }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={checked ? '标为未完成' : '标为完成'}
      className="shrink-0 flex items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
      style={{
        width: size, height: size,
        border: `${size <= 14 ? 1.4 : 1.6}px solid ${checked ? c : (ring ?? 'var(--ring)')}`,
        background: checked ? c : 'transparent',
      }}
    >
      {checked && <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
    </button>
  )
}
