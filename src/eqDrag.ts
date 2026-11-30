// EQ 그래프에서 밴드 점을 손으로 끌거나(주파수·게인) 휠을 굴릴 때(Q)의 값 계산. 순수 함수.
// 밴드 표(EqBandTable)와 같은 범위를 쓴다
import type { PeakFilter } from './types'

/** 밴드 값 범위(밴드 표와 그래프 끌기가 함께 씀) */
export const BAND_LIMITS = {
  freq: { min: 20, max: 20000 },
  gain: { min: -15, max: 15 },
  q: { min: 0.1, max: 10 },
}

const clamp = (v: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, v))

/** 끈 자리로 옮기기: 주파수는 1Hz, 게인은 0.1dB 단위로 맞추고 범위 안으로. Q는 그대로 */
export function dragBand(f: PeakFilter, freq: number, gain: number): PeakFilter {
  return {
    ...f,
    freq: clamp(Math.round(freq), BAND_LIMITS.freq),
    gain: clamp(Math.round(gain * 10) / 10, BAND_LIMITS.gain),
  }
}

/** 휠 한 칸(약 100)마다 Q를 10%씩: 위로 굴리면 좁게(커짐), 아래로는 넓게. 소수 둘째 자리 */
export function wheelQ(f: PeakFilter, deltaY: number): PeakFilter {
  const q = f.q * Math.pow(1.1, -deltaY / 100)
  return { ...f, q: clamp(Math.round(q * 100) / 100, BAND_LIMITS.q) }
}
