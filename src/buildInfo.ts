// 빌드 정보: GitHub Actions가 빌드할 때 넣어 주는 번호와 커밋(VITE_ 로 시작하는 환경 변수는 Vite가 코드에 심어 준다).
// 내 PC의 개발 서버에서는 값이 없다
import { t } from './i18n'
import { isAndroidApp, isPcApp } from './platform'

const buildNumber: string | undefined = import.meta.env.VITE_BUILD_NUMBER
const commit: string | undefined = import.meta.env.VITE_COMMIT

/**
 * 구글 플레이 스토어 판인지(CI가 스토어용 AAB를 만들 때 VITE_DIST=play로 웹을 다시 빌드한다).
 * 스토어 판은 업데이트를 스토어가 하므로 GitHub 자체 업데이트(appUpdate.ts)와 그 설정 줄을 끈다
 */
export const STORE_BUILD: boolean = import.meta.env.VITE_DIST === 'play'

/** 설정 화면에 보여줄 버전 문구. 예: "안드로이드 앱 0.1.5 (빌드 5) · 커밋 2e6e48c" */
export function buildLabel(): string {
  if (!buildNumber) return t('pc.build.dev')
  const kind = isPcApp()
    ? t('pc.build.pc', { n: buildNumber })
    : isAndroidApp()
      ? t('pc.build.android', { store: STORE_BUILD ? t('pc.build.store') : '', n: buildNumber })
      : t('pc.build.web', { n: buildNumber })
  return commit ? t('pc.build.commit', { kind, commit: commit.slice(0, 7) }) : kind
}

/** 지금 앱의 빌드 번호(숫자). 개발 서버처럼 번호가 없으면 null */
export function currentBuildNumber(): number | null {
  const n = Number(buildNumber)
  return buildNumber && Number.isFinite(n) ? n : null
}
