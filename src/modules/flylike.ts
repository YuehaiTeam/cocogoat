/* eslint-disable @typescript-eslint/no-explicit-any */
// 自研 fetch 封装。
// 仅覆盖 CocogoatWebControl 用到的能力子集：baseURL、params 查询串、JSON body、
// timeout、请求拦截器、响应错误拦截器（对齐 flyio 0.6.14：错误分支只有返回 Promise 才能恢复成功响应）。
// 错误对象保留 flyio 的 `.status` 形态，调用方以 `er.status === 401/410` 判断。
import { stringify } from 'qs'

export interface FlyLikeError<T = any> extends Error {
    status?: number
    data?: T
}
export interface FlyLikeResponse<T = any> {
    data: T
    status: number
    headers: Headers
}
export interface FlyLikeRequestConfig {
    params?: Record<string, any>
    timeout?: number
    headers?: Record<string, string>
}
/** client 的结构化类型：CocogoatWebControl 对外暴露的 client 按此约束，
 *  避免类私有成员导致跨组件传递实例时的名义类型不兼容 */
export interface IFlyLikeClient {
    config: { baseURL: string }
    interceptors: {
        request: { use: (fn: RequestInterceptor) => void }
        response: { use: (onFulfilled: undefined, onRejected?: (e: FlyLikeError) => unknown) => void }
    }
    get<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig): Promise<FlyLikeResponse<T>>
    post<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig): Promise<FlyLikeResponse<T>>
    patch<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig): Promise<FlyLikeResponse<T>>
}
interface FlyLikeRequest {
    url: string
    method: string
    headers: Record<string, string>
    body?: string
}
type RequestInterceptor = (request: FlyLikeRequest) => FlyLikeRequest

export class FlyLike implements IFlyLikeClient {
    config = { baseURL: '' }
    private requestInterceptors: RequestInterceptor[] = []
    private responseErrorHandler?: (e: FlyLikeError) => unknown

    interceptors = {
        request: {
            use: (fn: RequestInterceptor) => {
                this.requestInterceptors.push(fn)
            },
        },
        response: {
            use: (_onFulfilled: undefined, onRejected?: (e: FlyLikeError) => unknown) => {
                this.responseErrorHandler = onRejected
            },
        },
    }

    private async request<T>(method: string, url: string, data?: any, config?: FlyLikeRequestConfig) {
        const fullUrl =
            this.config.baseURL +
            url +
            (config?.params && Object.keys(config.params).length > 0 ? `?${stringify(config.params)}` : '')
        const headers: Record<string, string> = { ...(config?.headers || {}) }
        let body: string | undefined
        if (data !== undefined && method !== 'GET') {
            body = typeof data === 'string' ? data : JSON.stringify(data)
            headers['Content-Type'] = headers['Content-Type'] || 'application/json;charset=UTF-8'
        }
        let request: FlyLikeRequest = { url: fullUrl, method, headers, body }
        for (const interceptor of this.requestInterceptors) {
            request = interceptor(request)
        }
        const controller = new AbortController()
        const timer = config?.timeout ? setTimeout(() => controller.abort(), config.timeout) : undefined
        try {
            const response = await fetch(request.url, {
                method: request.method,
                headers: request.headers,
                body: request.body,
                signal: controller.signal,
            })
            const text = await response.text()
            let responseData: any = text
            try {
                if (response.headers.get('content-type')?.includes('json')) responseData = JSON.parse(text)
            } catch (e) {}
            if (!response.ok) {
                const error: FlyLikeError = new Error(`${response.status} ${response.statusText}`)
                error.status = response.status
                error.data = responseData
                return await this.handleError<T>(error)
            }
            return { data: responseData as T, status: response.status, headers: response.headers }
        } catch (e) {
            const error: FlyLikeError = e instanceof Error ? e : new Error(String(e))
            return await this.handleError<T>(error)
        } finally {
            if (timer) clearTimeout(timer)
        }
    }

    private async handleError<T>(error: FlyLikeError): Promise<FlyLikeResponse<T>> {
        if (this.responseErrorHandler) {
            const handled = this.responseErrorHandler(error)
            // flyio 0.6.14 onresult 语义：错误分支中，拦截器返回值替换错误对象后继续
            // Promise.reject；只有返回一个 Promise 并由该 Promise resolve 出响应时才恢复成功。
            // 因此返回原错误或 new Error('ECANCEL') 都必须保持 rejected，401 不能误入 then。
            if (handled !== undefined) {
                const maybePromise = handled as Promise<FlyLikeResponse<T>>
                if (maybePromise && typeof maybePromise.then === 'function') return maybePromise
                throw handled
            }
        }
        throw error
    }

    get<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig) {
        return this.request<T>('GET', url, data, config)
    }
    post<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig) {
        return this.request<T>('POST', url, data, config)
    }
    patch<T = any>(url: string, data?: any, config?: FlyLikeRequestConfig) {
        return this.request<T>('PATCH', url, data, config)
    }
}
