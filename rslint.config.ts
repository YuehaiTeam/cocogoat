// rslint：映射原 eslint 配置中实际生效的规则子集。
// 职责分离：格式化一律由 prettier 负责，不在此配置任何格式类规则。
// eslint-plugin-vue 的 template 规则 rslint 暂未原生移植（SFC 结论见 eslint.config.mjs）。
import { defineConfig, globalIgnores, globals } from '@rslint/core'

export default defineConfig([
    globalIgnores([
        'dist/**',
        'node_modules/**',
        // amos-data submodule：外部数据仓库，不做 lint
        'src/generated/amos-data/**',
    ]),
    {
        files: ['**/*.{ts,js}'],
        plugins: ['@typescript-eslint'],
        languageOptions: {
            globals: {
                ...globals.browser,
                ...globals.node,
            },
        },
        rules: {
            // —— .eslintrc.js 顶层 rules ——
            'no-console': 'off',
            'no-debugger': 'warn',
            // —— eslint:recommended 中在 TS 工程仍有意义的子集（no-undef 等交给 TS）——
            'no-async-promise-executor': 'error',
            'no-caller': 'error',
            'no-compare-neg-zero': 'error',
            'no-cond-assign': 'warn',
            'no-const-assign': 'error',
            'no-dupe-keys': 'error',
            'no-duplicate-case': 'error',
            'no-empty': ['warn', { allowEmptyCatch: true }],
            'no-func-assign': 'error',
            'no-irregular-whitespace': 'warn',
            'no-prototype-builtins': 'warn',
            'no-self-assign': 'warn',
            'no-sparse-arrays': 'warn',
            'no-template-curly-in-string': 'warn',
            'no-unsafe-negation': 'warn',
            // —— @typescript-eslint（对应 @vue/typescript/recommended + alloy 中实际生效者）——
            '@typescript-eslint/no-unused-vars': [
                'warn',
                { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
            ],
            '@typescript-eslint/no-var-requires': 'off',
            // @vue/typescript/recommended 三件套中的可执行子集
            '@typescript-eslint/no-require-imports': 'warn',
            '@typescript-eslint/triple-slash-reference': 'warn',
        },
    },
])
