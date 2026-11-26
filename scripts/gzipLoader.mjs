// ?url&gzip 内联 loader：
// 仅 singlefile 构建启用（rsbuild.config.ts environments.singlefile 分支）。
// 文件字节 gzip -9 压缩后内联为 `export default "data:application/gzip;base64,…"`，
// 运行时 getBlobWithProgress 的 DecompressionStream 解压。
import { gzipSync } from 'node:zlib'

export default function gzipLoader(content) {
    const callback = this.async()
    try {
        const compressed = gzipSync(content, { level: 9 })
        const name = this.resourcePath.split(/[\\/]/).pop()
        console.log(`[cocogoat:gzip] ${name} ${content.length} -> ${compressed.length}`)
        callback(null, `export default ${JSON.stringify(`data:application/gzip;base64,${compressed.toString('base64')}`)}`)
    } catch (e) {
        callback(e)
    }
}
// 读原始字节（wasm/ort 为二进制），不做 UTF-8 字符串转换
export const raw = true
