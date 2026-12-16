/** 任务标题里的 `#名字` = 放进这个清单（2026-12-16 以前是标签，后来并进了清单）。# 前面要是开头或空格，所以「C#」不算。 */
const TAG_RE = /(^|\s)#([^\s#]+)/g

export function parseTags(text: string): { title: string; tags: string[] } {
  const tags: string[] = []
  const stripped = text.replace(TAG_RE, (_, pre: string, name: string) => { tags.push(name); return pre })
  const title = stripped.replace(/\s+/g, ' ').trim()
  return { title: title || text.trim(), tags }   // 只打了标签没写别的，标题就留原文
}

/** 光标前正在输入的那个 `#xxx`；没有就是 null */
export function tagTokenAt(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|\s)#([^\s#]*)$/.exec(text.slice(0, caret))
  return m ? { start: m.index + m[1].length, query: m[2] } : null
}

/** 胶囊：浅色底 + 同色压深的字 */
export const chipStyle = (color: string) => ({ background: `color-mix(in srgb, ${color} 14%, transparent)`, color: `color-mix(in oklab, ${color} 62%, var(--text))` })

/**
 * 打完的 `#名字`（后面跟了空格）从文字里拿出来，变成输入框里的清单胶囊。
 * 返回剩下的文字、拿出来的标签名、光标该放的位置。
 */
export function takeDoneTags(text: string, caret: number): { text: string; tags: string[]; caret: number } {
  const re = /(^|\s)#([^\s#]+)(?=\s)/g
  const tags: string[] = []
  let out = '', last = 0, c = caret, m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const start = m.index + m[1].length, end = start + 1 + m[2].length + 1   // 连带后面那个空格一起拿掉
    out += text.slice(last, start); last = end; tags.push(m[2])
    if (caret >= end) c -= end - start; else if (caret > start) c = start
  }
  out += text.slice(last)
  return { text: out, tags, caret: Math.max(0, c) }
}
