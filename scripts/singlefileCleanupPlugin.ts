// singlefile 产物清理（仅 singlefile 环境，'report' 末段执行）：
// 契约 = dist 唯一产物 cocogoat html。一切必要内容（初始/异步 chunk、worker、gzip 资源、
// 字体/图片、favicon）已在 'summarize' 前后经 inlineScripts/inlineStyles/内联工厂进 html；
// 本插件删除残余不可达产物——monaco 语言 workerManager 的原生 worker chunk（运行时经
// MonacoEnvironment.getWorker 分派，descriptor.createWorker 永不执行）、其连带 new URL
// 资产（editorWebWorkerMain）等。可达性由 file:// 冒烟（零 pageerror、零外部请求）兜底验证。
// favicon.ico 的 publicDir 副本为构建收尾后的 fs 拷贝（环境级 server.publicDir 不生效，
// rsbuild 在环境合并前归一化该字段），故在 onCloseBuild 按「内联 + 删产物」补删；
// favicon.png 为保留的 public 副本，不删。
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import type { RsbuildPlugin } from '@rsbuild/core'

export const singlefileCleanupPlugin = (): RsbuildPlugin => ({
    name: 'cocogoat:singlefile-cleanup',
    setup(api) {
        // 'dev-tooling'（晚于 JS 最小化、早于 html 插件的 OPTIMIZE_INLINE 内联阶段）：单文件内联的经典陷阱——
        // 内联脚本内容含 '</script' 字面量会提前终止 <script> 标签；含 '<!--' 会进入
        // script-data-escaped 解析态，配合 JS 中的 '<script' 字符串（monaco 等）形成双重
        // 转义态，令真实闭合标签失效、整个脚本不被执行（rsbuild 官方 inlineScripts 不转义）。
        // '<\/script' 与 '<\x21!--'（'!' = \x21）在 JS 字符串/模板/正则（含 u flag）中均与
        // 原文语义完全一致，转义不改变运行时行为。html 生成后从产物侧转义为时已晚，
        // 且无法区分真实闭合标签与字符串字面量。
        api.processAssets({ stage: 'dev-tooling', environments: ['singlefile'] }, ({ compilation, sources }) => {
            for (const name of Object.keys(compilation.assets)) {
                if (!name.endsWith('.js')) continue
                const asset = compilation.assets[name]
                const content = asset.source().toString()
                if (!content.includes('</script') && !content.includes('<!--')) continue
                const escaped = content.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\x21!--')
                console.log(`[cocogoat:escape] ${name} +${escaped.length - content.length}`)
                compilation.updateAsset(name, new sources.RawSource(escaped))
            }
        })
        api.processAssets({ stage: 'report', environments: ['singlefile'] }, ({ compilation }) => {
            for (const name of Object.keys(compilation.assets)) {
                if (name === 'index.html') continue
                compilation.deleteAsset(name)
            }
        })
        api.onCloseBuild?.(async () => {
            rmSync(join(api.context.distPath, 'static/favicon.ico'), { force: true })
            // public/data 仅服务 web/dev 远程数据形态；singlefile 数据已静态内联，不能随 publicDir 残留
            rmSync(join(api.context.distPath, 'data'), { recursive: true, force: true })
        })
    },
})
