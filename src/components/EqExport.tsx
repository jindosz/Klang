// 만든 EQ를 기기 전체 EQ 앱(Equalizer APO, Wavelet 등)에 넣을 수 있게 복사·저장하는 칸.
// "EQ로 들어보기" 팝업과 EQ 화면이 같이 쓴다.
import { useState } from 'react'
import { defaultApp, detectPlatform, EQ_APPS, eqText, type EqApp, type EqSettings } from '../eqExport'
import { t } from '../i18n'
import { isAndroidApp, saveTextFile } from '../platform'
import { Help } from './Help'
import { SegmentedGroup } from './SegmentedGroup'

interface Props {
  eq: EqSettings
  /** 저장할 파일 이름에 붙일 설명(예: "기기 → 목표"). Wavelet은 파일 이름을 프로필 이름으로 보여준다 */
  name: string
}

const platform = detectPlatform()

/** 이 브라우저가 파일 공유(폰의 공유 메뉴로 다른 앱에 보내기)를 지원하는지 */
function canShareFiles(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
}

export function EqExport({ eq, name }: Props) {
  const [app, setApp] = useState<EqApp>(defaultApp(platform))
  // 무엇을 복사했는지 기억해서, 내용이 바뀌면 "복사됨" 표시가 저절로 사라지게 한다
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const [copyFailed, setCopyFailed] = useState(false)
  const [shareFailed, setShareFailed] = useState(false)

  const text = eqText(app, eq)
  // 파일 이름에 못 쓰는 글자는 뺀다. Wavelet은 파일 이름이 곧 프로필 이름이라 앞에 "Klang EQ"를 붙이지 않는다
  const cleanName = name.replace(/[\\/:*?"<>|]/g, '').trim() || 'EQ'
  const fileName = app === 'wavelet' ? `${cleanName}.txt` : `Klang EQ ${cleanName}.txt`
  const file = new File([text], fileName, { type: 'text/plain' })
  // 안드로이드 앱에서는 "파일로 저장"이 이미 공유 창을 열어서 공유 버튼을 따로 두지 않는다
  const shareable = !isAndroidApp() && canShareFiles(file)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedText(text)
    } catch {
      // 브라우저가 클립보드 쓰기를 막으면(권한, 창이 포커스 안 됨 등) 글을 선택해 두고 직접 복사하게 한다
      const area = document.querySelector<HTMLTextAreaElement>('.eq-text')
      area?.focus()
      area?.select()
      setCopyFailed(true)
    }
  }

  // 브라우저는 파일 내려받기, 안드로이드 앱은 공유 창(platform.ts)
  async function handleSave() {
    setShareFailed(false)
    try {
      await saveTextFile(fileName, text, 'text/plain')
    } catch {
      setShareFailed(true)
    }
  }

  // Web Share API: 폰의 공유 메뉴를 열어 파일을 다른 앱(Wavelet, 파일 앱, 메신저 등)으로 바로 보낸다
  async function handleShare() {
    setShareFailed(false)
    try {
      await navigator.share({ files: [file], title: fileName })
    } catch (e) {
      // 사용자가 공유 메뉴를 그냥 닫은 경우(AbortError)는 실패가 아니다
      if (!(e instanceof DOMException && e.name === 'AbortError')) setShareFailed(true)
    }
  }

  const body = (
    <>
      <div className="row">
        <SegmentedGroup label={t('eq.appLabel')}>
          {(Object.keys(EQ_APPS) as EqApp[]).map((key) => (
            <button
              key={key}
              type="button"
              className={app === key ? 'active' : undefined}
              aria-pressed={app === key}
              onClick={() => setApp(key)}
            >
              {EQ_APPS[key].label}
            </button>
          ))}
        </SegmentedGroup>
      </div>
      {platform === 'ios' && <p className="warning small">{t('eq.iosWarn')}</p>}
      {/* 넣는 방법은 처음 한 번만 보면 되니 접어 둔다 */}
      <Help label={t('eq.howTo')}>
        <ol className="howto">
          {EQ_APPS[app].howto.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </Help>
      <textarea className="eq-text" readOnly value={text} rows={4} />
      <div className="row">
        <button type="button" className="primary" onClick={handleCopy}>
          {copiedText === text ? t('eq.copied') : t('eq.copy')}
        </button>
        <button type="button" onClick={handleSave}>
          {t('eq.saveFile')}
        </button>
        {shareable && (
          <button type="button" onClick={handleShare} title={t('eq.shareTitle')}>
            {t('eq.share')}
          </button>
        )}
        {shareFailed && (
          <span className="error small">
            {isAndroidApp() ? t('eq.shareFailAndroid') : t('eq.shareFail')}
          </span>
        )}
        {copyFailed && <span className="error small">{t('eq.copyBlocked')}</span>}
      </div>
    </>
  )

  // 안드로이드 앱은 [폰에 적용]으로 바로 거니까 내보내기는 접어 둔다. 웹은 내보내기가 유일한 방법이라 펼쳐 둔다
  if (isAndroidApp()) {
    return (
      <details className="export-box">
        <summary>{t('eq.exportOther')}</summary>
        {body}
      </details>
    )
  }
  return (
    <>
      <h3>{t('eq.putInApp')}</h3>
      {body}
    </>
  )
}
