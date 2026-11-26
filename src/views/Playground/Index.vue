<template>
    <div v-if="loading" class="scanner-loading">
        <div :class="$style.loader">
            <div class="loader-animation">
                <span class="cssload-loader"><span class="cssload-loader-inner"></span></span>
            </div>
            <div class="loader-text">椰羊正在饮甘露，马上就来</div>
            <div class="loader-progress">
                <div class="loader-progress-bar" :style="{ width: progress + '%' }"></div>
            </div>
            <div class="loader-progress-text">
                <span>{{ progressText || `${progress.toFixed(2)}%` }}</span>
            </div>
        </div>
    </div>
    <div v-else :class="$style.main">
        <div ref="editorEl" :class="$style.left"></div>
        <div :class="$style.right">
            <div class="preview">
                <div>
                    <span class="sel-span" @click="file1?.click()">点此选择输入图片（<code>cv_in</code>）</span>
                    <div class="cc" @click=";($event.currentTarget as HTMLElement)?.classList.toggle('click')">
                        <img :src="imgsrc" />
                    </div>
                </div>
                <div>
                    <span class="sel-span" @click="file2?.click()">点此选择第二输入（<code>cv_sub</code>）</span>
                    <div class="cc" @click=";($event.currentTarget as HTMLElement)?.classList.toggle('click')">
                        <img :src="imgsrc2" />
                    </div>
                </div>
                <div>
                    <span>输出结果（<code>cv_canvas</code>）</span>
                    <div class="cc" @click=";($event.currentTarget as HTMLElement)?.classList.toggle('click')">
                        <canvas ref="cvsel" />
                    </div>
                </div>
            </div>
            <div class="bottom-bar">
                <el-popover placement="top-end" title="代码提示" :width="360" trigger="click">
                    <template #reference>
                        <el-link type="primary">代码提示</el-link>
                    </template>
                    <div :class="$style.popover">
                        内置的全局变量：
                        <li><code>cv</code>：OpenCV.js</li>
                        <li><code>cv_in</code>：输入图片（<code>HTMLImageElement</code>）</li>
                        <li><code>cv_sub</code>：输入图片 2（<code>HTMLImageElement</code>）</li>
                        <li><code>cv_canvas</code>：输出 Canvas（<code>HTMLCanvasElement</code>）</li>
                        <br /><br />
                        请在开发者工具中查看 Console 输出。
                    </div>
                </el-popover>
                <el-button class="run-btn" type="primary" @click="run">Run!</el-button>
            </div>
            <input ref="file1" type="file" @change="onImageChange($event, 1)" />
            <input ref="file2" type="file" @change="onImageChange($event, 2)" />
        </div>
    </div>
</template>

<script lang="ts">
/* eslint-disable @typescript-eslint/ban-ts-comment,@typescript-eslint/no-explicit-any */
import { init as initOcr } from '@/modules/ocr'
import { init as initYas } from '@/modules/yas'
import { requireAsBlob } from 'resource-impl'
import { hasSIMD } from '@/utils/compatibility'
import { getCV, cvTranslateError, toIMat, fromIMat } from '@/utils/cv'
import { defineComponent, ref, nextTick, watch, onMounted, onBeforeUnmount } from 'vue'
import { getMonacoWorker } from './monacoWorkers'
import cvdts from './opencv.d.ts.txt?raw'
import pldts from './playground.d.ts.txt?raw'
import * as achievementScanner from '@/views/AchievementScanner/scanner/scanner.worker.expose'
import * as artifactScanner from '@/views/ArtifactScanner/scanner/scanner.expose'
import { IMatFromImageElement, toCanvas } from '@/utils/IMat'
import { initMap } from '../ArtifactScanner/scanner/map'
import { achievementsAmos as achevementsAmos, charactersAmos, artifactAmos } from '@/data/datasets'
import { initAchievementMap } from '../AchievementScanner/scanner/achievementsList'
import { i18n } from '@/i18n'
import * as _ from 'lodash-es'
export default defineComponent({
    setup() {
        const code = ref(`const src = cv.imread(cv_in)
cv.imshow(cv_canvas,src)
src.delete()`)
        const progress = ref(0)
        const progressText = ref('')
        const editorEl = ref(null as HTMLElement | null)
        const loading = ref(true)
        const imgel = new Image()
        const imgel2 = new Image()
        const imgsrc = ref('')
        const imgsrc2 = ref('')
        const cvsel = ref(null as HTMLCanvasElement | null)
        // monaco 0.56 的类型走 exports 解析（tsconfig moduleResolution: bundler）
        let editor: {
            getValue(): string
            setValue(value: string): void
            onDidChangeModelContent(fn: () => void): unknown
        } | null = null
        onMounted(async () => {
            const ortWasm = hasSIMD ? 'ort-wasm-simd.wasm' : 'ort-wasm.wasm'
            const ocvWasm = hasSIMD ? 'opencv-simd.wasm' : 'opencv-normal.wasm'
            await requireAsBlob([ortWasm, ocvWasm, 'ppocr.ort', 'yas.ort'], (e) => {
                progress.value = e
            })
            progressText.value = '应用初始化'
            const [cv] = await Promise.all([getCV(), initOcr()])
            await initYas()
            // monaco ESM 本地化：编辑器主模块与 worker 都走打包产物（Playground 路由懒加载 chunk）。
            // 0.56 的默认入口(esm/vs/index.js)不含语言服务贡献点，typescript 补全需显式引入；
            // worker 按 label 路由（editor 主 worker / typescript 语言服务 worker），
            // 均经 corsWorker 包装——生产 CDN 跨域时走 blob+importScripts（与 scanner worker 同机制）
            self.MonacoEnvironment = {
                getWorker: (_module: string, label: string) => getMonacoWorker(label),
            }
            const monaco = await import('monaco-editor')
            // monaco 0.56：javascriptDefaults 由 ts contribution 模块直接导出
            const tsDefaults = await import('monaco-editor/language/typescript/monaco.contribution.js')
            // playground 脚本依赖 window._（本地 lodash）
            // @ts-ignore
            window._ = _
            // loading 置 false 后 editorEl 所在的 v-else 分支才渲染，需 nextTick 等 DOM 就绪
            loading.value = false
            await nextTick()
            if (editorEl.value) {
                const created = monaco.editor.create(editorEl.value, {
                    value: code.value,
                    language: 'javascript',
                    theme: 'vs-dark',
                    automaticLayout: true,
                })
                editor = created
                created.onDidChangeModelContent(() => {
                    const value = created.getValue()
                    if (typeof value === 'string' && value !== code.value) {
                        code.value = value
                    }
                })
            }
            tsDefaults.javascriptDefaults.addExtraLib(cvdts, 'opencv.d.ts')
            tsDefaults.javascriptDefaults.addExtraLib(pldts, 'playground.d.ts')
            // @ts-ignore
            window.c = {
                achievement: achievementScanner.W,
                artifact: artifactScanner.W,
                toIMat,
                fromIMat,
                toCanvas,
                IMatFromImageElement,
            }
            // @ts-ignore
            window.cv = cv
            // @ts-ignore
            window.cvTranslateError = cvTranslateError
            const i18nAmos = _.cloneDeep(i18n.amos)
            initMap({
                map: artifactAmos,
                params: i18n.atifactParams,
                characters: charactersAmos,
                amos: i18nAmos,
            })
            initAchievementMap(achevementsAmos, i18nAmos)
        })
        // code ← 编辑器内容变化已在 onDidChangeModelContent 中同步；此处处理反向（iframe postMessage 等外部赋值）
        watch(code, (v) => {
            if (editor && editor.getValue() !== v) {
                editor.setValue(v)
            }
        })
        watch(
            () => cvsel.value,
            () => {
                if (!cvsel.value) {
                    return
                }
                // @ts-ignore
                window.cv_in = imgel
                // @ts-ignore
                window.cv_sub = imgel2
                // @ts-ignore
                window.cv_canvas = cvsel.value
            },
        )
        const onImageChange = (e: Event, n: number) => {
            const files = (e.target as HTMLInputElement).files
            if (!files || !files[0]) return
            const file = files[0]
            const bloburi = URL.createObjectURL(file)
            const el = n === 1 ? imgel : imgel2
            const sr = n === 1 ? imgsrc : imgsrc2
            if (el) {
                try {
                    URL.revokeObjectURL(sr.value)
                } catch (e) {}
                sr.value = bloburi
                el.src = bloburi
            }
        }
        const editorChange = (ev: unknown) => {
            if (typeof ev === 'string') {
                code.value = ev
            }
        }
        const editorMount = (monaco: any) => {
            monaco.languages.typescript.javascriptDefaults.addExtraLib(cvdts, 'opencv.d.ts')
            monaco.languages.typescript.javascriptDefaults.addExtraLib(pldts, 'playground.d.ts')
        }
        const run = function () {
            let AsyncFunction
            try {
                // eslint-disable-next-line no-new-func
                AsyncFunction = Object.getPrototypeOf(new Function('return async function () {}')()).constructor
            } catch (e) {
                AsyncFunction = Function
            }
            const execWrap = new AsyncFunction(
                `try {;${code.value};} catch (e) {if (typeof e === 'number') {console.error(cvTranslateError(cv, e))}else{console.error(e)}}`,
            )
            try {
                execWrap.bind(window)()
            } catch (e) {
                console.error(e)
            }
        }
        const messageHandler = async (ev: MessageEvent) => {
            const { app, event, data } = ev.data
            if (app !== 'cocogoat.playground') return
            switch (event) {
                case 'code':
                    code.value = data
                    break
                case 'run':
                    run()
                    break
            }
        }
        window.addEventListener('message', messageHandler)
        onBeforeUnmount(() => {
            window.removeEventListener('message', messageHandler)
        })
        function send<T>(event: string, data: T) {
            parent &&
                window !== parent &&
                parent.postMessage(
                    {
                        app: 'cocogoat.playground',
                        event,
                        data: JSON.parse(JSON.stringify(data)),
                    },
                    '*',
                )
        }
        watch(code, (v) => {
            send('code', v)
        })
        return {
            loading,
            progress,
            progressText,
            code,
            imgsrc,
            imgsrc2,
            cvsel,
            onImageChange,
            editorEl,
            file1: ref(null as HTMLInputElement | null),
            file2: ref(null as HTMLInputElement | null),
            run,
        }
    },
})
</script>

<style lang="scss" module>
.popover {
    font-family:
        Sarasa Term SC,
        Consolas,
        Microsoft Yahei;
    code {
        font-family:
            Sarasa Term SC,
            Consolas,
            Microsoft Yahei;
        color: var(--c-theme);
    }
}
.main {
    height: 100vh;
    position: relative;
    background: #1e1e1e;
    overflow: hidden;
    .left {
        position: absolute;
        left: 0;
        top: 0;
        right: 0;
        bottom: 200px;
    }
    .right {
        position: absolute;
        bottom: 0;
        right: 0;
        left: 0;
        height: 200px;
        background: #1e1e1e;
        :global {
            .preview {
                height: calc(100% - 50px);
                display: flex;
                color: #aaa;
                font-family:
                    Sarasa Term SC,
                    Microsoft Yahei;
                text-align: center;
                & > div {
                    flex: 1;
                    code {
                        background: #000;
                        font-family:
                            Sarasa Term SC,
                            Consolas,
                            Microsoft Yahei;
                        color: #fff;
                    }
                    span.sel-span {
                        cursor: default;
                        height: 20px;
                        display: block;
                        width: 100%;
                    }
                    .sel-span {
                        cursor: pointer;
                        &:hover {
                            opacity: 0.8;
                        }
                    }
                    .cc {
                        height: calc(100% - 20px);
                        display: flex;
                        padding: 10px;
                        align-items: center;
                        justify-content: center;
                        box-sizing: border-box;
                        &.click {
                            position: fixed;
                            top: 50px;
                            left: 50px;
                            right: 50px;
                            height: calc(100vh - 100px) !important;
                            background: rgba(255, 255, 255, 0.3);
                            border-radius: 10px;
                            z-index: 5;
                        }
                        img,
                        canvas {
                            border: 2px dashed var(--c-theme);
                            width: auto;
                            height: auto;
                            max-width: 100%;
                            max-height: 100%;
                        }
                    }
                }
            }
            .bottom-bar {
                height: 50px;
                line-height: 50px;
                .el-link {
                    padding-left: 20px;
                }
                .run-btn {
                    border-radius: 3px;
                    width: 120px;
                    float: right;
                    margin-right: 20px;
                    margin-top: 10px;
                }
            }
        }
        input {
            display: none;
        }
    }
}

.loader {
    width: 200px;
    padding-top: 40vh;
    color: #666;
    text-align: center;
    font-size: 14px;
    margin: 0 auto;
    :global {
        .loader-text {
            padding-top: 15px;
        }
        .cssload-loader {
            display: block;
            margin: 0 auto;
            width: 30px;
            height: 30px;
            position: relative;
            border: 3px solid #333;
            &:local {
                animation: scanner-cssload-loader 2.3s infinite ease;
            }
        }
        .cssload-loader-inner {
            vertical-align: top;
            display: inline-block;
            width: 100%;
            background-color: #333;
            &:local {
                animation: scanner-cssload-loader-inner 2.3s infinite ease-in;
            }
        }
        .loader-progress {
            width: 170px;
            height: 2px;
            background: #ddd;
            margin: 0 auto;
            margin-top: 20px;
            position: relative;
            .loader-progress-bar {
                width: 0;
                height: 100%;
                background: var(--c-text);
                position: absolute;
                left: 0;
                top: 0;
            }
        }
        .loader-progress-text {
            font-size: 12px;
            position: relative;
            top: -12px;
            background: #fff;
            display: inline-block;
            padding: 0 4px;
        }
    }
}
@keyframes scanner-cssload-loader {
    0% {
        transform: rotate(0deg);
    }

    25% {
        transform: rotate(180deg);
    }

    50% {
        transform: rotate(180deg);
    }

    75% {
        transform: rotate(360deg);
    }

    100% {
        transform: rotate(360deg);
    }
}
@keyframes scanner-cssload-loader-inner {
    0% {
        height: 0%;
    }

    25% {
        height: 0%;
    }

    50% {
        height: 100%;
    }

    75% {
        height: 100%;
    }

    100% {
        height: 0%;
    }
}
</style>
