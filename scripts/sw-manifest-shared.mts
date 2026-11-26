// SW 预缓存清单的收集规则（单一事实源，swManifestPlugin 构建期使用）。
// 产物内容格式：相对 dist 根的路径数组（JSON.stringify）。

/** 参与预缓存清单的目录前缀（dist 内相对路径） */
export const PRECACHE_DIRS = ['static/js/', 'static/css/', 'static/img/', 'static/fonts/']

/** 无论位于何处都不进清单的产物 */
const EXCLUDED_EXTS = ['.map', '.html']

/**
 * 判定一个 dist 内相对路径是否进入 SW 预缓存清单。
 * 说明：wasm/ort 模型资源不进清单（走 /_sw/resources/* 通道，与现状一致），
 * 它们位于 static/assets/ 下，天然不在 PRECACHE_DIRS 内；sw.js 自身、
 * manifest（static/sw/*.json）、favicon 均不在 PRECACHE_DIRS 内。
 */
export function isPrecacheAsset(path: string): boolean {
    if (!PRECACHE_DIRS.some((dir) => path.startsWith(dir))) return false
    if (EXCLUDED_EXTS.some((ext) => path.endsWith(ext))) return false
    return true
}

/** 构建期生成的清单目录（dist 内相对路径前缀） */
export const SW_MANIFEST_DIR = 'static/sw/'
