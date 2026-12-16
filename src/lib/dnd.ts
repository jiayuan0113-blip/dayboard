/**
 * 拖拽落点。不用 dnd-kit 的 delta 算：它把容器自动滚动的距离也算进去，
 * 一滚动算出来的手指位置就是错的，任务会落到别处或原地不动。这里直接记手指真实位置。
 */
let last: { x: number; y: number } | null = null
const fromMouse = (e: MouseEvent) => { last = { x: e.clientX, y: e.clientY } }
const fromTouch = (e: TouchEvent) => { const t = e.touches[0] ?? e.changedTouches[0]; if (t) last = { x: t.clientX, y: t.clientY } }
const opts = { capture: true, passive: true }
window.addEventListener('mousedown', fromMouse, opts)
window.addEventListener('mousemove', fromMouse, opts)
window.addEventListener('touchstart', fromTouch, opts)
window.addEventListener('touchmove', fromTouch, opts)
window.addEventListener('touchend', fromTouch, opts)

export const lastPointer = () => last

const NEAR_PX = 40

/** 手指下的 [data-drop]；落在缝隙或边缘时取 40px 内最近的，不让一次拖动白费 */
export function dropTargetAt(p: { x: number; y: number } | null): HTMLElement | null {
  if (!p) return null
  const hit = (document.elementFromPoint(p.x, p.y) as HTMLElement | null)?.closest<HTMLElement>('[data-drop]')
  if (hit) return hit
  let best: HTMLElement | null = null, bestD = NEAR_PX
  document.querySelectorAll<HTMLElement>('[data-drop]').forEach(el => {
    if (getComputedStyle(el).visibility === 'hidden') return
    const r = el.getBoundingClientRect()
    const d = Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom))
    if (d < bestD) { bestD = d; best = el }
  })
  return best
}
