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
import { dateLocale, t } from '../i18n'

interface Props {
  open: boolean
  onClose: () => void
}

type Filter = 'all' | FeedbackCategory

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: t('account.fbAll') },
  { value: 'bug', label: t('account.fbBug') },
  { value: 'idea', label: t('account.fbIdea') },
  { value: 'other', label: t('account.fbOther') },
]

function formatTime(ms: number): string {
  if (!ms) return ''
  return new Date(ms).toLocaleString(dateLocale(), {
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
      setError(err instanceof Error ? err.message : t('account.fbLoadFailed'))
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
      showToast(t('account.copied'))
    } catch {
      showToast(t('account.copyFailed'))
    }
  }

  async function handleDelete(item: FeedbackRecord) {
    const ok = await askConfirm({
      title: t('account.fbDeleteTitle'),
      message: t('account.fbDeleteMessage'),
      ok: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    try {
      await deleteFeedback(item.id)
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      showToast(t('account.fbDeleted'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('account.fbDeleteFailed'))
    }
  }

  const visible = filter === 'all' ? items : items.filter((i) => i.category === filter)

  return (
    <>
      <Modal open={open} onClose={onClose} title={t('account.fbReceived', { n: items.length })}>
        <div className="feedback-admin">
          <div className="row feedback-admin-bar">
            <SegmentedGroup className="small" label={t('account.fbFilter')}>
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
              {loading ? t('account.loading') : t('account.fbRefresh')}
            </button>
          </div>

          {error && <p className="error small">{error}</p>}

          {!loading && !error && visible.length === 0 && (
            <p className="muted small feedback-admin-empty">{t('account.fbEmpty')}</p>
          )}

          <ul className="feedback-list">
            {visible.map((item) => (
              <li key={item.id} className="feedback-card">
                <div className="feedback-card-head">
                  <span className={`feedback-badge ${item.category}`}>{FEEDBACK_CATEGORY_LABELS[item.category]}</span>
                  <span className="small muted">{formatTime(item.createdAt)}</span>
                  <span className="feedback-card-actions">
                    <button type="button" className="small" onClick={() => void handleCopy(item)}>
                      {t('account.fbCopy')}
                    </button>
                    <button type="button" className="small danger" onClick={() => void handleDelete(item)}>
                      {t('common.delete')}
                    </button>
                  </span>
                </div>
                <p className="feedback-card-msg">{item.message}</p>
                {item.image && (
                  <button
                    type="button"
                    className="feedback-card-img-btn"
                    onClick={() => setZoomImage(item.image!)}
                    title={t('account.fbZoom')}
                  >
                    <img src={item.image} alt={t('account.fbScreenshot')} />
                  </button>
                )}
                <div className="feedback-card-meta small muted">
                  <span>{item.env}</span>
                  {item.contact && <span>{t('account.fbContact', { contact: item.contact })}</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Modal>

      <Modal open={zoomImage !== null} onClose={() => setZoomImage(null)} title={t('account.fbZoomTitle')}>
        {zoomImage && (
          <div className="feedback-lightbox">
            <img src={zoomImage} alt={t('account.fbScreenshotOriginal')} />
          </div>
        )}
      </Modal>
    </>
  )
}
