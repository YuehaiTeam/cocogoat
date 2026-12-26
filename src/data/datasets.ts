// 数据集聚合层。实现缝：'data-impl' 裸模块名
// （resource-impl 同款）——web/sw → src/data/remote.ts（apibase + /data 网关路径），
// singlefile → src/data/local.ts（amos js 模块静态内联）。绑定经 live binding 透出，
// goalMap/versionMap 为数据纯派生，随 loadAllDatasets() 一并填充（web 于 main.ts
// pre-mount await，singlefile 数据本就绪、调用为 no-op），消费方直接从
// @/data/datasets 导入（versionDateMap 静态日期表仍在 views/Achievement/versionMap.ts）。
import { loadAllDatasets as implLoadAll, resetDatasets as resetImpl } from 'data-impl'
import * as impl from 'data-impl'

export * from 'data-impl'

export const goalMap = {} as Record<number, number>
export const versionMap = {} as Record<number, number>
export const allVersions: number[] = []

// 原 goalMap.ts 的 goalKeys 映射（分类 key 的 kebab 化改写，随数据派生保留）
const goalKeys = {
    31: 'sumeru-the-rainforest-of-lore',
    32: 'mortal-travails-series-iii',
    33: 'meetings-in-outrealm-series-iii',
    34: 'challenger-series-vi',
    35: 'sumeru-the-gilded-desert-series-i',
    36: 'elemental-specialist-series-ii',
    37: 'genius-invokation-tcg',
    38: 'sumeru-the-gilded-desert-series-ii',
    39: 'challenger-series-vii',
    41: 'blessed-hamada',
    42: 'fontaine-dance-of-the-dew-white-springs-i',
    43: 'mortal-travails-series-iv',
    44: 'meetings-in-outrealm-series-iv',
    45: 'fontaine-dance-of-the-dew-white-springs-ii',
    40: 'challenger-series-viii',
    46: 'fontaine-dance-of-the-dew-white-springs-iii',
    47: 'chenyus-splendor',
    48: 'rhapsodia-in-the-ancient-sea',
    49: 'challenger-series-ix',
    50: 'imaginarium-theater-the-first-folio',
    51: 'natlan-the-land-of-fire-and-competition-i',
    52: 'imaginarium-theater-the-second-folio',
    53: 'meetings-in-outrealm-series-v',
    54: 'duelist-series-i',
    55: 'natlan-the-land-of-fire-and-competition-ii',
    56: 'duelist-series-ii',
    58: 'repertoire-of-myriad-melodies',
} as Record<number, string>

let derived = false
export function resetDatasets(): void {
    resetImpl()
    derived = false
    for (const key of Object.keys(goalMap)) delete goalMap[Number(key)]
    for (const key of Object.keys(versionMap)) delete versionMap[Number(key)]
    allVersions.length = 0
}
export async function loadAllDatasets(): Promise<void> {
    await implLoadAll()
    if (derived) return
    derived = true
    for (const cat of impl.achievementsAmos) {
        cat.key = goalKeys[cat.id] || cat.key.replace(/_/g, '-') || cat.id.toString()
        cat.achievements.forEach((ach) => {
            goalMap[ach.id] = cat.id
        })
    }
    for (const [id, v] of Object.entries(impl.versionMeta)) {
        versionMap[Number(id)] = v
    }
    allVersions.push(...[...new Set(Object.values(versionMap))].sort((a, b) => b - a))
    if (process.env.NODE_ENV === 'development') {
        allVersions.push(0)
    }
}
