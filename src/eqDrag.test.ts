// EQ 그래프에서 밴드 점을 끌거나 휠을 굴렸을 때의 값 계산
import { describe, expect, it } from 'vitest'
import { BAND_LIMITS, dragBand, wheelQ } from './eqDrag'

const band = { freq: 1000, gain: 2, q: 1.4 }

describe('dragBand', () => {
  it('끈 자리(주파수·게인)로 옮기고 Q는 그대로, 주파수는 1Hz·게인은 0.1dB 단위', () => {
    expect(dragBand(band, 2345.6, 3.456)).toEqual({ freq: 2346, gain: 3.5, q: 1.4 })
  })
  it('범위 밖으로 끌면 끝에서 멈춘다', () => {
    expect(dragBand(band, 5, 40)).toEqual({ freq: BAND_LIMITS.freq.min, gain: BAND_LIMITS.gain.max, q: 1.4 })
    expect(dragBand(band, 99999, -40)).toEqual({ freq: BAND_LIMITS.freq.max, gain: BAND_LIMITS.gain.min, q: 1.4 })
  })
})

describe('wheelQ', () => {
  it('휠을 위로(deltaY<0) 굴리면 Q가 커지고(좁아짐) 아래로는 작아진다', () => {
    expect(wheelQ(band, -100).q).toBeGreaterThan(1.4)
    expect(wheelQ(band, 100).q).toBeLessThan(1.4)
  })
  it('Q도 범위 안, 소수 둘째 자리', () => {
    expect(wheelQ({ ...band, q: 9.9 }, -1000).q).toBe(BAND_LIMITS.q.max)
    expect(wheelQ({ ...band, q: 0.11 }, 1000).q).toBe(BAND_LIMITS.q.min)
    expect(Number.isInteger(wheelQ(band, -100).q * 100)).toBe(true)
  })
})
