// 骨架屏类 SSG：构建期把
// src/skeleton/skeleton.scss（sass 编译）+ element-plus skeleton 纯 CSS 内联
// + src/skeleton/skeleton.html 注入 index.html 的 <!--SKELETON--> 标记处。
// 与 swManifestPlugin 的 __COGOAT_* 占位符回写互不干扰：本插件在 'summarize' 阶段
// 处理 SKELETON 标记，swManifestPlugin 在更晚的 'report' 阶段回写占位符。
// 运行时行为：首屏就绪后给 #vueload 加 .hide 并移除（src/main.ts）。
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sass from 'sass-embedded'
import type { RsbuildPlugin } from '@rsbuild/core'

const __dirname = dirname(fileURLToPath(import.meta.url))
const requireDependency = createRequire(import.meta.url)
const srcRoot = join(__dirname, '../src')

function compileSkeletonCss(): string {
    const { css } = sass.compile(join(__dirname, '../src/skeleton/skeleton.scss'), {
        loadPaths: [join(__dirname, '../src/skeleton'), join(__dirname, '../node_modules')],
        quietDeps: true,
        // layout.scss 使用 `@/` → src/
        importers: [
            {
                findFileUrl(url: string) {
                    if (!url.startsWith('@/')) return null
                    return new URL(url.slice(2), pathToFileURL(srcRoot + '/'))
                },
            },
        ],
    })
    // sass 对纯 .css @import 只原样排出，浏览器解析不到；改为读文件拼接
    const epCss = [
        'element-plus/theme-chalk/el-skeleton.css',
        'element-plus/theme-chalk/el-skeleton-item.css',
    ]
        .map((id) => readFileSync(requireDependency.resolve(id), 'utf8'))
        .join('\n')
    return `${epCss}\n${css}`
}

export const skeletonSsgPlugin = (): RsbuildPlugin => ({
    name: 'cocogoat:skeleton-ssg',
    setup(api) {
        // web 与 singlefile 均注入骨架屏（单文件版首帧与 web 行为一致）
        api.processAssets({ stage: 'summarize', environments: ['web', 'singlefile'] }, ({ compilation, sources }) => {
            const htmlAsset = compilation.assets['index.html']
            if (!htmlAsset) return
            const html = htmlAsset.source().toString()
            if (!html.includes('<!--SKELETON-->')) return
            const css = compileSkeletonCss()
            const skeletonHtml = readFileSync(join(__dirname, '../src/skeleton/skeleton.html'), 'utf8').trim()
            const updated = html.replace('<!--SKELETON-->', `<style>${css}</style>${skeletonHtml}`)
            compilation.updateAsset('index.html', new sources.RawSource(updated))
        })
    },
})
