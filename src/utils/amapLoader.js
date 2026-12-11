export const AMAP_CONFIG = {
  key: (import.meta.env.VITE_AMAP_KEY || '').trim(),
  securityJsCode: (import.meta.env.VITE_AMAP_SECURITY_CODE || '').trim(),
  version: '2.0'
}

let amapPromise = null

export function initAmapSecurityConfig() {
  if (typeof window === 'undefined') return
  if (AMAP_CONFIG.securityJsCode) {
    window._AMapSecurityConfig = {
      ...(window._AMapSecurityConfig || {}),
      securityJsCode: AMAP_CONFIG.securityJsCode
    }
  }
}

/**
 * 按需异步加载高德地图 JS API 2.0（不阻塞离线/信创内网模式）
 */
export function loadAMap(plugins = []) {
  if (typeof window === 'undefined') return Promise.resolve(null)
  initAmapSecurityConfig()
  if (window.AMap) return Promise.resolve(window.AMap)
  if (!AMAP_CONFIG.key) return Promise.resolve(null)
  if (amapPromise) return amapPromise

  amapPromise = new Promise((resolve, reject) => {
    const pluginQuery = plugins.length ? `&plugin=${encodeURIComponent(plugins.join(','))}` : ''
    const script = document.createElement('script')
    script.src = `https://webapi.amap.com/maps?v=${AMAP_CONFIG.version}&key=${encodeURIComponent(AMAP_CONFIG.key)}${pluginQuery}`
    script.async = true
    script.onload = () => resolve(window.AMap || null)
    script.onerror = (err) => {
      amapPromise = null
      reject(err)
    }
    document.head.appendChild(script)
  })

  return amapPromise
}
