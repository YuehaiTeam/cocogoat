import { App as TypeApp, createApp, nextTick } from 'vue'
import App from './App.vue'
import router from './router'
import resources, { setResourcesAndUpdateInfo } from './resources'
// 资源实现缝：web/sw 经 bundler alias 指向 './resource-main.ts'，
// singlefile 指向 './resource-singlefile.ts'（?gzip 内联资源，RES_NAMES 自检在模块内）
import { defaultResources } from 'resource-impl'
import { loadAllDatasets, resetDatasets } from '@/data/datasets'
import { dismissDataLoadError, showDataLoadError, unloadSkeleton } from '@/data/load-error'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import View from '@/views/View.vue'
import { store, currentUser, options } from './store'
import { initSync } from './store/sync'
import { createPinia } from 'pinia'
import ScriptX from 'vue-scriptx'
import '@/utils/darkmode'
import { i18n, initi18n } from '@/i18n'
import Adsense from 'vue-google-adsense/dist/Adsense.min.js'

import type { CocogoatGlobal } from '@/typings/global'

import { loadSW } from '@/utils/serviceWorkerEntrance'

const app = createApp(App)
app.use(createPinia())
app.use(ScriptX)
app.use(Adsense)

// 兼容性检查：
export let notInSameoriginFrame = parent === window
if (!notInSameoriginFrame) {
    try {
        if (parent.location.origin === location.origin) {
            notInSameoriginFrame = false
        }
    } catch (e) {
        notInSameoriginFrame = true
    }
}

setResourcesAndUpdateInfo(defaultResources)
declare global {
    interface Window {
        $cocogoat: CocogoatGlobal<TypeApp>
        dataLayer: unknown[]
        gtag: (...args: unknown[]) => void
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        initGeetest4: (...args: unknown[]) => any
    }
}

let mounted = false
;(async function boot() {
    // 数据分包：amos 数据集 pre-mount 拉取（web 经 /data 网关路径，
    // singlefile 为静态内联 no-op）——i18n/视图/goalMap/versionMap 派生均依赖其就绪
    try {
        await loadAllDatasets()
    } catch (e) {
        console.error(e)
        showDataLoadError(async () => {
            resetDatasets()
            await boot()
        })
        return
    }
    dismissDataLoadError()
    if (mounted) return
    await initi18n()
    if (
        options.value.reporting &&
        // singlefile 本地版：file:// 直开，baidu/umami/sentry 上报均为外部请求且必然失败
        //（零外部请求契约），web 行为不变
        process.env.VUE_APP_SINGLEFILE !== 'true' &&
        process.env.NODE_ENV === 'production' &&
        process.env.VUE_APP_TEST !== 'true'
    ) {
        const { init } = await import('@/utils/reporting')
        init(app, router)
    }
    app.component('FaIcon', FontAwesomeIcon).component('Layout', View).use(router).mount('#toki')
    mounted = true
    // window.$cocogoat 必须在 router.isReady() 之前就绪：
    // isReady 会等首屏异步路由组件 setup 跑完，而 Options/Env.vue
    // 在 setup 里读 window.$cocogoat.sw；若仍未赋值会抛错导致环境检测页空白。
    // window.$cocogoat 收敛为纯应用内部全局（loader 时代的外部注入合并已随入口直出删除）
    window.$cocogoat = {
        app,
        store,
        i18n,
        options,
        resources,
        currentUser,
    } as (typeof window)['$cocogoat']
    window.$cocogoat.sw = loadSW()
    // 等首屏路由异步组件就绪再撤骨架，避免「骨架消失 → 路由 chunk 又空等」两次加载感
    await router.isReady()
    await nextTick()
    if (top === window && !location.href.includes('/frames')) {
        // Don't sync in iframes
        initSync()
    } else if (top !== window && !location.href.includes('/frames')) {
        document.body.classList.add('layout')
    }
    // 骨架屏移除（hide 过渡后移除，过渡见 src/skeleton/skeleton.scss）
    const vueload = document.getElementById('vueload')
    if (vueload) {
        vueload.classList.add('hide')
        setTimeout(() => vueload.remove(), 1200)
    } else {
        unloadSkeleton()
    }
})()

// 检查连续刷新
const lastT = sessionStorage.lastRefreshTimes || 0
if (lastT > 3) {
    caches.keys().then((names) => names.forEach((name) => caches.delete(name)))
    delete sessionStorage.lastRefreshTimes
} else {
    const openTime = Date.now()
    window.addEventListener('beforeunload', () => {
        if (Date.now() - openTime < 800) {
            sessionStorage.lastRefreshTimes = (Number(sessionStorage.lastRefreshTimes) || 0) + 1
        }
    })
}

// Test Watermark
if (process.env.VUE_APP_TEST === 'true') {
    import('@/utils/testWatermark').then(({ installWatermark }) => installWatermark())
}
