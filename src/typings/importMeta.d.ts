// import.meta.glob / 位图资产的最小 ImportMeta 类型声明。
// （singlefile 的 eager 形态由 globEagerLoader 构建期注入，源码类型恒为惰性 loader）
interface ImportMeta {
    glob(pattern: string): Record<string, () => Promise<unknown>>
    glob(pattern: string, options: { eager: true }): Record<string, unknown>
}
declare module '*.png' {
    const src: string
    export default src
}
