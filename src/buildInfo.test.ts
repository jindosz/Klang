// 설정 맨 아래 버전 문구
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('buildLabel', () => {
  it('PC 앱이면 "PC 앱 0.1.N (빌드 N)"', async () => {
    vi.stubEnv('VITE_DIST', 'pc')
    vi.stubEnv('VITE_BUILD_NUMBER', '7')
    vi.stubEnv('VITE_COMMIT', 'abcdef1234')
    expect((await import('./buildInfo')).buildLabel()).toBe('PC 앱 0.1.7 (빌드 7) · 커밋 abcdef1')
  })
})
