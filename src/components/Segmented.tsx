/** iOS 分段控件：灰色轨道里一块白色滑块 */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-[9px] p-[2px] no-select" style={{ background: 'rgba(118,118,128,0.14)' }}>
      {options.map(o => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`px-3.5 h-7 rounded-[7px] text-[13px] font-medium transition-colors ${value === o.value ? 'bg-surface text-ink' : 'text-ink-2'}`}
          style={value === o.value ? { boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 1px 1px rgba(0,0,0,0.04)' } : undefined}
        >{o.label}</button>
      ))}
    </div>
  )
}
