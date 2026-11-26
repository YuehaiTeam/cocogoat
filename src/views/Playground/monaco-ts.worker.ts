// monaco typescript 语言服务 worker 的打包入口（ESM）。
// Playground/Index.vue 的 MonacoEnvironment.getWorker 按 label（typescript/javascript）
// 路由到本 shim；monaco 0.56 的 javascriptDefaults 语言补全依赖此 worker。
import 'monaco-editor/language/typescript/ts.worker.js'
