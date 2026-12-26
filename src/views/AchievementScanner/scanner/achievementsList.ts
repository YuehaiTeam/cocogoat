import { Achievement, AchievementCategory } from '@/typings/Achievement'
export let achievementMap = [] as AchievementCategory[]
export const achievementTitles: { str: string; obj: Achievement }[] = []
export const achievementEC: { str: string; obj: Achievement }[] = []
export const achievementSubs: { str: string; obj: Achievement }[] = []
// TextMap 消费面为键查找；web json 形态为 hash 键对象（data-impl 缝）
export let amos: Record<string, string> = {}
export const filter = /…|「|」|·|，|。|\.|-/g
export function initAchievementMap(map: AchievementCategory[], _amos: Record<string, string>) {
    amos = _amos
    achievementMap = map
    achievementMap.forEach((c) => {
        c.achievements.forEach((a) => {
            achievementTitles.push({
                str: amos[a.name].replace(filter, ''),
                obj: a,
            })
            achievementSubs.push({
                str: amos[a.desc].replace(filter, ''),
                obj: a,
            })
            achievementEC.push({
                str: `${amos[a.name].replace(filter, '')}-${amos[a.desc].replace(filter, '')}`,
                obj: a,
            })
        })
    })
    console.log('created achievement map with length=' + achievementTitles.length)
}
