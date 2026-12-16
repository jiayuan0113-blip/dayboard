/**
 * 清单和标签的颜色，8 个。
 * 第一版直接用《印象·日出》的取样色，可画里多是灰绿、灰蓝，拿来区分分类分不开（2026-12-16 她说「颜色之间更有区别点」）。
 * 现在色相照画里的来（太阳红、晨空橙、赭石、水面青、石板蓝、雾紫），饱和度调高到分得开，再补上绿和玫红，把色相环铺匀。
 * 八个颜色亮度、饱和度一致（oklch L≈0.6，C≈0.1），色相各隔约 45°；配白字对比度 3.3–4.8（大字、图标够用，小字要压深）。
 * 背景、按钮、强调色这些界面本身的颜色仍用画里原色，见 index.css。
 */
export const PALETTE = ['#3f7dae', '#58905a', '#c57b3d', '#ca5841', '#7968a9', '#358989', '#ac5d7e', '#a4802b']
//                       石板蓝      绿         晨空橙     太阳红     雾紫       水面青     玫红       赭石

/** 数据里存过的两套旧颜色，显示时按位置一一换成上面的，不改数据本身：iOS 系统色、第一版的画里原色 */
const OLD = [
  ['#007aff', '#34c759', '#ff9500', '#ff3b30', '#af52de', '#5ac8fa', '#ff2d55', '#8e8e93'],
  ['#607f87', '#58715e', '#ab7f64', '#ca6348', '#898892', '#496b66', '#958789', '#81745a'],
]

/** 新建清单、新标签挑颜色的顺序：相邻两个色相尽量差得远 */
export const PICK_ORDER = ['#ca5841', '#3f7dae', '#a4802b', '#58905a', '#ac5d7e', '#c57b3d', '#358989', '#7968a9']

export function tone<T extends string | null | undefined>(c: T): T {
  if (!c) return c
  for (const set of OLD) {
    const i = set.indexOf(c.toLowerCase())
    if (i >= 0) return PALETTE[i] as T
  }
  return c
}

/** 写在浅色底上的同色字：往正文色压一截，小字也够对比度；深色模式下 --text 是浅色，自动变成提亮 */
export const inkOf = (c: string) => `color-mix(in oklab, ${c} 62%, var(--text))`
/** 浅色底：整块铺这个颜色，不加左边色条 */
export const fillOf = (c: string, pct = 20) => `color-mix(in oklab, ${c} ${pct}%, var(--surface))`
