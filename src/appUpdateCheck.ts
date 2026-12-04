// 앱 업데이트 확인 계산(순수 함수): GitHub Releases 정보에서 새 APK를 찾는다.
// 화면·네트워크·안드로이드 코드는 appUpdate.ts에 있다

/** GitHub API(releases/tags/…)가 돌려주는 것 중 쓰는 부분 */
export interface ReleaseInfo {
  assets: { name: string; browser_download_url: string }[]
  /** 릴리스 설명(CI가 release-notes.md를 <!-- notes --> … <!-- /notes --> 사이에 넣음) */
  body?: string | null
}

export interface UpdateInfo {
  build: number
  url: string
  fileName: string
}

/** APK 파일 이름에서 빌드 번호. "audio-gear-0.1.35.apk" → 35, 형식이 다르면 null */
export function apkBuildNumber(name: string): number | null {
  const match = name.match(/^audio-gear-0\.1\.(\d+)\.apk$/)
  return match ? Number(match[1]) : null
}

/** 릴리스에서 지금 빌드보다 새로운 APK(여럿이면 가장 새것). 없으면 null */
export function findUpdate(release: ReleaseInfo, currentBuild: number): UpdateInfo | null {
  let best: UpdateInfo | null = null
  for (const asset of release.assets) {
    const build = apkBuildNumber(asset.name)
    if (build === null || build <= currentBuild) continue
    if (!best || build > best.build) best = { build, url: asset.browser_download_url, fileName: asset.name }
  }
  return best
}

/** 확인 간격(ms): 앱을 다시 앞으로 가져올 때마다 묻지 않게 */
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

/** 지금 확인할 때인지. force(앱을 새로 열 때·설정의 "업데이트 확인")면 늘 확인 */
export function shouldCheck(lastCheckAt: number | null, now: number, force: boolean): boolean {
  return force || lastCheckAt === null || now - lastCheckAt >= CHECK_INTERVAL_MS
}

/** 업데이트 안내에 보여줄 줄 수(넘치면 "그 밖에 n가지") */
export const MAX_NOTES = 5

/**
 * 새 기능 목록: 글에서 "- "·"* "로 시작하는 줄만 뽑는다(release-notes.md 형식).
 * <!-- notes --> 표시가 있으면 그 안만 본다(릴리스 설명의 나머지 줄은 빼려고). 넘치면 마지막 줄을 "그 밖에 n가지"로
 */
export function releaseNotes(text: string | null | undefined, max = MAX_NOTES): string[] {
  if (!text) return []
  const marked = text.match(/<!--\s*notes\s*-->([\s\S]*?)<!--\s*\/notes\s*-->/)
  const lines = (marked ? marked[1] : text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+\S/.test(l))
    .map((l) => l.replace(/^[-*]\s+/, ''))
  if (lines.length <= max) return lines
  return [...lines.slice(0, max - 1), `그 밖에 ${lines.length - (max - 1)}가지`]
}
