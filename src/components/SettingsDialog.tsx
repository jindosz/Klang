// 설정 팝업: 보통 앱 설정처럼 한 줄짜리 항목 목록. 화면 테마 → 데이터(백업) → 고급(접힘: 기기 정리, 저장 공간 보존) → 버전
import { useEffect, useState, type ChangeEvent } from 'react'
import { backupFileName, parseBackup, summarize, type BackupData } from '../backup'
import { cleanupStoredDevices, exportAll, importAll } from '../repo'
import { describeCleanup } from '../useStartupCleanup'
import { setThemePref, useThemePref, type ThemePref } from '../theme'
import { Modal } from './Modal'
import { AccountRow } from './AccountGroup'
import { CatalogDataBox } from './CatalogDataBox'
import { startAllSummaryJobs, useSummaryJob } from '../summaryJob'
import { setSoundTagsEnabled, useSoundTagsEnabled } from '../useSoundTagger'
import { Help } from './Help'
import { isAndroidApp, isPcApp, openExternal, saveTextFile } from '../platform'

/** 개인정보처리방침(배포 사이트) */
const PRIVACY_URL = 'https://jindosz.github.io/Klang/privacy.html'
import { checkForUpdate } from '../appUpdate'
import { buildLabel, STORE_BUILD } from '../buildInfo'
import { ChevronRightIcon } from './Icons'
import { SegmentedGroup } from './SegmentedGroup'
import { askChoice, askConfirm } from '../confirm'
import { ToggleButton } from './ToggleButton'
import { getEarBalance, restoreEarBalance, setEarBalanceOn, useEarBalance } from '../earBalanceStore'
import { balanceLabel } from '../earBalance'
import { useEqStatus } from '../eqEngine'
import { EarBalanceDialog } from './EarBalanceDialog'
import { EarEqDialog } from './EarEqDialog'
import { EarEqResult } from './EarEqResult'
import { getEarProfile, saveEarProfile, setEarEqOn, useEarProfile } from '../earEqStore'
import { showToast } from '../toast'
import { FeedbackDialog } from './FeedbackDialog'
import { FeedbackAdminDialog } from './FeedbackAdminDialog'
import { useAccount } from '../account'
import { isAdminUser } from '../feedback'
import { dateLocale, getLang, LANGS, setLang, t } from '../i18n'

interface Props {
  open: boolean
  onClose: () => void
}

export function SettingsDialog({ open, onClose }: Props) {
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const account = useAccount()
  const admin = isAdminUser(account.user?.uid)
  return (
    <Modal open={open} onClose={onClose} title={t('settings.title')}>
      <div className="settings">
        <AccountRow />
        <ThemeRow />
        <LanguageRow />
        <SoundTagsRow />
        <EarBalanceRow />
        <EarEqRow />
        <BackupGroup />
        {/* 측정치 미리 받기: 받아 두면 기기 목록에 성향 태그가 보이고 비슷한 기기 찾기 후보가 된다 */}
        {/* 자주 안 여는 칸이라 접어 둔다(받는 중이면 제목 옆에 진행 표시) */}
        <details className="settings-advanced">
          <summary className="settings-group-title">
            <ChevronRightIcon size={14} /> {t('settings.prefetch')}
            <SummaryJobBadge />
          </summary>
          <AllDownloadRow />
          <CatalogDataBox category="headphone" title={t('common.headphone')} />
          <CatalogDataBox category="iem" title={t('common.iem')} />
          <Help>{t('settings.prefetchHelp')}</Help>
        </details>
        {/* 자주 안 쓰는 항목은 접어 둔다 */}
        <details className="settings-advanced">
          <summary className="settings-group-title">
            <ChevronRightIcon size={14} /> {t('settings.advanced')}
          </summary>
          <CleanupRow />
          {/* 저장 공간 영구 보존은 브라우저 이야기라 안드로이드 앱에서는 숨긴다(앱 데이터는 앱을 지우기 전까지 남음) */}
          {!isAndroidApp() && <StorageRow />}
        </details>
        {/* 의견·버그 제보: 로그인 없이 글 + 스크린샷을 보낸다 */}
        <button type="button" className="settings-row settings-link" onClick={() => setFeedbackOpen(true)}>
          <span>{t('settings.feedback')}</span>
          <ChevronRightIcon />
        </button>
        <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
        {/* 관리자 전용: 본인 계정으로 로그인했을 때만 받은 피드백 목록(사진 포함) 표시 */}
        {admin && (
          <>
            <button type="button" className="settings-row settings-link" onClick={() => setAdminOpen(true)}>
              <span>{t('settings.feedbackAdmin')}</span>
              <ChevronRightIcon />
            </button>
            <FeedbackAdminDialog open={adminOpen} onClose={() => setAdminOpen(false)} />
          </>
        )}
        {/* 안드로이드·PC 앱: 새 버전이 있는지 바로 확인(평소에는 앱을 열 때 자동으로 확인). 스토어 판은 스토어가 업데이트 */}
        {((isAndroidApp() && !STORE_BUILD) || isPcApp()) && (
          <button type="button" className="settings-row settings-link" onClick={() => checkForUpdate({ force: true, manual: true })}>
            <span>{t('settings.checkUpdate')}</span>
            <ChevronRightIcon />
          </button>
        )}
        {/* 개인정보처리방침(플레이 스토어는 앱 안에도 링크를 요구). 앱 안에서도 웹 사이트를 브라우저로 연다 */}
        <button type="button" className="settings-row settings-link" onClick={() => void openExternal(PRIVACY_URL)}>
          <span>{t('settings.privacy')}</span>
          <ChevronRightIcon />
        </button>
        {/* 지금 쓰는 앱이 몇 번째 빌드인지(업데이트가 됐는지 확인용) */}
        <p className="settings-version">Klang · {buildLabel()}</p>
      </div>
    </Modal>
  )
}

const THEME_OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: t('settings.themeSystem') },
  { value: 'light', label: t('settings.themeLight') },
  { value: 'dark', label: t('settings.themeDark') },
]

/** 언어: 고르면 앱을 새로 고쳐 모든 글자를 바꾼다 */
function LanguageRow() {
  const lang = getLang()
  return (
    <div className="settings-row">
      <span>{t('settings.language')}</span>
      <SegmentedGroup className="small" label={t('settings.language')}>
        {LANGS.map((l) => (
          <button
            key={l.id}
            type="button"
            className={lang === l.id ? 'active' : undefined}
            aria-pressed={lang === l.id}
            onClick={() => lang !== l.id && setLang(l.id)}
          >
            {l.label}
          </button>
        ))}
      </SegmentedGroup>
    </div>
  )
}

function ThemeRow() {
  const pref = useThemePref()
  return (
    <div className="settings-row">
      <span>{t('settings.theme')}</span>
      {/* 세 버튼 중 하나만 눌린 상태가 되는 "세그먼트 버튼". aria-pressed로 눌림 상태를 알린다 */}
      <SegmentedGroup className="small" label={t('settings.theme')}>
        {THEME_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            className={pref === o.value ? 'active' : undefined}
            aria-pressed={pref === o.value}
            onClick={() => setThemePref(o.value)}
          >
            {o.label}
          </button>
        ))}
      </SegmentedGroup>
    </div>
  )
}

function BackupGroup() {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  // 가져올 파일을 읽어 검사까지 마친 내용. 사용자가 방식을 고르고 확인하면 DB에 넣는다
  const [pending, setPending] = useState<{ fileName: string; data: BackupData } | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  // 내 귀 설정(균형·보정): 내보낼 때 그때마다 묻고(있을 때만), 가져올 때 받을지(기본 받음)
  const earBalance = useEarBalance()
  const earProfile = useEarProfile()
  const hasEar = !!earBalance || !!earProfile
  const [importEar, setImportEar] = useState(true)

  async function handleExport() {
    setError('')
    let withEar = false
    if (hasEar) {
      const answer = await askChoice({
        title: t('settings.earAskTitle'),
        message: t('settings.earAskMessage'),
        ok: t('settings.earAskInclude'),
        cancel: t('settings.earAskExclude'),
      })
      if (answer === null) return // 고르지 않고 닫음 = 내보내기 그만
      withEar = answer
    }
    const data = await exportAll()
    if (withEar) data.ear = { balance: getEarBalance(), profile: getEarProfile() }
    try {
      // 브라우저는 파일 내려받기, 안드로이드 앱은 공유 창(platform.ts)
      const result = await saveTextFile(backupFileName(), JSON.stringify(data), 'application/json')
      if (result === 'cancelled') {
        setMessage(t('settings.exportCancelled'))
        return
      }
    } catch (e) {
      setError(t('settings.exportFailed', { error: e instanceof Error ? e.message : String(e) }))
      return
    }
    const s = summarize(data)
    setMessage(t(data.ear ? 'settings.exportedWithEar' : 'settings.exported', { devices: s.devices, measurements: s.measurements, eqPresets: s.eqPresets }))
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // 같은 파일을 다시 골라도 change가 일어나도록 비워 둔다
    setMessage('')
    setError('')
    setPending(null)
    setImportEar(true)
    if (!file) return
    try {
      setPending({ fileName: file.name, data: parseBackup(await file.text()) })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleImport() {
    if (!pending) return
    if (
      mode === 'replace' &&
      !(await askConfirm({
        title: t('settings.replaceAll'),
        message: t('settings.replaceAllConfirm'),
        ok: t('settings.replaceAll'),
        danger: true,
      }))
    )
      return
    try {
      await importAll(pending.data, mode)
      const ear = importEar ? pending.data.ear : undefined
      if (ear?.balance) await restoreEarBalance(ear.balance)
      if (ear?.profile) await saveEarProfile(ear.profile)
      setMessage(t(ear ? 'settings.importedWithEar' : 'settings.imported'))
      setPending(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const summary = pending && summarize(pending.data)

  return (
    <section className="settings-group">
      <h3 className="settings-group-title">{t('settings.data')}</h3>
      <button type="button" className="settings-row settings-link" onClick={handleExport}>
        <span>{t('settings.exportBackup')}</span>
        <ChevronRightIcon />
      </button>
      {/* 파일 선택 칸은 숨기고, 한 줄 항목처럼 보이는 label을 눌러 연다 */}
      <label className="settings-row settings-link">
        <span>{t('settings.importBackup')}</span>
        <ChevronRightIcon />
        <input type="file" accept=".json,application/json" onChange={handleFile} hidden />
      </label>

      {pending && summary && (
        <div className="import-box">
          <p className="small">
            <strong>{pending.fileName}</strong> · {t('settings.importSummary', { devices: summary.devices, measurements: summary.measurements, eqPresets: summary.eqPresets })}
          </p>
          {pending.data.ear && (
            <div className="settings-row">
              <span className="small">
                {t('settings.importEar')}
                <span className="muted"> · {t('settings.importEarNote')}</span>
              </span>
              <ToggleButton small on={importEar} onChange={setImportEar}>
                {importEar ? t('settings.importEarOn') : t('settings.importEarOff')}
              </ToggleButton>
            </div>
          )}
          <SegmentedGroup className="small" label={t('settings.importMode')}>
            <button type="button" className={mode === 'merge' ? 'active' : undefined} aria-pressed={mode === 'merge'} onClick={() => setMode('merge')}>
              {t('settings.merge')}
            </button>
            <button type="button" className={mode === 'replace' ? 'active' : undefined} aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>
              {t('settings.replaceAll')}
            </button>
          </SegmentedGroup>
          <div className="row">
            <button type="button" className="primary" onClick={handleImport}>
              {t('settings.import')}
            </button>
            <button type="button" onClick={() => setPending(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {message && <p className="notice small">{message}</p>}
      {error && <p className="error small">{error}</p>}
    </section>
  )
}

/** 저장된 기기 이름 정리. 앱을 처음 열 때 한 번 자동으로 하지만, 백업을 가져온 뒤 등에 다시 할 수 있게 둔다 */
function CleanupRow() {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleCleanup() {
    const ok = await askConfirm({
      title: t('settings.cleanup'),
      message: t('settings.cleanupConfirm'),
      ok: t('settings.cleanupOk'),
    })
    if (!ok) return
    setBusy(true)
    try {
      setMessage(describeCleanup(await cleanupStoredDevices()))
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="settings-row settings-link" onClick={handleCleanup} disabled={busy}>
        <span>{busy ? t('settings.cleaning') : t('settings.cleanup')}</span>
        <ChevronRightIcon />
      </button>
      {message && <p className="notice small">{message}</p>}
    </>
  )
}

/**
 * 브라우저 저장소 영구 보존.
 * 브라우저는 저장 공간이 부족하면 오래 안 쓴 사이트 데이터를 지울 수 있다(특히 iOS Safari).
 * navigator.storage.persist()로 "지우지 말아 달라"고 요청할 수 있다. 허락 여부는 브라우저가 정한다.
 */
function StorageRow() {
  const supported = typeof navigator !== 'undefined' && !!navigator.storage?.persist
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [usage, setUsage] = useState<string>('')

  useEffect(() => {
    if (!supported) return
    navigator.storage.persisted().then(setPersisted)
    navigator.storage.estimate().then((e) => {
      if (e.usage !== undefined) setUsage(`${(e.usage / 1024 / 1024).toFixed(1)}MB`)
    })
  }, [supported])

  async function handleRequest() {
    setPersisted(await navigator.storage.persist())
  }

  // 브라우저가 지우지 않게 "영구 보존"을 요청한다. 꺼져 있어도 평소에는 데이터가 유지되지만, 홈 화면에 설치하면 허락되기 쉽다
  return (
    <div className="settings-row">
      <span>
        {t('settings.storage')}
        {usage && <span className="muted small"> · {usage}</span>}
      </span>
      {!supported ? (
        <span className="muted small">{t('settings.notSupported')}</span>
      ) : persisted ? (
        <span className="muted small">{t('common.on')}</span>
      ) : persisted === false ? (
        <button type="button" className="small" onClick={handleRequest}>
          {t('common.turnOn')}
        </button>
      ) : (
        <span className="muted small">{t('settings.checking')}</span>
      )}
    </div>
  )
}

/** 성향 태그 보기 켜고 끄기(그래프 범례·기기 목록·기기 상세·비슷한 기기 찾기 결과) */
function SoundTagsRow() {
  const on = useSoundTagsEnabled()
  return (
    <div className="settings-row">
      <span>{t('settings.soundTags')}</span>
      <ToggleButton small on={on} onChange={setSoundTagsEnabled}>
        {on ? t('common.on') : t('common.off')}
      </ToggleButton>
    </div>
  )
}

/**
 * 내 귀 균형: 잰 값, 켜고 끄기(안드로이드 앱), [재기].
 * 알림의 "끄기"로 폰 효과를 다 껐으면 설정은 켜짐이어도 "꺼짐"으로 보이고, 누르면 다시 건다
 */
function EarBalanceRow() {
  const balance = useEarBalance()
  const status = useEqStatus()
  const [testing, setTesting] = useState(false)
  const android = isAndroidApp()
  const on = !!balance?.on && !!status?.on
  return (
    <div className="settings-row">
      <span>
        {t('settings.earBalance')}
        <span className="muted small">
          {' · '}
          {balance ? balanceLabel(balance.db) : t('settings.notMeasured')}
          {balance && !android && t('settings.appliedInAndroid')}
        </span>
      </span>
      <span className="settings-row-actions">
        {balance && android && (
          <ToggleButton small on={on} onChange={(next) => void setEarBalanceOn(next)}>
            {on ? t('common.on') : t('common.off')}
          </ToggleButton>
        )}
        <button type="button" className="small" onClick={() => setTesting(true)}>
          {t('settings.measure')}
        </button>
      </span>
      <EarBalanceDialog open={testing} onClose={() => setTesting(false)} />
    </div>
  )
}

/**
 * 내 귀 보정: 잰 날짜·기기, 켜고 끄기(안드로이드 앱), [결과](그래프·세기), [재기].
 * 알림의 "끄기"로 폰 효과를 다 껐으면 설정은 켜짐이어도 "꺼짐"으로 보이고, 누르면 다시 건다
 */
function EarEqRow() {
  const profile = useEarProfile()
  const status = useEqStatus()
  const [testing, setTesting] = useState(false)
  const [viewing, setViewing] = useState(false)
  const android = isAndroidApp()
  const on = !!profile?.on && !!status?.on
  const when = profile ? new Date(profile.measuredAt).toLocaleDateString(dateLocale(), { month: 'long', day: 'numeric' }) : ''
  return (
    <div className="settings-row">
      <span>
        {t('settings.earEq')}
        <span className="muted small">
          {' · '}
          {profile ? `${when}${profile.device ? ` · ${profile.device.label}` : ''}` : t('settings.notMeasured')}
          {profile && !android && t('settings.appliedInAndroid')}
        </span>
      </span>
      <span className="settings-row-actions">
        {profile && android && (
          <ToggleButton small on={on} onChange={(next) => void setEarEqOn(next)}>
            {on ? t('common.on') : t('common.off')}
          </ToggleButton>
        )}
        {profile && (
          <button type="button" className="small" onClick={() => setViewing(true)}>
            {t('settings.result')}
          </button>
        )}
        <button type="button" className="small" onClick={() => setTesting(true)}>
          {t('settings.measure')}
        </button>
      </span>
      <EarEqDialog open={testing} onClose={() => setTesting(false)} />
      <Modal open={viewing} onClose={() => setViewing(false)} title={t('settings.earEqResultTitle')}>
        {profile && (
          <EarEqResult
            profile={profile}
            saveLabel={t('common.save')}
            onSave={(p) => {
              void saveEarProfile(p).then(() => showToast(t('common.saved')))
              setViewing(false)
            }}
          />
        )}
      </Modal>
    </div>
  )
}

/** 접힌 "측정치 미리 받기" 제목 옆: 받는 중이면 "받는 중"(접혀 있어도 돌고 있는 걸 알 수 있게) */
function SummaryJobBadge() {
  const job = useSummaryJob()
  if (job.status !== 'running' && job.status !== 'stopping') return null
  return <span className="muted small"> · {t('settings.downloading')}</span>
}

/** [전체 받기]: 헤드폰 → 이어폰을 차례로(이미 받은 것은 건너뜀). 받는 중에는 누를 수 없고, 멈추기는 각 상자에서 */
function AllDownloadRow() {
  const job = useSummaryJob()
  const running = job.status === 'running' || job.status === 'stopping'
  return (
    <div className="settings-row">
      <span>{t('settings.allDevices')}</span>
      <button type="button" className="primary small" onClick={() => void startAllSummaryJobs()} disabled={running}>
        {running ? t('settings.downloadingDots') : t('settings.downloadAll')}
      </button>
    </div>
  )
}
