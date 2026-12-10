# Klang

**한국어** | [English](README.en.md)

**헤드폰 측정치를 겹쳐 보고, PC와 폰에서 바로 들어봐요**

AutoEQ·squig.link의 공개 측정치 1만 3천여 개를 검색해 그래프로 비교하고, 지금 쓰는 헤드폰·이어폰에 EQ를 걸어 다른 기기 소리를 미리 들어보는 앱입니다.

- **무료 · 광고 없음 · 로그인 없이 바로 사용 · 한국어/영어 화면**(설정 → 언어)
- **Windows PC 앱**: [Releases → pc-latest](https://github.com/jindosz/Klang/releases/tag/pc-latest) ([설치 안내](docs/pc-install.md))
- **안드로이드 앱**: [Releases → android-latest](https://github.com/jindosz/Klang/releases/tag/android-latest) ([설치 안내](docs/android-install.md))
- **웹 (PC · 폰 브라우저)**: **https://jindosz.github.io/Klang/** (홈 화면에 설치 가능)

<p>
  <img src="docs/intro/img/pc-compare.png" alt="비교 그래프 화면" width="720" />
</p>

> 한 장으로 보는 소개 이미지: [docs/intro/klang-intro.webp](docs/intro/klang-intro.webp)

---

## 00 · 먼저 알아 두기

비교·추천·EQ 계산은 PC·폰·웹 어디서나 같고, 다른 앱 소리에 EQ를 직접 거는 건 **Windows PC 앱**과 **안드로이드 앱**에서 할 수 있습니다.

| ✓ 되는 것 | ✕ 안 되는 것 |
|---|---|
| 측정치 검색·비교, 비슷한 기기 찾기 | 아이폰은 다른 앱 소리에 EQ를 걸 수 없음 (iOS 제한) |
| EQ 자동 계산, 그래프에서 점 끌어 미세 조절 | PC 앱 EQ는 무료 가상 장치 **VB-CABLE**이 필요하며 수십 ms 지연이 있음 (청음용) |
| **Windows PC 앱 · 안드로이드 앱: 전체 소리에 EQ 직접 적용** | crinacle 측정치는 제외 (재사용을 원하지 않음) |
| Equalizer APO · Wavelet 파일 내보내기 | |
| PC ↔ 폰 자동 동기화, JSON 백업 | |

---

## 01 · 기기 목록 (`13,000+`)

헤드폰 약 3천 개 · 이어폰 1만 개 이상 ([AutoEQ](https://github.com/jaakkopasanen/AutoEq) + [squig.link](https://squig.link) 리뷰어 120여 곳)

- 검색하고 눌러서 바로 비교 그래프에 추가
- **보유**·**찜**한 기기는 위쪽 구역에 따로 모음
- **필터**: 브랜드·측정자(**검색 지원**) · 유선/무선 · ANC · 오픈/밀폐
- 측정치에서 자동 추출한 **성향 태그** (`저음 강함`, `고음 어두움`, `치찰음 피크` 등)
- PC는 기기 줄 **우클릭**으로 상세 설정 바로 열기, 폰은 목록을 옆으로 밀어 헤드폰 ↔ 이어폰 전환

---

## 02 · 비교 그래프

<p>
  <img src="docs/intro/img/pc-target.png" alt="타깃과 차이 그래프" width="720" />
</p>

- **비교 탭**: 브라우저 탭처럼 여러 비교를 열어 두고, 폰은 옆으로 밀어 전환
- **타깃 곡선**: Harman 등 타깃을 점선으로 깔고, 측정 리그가 다르면 경고 표시
- **차이 그래프**: 기준(타깃 또는 선택한 기기)과의 차이를 아래에 따로 표시
- **측정자별 비교**: 같은 기기도 측정자마다 따로 받아 나란히 비교

---

## 03 · 비슷한 기기 찾기

<p>
  <img src="docs/intro/img/pc-recommend.png" alt="비슷한 기기 찾기" width="720" />
</p>

- 곡선끼리의 거리(dB)로 순위를 매기고, 왜 비슷한지 성향 차이로 설명
- **같은 측정자**의 측정치를 우선 정렬 (측정 환경 차이 최소화)
- **"보유 기기 평균"**을 기준으로 놓고 **저음 · 중고음 · 고음** 슬라이더로 취향 반영

---

## 04 · EQ로 들어보기 & 직접 다듬기

1. **지금 쓰는 기기 & 목표**: 보유 기기와 들어볼 기기(또는 타깃) 선택
2. **자동 계산 · 같은 측정자 맞춤**: 둘의 차이만큼 EQ를 계산하고 dB 일치도 표시 (`HD 600 → HD 800 S: 2.0dB → 0.2dB`)
3. **그래프에서 바로 다듬기**: 밴드 점을 끌어 주파수·게인, 점 위에서 휠로 폭(Q) 조절 · 범례를 눌러 곡선 켜고 끄기
4. **넓은 PC 화면 & 우클릭 메뉴**: 넓은 화면에서는 좌/우 2단 편집 · EQ 목록 우클릭으로 이름 바꾸기·복제·즐겨찾기·삭제

---

## 05 · 기기 전체 EQ (Windows PC & 안드로이드)

스포티파이·유튜브 등 다른 앱 소리에 바로 EQ를 겁니다.

- **Windows PC 앱**
  - **[PC에 적용]** 한 번으로 PC 전체 소리에 EQ (VB-CABLE 연동)
  - Windows 기본 출력 자동 전환 및 종료 시 원래 장치로 자동 복원
  - 키보드 볼륨 키가 실제 출력 장치 볼륨을 따라감
  - 자동 계산 직후엔 **목표 곡선 그대로**(최소 위상 FIR) 적용
- **안드로이드 앱**
  - **[폰에 적용]** 한 번, 127밴드로 **목표 곡선 그대로** 적용
  - 수정 시 0.3초 뒤 끊김 없이 자동 반영
  - 앱을 닫거나 폰을 다시 켜도 유지, 알림에서 바로 끄기
  - **내 귀 균형·보정**까지 함께 적용

> 웹이나 다른 EQ 앱에서는 **Equalizer APO**(Windows) · **Wavelet**(Android)용 파일로 내보낼 수 있습니다.

---

## 06 · 내 귀 맞춤

- **내 귀 균형**: 삐 소리가 머리 가운데서 들리게 맞추면 좌·우 음량 차이를 보정
- **내 귀 보정**: 주파수별 최소 가청 역치를 측정해 덜 들리는 대역을 부드럽게 보정 (어떤 EQ 위에도 함께 적용)
- *의료용 청력 검사가 아닙니다. 차이가 크게 나오면 병원에서 확인해 주세요.*

---

## 07 · 계정 · 백업 · 피드백

- **로그인 없이 다 돼요**: 모든 데이터는 기기 안에 저장되며, 계정은 필요할 때만 사용
- **자동 동기화**: 이메일 로그인 시 보유 기기·EQ·비교 탭을 PC와 폰에서 자동 동기화
- **백업 파일**: JSON 파일 하나로 내보내기·가져오기
- **앱 안 의견·버그 제보**: 설정에서 로그인 없이 글과 스크린샷(`Ctrl+V`)을 바로 전송

---

## 08 · 시작하기

1. **Windows PC 앱**: [pc-latest](https://github.com/jindosz/Klang/releases/tag/pc-latest)에서 `klang-pc-0.1.N-setup.exe` 설치 (+ 무료 VB-CABLE). 이후 자동 업데이트됩니다. ([자세한 안내](docs/pc-install.md))
2. **안드로이드 앱**: [android-latest](https://github.com/jindosz/Klang/releases/tag/android-latest)에서 `audio-gear-0.1.N.apk` 설치("이 출처 허용" 필요). 이후 앱 안에서 자동 업데이트됩니다. ([자세한 안내](docs/android-install.md))
3. **웹**: **https://jindosz.github.io/Klang/** 에 접속해 바로 사용. 홈 화면에 추가하면 앱처럼 열립니다.

---

## 측정치 출처

측정치는 앱에 넣어 배포하지 않습니다. 기기를 고를 때 그 측정치 하나만 원래 공개된 곳에서 받아 내 기기에 저장하고, 출처(`AutoEQ · oratory1990`, `squig.link · 사이트 이름`)를 함께 표시합니다. 측정치의 권리는 각 측정자에게 있습니다. 측정치 재사용을 원하지 않는 곳(crinacle의 graph.hangout.audio)은 쓰지 않습니다.

## 개발

React + TypeScript + Vite, 저장은 IndexedDB(Dexie), 그래프는 Chart.js, 안드로이드 앱은 Capacitor, Windows PC 앱은 Tauri 2.

```bash
npm install
npm run dev            # 개발 서버 http://localhost:5173
npm test               # 단위 테스트 (vitest)
npm run lint           # oxlint
npx tsc -b             # 타입 검사
npm run build          # 웹 빌드 (dist/)
npm run build:android  # 안드로이드용 빌드 + android/ 동기화
npm run build:pc       # Windows PC 앱용 웹 빌드
```

- `main`에 푸시하면 GitHub Actions가 웹(GitHub Pages), 정식 APK(`android-latest`), 정식 Windows 설치 파일(`pc-latest`)을 빌드해 올립니다.
- 설계와 결정 기록: [CLAUDE.md](CLAUDE.md), `docs/superpowers/specs/`
