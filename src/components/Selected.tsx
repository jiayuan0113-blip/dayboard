import { createContext, useContext } from 'react'

/** 当前打开详情的任务 id，列表行用来高亮自己 */
export const SelectedCtx = createContext<string | null>(null)
export const useSelectedId = () => useContext(SelectedCtx)
