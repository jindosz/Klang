// 관리자 전용 피드백 목록 팝업(본인 계정으로 로그인했을 때만 설정에 보임).
// 받은 글·환경 정보·첨부 스크린샷을 바로 보고, AI에게 넘기기 쉽게 복사하거나 처리 후 삭제한다.
import { useCallback, useEffect, useState } from 'react'
import { askConfirm } from '../confirm'
import {
  deleteFeedback,
  FEEDBACK_CATEGORY_LABELS,
  formatFeedbackForAi,
  listFeedback,
  type FeedbackCategory,
  type FeedbackRecord,
} from '../feedback'
import { showToast } from '../toast'
import { Modal } from './Modal'
import { SegmentedGroup } from './SegmentedGroup'

interface Props {
  open: boolean
  onClose: () => void
}

type Filter = 'all' | FeedbackCategory

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'bug', label: '버그' },
  { value: 'idea', label: '개선' },
  { value: 'other', label: '기타' },
]

function formatTime(ms: number): string {
  if (!ms) return ''
  return new Date(ms).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function FeedbackAdminDialog({ open, onClose }: Props) {
  const [items, setItems] = useState<FeedbackRecord[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [zoomImage, setZoomImage] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setItems(await listFeedback())
    } catch (err) {
      setError(err instanceof Error ? err.message : '불러오지 못했어요. Firebase 규칙을 게시했는지 확인해 주세요')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void reload()
  }, [open, reload])

  async function handleCopy(item: FeedbackRecord) {
    try {
      await navigator.clipboard.writeText(formatFeedbackForAi(item))
      showToast('복사했어요')
    } catch {
      showToast('복사하지 못했어요')
    }
  }

  async function handleDelete(item: FeedbackRecord) {
    const ok = await askConfirm({
      title: '피드백 삭제',
      message: '이 피드백을 서버에서 삭제할까요?',
      ok: '삭제',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteFeedback(item.id)
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      showToast('삭제했어요')
    } catch (err) {
      showToast(err instanceof Error ? err.message : '삭제하지 못했어요')
    }
  }

  const visible = filter === 'all' ? items : items.filter((i) => i.category === filter)

  return (
    <>
      <Modal open={open} onClose={onClose} title={`받은 피드백 (${items.length})`}>
        <div className="feedback-admin">
          <div className="row feedback-admin-bar">
            <SegmentedGroup className="small" label="종류 필터">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={filter === f.value ? 'active' : undefined}
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                </button>
              ))}
            </SegmentedGroup>
            <button type="button" className="small" onClick={() => void reload()} disabled={loading}>
              {loading ? '불러오는 중…' : '새로고침'}
            </button>
          </div>

          {error && <p className="error small">{error}</p>}

          {!loading && !error && visible.length === 0 && (
            <p className="muted small feedback-admin-empty">받은 피드백이 없어요.</p>
          )}

          <ul className="feedback-list">
            {visible.map((item) => (
              <li key={item.id} className="feedback-card">
                <div className="feedback-card-head">
                  <span className={`feedback-badge ${item.category}`}>{FEEDBACK_CATEGORY_LABELS[item.category]}</span>
                  <span className="small muted">{formatTime(item.createdAt)}</span>
                  <span className="feedback-card-actions">
                    <button type="button" className="small" onClick={() => void handleCopy(item)}>
                      복사
                    </button>
                    <button type="button" className="small danger" onClick={() => void handleDelete(item)}>
                      삭제
                    </button>
                  </span>
                </div>
                <p className="feedback-card-msg">{item.message}</p>
                {item.image && (
                  <button
                    type="button"
                    className="feedback-card-img-btn"
                    onClick={() => setZoomImage(item.image!)}
                    title="크게 보기"
                  >
                    <img src={item.image} alt="첨부 스크린샷" />
                  </button>
                )}
                <div className="feedback-card-meta small muted">
                  <span>{item.env}</span>
                  {item.contact && <span>연락처: {item.contact}</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Modal>

      <Modal open={zoomImage !== null} onClose={() => setZoomImage(null)} title="스크린샷 크게 보기">
        {zoomImage && (
          <div className="feedback-lightbox">
            <img src={zoomImage} alt="첨부 스크린샷 원본" />
          </div>
        )}
      </Modal>
    </>
  )
}
