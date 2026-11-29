// 数据分包构建：amos-data json 源 + versionMeta →
//   dist/data/index.json      {"gen":"<md5>","files":{"<dataset>":"amos/<name>.<hash8>.json",…}}
//   dist/data/amos/<name>.<hash8>.json   内容寻址（部署侧永不 purge，SW CacheFirst）
// 打包源为 submodule 的 json/ 表示（上游稳定序列化，键为内容 hash 引用）——
// amos/*/...js 模块是派生表示（数组下标为生成时采样随机），不保证字节稳定，
// 不作为内容寻址的 hash 基础；js 模块仅用于 singlefile 静态内联（不参与寻址）。
// 幂等：无时间戳，同输入重复运行输出字节不变（amos 目录重建，防陈旧 hash 残留）。
// 独立可跑（数据更新路径，写 dist/data/，并同步 public/data 供 rsbuild dev 同源伺服）；
// pnpm build 在 rsbuild 之后调用本脚本（rsbuild 构建会清理 dist，data 步必须在其后）。
// 自校验：①产物 roundtrip deep-equal 源 ②hash 命名与内容一致 ③index↔amos 目录
// 精确一致 ④gen 与 files 一致。
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DIST_DATA = join(__dirname, '../dist/data')
// rsbuild dev 伺服 public/；开发态 remote.ts 同源拉 /data/*，不连生产网关
const PUBLIC_DATA = join(__dirname, '../public/data')
const AMOS_JSON = join(__dirname, '../src/generated/amos-data/json')

// dataset 名 → json 源（键排序写入 index.json，与 loadDataset('…') 名一致）
const SOURCES: Record<string, string> = {
    achievements: 'achievements/index.json',
    'achievements-partial': 'achievements/partial.json',
    characters: 'characters/index.json',
    artifacts: 'artifacts/index.json',
    'textmap-chs': 'TextMap/TextMap-CHS.json',
    'textmap-en': 'TextMap/TextMap-EN.json',
    versionmeta: resolve(__dirname, '../src/generated/versionMeta.json'),
}

const deepEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const fail = (msg: string): never => {
    console.error(`[build-data] SELF-CHECK FAILED: ${msg}`)
    process.exit(1)
}

// --- 产出数据文件（hash 取自写入字节） ---
const datasets = Object.keys(SOURCES).sort()
const files: Record<string, string> = {}
for (const name of datasets) {
    const rel = SOURCES[name]
    const jsonPath = isAbsolute(rel) ? rel : join(AMOS_JSON, rel)
    const sourceText = readFileSync(jsonPath, 'utf8')
    const source = JSON.parse(sourceText) as unknown
    // 源 JSON 重序列化为紧凑字节（同源必同字节 → hash 幂等；键序保持源文件）
    const content = JSON.stringify(source)
    const outPath = join(DIST_DATA, 'amos', `${name}.${createHash('md5').update(content).digest('hex').slice(0, 8)}.json`)
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, content)
    // ①产物 roundtrip deep-equal 源 ②hash 命名与内容一致
    if (!deepEqual(JSON.parse(readFileSync(outPath, 'utf8')), source)) {
        fail(`${name}: 产物与源不一致`)
    }
    const written = readFileSync(outPath)
    const hash8 = outPath.split('.').at(-2)!
    if (createHash('md5').update(written).digest('hex').slice(0, 8) !== hash8) {
        fail(`${name}: 文件名 hash 与内容不一致`)
    }
    files[name] = `amos/${basename(outPath)}`
}

// --- index.json（键排序、无时间戳，gen = files 内容 md5） ---
const sortedFiles = Object.fromEntries(datasets.map((name) => [name, files[name]]))
const gen = createHash('md5').update(JSON.stringify(sortedFiles)).digest('hex')
const index = { gen, files: sortedFiles }
writeFileSync(join(DIST_DATA, 'index.json'), JSON.stringify(index))
if (!deepEqual(JSON.parse(readFileSync(join(DIST_DATA, 'index.json'), 'utf8')), index)) {
    fail('index.json: 回读不一致')
}

// ③index↔amos 目录精确一致（重建 amos 目录，防陈旧 hash 文件残留破坏幂等）
const amosDir = join(DIST_DATA, 'amos')
const expected = new Set(datasets.map((name) => basename(files[name])))
for (const f of readdirSync(amosDir)) {
    if (!expected.has(f)) rmSync(join(amosDir, f))
}
const onDisk = readdirSync(amosDir).sort()
const expectedSorted = [...expected].sort()
if (JSON.stringify(onDisk) !== JSON.stringify(expectedSorted)) {
    fail(`amos 目录与 index 不一致: ${onDisk.join(',')} vs ${expectedSorted.join(',')}`)
}
// ④gen 一致性回验
const writtenIndex = JSON.parse(readFileSync(join(DIST_DATA, 'index.json'), 'utf8')) as typeof index
if (createHash('md5').update(JSON.stringify(writtenIndex.files)).digest('hex') !== writtenIndex.gen) {
    fail('index.json: gen 与 files 不一致')
}

console.log(`[build-data] gen=${gen}`)
for (const name of datasets) console.log(`[build-data]   ${name} -> ${files[name]}`)
console.log(`[build-data] dist/data 就绪（${datasets.length} datasets）`)

rmSync(PUBLIC_DATA, { recursive: true, force: true })
cpSync(DIST_DATA, PUBLIC_DATA, { recursive: true })
console.log('[build-data] public/data 已同步（dev 同源）')

function basename(p: string): string {
    return p.split(/[\\/]/).pop()!
}
