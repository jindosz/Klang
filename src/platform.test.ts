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

describe('openExternal', () => {
  it('웹·안드로이드는 새 창(window.open)으로', async () => {
    vi.stubEnv('VITE_DIST', '')
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    await (await import('./platform')).openExternal('https://vb-audio.com/Cable/')
    expect(open).toHaveBeenCalledWith('https://vb-audio.com/Cable/', '_blank', 'noopener')
    vi.unstubAllGlobals()
  })
  it('PC 앱은 기본 브라우저(opener 플러그인)로', async () => {
    vi.stubEnv('VITE_DIST', 'pc')
    const openUrl = vi.fn()
    vi.doMock('@tauri-apps/plugin-opener', () => ({ openUrl }))
    await (await import('./platform')).openExternal('https://vb-audio.com/Cable/')
    expect(openUrl).toHaveBeenCalledWith('https://vb-audio.com/Cable/')
    vi.doUnmock('@tauri-apps/plugin-opener')
  })
})
