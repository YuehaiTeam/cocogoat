<template>
    <el-tooltip :content="buildDesc" raw-content>#{{ buildTime }}</el-tooltip>
</template>
<script lang="ts">
import dayjs from 'dayjs'
export default {
    setup() {
        // 构建元信息不进 JS（可复现前提），从 index.html 的 data-* 读取
        const meta = document.documentElement.dataset
        const build = dayjs(Number(meta.timestamp))
        const gitsha = meta.gitSha
        const gitmsg = (meta.gitMsg || '') as string
        return {
            buildTime: meta.build,
            buildDesc: `#${gitsha} - ${build.format('YYYY-MM-DD HH:mm:ss')}${
                gitmsg ? `<br/ >` + gitmsg.replace(/\n/g, '<br>') : ''
            }`,
        }
    },
}
</script>
