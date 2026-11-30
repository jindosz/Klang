// isPcApp: PC 앱 빌드(VITE_DIST=pc)에서만 참
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('isPcApp', () => {
  it('VITE_DIST=pc일 때만 참', async () => {
    vi.stubEnv('VITE_DIST', 'pc')
    expect((await import('./platform')).isPcApp()).toBe(true)
  })
  it('웹·스토어 빌드는 거짓', async () => {
    vi.stubEnv('VITE_DIST', 'play')
    expect((await import('./platform')).isPcApp()).toBe(false)
    vi.resetModules()
    vi.stubEnv('VITE_DIST', '')
    expect((await import('./platform')).isPcApp()).toBe(false)
  })
})
