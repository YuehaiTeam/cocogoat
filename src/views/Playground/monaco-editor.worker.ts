// monaco editor worker 的打包入口（ESM）。
// 不能直接写 new URL('monaco-editor/esm/vs/editor/editor.worker.js', import.meta.url)——
// bundler 无法把裸包说明符解析为相对 import.meta.url 的路径；以本地 shim 文件中转，
// rspack 即可把 monaco worker 打成独立 worker chunk（Playground/Index.vue 经 CorsWorker 引用）。
import 'monaco-editor/editor/editor.worker.js'
