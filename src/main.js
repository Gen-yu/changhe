import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/rui-original.css'
import './styles/bridge.css'
import { applyPreset, store } from './store/appStore'
import { initAmapSecurityConfig, loadAMap } from './utils/amapLoader'

// 初始化高德 Web 端安全密钥，并静默按需预热高德 JS API（离线/内网环境不影响主应用启动）
initAmapSecurityConfig()
loadAMap().catch(() => {})

// 静态资源分包更新后，长开标签页触发异步分片加载失败时自动防抖刷新一次
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    const key = 'changhe-chunk-reload-ts'
    const now = Date.now()
    const prev = Number(sessionStorage.getItem(key) || 0)
    if (now - prev > 15000) {
      sessionStorage.setItem(key, String(now))
      window.location.reload()
    }
  } catch {
    window.location.reload()
  }
})

applyPreset(store.preset || 'vermilion-seal')
createApp(App).use(router).mount('#app')
