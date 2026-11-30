import type { RouteRecordRaw } from 'vue-router'

export const playgroundRoutes: RouteRecordRaw[] = [
    {
        path: '/frames/playground',
        name: 'frames.playground',
        component: () => import('@/views/Playground/Index.vue'),
    },
    {
        path: '/extra/playground',
        component: () => import('@/views/Layout.vue'),
        children: [
            {
                path: '',
                name: 'extra.playground',
                component: () => import('@/views/Playground/Frame.vue'),
            },
        ],
    },
]
