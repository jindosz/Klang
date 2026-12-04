// Windows PC 앱 자동 업데이트(Tauri updater). 안드로이드(appUpdate.ts)와 같은 흐름:
// 앱을 열 때·다시 볼 때(6시간에 한 번까지)·인터넷이 다시 연결될 때 확인 → "새 버전이 나왔어요… 업데이트할까요?"
// → 앱 안에서 받아 설치하고 다시 켠다. 업데이트 파일은 서명으로 확인한다(공개 키는 src-tauri/tauri.conf.json).
// 정식 판은 Releases pc-latest, 작업 브랜치 판은 pc-preview의 latest.json을 본다(.github/workflows/windows.yml이 정함).
// Tauri 부품은 PC 앱에서만 불러온다(웹·안드로이드 묶음에 안 들어가게)
import { releaseNotes } from './appUpdateCheck'
import { askConfirm } from './confirm'
import { isPcApp } from './platform'
import { showToast } from './toast'

/** 자동 확인 최소 간격 */
const MIN_INTERVAL_MS = 6 * 60 * 60 * 1000

let busy = false
let lastCheck = 0
/** 이번에 앱을 연 동안 "나중에"를 누른 버전(자동 확인에서는 다시 묻지 않음) */
let dismissedVersion: string | null = null

interface CheckOptions {
  /** 6시간 간격을 무시 */
  force?: boolean
  /** 설정에서 직접 누름: 결과를 알려 주고, "나중에" 누른 버전도 다시 묻는다 */
  manual?: boolean
}

export async function checkPcUpdate({ force = false, manual = false }: CheckOptions = {}): Promise<void> {
  if (!isPcApp()) return
  if (busy) {
    if (manual) showToast('업데이트를 확인하는 중이에요')
    return
  }
  if (!force && !manual && Date.now() - lastCheck < MIN_INTERVAL_MS) return
  busy = true
  lastCheck = Date.now()
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check()
    if (!update) {
      if (manual) showToast('최신 버전이에요')
      return
    }
    if (!manual && dismissedVersion === update.version) return
    const ok = await askConfirm({
      title: '새 버전',
      message: `새 버전 ${update.version}이 나왔어요(지금 ${update.currentVersion}). 지금 업데이트할까요? 설치하면 Klang이 다시 켜져요.`,
      // latest.json의 notes(CI가 release-notes.md를 넣음)
      details: releaseNotes(update.body),
      ok: '업데이트',
      cancel: '나중에',
    })
    if (!ok) {
      dismissedVersion = update.version
      return
    }
    // 받는 동안 진행률을 아래 안내로(10% 단위로만 바꿔서 너무 자주 깜빡이지 않게)
    let total = 0
    let got = 0
    let shown = -1
    showToast('새 버전 받는 중…', 4000)
    await update.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0
      if (event.event === 'Progress' && total > 0) {
        got += event.data.chunkLength
        const pct = Math.min(100, Math.floor((got / total) * 10) * 10)
        if (pct !== shown) {
          shown = pct
          showToast(`새 버전 받는 중… ${pct}%`, 4000)
        }
      }
    })
    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
  } catch (err) {
    if (manual) showToast('업데이트를 확인하지 못했어요')
    console.warn('PC 앱 업데이트 실패', err)
  } finally {
    busy = false
  }
}

/** 자동 확인 시작(App이 한 번). 열 때 바로, 다시 볼 때·인터넷 재연결 때(6시간에 한 번까지) */
export function setupPcAutoUpdate(): () => void {
  if (!isPcApp()) return () => {}
  void checkPcUpdate({ force: true })
  const onVisible = () => {
    if (document.visibilityState === 'visible') void checkPcUpdate()
  }
  const onOnline = () => void checkPcUpdate()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
  }
}
