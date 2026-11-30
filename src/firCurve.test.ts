// 목표 곡선 → 최소 위상 임펄스 응답(PC 앱 "곡선 그대로", ConvolverNode)
import { describe, expect, it } from 'vitest'
import { FINE_GRID } from './similarity'
import { firResponseDb, minPhaseFir } from './firCurve'

const RATE = 48000

/** 1kHz에 +6dB 언덕, 100Hz 아래 +4dB 셸프 같은 곡선 */
const curve = FINE_GRID.map((f) => 6 * Math.exp(-((Math.log2(f / 1000) / 0.5) ** 2)) + (f < 100 ? 4 : 0))

describe('minPhaseFir', () => {
  it('만든 임펄스의 주파수 응답이 목표 곡선과 0.5dB 안으로 맞는다(30Hz~16kHz)', () => {
    const fir = minPhaseFir(curve, FINE_GRID, RATE)
    for (const f of [30, 60, 150, 500, 1000, 2000, 5000, 10000, 16000]) {
      const want = curve[FINE_GRID.findIndex((g) => g >= f)]
      expect(Math.abs(firResponseDb(fir, RATE, f) - want)).toBeLessThan(0.5)
    }
  })
  it('최소 위상: 에너지가 앞쪽(처음 5ms)에 몰려 있어 지연이 거의 없다', () => {
    const fir = minPhaseFir(curve, FINE_GRID, RATE)
    const energy = (a: Float32Array) => a.reduce((s, v) => s + v * v, 0)
    expect(energy(fir.subarray(0, RATE * 0.005)) / energy(fir)).toBeGreaterThan(0.9)
  })
  it('평평한 곡선(0dB)이면 거의 그대로 통과(첫 샘플 ≈ 1)', () => {
    const fir = minPhaseFir(FINE_GRID.map(() => 0), FINE_GRID, RATE)
    expect(fir[0]).toBeCloseTo(1, 2)
    expect(Math.abs(firResponseDb(fir, RATE, 1000))).toBeLessThan(0.05)
  })
})
