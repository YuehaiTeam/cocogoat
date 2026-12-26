// 极简 eslint flat config（@rslint/core 0.9.2 仍不支持 .vue SFC，
// rslint 管 **/*.{ts,js}，本文件只对 **/*.vue 跑 eslint-plugin-vue 的 template 规则）。
// 保留依赖最小集：eslint、eslint-plugin-vue、@typescript-eslint/parser+plugin（script 块解析与
// eslint-disable 指令解析）。下线条件：rslint 支持 SFC 后整体移除。
// 格式化由 prettier 负责。
import tsParser from '@typescript-eslint/parser'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import pluginVue from 'eslint-plugin-vue'

export default [
    {
        ignores: ['dist/**', 'node_modules/**', 'src/generated/amos-data/**'],
    },
    ...pluginVue.configs['flat/essential'].map((config) => ({
        ...config,
        files: ['**/*.vue'],
    })),
    {
        files: ['**/*.vue'],
        // 仅挂载不启用：让源码中的 eslint-disable @typescript-eslint/... 指令可解析
        plugins: { '@typescript-eslint': tsPlugin },
        languageOptions: {
            // script 块用 TS 解析（vue-eslint-parser + @typescript-eslint/parser）
            parserOptions: { parser: tsParser, ecmaVersion: 2020, sourceType: 'module' },
        },
        rules: {
            // —— .eslintrc.js 顶层 rules 中的 vue 子集 ——
            'vue/multi-word-component-names': 'off',
            'vue/no-empty-component-block': 'off',
            'vue/no-duplicate-attributes': [
                'error',
                {
                    allowCoexistClass: true,
                    allowCoexistStyle: true,
                },
            ],
            'vue/custom-event-name-casing': 'off',
        },
    },
]
