import { isEqual, reduce } from 'lodash-es'
import { apibase } from '@/utils/apibase'

export class ServiceWorker {
    url: string
    manifest = ''
    additionalCachedUrls = [] as string[]
    additionalResources: Record<string, string> = {}
    justinstall = false
    sw = navigator.serviceWorker ? navigator.serviceWorker.controller : null
    onprogress?: (loaded: number, total: number) => unknown
    custom = {} as Record<string, unknown>
    constructor(
        _url: string | URL,
        {
            additionalCachedUrls,
            additionalResources,
            onprogress,
        }: {
            additionalCachedUrls?: string[]
            additionalResources: Record<string, string>
            onprogress?: (loaded: number, total: number) => unknown
        },
    ) {
        // 注册 URL 恒为同源（生产 /sw.js，本地 preview 可用 VUE_APP_SW_URL 指向 /static/sw.js）
        this.url = new URL(_url, location.href).href
        // 清单路径由构建期 swManifestPlugin 写入 index.html 的 data-sw-manifest
        this.manifest = document.documentElement.dataset.swManifest || ''
        this.additionalCachedUrls = additionalCachedUrls || []
        this.additionalResources = additionalResources
        this.onprogress = onprogress
    }
    async install() {
        // check support
        if (!('serviceWorker' in navigator)) {
            return
        }
        this.addInstallListener()
        // check if already installed and is the same version
        const current = navigator.serviceWorker.controller
        if (current) {
            if (new URL(this.url, location.href).toString() === current.scriptURL) {
                return this.checkUpdate()
            }
        }
        // register
        navigator.serviceWorker
            .register(this.url, {
                scope: '/',
            })
            .then(async (registration) => {
                // wait for install
                await navigator.serviceWorker.ready
                console.log('[cocogoat-sw] ServiceWorker installed', registration)
                this.justinstall = true
            })
    }

    async uninstall() {
        const r = await navigator.serviceWorker.getRegistrations()
        for (const registration of r) {
            await registration.unregister()
        }
    }

    async addInstallListener() {
        window.addEventListener('appinstalled', async () => {
            console.log('[cocogoat-sw] installed to app')
            await fetch('/_sw/register')
            this.cacheAll(true)
        })
    }
    async checkUpdate() {
        if (!this.manifest) return
        const manifestCache = await caches.open('cocogoat-sw-manifest')
        const cachedManifest = await manifestCache.match('/_sw/meta/manifest')
        if (!cachedManifest) {
            // 老版本 PWA 可能没有新的 manifest 元数据；初始化一次，避免永久跳过离线预取。
            await this.cacheAll()
            return
        }
        const cachedManifestUrl = await cachedManifest.text()
        if (this.manifest !== cachedManifestUrl) {
            console.log('[cocogoat-sw] update found:', cachedManifestUrl + ' >> ' + this.manifest)
            this.cacheAll()
        } else {
            console.log('[cocogoat-sw] no update found', this.manifest)
        }
    }
    async cacheAll(force = false) {
        if (!navigator.serviceWorker || !this.sw) {
            throw new Error('ServiceWorker not installed')
        }
        if (!this.manifest) {
            throw new Error('Manifest not loaded')
        }
        // fetch manifest
        const publicPath = new URL(process.env.BASE_URL as string, location.href)
        const manifestUrl = new URL(this.manifest, publicPath)
        const manifestReq = await fetch(manifestUrl.toString())
        if (manifestReq.status !== 200) {
            throw new Error(`${manifestReq.status} ${manifestReq.statusText}`)
        }
        const _manifest = (await manifestReq.json()) as string[]
        const swCache = await caches.open('cocogoat-sw')
        const urls = (await swCache.keys())
            .map((e) => ({ p: new URL(e.url).pathname, r: e }))
            .filter((e) => e.p.includes('static/'))
        for (const i of urls) {
            let u = i.p
            if (u[0] === '/') u = u.substring(1)
            if (!_manifest.includes(u)) {
                swCache.delete(i.r)
                console.log('[cocogoat-sw] purged:', i.p)
            }
        }
        const manifestCache = await caches.open('cocogoat-sw-manifest')
        const cachedResources = await manifestCache.match('/_sw/meta/resources')
        const cachedResourcesJson: typeof this.additionalResources = cachedResources ? await cachedResources.json() : {}
        if (!isEqual(cachedResourcesJson, this.additionalResources)) {
            const resCache = await caches.open('cocogoat-sw-resources')
            // get diff
            const diffKey = reduce(
                this.additionalResources,
                function (result, value, key) {
                    return isEqual(value, cachedResourcesJson[key]) ? result : result.concat(key)
                },
                [] as string[],
            )

            for (const i of diffKey) {
                resCache.delete(new URL('/_sw/resources/' + i, location.href).toString())
                console.log('[cocogoat-sw] purged:', diffKey)
            }
            // set to cache
            await manifestCache.put('/_sw/meta/resources', new Response(JSON.stringify(this.additionalResources)))
        }
        const cachedManifest = await manifestCache.match('/_sw/meta/registered')
        if (!cachedManifest && !force) return this.updateCachedManifest()
        const manifest = [
            ..._manifest,
            ...this.additionalCachedUrls,
            ...Object.keys(this.additionalResources).map((e) =>
                new URL('/_sw/resources/' + e, location.href).toString(),
            ),
        ]
        manifest.push(new URL('/', location.href).toString())
        // 游戏数据分包不在静态资产清单内；离线启动依赖 data/index.json 与其引用的
        // 内容寻址 amos 文件。按运行时的 active gateway 预取同一组 URL（开发为同源），
        // 强制重建与自动更新都补齐，避免清缓存后下次离线启动卡在数据检查。
        try {
            const dataBase = process.env.NODE_ENV === 'development' ? '' : await apibase()
            // apibase() 可能复用启动时已完成的地域探测；清缓存重建时必须显式重新预热 /status，
            // 否则离线启动时 checkRegion 无法命中网关，也就不会读到同网关预热的游戏数据。
            manifest.push(new URL(`${dataBase}/status`, location.href).toString())
            const dataIndexUrl = new URL(`${dataBase}/data/index.json`, location.href)
            const dataIndexResponse = await fetch(dataIndexUrl.toString(), { cache: 'no-store' })
            if (dataIndexResponse.ok) {
                const dataIndex = (await dataIndexResponse.json()) as { files?: Record<string, string> }
                manifest.push(dataIndexUrl.toString())
                for (const file of Object.values(dataIndex.files || {})) {
                    manifest.push(new URL(`${dataBase}/data/${file}`, location.href).toString())
                }
            }
        } catch (e) {
            console.warn('[cocogoat-sw] dataset manifest prefetch skipped', e)
        }
        // fetch all files
        let loaded = 0
        const total = manifest.length
        if (this.onprogress) this.onprogress.bind(this)(loaded, total)
        const promises = manifest.map((url) => {
            const urlObj = new URL(url, publicPath)
            return fetch(urlObj.toString(), {
                cache: 'no-store',
            })
                .then((res) => {
                    if (res.status !== 200) {
                        throw new Error(`${res.status} ${res.statusText}`)
                    }
                    return res.blob()
                })
                .then(() => {
                    loaded++
                    if (this.onprogress) this.onprogress.bind(this)(loaded, total)
                    console.log('[cocogoat-sw] precache', loaded + '/' + total)
                })
        })
        await Promise.all(promises)
        this.updateCachedManifest()
    }
    async updateCachedManifest() {
        const manifestCache = await caches.open('cocogoat-sw-manifest')
        await manifestCache.put('/_sw/meta/manifest', new Response(this.manifest))
    }
}
