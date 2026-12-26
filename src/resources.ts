export const defaultResources = {} as Record<string, string>

const resources = {
    ...defaultResources,
}
export default resources
export function setResources(r: typeof defaultResources) {
    for (const key in r) {
        if (Object.hasOwn(r, key)) {
            resources[key] = r[key] || defaultResources[key]
        }
    }
}
export function setResourcesAndUpdateInfo(r: typeof defaultResources) {
    for (const key in r) {
        if (Object.hasOwn(r, key)) {
            resources[key] = r[key] || defaultResources[key]
        }
    }
}
