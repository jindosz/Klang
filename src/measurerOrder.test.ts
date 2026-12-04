import { describe, expect, it } from 'vitest'
import { cleanPrefs, graphMeasurers, measurerOrder, pickMeasurer } from './measurerOrder'

const O = 'AutoEQ · oratory1990'
const R = 'AutoEQ · Rtings'
const S = 'squig.link · Super Review'

describe('graphMeasurers', () => {
  it('많은 순, 같으면 먼저 넣은 순, 직접 올린 측정치는 뺀다', () => {
    expect(graphMeasurers([R, O, 'local', O, S, ''])).toEqual([O, R, S])
  })
  it('비어 있으면 빈 목록', () => {
    expect(graphMeasurers([])).toEqual([])
  })
})

describe('measurerOrder', () => {
  const prefs = { autoMatch: true, preferred: [S, O] }
  it('필터 → 그래프 → 선호 순, 겹치면 앞의 것만', () => {
    expect(measurerOrder({ filter: R, graph: [O], prefs })).toEqual([R, O, S])
  })
  it('그래프에 맞추기를 끄면 그래프 측정자는 안 본다', () => {
    expect(measurerOrder({ filter: null, graph: [R], prefs: { ...prefs, autoMatch: false } })).toEqual([S, O])
  })
})

describe('pickMeasurer', () => {
  it('이 기기를 잰 첫 측정자', () => {
    expect(pickMeasurer([R, O, S], new Set([S, O]))).toBe(O)
  })
  it('아무도 안 쟀으면 null', () => {
    expect(pickMeasurer([R], new Set([O]))).toBeNull()
  })
})

describe('cleanPrefs', () => {
  it('깨진 값은 기본값, 중복·빈 이름은 뺀다', () => {
    expect(cleanPrefs(null)).toEqual({ autoMatch: true, preferred: [] })
    expect(cleanPrefs({ autoMatch: false, preferred: [O, O, '', 3, R] })).toEqual({ autoMatch: false, preferred: [O, R] })
  })
})
