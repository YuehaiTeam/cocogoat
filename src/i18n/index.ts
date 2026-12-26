import { options } from '@/store'
import { watch } from 'vue'
import { defineStore } from 'pinia'

const createEmptyI18n = () => ({
    atifactParams: {} as Record<string, string>,
    // TextMap 消费面为键查找（amos[key]）；web json 形态为 hash 键对象，
    // singlefile js 形态为 id 下标数组（data-impl 缝互相屏蔽，见 src/data/datasets.ts）
    amos: {} as Record<string, string>,
})
export const usei18n = defineStore('i18n', {
    state: createEmptyI18n,
    getters: {},
})
export let i18n: ReturnType<typeof usei18n>

// web：glob 惰性 loader；singlefile：globEagerLoader 构建期注入 { eager: true }（glob 不受
// dynamicImportMode 影响，惰性 chunk 无法进单文件）。两种形态归一为 loader，
// key 顺手完成 './zh-cn/index.ts' → 'zh-cn' 的映射
const langLoader = Object.fromEntries(
    Object.entries(import.meta.glob('./**/index.ts')).map(([key, mod]) => [
        key.replace(/^\.\/(.*?)\/index\.ts$/, '$1'),
        typeof mod === 'function' ? mod : () => Promise.resolve(mod),
    ]),
) as Record<string, () => Promise<ReturnType<typeof createEmptyI18n>>>
export const langNames = {
    'zh-cn': '简体中文',
    'en-us': 'English',
}
export async function loadi18n() {
    let lang = options.value.lang || navigator.language.toLowerCase()
    if (!langLoader[lang]) {
        console.warn(`i18n: ${lang} not found`)
        lang = 'zh-cn'
    }
    const langModule = langLoader[lang]
    if (langModule) {
        const langmodule = await langModule()
        for (const key of Object.keys(langmodule)) {
            // eslint-disable-next-line @typescript-eslint/ban-ts-comment
            // @ts-ignore
            i18n[key] = langmodule[key]
        }
    }
}
export async function initi18n() {
    i18n = usei18n()
    await loadi18n()
    watch(() => options.value.lang, loadi18n)
}
