// MonacoEnvironment.getWorker 的 worker 构造。
// 标识符必须是 Worker：rspack 只认 new Worker(new URL(..., import.meta.url)) 为 worker 入口
//（scanner 同款）。CorsWorker 子类在生产跨域走 blob+importScripts。
import { Worker } from '@/utils/corsWorker'

export function getMonacoWorker(label: string) {
    return label === 'typescript' || label === 'javascript'
        ? new Worker(new URL('./monaco-ts.worker.ts', import.meta.url))
        : new Worker(new URL('./monaco-editor.worker.ts', import.meta.url))
}
