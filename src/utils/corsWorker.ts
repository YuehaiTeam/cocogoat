export const WebWorker = window.Worker
export class Worker extends WebWorker {
    url: string
    constructor(_url: string | URL) {
        const url: URL = new URL(_url, location.href)
        if (location.protocol !== 'file:' && url.origin !== location.origin) {
            const blob = new Blob([`importScripts('${url}');`], {
                type: 'application/javascript',
            })
            super(URL.createObjectURL(blob))
        } else if (process.env.NODE_ENV === 'development') {
            // dev 下 worker 走 module 语义，prod 走 classic
            super(url, {
                type: 'module',
            })
        } else {
            super(url)
        }
        this.url = url.href
    }
}
