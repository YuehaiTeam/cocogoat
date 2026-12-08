// import.meta.glob eager 化 loader（仅 singlefile 构建，rsbuild.config.ts 按 environment 挂载）。
// 把 `import.meta.glob('…')` 改写为 `import.meta.glob('…', { eager: true })`：
// rspack 的 glob 选项必须为静态字面量（define 动态布尔不生效），而 glob 惰性 chunk 无法
// 携带进单文件（dynamicImportMode 对 glob 不生效）。消费侧（i18n/sync）已归一 loader 形态，
// eager 模块经 () => Promise.resolve(mod) 适配，web 构建不挂载本 loader、保持惰性 chunk 不变。
const GLOB_RE = /(import\.meta\.glob\()(\s*['"][^'"]+['"]\s*)(\))/g

export default function globEagerLoader(content) {
    if (!GLOB_RE.test(content)) return content
    GLOB_RE.lastIndex = 0
    return content.replace(GLOB_RE, (_m, head, args, tail) => `${head}${args}, { eager: true }${tail}`)
}
