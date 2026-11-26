// data-impl 的 singlefile 实现：
// amos js 模块静态内联（数据随包、不参与内容寻址）；
// loadDataset 同步解析、loadAllDatasets 仅保持与 web 实现相同的调用形态
//（数据在模块求值即绪）。web 实现见 src/data/remote.ts。
import achievementsJs from '@/generated/amos-data/amos/achievements/index'
import achPartialJs from '@/generated/amos-data/amos/achievements/partial'
import charactersJs from '@/generated/amos-data/amos/characters/index'
import artifactsJs from '@/generated/amos-data/amos/artifacts/index'
import textmapChsJs from '@/generated/amos-data/amos/TextMap/TextMap-CHS'
import textmapEnJs from '@/generated/amos-data/amos/TextMap/TextMap-EN'
import versionMetaJson from '@/generated/versionMeta.json'

// TextMap 消费面为键查找（amos[key]；无数组方法/length 依赖）；
// js 形态（id 下标数组）与 web json 形态（hash 键对象）统一声明为查找兼容类型
type TextMapLike = Record<string, string>

export const achievementsAmos = achievementsJs
export const achPartialAmos = achPartialJs
export const charactersAmos = charactersJs
export const artifactAmos = artifactsJs
export const textmapChs = textmapChsJs as unknown as TextMapLike
export const textmapEn = textmapEnJs as unknown as TextMapLike
export const versionMeta = versionMetaJson

const datasets: Record<string, unknown> = {
    achievements: achievementsJs,
    'achievements-partial': achPartialJs,
    characters: charactersJs,
    artifacts: artifactsJs,
    'textmap-chs': textmapChsJs,
    'textmap-en': textmapEnJs,
    versionmeta: versionMetaJson,
}

export async function loadDataset<T = unknown>(name: string): Promise<T> {
    if (!(name in datasets)) throw new Error(`[data] unknown dataset: ${name}`)
    return datasets[name] as T
}
export async function loadAllDatasets(): Promise<void> {}
export function resetDatasets(): void {}
