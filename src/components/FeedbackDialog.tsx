// 의견·버그 제보 팝업: 로그인 없이 글 + 스크린샷(파일 선택 또는 Ctrl+V)을 Firestore에 보낸다.
// 앱 버전·화면 크기·OS 정보는 자동으로 함께 전송돼 버그 원인 파악을 돕는다.
import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type FormEvent } from 'react'
import {
  approxDataUrlBytes,
  collectEnvSummary,
  compressImageFile,
  FEEDBACK_LIMITS,
  sendFeedback,
  type FeedbackCategory,
} from '../feedback'
import { showToast } from '../toast'
import { CloseIcon } from './Icons'
import { Modal } from './Modal'
import { SegmentedGroup } from './SegmentedGroup'
import { t } from '../i18n'

interface Props {
  open: boolean
  onClose: () => void
}

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: t('account.fdBugReport') },
  { value: 'idea', label: t('account.fdIdeaReport') },
  { value: 'other', label: t('account.fbOther') },
]

export function FeedbackDialog({ open, onClose }: Props) {
  const [category, setCategory] = useState<FeedbackCategory>('bug')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [image, setImage] = useState<string>('')
  const [compressing, setCompressing] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [env, setEnv] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setEnv(collectEnvSummary())
      setError('')
    }
  }, [open])

  async function attachFile(file: File) {
    setError('')
    setCompressing(true)
    try {
      setImage(await compressImageFile(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : t('account.fdAttachFailed'))
    } finally {
      setCompressing(false)
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void attachFile(file)
  }

  /** 팝업 안에서 Ctrl+V로 스크린샷을 바로 붙여넣을 수 있게 한다 */
  function handlePaste(e: ClipboardEvent) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          void attachFile(file)
          return
        }
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSending(true)
    try {
      await sendFeedback({ category, message, contact, image: image || undefined })
      setMessage('')
      setContact('')
      setImage('')
      showToast(t('account.fdThanks'))
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('account.fdSendFailed'))
    } finally {
      setSending(false)
    }
  }

  const imageKb = image ? Math.max(1, Math.round(approxDataUrlBytes(image) / 1024)) : 0

  return (
    <Modal open={open} onClose={onClose} title={t('account.fdTitle')}>
      <form className="feedback-form" onSubmit={handleSubmit} onPaste={handlePaste}>
        <SegmentedGroup className="small" label={t('account.fdKind')}>
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={category === c.value ? 'active' : undefined}
              aria-pressed={category === c.value}
              onClick={() => setCategory(c.value)}
            >
              {c.label}
            </button>
          ))}
        </SegmentedGroup>

        <label className="feedback-field">
          <span className="small muted">{t('account.fdContent')}</span>
          <textarea
            rows={5}
            maxLength={FEEDBACK_LIMITS.messageMax}
            placeholder={
              category === 'bug'
                ? t('account.fdPlaceholderBug')
                : category === 'idea'
                  ? t('account.fdPlaceholderIdea')
                  : t('account.fdPlaceholderOther')
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={sending}
          />
        </label>

        <div className="feedback-image-row">
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} hidden />
          <button type="button" className="small" onClick={() => fileRef.current?.click()} disabled={compressing || sending}>
            {compressing ? t('account.fdCompressing') : image ? t('account.fdChangeShot') : t('account.fdAttachShot')}
          </button>
          <span className="small muted">
            {image ? t('account.fdAttached', { kb: imageKb }) : t('account.fdAttachHint')}
          </span>
        </div>

        {image && (
          <div className="feedback-preview">
            <img src={image} alt={t('account.fdPreview')} />
            <button
              type="button"
              className="icon-btn small feedback-preview-remove"
              onClick={() => setImage('')}
              aria-label={t('account.fdRemoveImage')}
              title={t('account.fdRemove')}
            >
              <CloseIcon size={15} />
            </button>
          </div>
        )}

        <label className="feedback-field">
          <span className="small muted">{t('account.fdContact')}</span>
          <input
            type="text"
            maxLength={FEEDBACK_LIMITS.contactMax}
            placeholder={t('account.fdContactPlaceholder')}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            disabled={sending}
          />
        </label>

        <p className="small muted feedback-env">{t('account.fdEnv', { env })}</p>

        {error && <p className="error small">{error}</p>}

        <div className="row feedback-actions">
          <button type="button" onClick={onClose} disabled={sending}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={sending || compressing || !message.trim()}>
            {sending ? t('account.fdSending') : t('account.fdSend')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
