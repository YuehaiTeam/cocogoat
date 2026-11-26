import { Remote, wrap } from 'comlink'
import type { W } from './scanner.worker.expose'
import resources from '@/resources'
import { requireAsBlob } from 'resource-impl'
import { Worker } from '@/utils/corsWorker'
import { hasSIMD } from '@/utils/compatibility'
import { achievementsAmos as achevementsAmos } from '@/data/datasets'
import { i18n } from '@/i18n'
import { cloneDeep } from 'lodash-es'
export function createWorker() {
    const _worker = new Worker(new URL('./scanner.worker.expose.ts', import.meta.url))
    const worker = wrap(_worker) as Remote<typeof W>
    return { worker, _worker }
}
export function initScanner() {
    const { worker: workerCV, _worker: w1 } = createWorker()
    const { worker: workerOCR, _worker: w2 } = createWorker()
    const { scannerOnImage, scannerOnLine: scannerOnLine2, recognizeAchievement: recognizeAchievement2 } = workerCV
    const { recognizeAchievement, scannerOnLine } = workerOCR
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    let progressHandler = (progress: number, error?: Error) => {
        // do nothing
    }
    const onProgress = (handler: (progress: number, error?: Error) => unknown) => {
        progressHandler = handler
    }
    const workerErrorHandler = (e: ErrorEvent) => {
        progressHandler(-99)
        throw e
    }
    w1.addEventListener('error', workerErrorHandler)
    w2.addEventListener('error', workerErrorHandler)
    const initPromise = (async () => {
        try {
            const ortWasm = hasSIMD ? 'ort-wasm-simd.wasm' : 'ort-wasm.wasm'
            const ocvWasm = hasSIMD ? 'opencv-simd.wasm' : 'opencv-normal.wasm'
            await requireAsBlob([ortWasm, ocvWasm, 'ppocr.ort'], (e) => progressHandler(e))
            const i18nAmos = cloneDeep(i18n.amos)
            await Promise.all([
                workerCV.setResources(resources),
                workerOCR.setResources(resources),
                workerCV.initAchievementMap(achevementsAmos, i18nAmos),
                workerOCR.initAchievementMap(achevementsAmos, i18nAmos),
            ])
            progressHandler(100)
        } catch (e) {
            progressHandler(-1, e as Error)
            throw e
        }
        w1.removeEventListener('error', workerErrorHandler)
        w2.removeEventListener('error', workerErrorHandler)
        await Promise.all([workerCV.init(), workerOCR.init()])
    })()
    return {
        recognizeAchievement,
        recognizeAchievement2,
        scannerOnLine,
        scannerOnLine2,
        scannerOnImage,
        initPromise,
        workerCV,
        workerOCR,
        onProgress,
    }
}
let scannerInstance: ReturnType<typeof initScanner>
export function getScannerInstance() {
    if (!scannerInstance) {
        scannerInstance = initScanner()
    }
    return scannerInstance
}
