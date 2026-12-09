// 화면 글자 번역. 글자는 모두 src/locales/<언어>/ 파일에 두고, 화면 코드는 t('열쇠')로만 부른다.
// 언어를 바꾸면 앱을 새로 고친다(파일이 처음 읽힐 때 만든 이름표까지 한 번에 바뀌게).
import { ko, type MessageKey } from './locales/ko'
import { en } from './locales/en'
import type { Msg, Vars } from './locales/types'
import { readPref, writePref } from './localPrefs'

export type Lang = 'ko' | 'en'
export type { MessageKey }

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'ko', label: '한국어' }, // i18n-ignore: 언어 이름은 늘 그 언어로
  { id: 'en', label: 'English' },
]

export const LANG_KEY = 'lang'

const dicts: Record<Lang, Record<MessageKey, Msg>> = { ko, en }

function isLang(v: unknown): v is Lang {
  return v === 'ko' || v === 'en'
}

/** 언어 고르기 순서: 주소의 ?lang= (고르면 기억) → 저장한 값 → 브라우저 언어(한국어가 아니면 영어) */
export function detectLang(search: string, saved: unknown, browserLangs: readonly string[]): Lang {
  const fromUrl = new URLSearchParams(search).get('lang')
  if (isLang(fromUrl)) return fromUrl
  if (isLang(saved)) return saved
  return browserLangs[0]?.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

let current: Lang | null = null

export function getLang(): Lang {
  if (current) return current
  if (typeof window === 'undefined') return (current = 'ko')
  current = detectLang(location.search, readPref<unknown>(LANG_KEY, null), navigator.languages ?? [navigator.language])
  if (new URLSearchParams(location.search).has('lang')) writePref(LANG_KEY, current)
  return current
}

/** 언어를 바꾸고 앱을 새로 고친다 */
export function setLang(lang: Lang): void {
  writePref(LANG_KEY, lang)
  const url = new URL(location.href)
  url.searchParams.delete('lang')
  location.replace(url.href)
}

/** {이름} 자리를 값으로 바꾼다 */
export function format(msg: Msg, vars?: Vars): string {
  if (typeof msg === 'function') return msg(vars ?? {})
  if (!vars) return msg
  return msg.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all))
}

/** 지금 언어의 글자. 그 언어에 없으면 한국어 */
export function t(key: MessageKey, vars?: Vars): string {
  const msg = dicts[getLang()][key] ?? ko[key]
  return format(msg, vars)
}

/** 날짜·숫자 표시용 지역 이름(toLocaleDateString 등에 넘김) */
export function dateLocale(): string {
  return getLang() === 'ko' ? 'ko-KR' : 'en-US'
}
