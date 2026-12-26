// monaco 0.56 的 ts contribution 子路径无类型入口（主入口类型经 exports 解析）
declare module 'monaco-editor/language/typescript/monaco.contribution.js' {
    export const javascriptDefaults: {
        addExtraLib(content: string, path?: string): unknown
    }
}
