import { execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginVue } from '@rsbuild/plugin-vue'
import { pluginSass } from '@rsbuild/plugin-sass'
import AutoImport from 'unplugin-auto-import/rspack'
import Components from 'unplugin-vue-components/rspack'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import dayjs from 'dayjs'
import { swManifestPlugin } from './scripts/swManifestPlugin'
import { skeletonSsgPlugin } from './scripts/skeletonSsgPlugin'
import { inlineFaviconPlugin } from './scripts/inlineFaviconPlugin'
import { singlefileCleanupPlugin } from './scripts/singlefileCleanupPlugin'
import { RES_NAMES } from './src/res-assets'

const __dirname = dirname(fileURLToPath(import.meta.url))
const requireDependency = createRequire(import.meta.url)
const gzipLoaderPath = resolve(__dirname, 'scripts/gzipLoader.mjs')
const inlineWorkerCallLoaderPath = resolve(__dirname, 'scripts/inlineWorkerCallLoader.mjs')
const globEagerLoaderPath = resolve(__dirname, 'scripts/globEagerLoader.mjs')

const isProd = process.env.NODE_ENV === 'production'
const isTest = process.env.CF_PAGES === '1'
const fileEnv = loadEnv({ cwd: __dirname, prefixes: ['VUE_APP_'] }).parsed
const getEnv = (key: string) => process.env[key] ?? fileEnv[key]

// 生产资产前缀固定为 CDN（部署模型：入口站直出 HTML，静态资产走自有 CDN）；
// 本地验证生产产物时可覆盖为 '/'，如 `VUE_APP_CDN_PREFIX=/ pnpm build:rsbuild`
const assetPrefix = getEnv('VUE_APP_CDN_PREFIX') || (isProd ? 'https://gi.cocogoat.cn/' : '/')

function gitInfo() {
    const exec = (cmd: string) => {
        try {
            return execSync(cmd, { cwd: __dirname }).toString().trim()
        } catch {
            return ''
        }
    }
    const sha = exec('git rev-parse --short=8 HEAD')
    const abbrevRef = exec('git rev-parse --abbrev-ref HEAD')
    const commitMessage = exec('git log -1 --format=%B')
    return {
        sha: sha || '',
        brc: abbrevRef && abbrevRef !== 'HEAD' ? abbrevRef : 'unknown',
        msg: ((commitMessage || '').split('-----END PGP SIGNATURE-----')[1] || '').trim() || commitMessage || '',
    }
}
const git = gitInfo()
const build = dayjs().format('YYMMDDHHmm')

const escapeHtmlAttribute = (value: string) =>
    value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')


// 大 blob 资源自有化：稳定文件名、无 hash，
// 产出到 dist/static/res/<原文件名>；不进预缓存清单（走 /_sw/resources/* 通道）。
// 仅 web/sw 环境需要——singlefile 的资源以 ?gzip 内联（resource-singlefile.ts）无需落盘；
// output.copy 环境合并语义为 concat，无法在 singlefile 侧用空数组排除，故显式移入两个环境
const resourceCopy = () => [
    // opencv/ppocr/yas：仓库顶层 resources/ 目录原样搬入
    { from: 'resources', to: 'static/res' },
    // ort wasm：不落仓库，构建期从依赖拷入（版本随锁定的 onnxruntime-web 1.10.0）；
    // 逐文件 from→to，避免 glob copy 保留 node_modules 层级
    ...RES_NAMES.filter((name) => name.startsWith('ort-wasm')).map((name) => ({
        from: `node_modules/onnxruntime-web/dist/${name}`,
        to: `static/res/${name}`,
    })),
]

console.log(`[cocogoat-web][rsbuild] Build ${process.env.NODE_ENV} ${git.brc}#${git.sha}/${build}`)
console.log(`assetPrefix: ${assetPrefix}`)

export default defineConfig({
    // 本地 preview/dev 提供静态服务时，/static/sw.js 以 scope / 注册需要该响应头；
    // 生产走入口站根 /sw.js（stub），不受影响
    server: {
        headers: {
            'Service-Worker-Allowed': '/',
        },
    },
    source: {
        // entry 按环境拆分（environments 配置会与顶层合并，放在顶层会让 sw 环境把
        // index 入口也打一份并撞上 sw.js 文件名）：web → src/main.ts，sw → sw/index.ts
        alias: {
            '@': './src',
            lodash: 'lodash-es',
        },
        define: {
            'process.env.BASE_URL': JSON.stringify(assetPrefix),
            'process.env.VUE_APP_APIBASE': JSON.stringify(getEnv('VUE_APP_APIBASE')),
            'process.env.VUE_APP_APIBASECN': JSON.stringify(getEnv('VUE_APP_APIBASECN')),
            'process.env.VUE_APP_SENTRY': JSON.stringify(getEnv('VUE_APP_SENTRY')),
            'process.env.VUE_APP_CLIENT_MIN_VER': JSON.stringify(getEnv('VUE_APP_CLIENT_MIN_VER')),
            'process.env.VUE_APP_TEST': JSON.stringify(isTest ? 'true' : 'false'),
            'process.env.VUE_APP_SINGLEFILE': JSON.stringify('false'),
            'process.env.VUE_APP_ROUTER_HASH': JSON.stringify('false'),
            // 开发为 true、生产为 false：供 compatibility.ts 的 isLocal → ocrCompatible 门控
            'process.env.VUE_APP_LOCALRES': JSON.stringify(isProd ? 'false' : 'true'),
            // SW 注册 URL：生产固定同源 /sw.js（入口站 stub）；本地 preview 下产物在
            // /static/sw.js，冒烟时以 VUE_APP_SW_URL=/static/sw.js 覆盖
            'process.env.VUE_APP_SW_URL': JSON.stringify(getEnv('VUE_APP_SW_URL') || '/sw.js'),
            // 构建元信息（BUILD/TIMESTAMP/GIT_*，每次构建变化）不入 define——可复现构建
            // 前提是 JS 产物不含时间戳；仅经 html.templateParameters 注入 index.html 的
            // data-* 属性，运行时从 document.documentElement.dataset 读（§2.3 路由表）
        },
    },
    html: {
        template: './index.html',
        inject: 'body',
        crossorigin: true,
        // 构建元信息注入 index.html（data-build 仍由 swManifestPlugin 在 processAssets
        // 'report' 阶段回写占位符——清单 md5 依赖资产定稿名；其余四项构建期已知，
        // 模板期直接注入即可）。构建元信息先显式做 HTML 属性转义，防止 git msg 破坏属性上下文。
        templateParameters: {
            BUILD_TIMESTAMP: escapeHtmlAttribute(String(Date.now())),
            BUILD_GIT_SHA: escapeHtmlAttribute(git.sha),
            BUILD_GIT_BRC: escapeHtmlAttribute(git.brc),
            BUILD_GIT_MSG: escapeHtmlAttribute(git.msg),
        },
    },
    output: {
        assetPrefix,
        distPath: {
            root: 'dist',
            js: 'static/js',
            jsAsync: 'static/js',
            css: 'static/css',
            cssAsync: 'static/css',
            image: 'static/img',
            svg: 'static/img',
            font: 'static/fonts',
            wasm: 'static/assets',
            assets: 'static/assets',
        },
        filenameHash: true,
        sourceMap: { js: 'hidden-source-map' },
        legalComments: 'none',
        cssModules: {
            localIdentName: '[local]-[hash:6]',
            exportLocalsConvention: 'camelCaseOnly',
        },
    },
    tools: {
        rspack: (config, utils) => {
            const singlefile = utils.environment.name === 'singlefile'
            config.module = config.module || {}
            // corsWorker 以同名子类遮蔽浏览器 Worker；默认 parser 只识别全局 Worker。
            // 注册导入构造器 alias，保证 scanner / Monaco 的 TS worker 被作为 worker entry
            // 交给子编译器打包，而不是作为 asset 原样发射。'...' 保留内置 Worker 语法。
            config.module.parser = {
                ...config.module.parser,
                javascript: {
                    ...config.module.parser?.javascript,
                    worker: ['...', 'Worker from @/utils/corsWorker'],
                },
            }
            config.module.rules = [
                ...(config.module.rules || []),
                {
                    // `?raw`（含 `?raw&dictcompress`）：以字符串内容内联
                    resourceQuery: /raw/,
                    type: 'asset/source',
                },
                singlefile
                    ? {
                          // `?url&gzip`（singlefile）：gzip -9 后内联为 data:application/gzip;base64
                          // （运行时 DecompressionStream 解压）
                          resourceQuery: /gzip/,
                          type: 'javascript/auto',
                          use: [{ loader: gzipLoaderPath }],
                      }
                    : {
                          // `?url`（含 `?url&gzip`、`?url&nolocal`）：web 构建一律发射为文件 URL；
                          // gzip data-url 化仅 singlefile
                          resourceQuery: /url/,
                          type: 'asset/resource',
                          generator: { filename: 'static/assets/[name].[contenthash:8][ext]' },
                      },
            ]
            if (singlefile) {
                // 关闭 splitChunks：worker 子编译会继承该配置——内联 worker 必须单 chunk
                //（内置 ?worker&inline 通道遇到 code splitting 会报错）；主 chunk 同样
                // 合并为单一入口 chunk（所有模块经 inlineScripts 进单文件）
                config.optimization = { ...config.optimization, splitChunks: false }
                // tools.rspack 函数会被 rsbuild 应用两次（归一化 + 最终配置），自定义规则
                // 必须先按 loader 路径去重再追加，否则 loader 链翻倍（gzip loader 会把
                // 自己上一遍的输出再压一遍）
                const customLoaderPaths = [gzipLoaderPath, globEagerLoaderPath, inlineWorkerCallLoaderPath]
                const hasCustomLoader = (rule: unknown) =>
                    Array.isArray((rule as { use?: { loader?: string }[] }).use) &&
                    (rule as { use: { loader?: string }[] }).use.some(
                        (u) => u.loader && customLoaderPaths.includes(u.loader),
                    )
                const baseRules = ((config.module?.rules ?? []) as unknown[]).filter(
                    (rule) => !hasCustomLoader(rule),
                )
                config.module.rules = [
                    // `?gzip`（singlefile）：gzip -9 后内联为 data:application/gzip;base64
                    //（运行时 DecompressionStream 解压）。
                    // 勿用 '?url&gzip'——会叠加命中 rsbuild 内置 ?url 通道被 asset/inline 二次编码。
                    // 必须前置：rspack 按首条匹配规则定 type
                    {
                        resourceQuery: /gzip/,
                        type: 'javascript/auto',
                        use: [{ loader: gzipLoaderPath }],
                    },
                    ...baseRules,
                    {
                        // i18n locale / sync providers：glob 惰性 chunk 无法进单文件，
                        // 构建期改写为 { eager: true }（消费侧已归一 loader 形态，web 不挂载）
                        test: [/src\/i18n\/index\.ts$/, /src\/store\/sync\.ts$/],
                        use: [{ loader: globEagerLoaderPath }],
                    },
                    {
                        // worker 调用点改写：2 个 scanner 调用点 → ?worker&inline 内联 blob 工厂。
                        // Playground / monaco 不进 singlefile（见 playground-routes alias）。
                        test: [
                            /AchievementScanner\/scanner\/scanner\.worker\.ts$/,
                            /ArtifactScanner\/scanner\/scanner\.client\.ts$/,
                        ],
                        use: [{ loader: inlineWorkerCallLoaderPath }],
                    },
                ]
                // 官方 singlefile 配方：动态 import 全部改同步（路由懒加载/exceljs/jszip
                // 内联进主 chunk，配合 output.inlineScripts 全部进单文件）
                config.module.parser = {
                    ...config.module.parser,
                    javascript: { ...config.module.parser?.javascript, dynamicImportMode: 'eager' },
                }
            }
            config.resolve = config.resolve || {}
            config.resolve.fallback = {
                ...(config.resolve.fallback || {}),
                util: requireDependency.resolve('util'),
            }
            // 资源入口切换：裸模块名 'resource-impl'
            // 作为 web/singlefile 的资源实现缝——tsconfig paths（'@/*'）优先级高于核心 alias
            // 且 environment 级 source.alias 不可靠，故用 bundler 级 alias + 无 tsconfig 映射
            // 的裸模块名。web/sw → resource-main.ts，singlefile → ?gzip 内联
            // 变体 resource-singlefile.ts（RES_NAMES 一致性自检在模块内）
            config.resolve.alias = {
                ...(config.resolve?.alias ?? {}),
                'resource-impl': singlefile
                    ? resolve(__dirname, 'src/resource-singlefile.ts')
                    : resolve(__dirname, 'src/resource-main.ts'),
                // 数据实现缝：同款机制——
                // web/sw → remote.ts（生产 apibase 网关；开发同源 /data），singlefile → local.ts（静态内联）
                'data-impl': singlefile
                    ? resolve(__dirname, 'src/data/local.ts')
                    : resolve(__dirname, 'src/data/remote.ts'),
                // Playground / monaco 不进 singlefile（eager 动态 import 会把整份编辑器打进单文件，
                // 且 ts.worker 内联有 B1）。web/sw 挂真实路由，singlefile 挂空数组。
                'playground-routes': singlefile
                    ? resolve(__dirname, 'src/router/playground-routes-empty.ts')
                    : resolve(__dirname, 'src/router/playground-routes.ts'),
            }
            config.plugins = [
                ...(config.plugins || []),
                AutoImport({
                    resolvers: [ElementPlusResolver()],
                }),
                Components({
                    dirs: [],
                    resolvers: [ElementPlusResolver()],
                }),
            ]
        },
    },
    plugins: [
        pluginVue(),
        pluginSass(),
        swManifestPlugin({ assetPrefix, build }),
        // singlefile：无预缓存语义，swManifestPlugin 退化为仅回写占位符（data-sw-manifest=""）
        swManifestPlugin({ assetPrefix, build, environment: 'singlefile', emitManifest: false }),
        skeletonSsgPlugin(),
    ],
    environments: {
        // web environment：继承顶层配置，仅补回自己的 entry 与资源 copy
        // （output.copy 环境合并为 concat，无法用空数组在 singlefile 侧排除，故显式移入各环境）
        web: {
            source: {
                entry: { index: './src/main.ts' },
            },
            output: {
                copy: resourceCopy(),
            },
        },
        sw: {
            source: {
                entry: { sw: './sw/index.ts' },
            },
            output: {
                target: 'web-worker',
                // 产物固定为 dist/static/sw.js（不 hash，与线上 CDN 路径一致）
                distPath: { root: 'dist', js: 'static', jsAsync: 'static' },
                filename: { js: 'sw.js' },
                filenameHash: false,
                copy: resourceCopy(),
            },
            tools: {
                // sw 不产出 HTML
                htmlPlugin: false,
            },
        },
        // singlefile 环境：本地单文件版
        // cocogoat-web-local.html，file:// 直开、hash 路由；扫描保留，Playground/monaco 不进。
        // 仅以 `rsbuild build --environment singlefile` 单独构建，与 web/sw 互不干扰。
        singlefile: {
            source: {
                entry: { index: './src/main.ts' },
                define: {
                    // file:// 无 history API 语义，必须 hash 路由
                    'process.env.BASE_URL': JSON.stringify('./'),
                    'process.env.VUE_APP_SINGLEFILE': JSON.stringify('true'),
                    'process.env.VUE_APP_ROUTER_HASH': JSON.stringify('true'),
                    // singlefile 即本地资源语义（isLocal → ocrCompatible）
                    'process.env.VUE_APP_LOCALRES': JSON.stringify('true'),
                },
            },
            output: {
                assetPrefix: './',
                // 官方全内联路径：初始 js/css 全部进 HTML（内联后资产从 dist 删除）
                inlineScripts: true,
                inlineStyles: true,
                // 字体/图片全部 data-url 内联（codicon/genshin 字体、页面图片）
                dataUriLimit: 2 ** 31,
                // 单文件契约：无 .map 伴随文件
                sourceMap: false,
            },
            plugins: [inlineFaviconPlugin(), singlefileCleanupPlugin()],
        },
    },
})
