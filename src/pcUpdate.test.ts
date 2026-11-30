// PC 앱 자동 업데이트 흐름(Tauri updater는 가짜로 바꿔 시험)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const check = vi.fn()
const relaunch = vi.fn()
const askConfirm = vi.fn()
const showToast = vi.fn()

beforeEach(() => {
  vi.doMock('@tauri-apps/plugin-updater', () => ({ check }))
  vi.doMock('@tauri-apps/plugin-process', () => ({ relaunch }))
  vi.doMock('./confirm', () => ({ askConfirm }))
  vi.doMock('./toast', () => ({ showToast }))
  vi.doMock('./platform', () => ({ isPcApp: () => true }))
})
afterEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
})

function fakeUpdate(version: string) {
  return { version, currentVersion: '0.1.1', downloadAndInstall: vi.fn().mockResolvedValue(undefined) }
}

describe('checkPcUpdate', () => {
  it('새 버전이 없고 직접 눌렀으면 "최신 버전이에요"', async () => {
    check.mockResolvedValue(null)
    await (await import('./pcUpdate')).checkPcUpdate({ force: true, manual: true })
    expect(showToast).toHaveBeenCalledWith('최신 버전이에요')
  })

  it('물어보고 [업데이트]면 받아서 설치하고 다시 켠다', async () => {
    const update = fakeUpdate('0.1.5')
    check.mockResolvedValue(update)
    askConfirm.mockResolvedValue(true)
    await (await import('./pcUpdate')).checkPcUpdate({ force: true })
    expect(askConfirm.mock.calls[0][0].message).toContain('0.1.5')
    expect(update.downloadAndInstall).toHaveBeenCalled()
    expect(relaunch).toHaveBeenCalled()
  })

  it('[나중에]를 누른 버전은 자동 확인에서 다시 묻지 않는다(직접 누르면 묻는다)', async () => {
    const update = fakeUpdate('0.1.5')
    check.mockResolvedValue(update)
    askConfirm.mockResolvedValue(false)
    const { checkPcUpdate } = await import('./pcUpdate')
    await checkPcUpdate({ force: true })
    await checkPcUpdate({ force: true })
    expect(askConfirm).toHaveBeenCalledTimes(1)
    await checkPcUpdate({ force: true, manual: true })
    expect(askConfirm).toHaveBeenCalledTimes(2)
    expect(update.downloadAndInstall).not.toHaveBeenCalled()
  })

  it('6시간 안에는 자동 확인을 다시 하지 않는다', async () => {
    check.mockResolvedValue(null)
    const { checkPcUpdate } = await import('./pcUpdate')
    await checkPcUpdate({ force: true })
    await checkPcUpdate()
    expect(check).toHaveBeenCalledTimes(1)
  })
})
