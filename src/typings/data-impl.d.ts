// 数据实现缝：'data-impl' 是 bundler alias 注入的裸模块名（无 tsconfig paths
// 映射、无对应 npm 包），web/sw 指向 src/data/remote.ts（apibase + /data 网关路径），
// singlefile 指向 src/data/local.ts（静态内联）。类型以 js 模块形态为准——两种 json/js
// 表示结构同型（数组、同字段名），仅文本引用值域不同（hash 引用 vs TextMap 下标），
// 每个变体内自洽（data-impl 缝互相屏蔽）；TextMap 统一声明为查找兼容形态。
declare module 'data-impl' {
    import type achievementsType from '@/generated/amos-data/amos/achievements/index'
    import type achPartialType from '@/generated/amos-data/amos/achievements/partial'
    import type charactersType from '@/generated/amos-data/amos/characters/index'
    import type artifactsType from '@/generated/amos-data/amos/artifacts/index'
    import type versionMetaType from '@/generated/versionMeta.json'

    export let achievementsAmos: typeof achievementsType
    export let achPartialAmos: typeof achPartialType
    export let charactersAmos: typeof charactersType
    export let artifactAmos: typeof artifactsType
    export let textmapChs: Record<string, string>
    export let textmapEn: Record<string, string>
    export let versionMeta: typeof versionMetaType
    export function loadDataset<T = unknown>(name: string): Promise<T>
    export function loadAllDatasets(): Promise<void>
    export function resetDatasets(): void
}
