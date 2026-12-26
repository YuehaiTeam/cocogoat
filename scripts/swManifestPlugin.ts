// 自研 swManifestPlugin：在 web environment 的 processAssets 末段（'report'，晚于
// optimize-hash 的真实 contenthash 定稿）收集静态资产清单，以 md5:8 命名 emit 为
// static/sw/<md5:8>.json（格式：相对 dist 根的路径数组），并把 index.html 中的
// data-sw-manifest="" 回写为清单绝对 URL。不能在更早阶段收集：彼时 asset key 尚未经过
// RealContentHash 定稿，清单会被随后触发的真实 hash 重命名弄脏。singlefile 无预缓存语义，
// index.html 中的空串自然保留。
import { createHash } from 'node:crypto'
import type { RsbuildPlugin } from '@rsbuild/core'

const PRECACHE_DIRS = ['static/js/', 'static/css/', 'static/img/', 'static/fonts/']
const EXCLUDED_EXTS = ['.map', '.html']
const SW_MANIFEST_DIR = 'static/sw/'

function isPrecacheAsset(path: string): boolean {
    if (!PRECACHE_DIRS.some((dir) => path.startsWith(dir))) return false
    if (EXCLUDED_EXTS.some((ext) => path.endsWith(ext))) return false
    return true
}

export type SwManifestPluginOptions = {
    /** 与 rsbuild.config 的 output.assetPrefix 同源（含末尾斜杠），用于拼 data-sw-manifest 绝对 URL */
    assetPrefix: string
}

export const swManifestPlugin = (options: SwManifestPluginOptions): RsbuildPlugin => ({
    name: 'cocogoat:sw-manifest',
    setup(api) {
        api.processAssets({ stage: 'report', environments: ['web'] }, ({ compilation, sources }) => {
            const files = Object.keys(compilation.assets).filter(isPrecacheAsset).sort()
            const manifest = JSON.stringify(files)
            const md5 = createHash('md5').update(manifest).digest('hex').substring(0, 8)
            const manifestPath = `${SW_MANIFEST_DIR}${md5}.json`
            compilation.emitAsset(manifestPath, new sources.RawSource(manifest), {
                immutable: true,
            })
            const manifestUrl = `${options.assetPrefix}${manifestPath}`
            const htmlAsset = compilation.assets['index.html']
            if (htmlAsset) {
                const html = htmlAsset.source().toString()
                const updated = html.replace('data-sw-manifest=""', `data-sw-manifest="${manifestUrl}"`)
                compilation.updateAsset('index.html', new sources.RawSource(updated))
            }
        })
    },
})
