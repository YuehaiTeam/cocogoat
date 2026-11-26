// 资源供给（singlefile 模式）：模型/wasm 以 ?gzip data-url 内联，
// 运行时经 getBlobWithProgress 的 DecompressionStream 路径解压。
// 经 'resource-impl' 裸模块缝接入构建（rsbuild.config.ts tools.rspack 按 environment 指向；
// web 模式指向 src/resource-main.ts），消费方仅取 defaultResources——其余导出为
// resource-main 的原样透传（requireAsBlob/getBlobWithProgress 单一实现在 resource-main）。
// web 模式见 src/resource-main.ts。
import ortWasm from 'onnxruntime-web/dist/ort-wasm.wasm?gzip'
import ortWasmMT from 'onnxruntime-web/dist/ort-wasm-threaded.wasm?gzip'
import ortWasmSIMD from 'onnxruntime-web/dist/ort-wasm-simd.wasm?gzip'
import ortWasmSIMDMT from 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?gzip'

import cvWasmNormal from '../resources/opencv-normal.wasm?gzip'
import cvWasmSimd from '../resources/opencv-simd.wasm?gzip'

import ocrModel from '../resources/ppocr.ort?gzip'
import yasModel from '../resources/yas.ort?gzip'

import { RES_NAMES } from './res-assets'
export const defaultResources = Object.fromEntries([
    ['ort-wasm.wasm', ortWasm],
    ['ort-wasm-threaded.wasm', ortWasmMT],
    ['ort-wasm-simd.wasm', ortWasmSIMD],
    ['ort-wasm-simd-threaded.wasm', ortWasmSIMDMT],
    ['opencv-normal.wasm', cvWasmNormal],
    ['opencv-simd.wasm', cvWasmSimd],
    ['ppocr.ort', ocrModel],
    ['yas.ort', yasModel],
]) as Record<string, string>

// 与 web 模式同一份清单（防漂移）：键集合必须与 RES_NAMES 一致
if (Object.keys(defaultResources).sort().join(',') !== [...RES_NAMES].sort().join(',')) {
    throw new Error('resource-singlefile: defaultResources 与 RES_NAMES 不一致')
}

export { absoluteSizes, getBlobWithProgress, requireAsBlob } from './resource-main'
export function useSwResourceChannel() {}
