// 自研 swManifestPlugin：
// 1. 在 web environment 的 processAssets 末段（'report'，晚于 optimize-hash 的真实
//    contenthash 定稿）收集静态资产清单（规则见 ./sw-manifest-shared.mts），以 md5:8 命名
//    emit 为 static/sw/<md5:8>.json（格式：相对 dist 根的路径数组）。
//    注意：不能在更早的阶段（如 'summarize'）收集——彼时 asset key 尚未经过
//    RealContentHash 定稿，清单会被随后触发的真实 hash 重命名弄脏（文件名 md5 与
//    内容 md5 失配，且列表会引用已不存在的旧文件名）。
// 2. 回写 index.html 中预置占位符：
//    __COGOAT_BUILD__        → data-build（构建时间，YYMMDDHHmm）
//    __COGOAT_SW_MANIFEST__  → data-sw-manifest（assetPrefix + 清单路径，绝对 URL）
//    回写发生在 html-rspack-plugin 已生成 index.html 资产之后（processAssets 末段），
//    必须走 emit 后回写，因为清单 md5 依赖全部资产的最终文件名。
//    index.html 中的 <!--SKELETON--> 注释为骨架屏类 SSG 注入预留的扩展点，本插件原样保留。
// 3. singlefile 变体（emitManifest: false）：单文件无预缓存语义、无清单产物，
//    退化为仅回写占位符——data-sw-manifest 置空串（运行时 serviceWorkerEntrance 在
//    SINGLEFILE 守卫下提前返回，不消费该值），在 'summarize' 阶段执行（不依赖资产定稿名）。
import { createHash } from 'node:crypto'
import type { RsbuildPlugin } from '@rsbuild/core'
import { isPrecacheAsset, SW_MANIFEST_DIR } from './sw-manifest-shared.mts'

export type SwManifestPluginOptions = {
    /** 与 rsbuild.config 的 output.assetPrefix 同源（含末尾斜杠），用于拼 data-sw-manifest 绝对 URL */
    assetPrefix: string
    /** 构建时间（YYMMDDHHmm），写入 data-build */
    build: string
    /** 只在指定 environment 执行（默认 web；sw environment 无 HTML 且不收集清单） */
    environment?: string
    /** false = singlefile 变体：不收集/发射清单，仅回写占位符（data-sw-manifest 为空串） */
    emitManifest?: boolean
}

export const swManifestPlugin = (options: SwManifestPluginOptions): RsbuildPlugin => ({
    name: 'cocogoat:sw-manifest',
    setup(api) {
        const emitManifest = options.emitManifest ?? true
        api.processAssets(
            // 清单模式必须在 'report'（晚于 optimize-hash 的真实 contenthash 定稿）；
            // 占位符回写模式无此依赖，用更早的 'summarize' 即可
            { stage: emitManifest ? 'report' : 'summarize', environments: [options.environment ?? 'web'] },
            ({ compilation, sources }) => {
                let manifestUrl = ''
                if (emitManifest) {
                    const files = Object.keys(compilation.assets).filter(isPrecacheAsset).sort()
                    const manifest = JSON.stringify(files)
                    const md5 = createHash('md5').update(manifest).digest('hex').substring(0, 8)
                    const manifestPath = `${SW_MANIFEST_DIR}${md5}.json`
                    compilation.emitAsset(manifestPath, new sources.RawSource(manifest), {
                        immutable: true,
                    })
                    manifestUrl = `${options.assetPrefix}${manifestPath}`
                }
                const htmlAsset = compilation.assets['index.html']
                if (htmlAsset) {
                    const html = htmlAsset.source().toString()
                    const updated = html
                        .replaceAll('__COGOAT_SW_MANIFEST__', manifestUrl)
                        .replaceAll('__COGOAT_BUILD__', options.build)
                    compilation.updateAsset('index.html', new sources.RawSource(updated))
                }
            },
        )
    },
})
