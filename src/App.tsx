// 3단 화면: 왼쪽 메뉴 | 기기 목록 | 메인(비교 탭·그래프)
import { useEffect, useState, type CSSProperties } from 'react'
import { loadAccountIfSignedIn, setupAutoSync } from './account'
import { ComparePanel } from './components/ComparePanel'
import { ConfirmHost } from './components/ConfirmHost'
import { ToastHost } from './components/ToastHost'
import { CloseIcon } from './components/Icons'
import { DeviceList } from './components/DeviceList'
import { EqPage } from './components/EqPage'
import { ResizeHandle } from './components/ResizeHandle'
import { SettingsDialog } from './components/SettingsDialog'
import { Sidebar, type Page } from './components/Sidebar'
import { setupAutoUpdate } from './appUpdate'
import { retryFailedSummaries } from './summaryJob'
import { EQ_ACTIVE_KEY, readPref, writePref } from './localPrefs'
import { t } from './i18n'
import type { DeviceCategory } from './types'
import { describeCleanup, useStartupCleanup } from './useStartupCleanup'
import { useTabs } from './useTabs'

/** 기기 목록 칸 폭(px) 범위와 기본값 */
const LIST_WIDTH = { min: 200, max: 640, default: 260 }

function App() {
  const [category, setCategory] = useState<DeviceCategory>('headphone')
  // 지금 보고 있는 비교 탭. 목록에서 클릭한 기기는 이 탭에 선택된다
  const { tabs, activeId, setActiveId } = useTabs()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [page, setPage] = useState<Page>('devices')
  // 예전에 저장된 기기 이름 정리(처음 한 번만). 바뀐 것이 있으면 아래쪽에 안내를 띄운다
  const cleanup = useStartupCleanup()
  // 기기 목록 칸 폭(px). 끌어서 바꾼 폭은 이 브라우저에 기억한다
  const [listWidth, setListWidth] = useState(() => readPref('listWidth', LIST_WIDTH.default))
  useEffect(() => writePref('listWidth', listWidth), [listWidth])
  // 안드로이드 앱: 인터넷이 되면 새 정식 버전이 있는지 확인해 업데이트를 묻는다(appUpdate.ts)
  useEffect(() => setupAutoUpdate(), [])
  // 로그인해 둔 기기면 서버를 불러와 동기화(account.ts). 로그인한 적 없으면 Firebase를 불러오지 않음
  useEffect(() => loadAccountIfSignedIn(), [])
  useEffect(() => setupAutoSync(), [])
  // 앱처럼 동작하게 맨 땅 우클릭 시 브라우저 기본 메뉴를 숨긴다(입력창·글자 선택 중에는 복사/붙여넣기용으로 유지)
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      if (window.getSelection()?.toString()) return
      e.preventDefault()
    }
    window.addEventListener('contextmenu', onContextMenu)
    return () => window.removeEventListener('contextmenu', onContextMenu)
  }, [])

  // 측정치 미리 받기에서 실패했던 것: 앱을 열고 10초 뒤(처음 화면 그리기와 겹치지 않게)·인터넷이 다시 연결될 때 다시 시도
  useEffect(() => {
    const retry = () => void retryFailedSummaries()
    const timer = setTimeout(retry, 10_000)
    window.addEventListener('online', retry)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', retry)
    }
  }, [])

  return (
    <div className="app" style={{ '--list-width': `${listWidth}px` } as CSSProperties}>
      {cleanup.result && (
        <div className="toast" role="status">
          {t('pc.app.cleanupDone', { result: describeCleanup(cleanup.result) })}
          <button type="button" onClick={cleanup.dismiss} aria-label={t('pc.app.dismissNotice')}>
            <CloseIcon size={16} />
          </button>
        </div>
      )}
      <Sidebar
        category={category}
        page={page}
        onChange={(c) => {
          setCategory(c)
          setPage('devices')
        }}
        onOpenEq={() => setPage('eq')}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {page === 'eq' ? (
        <EqPage />
      ) : (
        <>
          <DeviceList category={category} tabId={activeId} onCategoryChange={setCategory} />
          <ResizeHandle
            width={listWidth}
            min={LIST_WIDTH.min}
            max={LIST_WIDTH.max}
            defaultWidth={LIST_WIDTH.default}
            onChange={setListWidth}
          />
          <ComparePanel
            tabs={tabs}
            activeId={activeId}
            onSelectTab={setActiveId}
            category={category}
            onOpenEqPreset={(id) => {
              // EQ 화면은 열릴 때 기억된 EQ id를 읽으므로, 먼저 적어 두고 화면을 바꾼다
              writePref(EQ_ACTIVE_KEY, id)
              setPage('eq')
            }}
          />
        </>
      )}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      {/* 앱 모양의 확인 팝업(askConfirm으로 엶). 브라우저 기본 confirm 창 대신 */}
      <ConfirmHost />
      {/* 잠깐 떴다 사라지는 안내(showToast로 엶) */}
      <ToastHost />
    </div>
  )
}

export default App
