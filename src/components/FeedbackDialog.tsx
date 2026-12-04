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

interface Props {
  open: boolean
  onClose: () => void
}

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: '버그 제보' },
  { value: 'idea', label: '개선 제안' },
  { value: 'other', label: '기타' },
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
      setError(e instanceof Error ? e.message : '이미지를 첨부하지 못했어요')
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
      showToast('소중한 의견 감사해요!')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '보내지 못했어요. 인터넷 연결을 확인해 주세요')
    } finally {
      setSending(false)
    }
  }

  const imageKb = image ? Math.max(1, Math.round(approxDataUrlBytes(image) / 1024)) : 0

  return (
    <Modal open={open} onClose={onClose} title="의견·버그 제보">
      <form className="feedback-form" onSubmit={handleSubmit} onPaste={handlePaste}>
        <SegmentedGroup className="small" label="제보 종류">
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
          <span className="small muted">내용</span>
          <textarea
            rows={5}
            maxLength={FEEDBACK_LIMITS.messageMax}
            placeholder={
              category === 'bug'
                ? '어떤 화면에서 어떤 문제가 생겼는지 적어 주세요.'
                : category === 'idea'
                  ? '있으면 좋을 기능이나 불편했던 점을 적어 주세요.'
                  : '자유롭게 의견을 남겨 주세요.'
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={sending}
          />
        </label>

        <div className="feedback-image-row">
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} hidden />
          <button type="button" className="small" onClick={() => fileRef.current?.click()} disabled={compressing || sending}>
            {compressing ? '이미지 줄이는 중…' : image ? '스크린샷 바꾸기' : '스크린샷 첨부'}
          </button>
          <span className="small muted">
            {image ? `첨부됨 (약 ${imageKb}KB)` : '선택 · Ctrl+V로 바로 붙여넣기 가능'}
          </span>
        </div>

        {image && (
          <div className="feedback-preview">
            <img src={image} alt="첨부한 스크린샷 미리 보기" />
            <button
              type="button"
              className="icon-btn small feedback-preview-remove"
              onClick={() => setImage('')}
              aria-label="첨부 이미지 지우기"
              title="지우기"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        )}

        <label className="feedback-field">
          <span className="small muted">연락처·닉네임 (선택)</span>
          <input
            type="text"
            maxLength={FEEDBACK_LIMITS.contactMax}
            placeholder="답변이 필요할 때만 적어 주세요"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            disabled={sending}
          />
        </label>

        <p className="small muted feedback-env">함께 전송되는 정보: {env}</p>

        {error && <p className="error small">{error}</p>}

        <div className="row feedback-actions">
          <button type="button" onClick={onClose} disabled={sending}>
            취소
          </button>
          <button type="submit" className="primary" disabled={sending || compressing || !message.trim()}>
            {sending ? '보내는 중…' : '보내기'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
