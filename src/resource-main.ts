// 资源供给（web 模式）：
// 大 blob 全部来自自有 CDN 路径 ${BASE_URL}static/res/<name>（稳定文件名，rsbuild output.copy 产出）。
// singlefile 经 bundler alias 使用 src/resource-singlefile.ts（?gzip 内联）。
import resources, { setResources } from './resources'
import { RES_NAMES } from './res-assets'
import { ElMessageBox } from 'element-plus'
import 'element-plus/theme-chalk/el-overlay.css'
import 'element-plus/theme-chalk/el-message-box.css'

// SW 已接管时走 /_sw/resources/*（SW 侧回源 ${BASE_URL}static/res/ 并 CacheFirst），
// 否则直连资源路径。worker 上下文无 navigator.serviceWorker，自然落到直连分支。
const resourceBase =
    typeof navigator !== 'undefined' && navigator.serviceWorker?.controller
        ? '/_sw/resources/'
        : `${process.env.BASE_URL}static/res/`

export const defaultResources = Object.fromEntries(RES_NAMES.map((name) => [name, resourceBase + name]))

/** SW 已接管时把资源通道切换到 /_sw/resources/*（SW 侧回源 static/res/ 并 CacheFirst）。
 * 供 serviceWorkerEntrance 在应用启动后调用——此刻 controller 一定就绪，
 * 早于该时机的模块求值阶段 controller 尚不可靠。 */
export function useSwResourceChannel() {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
        setResources(Object.fromEntries(RES_NAMES.map((name) => [name, `/_sw/resources/${name}`])))
    }
}

export const absoluteSizes = {
    'ort-wasm-simd-threaded.wasm': 6416737,
    'ort-wasm-simd.wasm': 7177826,
    'ort-wasm-threaded.wasm': 5959415,
    'ort-wasm.wasm': 6765843,
    'opencv-normal.wasm': 3548861,
    'opencv-simd.wasm': 4752861,
    'ppocr.ort': 4504512,
    'yas.ort': 8928032,
} as Record<string, number>

export function getBlobWithProgress(
    url: string,
    onprogress: (finished: number, total: number) => unknown,
    fallbackSize = 8 * 1024 * 1024, // 8M
): Promise<Blob> {
    if (url.startsWith('data:application/gzip')) {
        return (async () => {
            const f = fetch(url)
            try {
                if (window.DecompressionStream) {
                    const ds = new window.DecompressionStream('gzip')
                    const response = await f
                    if (!response.body) {
                        throw new Error('No body')
                    }
                    const decompressedStream = response.body.pipeThrough(ds)
                    console.log('Decompressed successfully using stream')
                    return await new Response(decompressedStream).blob()
                } else {
                    throw new Error('DecompressionStream not available')
                }
            } catch (e) {
                if (!document.querySelector('.el-overlay.is-message-box'))
                    ElMessageBox({
                        title: '出错了！',
                        message: '您当前的浏览器版本过低，请升级浏览器或连接网络再试。',
                        showConfirmButton: false,
                        showClose: false,
                        closeOnClickModal: false,
                        closeOnPressEscape: false,
                    })
                throw new Error('cannot decompress file')
            }
        })()
    } else if (url.startsWith('data:')) {
        return fetch(url).then((res) => res.blob())
    }
    const xhr = new XMLHttpRequest()
    xhr.open('GET', url, true)
    xhr.responseType = 'blob'
    xhr.onprogress = (e) => {
        let total = 0
        if (e.lengthComputable) {
            total = e.total
        } else {
            total = Number(xhr.getResponseHeader('content-length') || fallbackSize)
        }
        if (total > 0) onprogress(e.loaded, total)
    }
    return new Promise((resolve, reject) => {
        xhr.onload = () => {
            if (xhr.status === 200) {
                resolve(xhr.response)
            } else {
                reject(new Error(`${xhr.status} ${xhr.statusText}`))
            }
        }
        xhr.onerror = () => {
            reject(new Error(`${xhr.status} ${xhr.statusText}`))
        }
        xhr.send()
    })
}
export async function requireAsBlob(names: string[], onprogress: (progress: number) => unknown) {
    const urls = names
        .map((name) => ({
            name,
            url: resources[name],
            progress: 0,
        }))
        .filter((item) => !item.url.includes('blob:'))
    const sendProgress = () => {
        onprogress(Math.round((urls.reduce((acc, item) => acc + item.progress, 0) / urls.length) * 9999) / 100)
    }
    const promises = urls.map(async (item) => {
        const blob = await getBlobWithProgress(
            item.url,
            (finished, total) => {
                item.progress = Math.min(finished / total, 1)
                sendProgress()
            },
            absoluteSizes[item.name],
        )
        return { name: item.name, blob }
    })
    const ret = await Promise.all(promises)
    for (const item of ret) {
        if (location.protocol === 'file:') {
            // blob not supported in file protocol, use base64 instead
            resources[item.name] = await blobToBase64(item.blob)
        } else {
            resources[item.name] = URL.createObjectURL(item.blob)
        }
    }
}
function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.readAsDataURL(blob)
    })
}
