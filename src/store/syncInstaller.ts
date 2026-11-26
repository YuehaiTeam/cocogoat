let providerInstallerList: {
    class: string
    name: string
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: any
}[] = []
const providerInstallerModules = import.meta.glob('./providers/**/Install.vue', { eager: true })
providerInstallerList = Object.keys(providerInstallerModules).map((key) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const module = providerInstallerModules[key] as any
    return {
        class: key.replace(/(.*)\/(.*?)\/Install\.vue$/, '$2'),
        name: module.name,
        component: module.default,
    }
})
export default providerInstallerList
