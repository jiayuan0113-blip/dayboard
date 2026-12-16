import { useState, useCallback } from 'react'
import { CalendarBlankIcon, ListBulletsIcon, SquaresFourIcon, ChartDonutIcon, type Icon } from '@phosphor-icons/react'
import { TaskDetail, DetailEmpty } from './components/TaskDetail'
import { TaskMenuProvider } from './components/TaskMenu'
import { SyncButton, SyncBanner } from './components/SyncButton'
import { useIsMobile, useMedia } from './lib/useMedia'
import { SelectedCtx } from './components/Selected'
import { QuickCapture } from './components/QuickCapture'
import Schedule from './pages/Schedule'
import Lists from './pages/Lists'
import Matrix from './pages/Matrix'
import Reflect from './pages/Reflect'

type Page = 'schedule' | 'lists' | 'matrix' | 'reflect'
const NAV: { id: Page; label: string; Icon: Icon }[] = [
  { id: 'schedule', label: '日程', Icon: CalendarBlankIcon },
  { id: 'lists', label: '合集', Icon: ListBulletsIcon },
  { id: 'matrix', label: '四象限', Icon: SquaresFourIcon },
  { id: 'reflect', label: '反思', Icon: ChartDonutIcon },
]

export default function App() {
  const [page, setPage] = useState<Page>(() => (localStorage.getItem('dayboard-page') as Page) || 'schedule')
  const [openId, setOpenId] = useState<string | null>(null)
  const mobile = useIsMobile()
  // 宽屏下合集像滴答一样常驻第三栏（四象限滴答也不常驻）；窄了就点开才出现，免得把列表挤没
  const wide = useMedia('(min-width: 1100px)')
  const pinned = wide && page === 'lists'
  const go = (p: Page) => { setPage(p); localStorage.setItem('dayboard-page', p) }
  const open = useCallback((id: string) => setOpenId(id), [])
  const close = useCallback(() => setOpenId(null), [])

  const content = page === 'schedule' ? <Schedule onOpen={open} />
    : page === 'lists' ? <Lists onOpen={open} />
    : page === 'matrix' ? <Matrix onOpen={open} />
    : <Reflect onOpen={open} />

  return (
    <TaskMenuProvider>
    <SelectedCtx.Provider value={openId}>
    <div className="h-full flex flex-col md:flex-row bg-bg">
      {!mobile && (
        <nav className="w-[64px] shrink-0 flex flex-col items-center pt-5 gap-1 border-r border-line bg-surface no-select">
          <img src="/icon.svg" alt="" className="w-9 h-9 rounded-[10px] mb-4" />
          {NAV.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => go(id)} title={label}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors pressable ${page === id ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2'}`}>
              <Icon size={23} weight={page === id ? 'fill' : 'regular'} />
            </button>
          ))}
          <div className="mt-auto mb-4"><SyncButton /></div>
        </nav>
      )}
      <main className="flex-1 min-w-0 min-h-0 flex">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col"><div className="flex-1 min-h-0 flex flex-col relative">{content}{mobile && <QuickCapture toToday={page === 'schedule'} />}</div><SyncBanner /></div>
        {openId ? <TaskDetail id={openId} onClose={close} /> : pinned && <DetailEmpty />}
      </main>
      {mobile && (
        <nav className="shrink-0 flex items-stretch border-t border-line bg-surface safe-bottom no-select">
          {NAV.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => go(id)}
              className={`flex-1 flex flex-col items-center justify-center gap-[3px] h-[52px] text-[10px] font-medium ${page === id ? 'text-accent' : 'text-ink-3'}`}>
              <Icon size={25} weight={page === id ? 'fill' : 'regular'} /><span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
    </SelectedCtx.Provider>
    </TaskMenuProvider>
  )
}
