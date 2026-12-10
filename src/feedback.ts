// 앱 안 의견·버그 제보(피드백): 글 + 압축한 스크린샷을 로그인 없이 Firestore feedback 컬렉션에 보낸다.
// Firebase SDK는 실제로 [보내기]를 누를 때만 import()로 불러와 첫 화면 크기를 늘리지 않는다.
import { buildLabel } from './buildInfo'
import { readPref, writePref } from './localPrefs'
import { t } from './i18n'

export type FeedbackCategory = 'bug' | 'idea' | 'other'

export interface FeedbackInput {
  category: FeedbackCategory
  message: string
  contact?: string
  image?: string
}

export interface FeedbackRecord extends FeedbackInput {
  id: string
  env: string
  createdAt: number
}

/** 관리자 보기 노출용 UID(실제 접근 차단은 firestore.rules가 서버에서 수행) */
export const ADMIN_UID = '9TxQDYGhYchJaLvJn5E16b4N5EH2'
export const isAdminUser = (uid: string | undefined | null): boolean => uid === ADMIN_UID

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: t('account.fbBug'),
  idea: t('account.fbIdea'),
  other: t('account.fbOther'),
}

/** AI에게 바로 붙여넣기 좋게 피드백 한 건을 짧은 텍스트로 정리한다 */
export function formatFeedbackForAi(item: FeedbackRecord): string {
  const lines = [
    `[${FEEDBACK_CATEGORY_LABELS[item.category]}] ${item.env}`,
    item.message,
  ]
  if (item.contact) lines.push(t('account.fbContact', { contact: item.contact }))
  if (item.image) lines.push(t('account.fbHasImage'))
  return lines.join('\n')
}

/** 서버 규칙(firestore.rules)과 맞춘 길이·크기·연타 제한 */
export const FEEDBACK_LIMITS = {
  messageMax: 3000,
  contactMax: 200,
  envMax: 400,
  /** base64 data URL 글자 수 한도(약 285KB 바이너리, 규칙 한도 400,000자보다 여유 있게) */
  imageMaxChars: 380_000,
  /** 실수 연타 방지 쿨타임(ms) */
  cooldownMs: 30_000,
} as const

const LAST_SENT_KEY = 'feedback.lastSentAt'

/** 입력값 검사. 문제가 있으면 화면에 보여줄 문구를, 괜찮으면 null을 돌려준다 */
export function validateFeedback(input: FeedbackInput): string | null {
  const msg = input.message.trim()
  if (!msg) return t('account.vMessageEmpty')
  if (msg.length > FEEDBACK_LIMITS.messageMax) {
    return t('account.vMessageMax', { max: FEEDBACK_LIMITS.messageMax })
  }
  const contact = input.contact?.trim() ?? ''
  if (contact.length > FEEDBACK_LIMITS.contactMax) {
    return t('account.vContactMax', { max: FEEDBACK_LIMITS.contactMax })
  }
  if (input.image) {
    if (!input.image.startsWith('data:image/')) return t('account.vImageFormat')
    if (input.image.length > FEEDBACK_LIMITS.imageMaxChars) {
      return t('account.vImageBig')
    }
  }
  return null
}

/** 마지막 전송 시각 기준 남은 쿨타임(초). 바로 보낼 수 있으면 0 */
export function cooldownRemainingSec(lastSentAt: number, now = Date.now()): number {
  if (!lastSentAt || lastSentAt > now) return 0
  const left = FEEDBACK_LIMITS.cooldownMs - (now - lastSentAt)
  return left > 0 ? Math.ceil(left / 1000) : 0
}

/** 함께 보내는 앱·화면 환경 한 줄 요약(버그 원인 파악용) */
export function collectEnvSummary(): string {
  const parts = [buildLabel()]
  if (typeof window !== 'undefined') {
    parts.push(`${window.innerWidth}x${window.innerHeight}`)
  }
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent
    const os = /Android/i.test(ua)
      ? 'Android'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS|Macintosh/i.test(ua)
          ? 'macOS'
          : /iPhone|iPad/i.test(ua)
            ? 'iOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Other'
    parts.push(os)
  }
  return parts.join(' | ').slice(0, FEEDBACK_LIMITS.envMax)
}

/**
 * 스크린샷 파일을 Firestore 문서 안에 들어갈 크기(최대 380,000자)로 줄이고 압축한다.
 * 가로·세로 최대 1280px로 맞추고, WebP(안 되면 JPEG)로 품질을 낮춰가며 맞춘다.
 */
export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(t('account.imgOnly'))
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const maxDims = [1280, 960, 720]
    const qualities = [0.8, 0.65, 0.5, 0.35]
    for (const maxDim of maxDims) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
      const w = Math.max(1, Math.round(img.naturalWidth * scale))
      const h = Math.max(1, Math.round(img.naturalHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error(t('account.imgProcess'))
      ctx.drawImage(img, 0, 0, w, h)
      for (const mime of ['image/webp', 'image/jpeg'] as const) {
        for (const q of qualities) {
          const dataUrl = canvas.toDataURL(mime, q)
          // 브라우저가 webp를 지원하지 않으면 png로 떨어지므로 mime 일치 여부를 확인한다
          if (!dataUrl.startsWith(`data:${mime};base64,`)) break
          if (dataUrl.length <= FEEDBACK_LIMITS.imageMaxChars) return dataUrl
        }
      }
    }
    throw new Error(t('account.imgTooBig'))
  } finally {
    URL.revokeObjectURL(url)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(t('account.imgRead')))
    img.src = src
  })
}

/** data URL의 대략적인 바이트 크기(화면 표시용) */
export function approxDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const base64Len = comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length
  return Math.round((base64Len * 3) / 4)
}

/** 피드백 전송. 성공하면 쿨타임 시각을 기록한다 */
export async function sendFeedback(input: FeedbackInput): Promise<void> {
  const err = validateFeedback(input)
  if (err) throw new Error(err)

  const last = readPref<number>(LAST_SENT_KEY, 0)
  const wait = cooldownRemainingSec(last)
  if (wait > 0) throw new Error(t('account.cooldown', { wait }))

  const { firebaseConfig } = await import('./firebaseConfig')
  if (!firebaseConfig) throw new Error(t('account.notConfigured'))
  const { submitFeedbackToFirebase } = await import('./firebaseBackend')

  await submitFeedbackToFirebase(firebaseConfig, {
    category: input.category,
    message: input.message.trim(),
    env: collectEnvSummary(),
    contact: input.contact?.trim() || undefined,
    image: input.image || undefined,
  })
  writePref(LAST_SENT_KEY, Date.now())
}

/** 관리자 전용: 받은 피드백 목록 불러오기 */
export async function listFeedback(): Promise<FeedbackRecord[]> {
  const { firebaseConfig } = await import('./firebaseConfig')
  if (!firebaseConfig) throw new Error(t('account.notConfigured'))
  const { listFeedbackFromFirebase } = await import('./firebaseBackend')
  return listFeedbackFromFirebase(firebaseConfig)
}

/** 관리자 전용: 피드백 한 건 삭제 */
export async function deleteFeedback(id: string): Promise<void> {
  const { firebaseConfig } = await import('./firebaseConfig')
  if (!firebaseConfig) throw new Error(t('account.notConfigured'))
  const { deleteFeedbackFromFirebase } = await import('./firebaseBackend')
  await deleteFeedbackFromFirebase(firebaseConfig, id)
}
