<template>
    <ElScrollbar ref="scrollbar" v-bind="$attrs" @scroll="$emit('custom-scroll', $event)">
        <slot />
    </ElScrollbar>
</template>

<script>
import { ref, unref } from 'vue'
export default {
    inheritAttrs: false,
    emits: ['custom-scroll'],
    setup() {
        const scrollbar = ref(null)
        return {
            scrollbar,
            getCustomScrollEl() {
                const inst = scrollbar.value
                if (!inst) return undefined
                // Element Plus 暴露 wrapRef；旧写法误把 el 当参数且调用方未传入
                const wrap = unref(inst.wrapRef)
                if (wrap) return wrap
                const root = inst.$el
                return root?.querySelector?.('.el-scrollbar__wrap') || root
            },
        }
    },
}
</script>
