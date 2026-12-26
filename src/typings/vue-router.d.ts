// vue-router 5.3 对 'vue' 的 $router/$route 全局属性增强未被 vue-tsc 3.3 的 SFC 模板检查
// 可靠合并（$scriptx 等其它增强正常）；此 shim 以 @vue/runtime-core 路径显式恢复，
// 随依赖组合复核是否可移除。
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'

declare module '@vue/runtime-core' {
    interface ComponentCustomProperties {
        $router: Router
        $route: RouteLocationNormalizedLoaded
    }
}
