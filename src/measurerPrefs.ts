// 측정자 설정(그래프에 맞추기·선호 측정자)을 이 브라우저에 저장하고, 바뀌면 화면에 알린다
import { useSyncExternalStore } from 'react'
import { readPref, writePref } from './localPrefs'
import { cleanPrefs, type MeasurerPrefs } from './measurerOrder'

const KEY = 'measurer.prefs'
const listeners = new Set<() => void>()
let current: MeasurerPrefs = cleanPrefs(readPref<unknown>(KEY, null))

export function getMeasurerPrefs(): MeasurerPrefs {
  return current
}

export function setMeasurerPrefs(next: MeasurerPrefs): void {
  current = cleanPrefs(next)
  writePref(KEY, current)
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function useMeasurerPrefs(): MeasurerPrefs {
  return useSyncExternalStore(subscribe, getMeasurerPrefs)
}
