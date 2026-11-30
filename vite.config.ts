import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// 모드
// - 기본: 배포 사이트(GitHub Pages)용
// - capacitor: 안드로이드 앱용(`vite build --mode capacitor`). 앱 안에서는 파일을 상대 경로로 읽고,
//   앱 자체가 파일을 들고 있어서 서비스 워커(오프라인 캐시)가 필요 없다
// - tauri: Windows PC 앱용(`npm run build:pc`). 안드로이드와 같은 이유로 상대 경로·서비스 워커 없음,
//   `.env.tauri`가 VITE_DIST=pc를 넣어 PC 앱 기능(isPcApp)을 켠다
export default defineConfig(({ command, isPreview, mode }) => ({
  // GitHub Pages는 https://jindosz.github.io/Klang/ 처럼 저장소 이름 폴더 아래에서 열린다(대소문자까지 같아야 함, 2026-11-30 저장소 이름 audio-gear → Klang).
  // 빌드와 빌드 결과 미리보기(npm run preview)는 그 폴더 기준으로, 개발 서버는 그대로 / 에서 연다
  base: mode === 'capacitor' || mode === 'tauri' ? './' : command === 'build' || isPreview ? '/Klang/' : '/',
  plugins: [
    react(),
    // PWA: 폰·PC에 앱처럼 설치하고, 한 번 연 뒤에는 인터넷 없이도 열리게 한다.
    // 빌드할 때 manifest(앱 이름·아이콘 정보)와 서비스 워커(파일을 미리 저장해 두는 백그라운드 스크립트)를 만든다.
    mode !== 'capacitor' &&
      mode !== 'tauri' &&
      VitePWA({
        // 새 버전을 배포하면 다음에 앱을 열 때 자동으로 새 파일로 바뀐다
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
        manifest: {
          name: 'Klang',
          short_name: 'Klang',
          description: '헤드폰·이어폰 주파수 응답(FR) 비교',
          lang: 'ko',
          theme_color: '#2a78d6',
          background_color: '#1b1b1d',
          display: 'standalone', // 주소창 없이 앱처럼 열린다
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // 앱을 이루는 파일을 모두 미리 저장해 둔다(오프라인 실행용).
          // AutoEQ 목록·측정치는 앱이 IndexedDB에 따로 저장하므로 여기서 다루지 않는다
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        },
      }),
  ],
}))
