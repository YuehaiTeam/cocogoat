import { options } from '@/store'

const COPY = {
    'zh-cn': {
        title: '数据加载失败',
        message: '无法获取成就与图鉴数据。请检查网络后重试。',
        retry: '重试',
        loading: '椰羊·加载中',
    },
    'en-us': {
        title: 'Failed to load data',
        message: 'Could not fetch achievement and handbook data. Check your connection and try again.',
        retry: 'Retry',
        loading: 'cocogoat · Loading',
    },
}

function copy() {
    const lang = (options.value.lang || navigator.language || 'zh-cn').toLowerCase()
    return lang.startsWith('en') ? COPY['en-us'] : COPY['zh-cn']
}

const STYLE = `
#vueload article #coco-data-error{
  display:flex;align-items:center;justify-content:center;
  min-height:calc(100vh - 50px);padding:35px;box-sizing:border-box;
  color:var(--c-text);font-family:system-ui,sans-serif;text-align:center
}
#vueload article #coco-data-error .box{max-width:28em}
#vueload article #coco-data-error h1{margin:0 0 .6em;font-size:1.35rem;font-weight:600}
#vueload article #coco-data-error p{margin:0 0 1.25em;line-height:1.6;opacity:.75}
#vueload article #coco-data-error button{
  appearance:none;border:0;border-radius:6px;padding:.55em 1.4em;font-size:1rem;
  cursor:pointer;background:var(--c-theme,#409eff);color:#fff
}
#vueload article #coco-data-error button:disabled{opacity:.6;cursor:wait}
`

const SKELETON_ARTICLE = `<div class="el-skeleton is-animated"><div class="el-skeleton__item el-skeleton__p vl-title is-first"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph"></div><div class="el-skeleton__item el-skeleton__p el-skeleton__paragraph is-last"></div></div>`

function ensureErrorStyle() {
    if (document.getElementById('coco-data-error-style')) return
    const style = document.createElement('style')
    style.id = 'coco-data-error-style'
    style.textContent = STYLE
    document.head.appendChild(style)
}

function skeletonParts() {
    const shell = document.getElementById('vueload')
    if (!shell) return null
    const article = shell.querySelector('article')
    const title = shell.querySelector('.vl-header-title')
    if (!article || !title) return null
    return { shell, article, title }
}

/** 卸掉入口骨架（仅 boot 成功收尾时用）。 */
export function unloadSkeleton() {
    document.getElementById('vueload')?.remove()
}

export function dismissDataLoadError() {
    const parts = skeletonParts()
    if (!parts) {
        document.getElementById('coco-data-error')?.remove()
        return
    }
    const { article, title } = parts
    const t = copy()
    if (article.querySelector('#coco-data-error')) {
        article.innerHTML = SKELETON_ARTICLE
        title.textContent = t.loading
    }
}

/** 失败留在骨架壳内：header/menu 不动，只替换 article 内容区。 */
export function showDataLoadError(onRetry: () => void | Promise<void>) {
    ensureErrorStyle()
    const parts = skeletonParts()
    const t = copy()
    if (!parts) {
        // 无骨架时退化为 body 挂载（极少见）
        const root = document.createElement('div')
        root.id = 'coco-data-error'
        root.innerHTML = `<div class="box"><h1>${t.title}</h1><p>${t.message}</p><button type="button">${t.retry}</button></div>`
        document.body.appendChild(root)
        root.querySelector('button')?.addEventListener('click', () => void onRetry())
        return
    }
    const { article, title } = parts
    // header 保持「加载中」壳；只在 article 内容区显示失败
    title.textContent = t.loading
    article.innerHTML = `<div id="coco-data-error"><div class="box"><h1>${t.title}</h1><p>${t.message}</p><button type="button">${t.retry}</button></div></div>`
    const btn = article.querySelector('button') as HTMLButtonElement
    btn.addEventListener('click', async () => {
        btn.disabled = true
        title.textContent = t.loading
        article.innerHTML = SKELETON_ARTICLE
        try {
            await onRetry()
        } catch (e) {
            showDataLoadError(onRetry)
            throw e
        }
    })
}
