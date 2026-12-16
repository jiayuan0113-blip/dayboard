import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { startSync } from './lib/sync'

startSync()

// 手机上旧版本缓存在 Service Worker 里：切回前台就查新版本，新版本接管后自动刷新，不用手动关掉重开
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  const sw = navigator.serviceWorker
  const hadController = !!sw.controller   // 第一次安装时也会触发接管，那次不用刷新
  let reloaded = false
  sw.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload() } })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void sw.getRegistration().then(r => r?.update()) })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
