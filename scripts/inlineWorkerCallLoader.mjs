// worker 调用点改写 loader（仅 singlefile 构建，rsbuild.config.ts 按 environment 挂载）。
// 把 `new Worker(new URL('./x.ts', import.meta.url))`（含 CorsWorker 子类与 {type:'module'} 选项）
// 改写为 `import __factory from './x.ts?worker&inline'` + `new __factory()`：
// rsbuild 内置的 ?worker&inline 通道用 child compiler 打包 worker 并生成 blob URL 工厂
// （blob 优先、data: 回退）。
// 覆盖站点：2 个 scanner 调用点。Playground / monaco 不进 singlefile。
// web 构建不挂载本 loader、保持原生 worker chunk。
const WORKER_CALL_RE =
    /new\s+([A-Za-z_$][\w$]*)\(\s*new\s+URL\(\s*(['"])([^'"]+)\2\s*,\s*import\.meta\.url\s*\)\s*(?:,\s*(\{[^}]*\}))?\s*\)/g

export default function inlineWorkerCallLoader(content) {
    const imports = []
    let counter = 0
    const rewritten = content.replace(WORKER_CALL_RE, (_match, _ident, _quote, rel) => {
        const name = `__coco_inline_worker_${counter++}`
        // monaco workerManager 的 new URL('css.worker.js', …) 为裸相对路径，import 描述符需补 ./
        const specifier = /^[./]/.test(rel) ? rel : `./${rel}`
        imports.push(`import ${name} from ${JSON.stringify(`${specifier}?worker&inline`)};`)
        return `new ${name}()`
    })
    if (imports.length === 0) return content
    return `${imports.join('\n')}\n${rewritten}`
}
