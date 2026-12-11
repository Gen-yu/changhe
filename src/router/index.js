import { watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { store, getCurrentRole, addAuditLog, showToast } from '../store/appStore'

const routes = [
  { path: '/', redirect: '/cockpit' },
  { path: '/login', component: () => import('../views/LoginView.vue'), meta: { public: true } },
  { path: '/portal', component: () => import('../views/PortalView.vue') },
  { path: '/cockpit', component: () => import('../views/CockpitView.vue') },
  { path: '/party', component: () => import('../views/PartyBuildingView.vue'), meta: { moduleIdx: 1 } },
  { path: '/armed-forces', component: () => import('../views/ArmedForcesView.vue'), meta: { moduleIdx: 1 } },
  { path: '/economy', component: () => import('../views/EconomyView.vue'), meta: { moduleIdx: 2 } },
  { path: '/governance', component: () => import('../views/GovernanceView.vue'), meta: { moduleIdx: 3 } },
  { path: '/safety', component: () => import('../views/SafetyView.vue'), meta: { moduleIdx: 4 } },
  { path: '/data-hub', component: () => import('../views/DataHubView.vue') },
  { path: '/think-tank', component: () => import('../views/ThinkTankView.vue') },
  { path: '/grid', component: () => import('../views/GridBusinessView.vue') },
  { path: '/data-direct', component: () => import('../views/DataDirectView.vue') },
  { path: '/mobile', component: () => import('../views/MobileGridView.vue') },
  { path: '/xinchuang', component: () => import('../views/XinchuangView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/portal' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

function isRouteAuthorized(role, to) {
  if (!role) return true
  const mods = Array.isArray(role.allowedCockpitModules) ? role.allowedCockpitModules : [0, 1, 2, 3, 4]
  if (typeof to.meta?.moduleIdx === 'number') {
    return mods.includes(to.meta.moduleIdx)
  }
  return (role.allowedRoutes || []).includes(to.path)
}

router.beforeEach((to) => {
  if (to.meta.public) {
    if (to.path === '/login' && store.loggedIn) {
      const role = getCurrentRole()
      const rawRedirect = typeof to.query?.redirect === 'string' ? to.query.redirect : ''
      if (rawRedirect.startsWith('/') && (role.allowedRoutes || []).includes(rawRedirect.split('?')[0])) {
        return rawRedirect
      }
      return '/portal'
    }
    return true
  }
  if (!store.loggedIn) {
    return {
      path: '/login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    }
  }
  const role = getCurrentRole()
  if (!isRouteAuthorized(role, to)) {
    addAuditLog(`越权访问路由「${to.path}」被系统路由守卫拦截`, '越权拦截')
    showToast(`当前角色「${role.name}」未获该职责模块授权，可在权限配置台开通`)
    return '/portal'
  }
  return true
})

watch(
  () => store.roleId,
  () => {
    const cur = router.currentRoute.value
    if (!cur || cur.meta?.public || !store.loggedIn) return
    const role = getCurrentRole()
    if (!isRouteAuthorized(role, cur)) {
      addAuditLog(`角色切换为「${role.name}」后自动收口越权页面「${cur.path}」`, '权限收敛')
      router.replace('/portal')
    }
  }
)

export default router
