/* Service Worker */
import { registerRoute } from 'workbox-routing'
import { NetworkFirst, NetworkOnly, CacheFirst } from 'workbox-strategies'

const cacheName = 'cocogoat-sw'
// CDN（access-control-allow-origin: *）与本地 preview 都会带 Vary: Origin 响应头，
// 而预缓存 fetch 与页面跨 origin 子资源请求的 Origin 头形态并不总是一致；
// SW 缓存命名空间内忽略 Vary，避免同内容因 Vary 匹配失败而回源（离线白屏）
const matchOptions = { ignoreVary: true } as const

addEventListener('install', (event: ExtendableEvent) => {
    event.waitUntil(
        fetch(new Request(new URL('/', location.href).toString())).then(async (response) => {
            const cache = await caches.open(cacheName)
            return cache.put(new Request(new URL('/', location.href).toString()), response)
        }),
    )
})

addEventListener('activate', () => {
    clients.claim()
})

// cache manifest handler
registerRoute(/\/_sw\/register/, async (): Promise<Response> => {
    try {
        caches
            .open(cacheName + '-manifest')
            .then((cache) => cache.put(new Request('/_sw/meta/registered'), new Response('true')))
        return new Response('[cocogoat-sw] manifest registered')
    } catch (e) {
        return new Response('[cocogoat-sw] manifest register FAILD: ' + (e as Error).message, {
            status: 500,
        })
    }
})

// wasm/ort 大 blob 资源：回源自有 CDN 路径，
// CacheFirst；调用方（resource-main）在 SW 接管后统一经此通道取资源
registerRoute(/\/_sw\/resources\/(.*?)/, async ({ url, request }): Promise<Response> => {
    const u = new URL(url)
    const basename = u.pathname.split('/').pop() || ''
    // check cache
    const cache = await caches.open(cacheName + '-resources')
    const cached = await cache.match(request, { ignoreVary: true })
    if (cached) {
        console.log('[cocogoat-sw] resource cached:', basename)
        return cached
    }
    // fetch from self-hosted static res
    const mirror = process.env.BASE_URL + 'static/res/' + basename
    const response = await fetch(mirror)
    if (!response.ok) {
        console.log('[cocogoat-sw] resource fetch faild:', basename, response.status)
        return new Response('[cocogoat-sw]Error: Not Found', { status: 404 })
    }
    console.log('[cocogoat-sw] resource fetched:', basename)
    // cache
    await cache.put(request, response.clone())
    // return
    return response
})

// 数据分包：按路径匹配（origin 无关——
// 数据可能来自同源部署或跨域网关，均需同一策略）。注册先于通用 .json 路由与
// 网关 origin 路由（workbox 首条匹配生效）。离线兜底语义：index.json NetworkFirst
// 失网时回缓存中的旧索引，旧索引指向的旧 hash 文件由下方 CacheFirst 命中——
// 内容寻址文件不可变，新旧索引各指各的集，无混版。
registerRoute(
    ({ url }) => url.pathname === '/data/index.json',
    new NetworkFirst({
        cacheName: cacheName + '-data',
        matchOptions,
    }),
)
registerRoute(
    ({ url }) => url.pathname.startsWith('/data/amos/'),
    new CacheFirst({
        cacheName: cacheName + '-data',
        matchOptions,
    }),
)

// cachefirst for static build assets（含应用全部 hash 资产与 SW 预缓存清单）
registerRoute(
    new RegExp(`${process.env.BASE_URL}static/(.*)`),
    new CacheFirst({
        cacheName: cacheName,
        matchOptions,
    }),
)

// networkfirst for jsons
registerRoute(
    /(.*).json/,
    new NetworkFirst({
        cacheName: cacheName,
        matchOptions,
    }),
)

// networkfirst for contributed
registerRoute(
    /contributed/,
    new NetworkFirst({
        cacheName: cacheName + '-api',
        matchOptions,
    }),
)

// networkfirst for api-region
registerRoute(
    /api-region/,
    new NetworkFirst({
        cacheName: cacheName + '-api',
        matchOptions,
    }),
)

// networkfirst for mihoyo.com
registerRoute(
    ({ url }) => {
        return new URL(url).origin.includes('mihoyo.com')
    },
    new NetworkFirst({
        cacheName: cacheName + '-mihoyo',
        matchOptions,
    }),
)

// network-only for api
registerRoute(new RegExp(`${process.env.BASE_URL}77/(.*)`), new NetworkOnly({ matchOptions }))

// networkfirst for api gateways（双网关互为备份；APIBIG 家族已退役）
;[process.env.VUE_APP_APIBASE, process.env.VUE_APP_APIBASECN].forEach((origin: string) => {
    if (!origin) return
    registerRoute(
        ({ url, request }) => {
            const sameGateway = new URL(url).origin === new URL(origin).origin
            const cloudSyncPath = /^\/v2\/(qingxin|aether|lumine|memo)(\/|$)/.test(new URL(url).pathname)
            const hasAuth = request.headers.has('authorization')
            return sameGateway && !cloudSyncPath && !hasAuth
        },
        new NetworkFirst({
            cacheName: cacheName + '-api',
            matchOptions,
        }),
    )
})

// networkfirst for pages（同源导航：网络优先 + SW 缓存兜底；入口 HTML 由站点根直出）
// 未缓存深链在离线时回退到已缓存的 / app shell，而不是直接导航失败。
registerRoute(
    // eslint-disable-next-line prefer-regex-literals
    ({ url, request }) => {
        // check is GET
        if (request.method !== 'GET') {
            return false
        }
        // check same origin
        if (new URL(url).origin !== location.origin) {
            return false
        }
        return !new URL(url).pathname.includes('.')
    },
    async ({ request }): Promise<Response> => {
        const cache = await caches.open(cacheName)
        try {
            const response = await fetch(request)
            if (response.ok) {
                await cache.put(request, response.clone())
            }
            return response
        } catch (e) {
            const cached = await cache.match(request, matchOptions)
            if (cached) return cached
            const shell = await cache.match(new Request(new URL('/', location.href).toString()), matchOptions)
            if (shell) return shell
            throw e
        }
    },
)
