// data-impl 的 web/sw 实现：
// 生产经 apibase() 网关选路拉 /data/index.json（稳定 URL，部署侧 purge 缓存）
// → 内容寻址 hash 文件（SW CacheFirst）；index 与数据集各自会话内 memo。
// 开发同源拉 /data/*（public/data，由 pnpm build:data 从源同步），不连生产网关。
// SW 路由（sw/index.ts）：/data/index.json NetworkFirst（离线兜底旧索引 →
// 旧 hash 文件仍被 CacheFirst 命中，内容寻址不混版）、/data/amos/* CacheFirst。
// singlefile 实现见 src/data/local.ts。
import { apibase } from '@/utils/apibase'
import type achievementsType from '@/generated/amos-data/amos/achievements/index'
import type achPartialType from '@/generated/amos-data/amos/achievements/partial'
import type charactersType from '@/generated/amos-data/amos/characters/index'
import type artifactsType from '@/generated/amos-data/amos/artifacts/index'
import type versionMetaType from '@/generated/versionMeta.json'

// TextMap 消费面为键查找；web 形态为 TextMap json（hash 键对象）
type TextMapLike = Record<string, string>

export let achievementsAmos: typeof achievementsType = []
export let achPartialAmos: typeof achPartialType = {}
export let charactersAmos: typeof charactersType = []
export let artifactAmos: typeof artifactsType = []
export let textmapChs: TextMapLike = {}
export let textmapEn: TextMapLike = {}
export let versionMeta = {} as typeof versionMetaType

/** 生产走网关；开发同源（rsbuild 伺服 public/data）。 */
async function dataBase(): Promise<string> {
    if (process.env.NODE_ENV === 'development') return ''
    return apibase()
}

let indexPromise: Promise<{ gen: string; files: Record<string, string> }> | null = null
async function dataIndex() {
    if (!indexPromise) {
        indexPromise = (async () => {
            const base = await dataBase()
            const res = await fetch(`${base}/data/index.json`)
            if (!res.ok) throw new Error(`[data] index.json ${res.status}`)
            return res.json()
        })()
    }
    return indexPromise
}

const memo = new Map<string, Promise<unknown>>()
export async function loadDataset<T = unknown>(name: string): Promise<T> {
    if (!memo.has(name)) {
        memo.set(
            name,
            (async () => {
                const index = await dataIndex()
                const file = index.files[name]
                if (!file) throw new Error(`[data] dataset "${name}" 不在索引中`)
                const base = await dataBase()
                const res = await fetch(`${base}/data/${file}`)
                if (!res.ok) throw new Error(`[data] ${file} ${res.status}`)
                return res.json()
            })(),
        )
    }
    return memo.get(name) as Promise<T>
}

export async function loadAllDatasets(): Promise<void> {
    achievementsAmos = await loadDataset<typeof achievementsType>('achievements')
    achPartialAmos = await loadDataset<typeof achPartialType>('achievements-partial')
    charactersAmos = await loadDataset<typeof charactersType>('characters')
    artifactAmos = await loadDataset<typeof artifactsType>('artifacts')
    textmapChs = await loadDataset<TextMapLike>('textmap-chs')
    textmapEn = await loadDataset<TextMapLike>('textmap-en')
    versionMeta = await loadDataset<typeof versionMetaType>('versionmeta')
}

export function resetDatasets(): void {
    indexPromise = null
    memo.clear()
}
