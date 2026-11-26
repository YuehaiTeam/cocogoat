// 自有大 blob 资源的稳定文件名清单（单一事实源）：
// - opencv/ppocr/yas 位于仓库顶层 resources/
// - ort 的 4 个 wasm 不落仓库，构建期从 node_modules/onnxruntime-web/dist/ 拷入（版本随锁定的 1.10.0）
// - rsbuild output.copy 统一产出到 dist/static/res/<原文件名>（稳定名、无 hash）
// - src/resource-main.ts 据此构造 resources map
export const RES_NAMES = [
    'ort-wasm.wasm',
    'ort-wasm-threaded.wasm',
    'ort-wasm-simd.wasm',
    'ort-wasm-simd-threaded.wasm',
    'opencv-normal.wasm',
    'opencv-simd.wasm',
    'ppocr.ort',
    'yas.ort',
] as const

export type ResName = (typeof RES_NAMES)[number]
