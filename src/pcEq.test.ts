// "PC에 적용"은 PC 앱에서만(브라우저 기능이 다 있어도 웹 사이트에서는 끔)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', mediaDevices: { getUserMedia: () => {} } })
  class FakeAudioContext {
    setSinkId() {}
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('pcEqSupported', () => {
  it('웹 사이트(VITE_DIST 없음)에서는 거짓', async () => {
    vi.stubEnv('VITE_DIST', '')
    expect((await import('./pcEq')).pcEqSupported()).toBe(false)
  })
  it('PC 앱에서는 참', async () => {
    vi.stubEnv('VITE_DIST', 'pc')
    expect((await import('./pcEq')).pcEqSupported()).toBe(true)
  })
})

describe('pickSinkId', () => {
  const outs = [
    { deviceId: 'default', label: 'Default - CABLE Input (VB-Audio Virtual Cable)' },
    { deviceId: 'zh3', label: 'Speakers (Fosi Audio ZH3)' },
    { deviceId: 'k66', label: 'Headphones (K66)' },
  ]
  it('직접 고른 실제 장치는 그대로', async () => {
    const { pickSinkId } = await import('./pcEq')
    expect(pickSinkId(outs, 'k66', 'Speakers (Fosi Audio ZH3)')).toBe('k66')
  })
  it('자동(빈 값)이나 "기본 장치"면 켜기 전 원래 장치로(기본은 이제 CABLE이라 소리가 돎)', async () => {
    const { pickSinkId } = await import('./pcEq')
    expect(pickSinkId(outs, '', 'Speakers (Fosi Audio ZH3)')).toBe('zh3')
    expect(pickSinkId(outs, 'default', 'Speakers (Fosi Audio ZH3)')).toBe('zh3')
  })
  it('브라우저가 USB 장치 이름 뒤에 붙이는 (vid:pid)는 무시하고 찾는다', async () => {
    const { pickSinkId } = await import('./pcEq')
    const usb = [{ deviceId: 'zh3', label: '스피커(Fosi Audio ZH3) (31b2:0011)' }]
    expect(pickSinkId(usb, '', '스피커(Fosi Audio ZH3)')).toBe('zh3')
  })
  it('원래 장치를 못 찾으면 null', async () => {
    const { pickSinkId } = await import('./pcEq')
    expect(pickSinkId(outs, '', '없는 장치')).toBeNull()
  })
})

describe('levelDb', () => {
  it('조용하면 -100, 꽉 찬 사인파는 약 -3dB', async () => {
    const { levelDb } = await import('./pcEq')
    expect(levelDb(new Float32Array(128))).toBe(-100)
    const sine = new Float32Array(480).map((_, i) => Math.sin((2 * Math.PI * i) / 48))
    expect(levelDb(sine)).toBeCloseTo(-3, 0)
  })
})
