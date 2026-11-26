// 资源实现缝：'resource-impl' 是 bundler alias 注入的裸模块名（无 tsconfig paths
// 映射、无对应 npm 包），web/sw 指向 src/resource-main.ts，singlefile 指向
// src/resource-singlefile.ts。类型以 web 实现为准（两个变体的导出签名一致，
// singlefile 变体仅 defaultResources 的取值来源不同）。
declare module 'resource-impl' {
    export const defaultResources: Record<string, string>
    export const absoluteSizes: Record<string, number>
    export function getBlobWithProgress(
        url: string,
        onprogress: (finished: number, total: number) => unknown,
        fallbackSize?: number,
    ): Promise<Blob>
    export function requireAsBlob(names: string[], onprogress: (progress: number) => unknown): Promise<void>
    export function useSwResourceChannel(): void
}
