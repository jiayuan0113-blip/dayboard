import { create } from 'zustand'

/**
 * 日程页「正在看的那一天」：日视图是当前那天，手机月视图是网格下面选中的那天，周视图没有（null）。
 * 手机右下角的大加号读它，加到这一天；没有就加到今天（2026-12-17 她要的）。
 */
export const useViewDate = create<{ date: string | null; set: (d: string | null) => void }>(set => ({
  date: null,
  set: date => set({ date }),
}))
