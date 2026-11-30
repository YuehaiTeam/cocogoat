import { Watermark } from '@pansy/watermark'
export function installWatermark() {
    const watermark = new Watermark({
        // 构建元信息从 index.html data-* 读取（不进 JS）
        text: [document.documentElement.dataset.gitBrc as string, `#${document.documentElement.dataset.gitSha}`],
        monitor: false,
        fontFamily: 'Consolas, monospace',
        gapX: 250,
        gapY: 250,
        fontSize: 20,
    })
    return watermark
}
