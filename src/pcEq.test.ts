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
