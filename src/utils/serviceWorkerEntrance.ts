import { template } from '@/assets/mihoyoImages/characterIcon'
import { charactersAmos as characterAmos } from '@/data/datasets'
import { ServiceWorker } from '@/utils/serviceWorker'
import { useSwResourceChannel } from 'resource-impl'
import ProgressNotf from '@/components/ProgressNotf.vue'
import { h, VNode, ComponentInternalInstance } from 'vue'
import { ElNotification, NotificationHandle } from 'element-plus'
import 'element-plus/theme-chalk/el-notification.css'
import { hasSIMD } from './compatibility'
const ortWasm = hasSIMD ? 'ort-wasm-simd.wasm' : 'ort-wasm.wasm'
const ocvWasm = hasSIMD ? 'opencv-simd.wasm' : 'opencv-normal.wasm'
const resourcesArr = { [ortWasm]: '1.10.0-1', [ocvWasm]: '1.0.5', 'ppocr.ort': '1.0.5', 'yas.ort': '1.0.5' }
export function loadSW() {
    // SW 已接管时资源走 /_sw/resources/* 通道（回源 static/res/）
    useSwResourceChannel()
    // singlefile 本地版无 SW（原为构建期 ifdef 守卫，rsbuild web 构建恒为 'false'）
    if (process.env.VUE_APP_SINGLEFILE === 'true') {
        return undefined
    }
    // 注册 URL 恒为同源：生产 /sw.js（入口站 stub importScripts 到 CDN 的真 SW）；
    // 本地 preview 下真 SW 位于 /static/sw.js，冒烟时用 VUE_APP_SW_URL 覆盖
    const sw = new ServiceWorker(process.env.VUE_APP_SW_URL || '/sw.js', {
        additionalCachedUrls: [...characterAmos.map((c) => template.replace('#', c.key))],
        additionalResources: resourcesArr,
        onprogress(this: ServiceWorker, a, b) {
            if (!this.custom.progress) {
                const comp = h(ProgressNotf)
                const notf = ElNotification({
                    title: '离线数据更新中...',
                    message: comp,
                    position: 'bottom-right',
                    showClose: false,
                    duration: 0,
                    type: 'info',
                })
                this.custom.progress = {
                    notf,
                    comp,
                }
            }
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const progress = this.custom.progress as any
            const vonde = progress.comp as VNode
            const notf = progress.notf as NotificationHandle
            const comp = vonde.component as ComponentInternalInstance
            if (comp.exposed) {
                comp.exposed.setProgress((a / b) * 100)
            }
            if (a >= b) {
                setTimeout(() => {
                    notf.close()
                    ElNotification({
                        title: '离线数据更新完成',
                        position: 'bottom-right',
                        type: 'success',
                    })
                }, 500)
            }
        },
    })
    if (location.href.includes('let-me-in')) {
        sw.uninstall()
    } else if (process.env.NODE_ENV === 'production' || location.href.includes('force-sw')) {
        sw.install()
    } else {
        console.log('SW is in dev mode:', sw.url)
    }
    window.$cocogoat.sw = sw
    return sw
}
