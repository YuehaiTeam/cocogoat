// favicon 内联（仅 singlefile）：
// 把 index.html 的 CDN favicon 链接替换为 data-url（读 public/static/favicon.ico
// 的编译期资产），并删除该 asset；同时移除 manifest 链接——file:// 下无 PWA 语义且不可达。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { RsbuildPlugin } from '@rsbuild/core'

const __dirname = dirname(fileURLToPath(import.meta.url))

const FAVICON_ASSET = 'static/favicon.ico'
const FAVICON_URL = 'https://gi.cocogoat.cn/static/favicon.ico'
const MANIFEST_LINK = '<link rel="manifest" href="/manifest.json" />'

export const inlineFaviconPlugin = (): RsbuildPlugin => ({
    name: 'cocogoat:inline-favicon',
    setup(api) {
        api.processAssets({ stage: 'summarize', environments: ['singlefile'] }, ({ compilation, sources }) => {
            const htmlAsset = compilation.assets['index.html']
            if (!htmlAsset) return
            const iconAsset = compilation.assets[FAVICON_ASSET]
            const iconBuffer = iconAsset
                ? iconAsset.source()
                : readFileSync(join(__dirname, '../public', FAVICON_ASSET))
            const dataUrl = `data:image/x-icon;base64,${Buffer.from(iconBuffer).toString('base64')}`
            const html = htmlAsset.source().toString()
            if (!html.includes(FAVICON_URL)) {
                throw new Error('[cocogoat:inline-favicon] index.html 未找到 favicon CDN 链接')
            }
            const updated = html
                .replace(FAVICON_URL, dataUrl)
                .replace(MANIFEST_LINK, '')
            compilation.updateAsset('index.html', new sources.RawSource(updated))
            // icon 资产已被内联，产物中删除
            if (iconAsset) compilation.deleteAsset(FAVICON_ASSET)
        })
    },
})
