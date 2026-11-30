# Klang PC 앱(Windows, Tauri) 설계

2026-11-30 · 상태: 사용자 검토 전

## 왜 만드나

- 사용자는 PC에서 스트리밍(스포티파이 등) 소리에 Klang EQ를 걸어 **청음**하고 싶다. 지연 수십 ms는 괜찮다.
- 웹(브라우저)은 다른 앱 소리를 직접 못 바꾼다. 웹 시험판("PC에 적용", `src/pcEq.ts`)은 VB-CABLE로 돌려받아 되긴 하지만, 편하게 쓰려면 결국 뭔가를 더 설치·실행해야 한다. **어차피 VB-CABLE을 설치할 거라면 앱 하나를 받는 게 낫다**(사용자).
- 성공: PC에서 앱 하나 설치(+ VB-CABLE) → EQ 화면에서 버튼 하나로 PC 소리에 EQ, 끄면 원래대로. Windows 소리 설정을 손으로 만질 필요가 없다.

## 역할 나누기

- **웹 사이트**: 측정치 보기·비교·추천·EQ 만들기, EQ 파일 내보내기(APO·Wavelet). 다른 앱 소리에 직접 걸기는 하지 않는다 → 웹 시험판 "PC에 적용"은 웹에서 뺀다.
- **PC 앱**: Klang 전체(웹과 같은 화면) + PC 소리에 EQ 걸기(사용자 선택 A: 작은 EQ 전용 앱이 아니라 전체 앱).
- **안드로이드 앱**: 그대로.

## 목표 / 하지 않을 것 / 실패로 볼 것

- 목표: 같은 웹 코드로 Windows 앱, PC 소리 EQ(밴드 → 나중에 곡선 그대로), 출력 장치 자동 전환·복원, 트레이 상주, GitHub Releases 자동 업데이트.
- 하지 않음: 맥·리눅스 앱, 오디오 드라이버 직접 만들기, VB-CABLE 같이 배포(VB-Audio 허락 필요), 마이크로소프트 코드 서명(비용), 플레이 스토어 같은 스토어 배포.
- 실패로 볼 것: 앱을 끄거나 죽은 뒤 **PC 소리가 안 나는 상태로 남는 것**(Windows 출력이 CABLE로 남음). EQ가 걸렸는지 헷갈리는 것.

## 방법(고른 것과 이유)

| 방법 | 장점 | 단점 |
|---|---|---|
| **Tauri 2 (고름)** | 설치 파일 10MB 안팎, Windows에 있는 WebView2(엣지 엔진)로 웹 화면을 그대로, Rust로 Windows 기능, 자체 업데이트 플러그인 | Rust 코드가 조금 생김 |
| Electron | 전부 자바스크립트 | 80~100MB, Windows 기능은 결국 네이티브 모듈·외부 도구 |
| 웹 + 작은 도우미 프로그램 | 앱 설치 없음 | 사용자가 원치 않음(어차피 뭔가 설치) |

소리를 가로채는 방법은 PC 앱이어도 같다: Windows 출력 → **VB-CABLE**(CABLE Input) → 앱이 CABLE Output을 받아 EQ → 실제 장치. APO는 사용자 PC에서 동작하지 않았고, 드라이버를 직접 만드는 건 서명 문제로 현실적이지 않다.

## 구조

- `src-tauri/`(새로): Tauri 2 Rust 프로젝트. 웹은 `npm run build:pc` = `vite build --mode tauri`(base `./`, PWA 끔, `VITE_DIST=pc`).
- 소리 처리 1단계: **웹 쪽 그대로**(`src/pcEq.ts`의 Web Audio: getUserMedia로 CABLE Output → 프리앰프 + 피크 필터 → `AudioContext.setSinkId`로 실제 장치). WebView2(크로미움)가 둘 다 지원. 웹에서는 `pcEqSupported()`가 PC 앱에서만 참이 되게 바꾼다(`src/platform.ts`에 `isPcApp()`).
- Rust 쪽 명령(웹에서 `invoke`로 부름):
  - `audio_devices()`: Windows 출력 장치 목록·지금 기본 장치
  - `set_default_output(id)`: Windows 기본 출력 바꾸기(Core Audio의 IPolicyConfig, SoundSwitch·EarTrumpet 등이 쓰는 방법)
  - 앱 설정 파일에 "켤 때 원래 장치" 저장 → 끌 때·다음 실행 때 복원
- 트레이: 아이콘 메뉴 [열기] [EQ 끄기] [끝내기]. 창 닫기(X) = 트레이로 숨김(EQ 유지), [끝내기] = EQ 끄고 출력 복원 후 종료.

## 켜고 끄는 흐름

1. [PC에 적용] → VB-CABLE이 없으면 안내 + [받으러 가기](vb-audio.com). 있으면:
2. 지금 Windows 기본 출력(예: ZH3)을 "원래 장치"로 저장 → 기본 출력을 CABLE Input으로 → CABLE Output을 받아 EQ → 원래 장치로 내보냄(사용자가 다른 장치를 고를 수도 있음).
3. 끄기·[끝내기]: EQ 멈춤 → 기본 출력을 원래 장치로.
4. 앱이 죽었거나 PC가 꺼졌다가 켜진 뒤: 다음 실행 때 저장된 "원래 장치"가 있고 EQ가 꺼진 상태면 기본 출력을 되돌린다. (자동 시작을 켜 두면 PC를 켤 때 바로 복원 또는 EQ 다시 켜기 — 아래 "남은 것")
5. 켜져 있는 동안 화면 어디서나 상태 표시(EQ 화면 밖에서도): 위쪽 작은 줄 "PC에 적용 중: 이름 [끄기]".

## 데이터

- 앱 안 웹 주소는 Tauri 기본(`http://tauri.localhost`)으로 **고정**하고 바꾸지 않는다(안드로이드의 `https://localhost`처럼 IndexedDB가 묶임).
- 앱 데이터는 웹 사이트·안드로이드와 따로. 계정 동기화로 맞춘다(Firebase 승인 도메인에 `tauri.localhost` 추가 필요할 수 있음 → 확인).
- 받기·내보내기 장치 고른 값은 localStorage(`pcEq.input`/`pcEq.output`, 지금과 같음).

## 빌드·배포

- `.github/workflows/windows.yml`(새로): `windows-latest`에서 Rust + Node → `tauri build`(NSIS 설치 파일) → Releases `pc-latest`(main) / `pc-preview`(작업 브랜치)에 `klang-pc-0.1.<실행 번호>-setup.exe`.
- 자동 업데이트: Tauri updater 플러그인 + `latest.json`, 업데이트 서명 키는 저장소 Secrets(`TAURI_SIGNING_PRIVATE_KEY`·비밀번호). 키는 사용자 PC에 보관(안드로이드 키와 같은 방식).
- 코드 서명 없음 → 첫 설치 때 SmartScreen "Windows의 PC 보호" → [추가 정보 → 실행] 안내(`docs/pc-install.md`).
- 이 작업 환경은 리눅스라 Windows 실행 확인은 사용자 PC에서. Rust 코드 컴파일은 CI에서 확인.

## 단계(작은 단위)

1. **껍데기**: Tauri 프로젝트, 같은 화면이 뜨는 설치 파일, CI 빌드. 웹에서 "PC에 적용" 숨기고 앱에서만 보이기. (확인: 설치·실행·목록 받기)
2. **EQ 켜기**: 지금 `pcEq.ts`로 VB-CABLE 소리에 EQ(장치는 손으로 고름). (확인: 스포티파이에 EQ, 지연 체감)
3. **출력 자동 전환·복원** + 어디서나 상태 줄 + 트레이(닫아도 유지, 끝내기 = 복원).
4. **자동 업데이트**, 설치 안내 문서.
5. (다음) 곡선 그대로 걸기, 내 귀 균형·보정 얹기, PC 켤 때 자동 시작.

## 제가 정한 것(바꿀 수 있음)

- 웹 사이트의 "PC에 적용(시험)"은 뺌.
- 창 닫기 = 트레이로(EQ 유지), 트레이 [끝내기] = 끄고 복원.
- 켜면 Windows 기본 출력을 CABLE로 자동 전환, 끄면 원래 장치로.
- 설치 파일 이름 `klang-pc-0.1.N-setup.exe`, 버전 번호는 안드로이드처럼 Actions 실행 번호.
- 앱 안 주소 `http://tauri.localhost` 고정.
- 켤 때 지금 기본 출력이 이미 CABLE Input이면 그걸 "원래 장치"로 저장하지 않는다(이전에 저장된 값 또는 CABLE이 아닌 첫 장치).
- 앱은 하나만 실행(두 번째로 켜면 있던 창을 앞으로).
- 설정 맨 아래 버전 줄은 "PC 앱 0.1.N (빌드 N)", 업데이트 확인은 안드로이드와 따로(Tauri updater).

## 남은 것(만들면서 정함)

- PC 켤 때 자동 시작을 기본으로 켤지(켜면 이전 EQ 다시 켜기 vs 복원만).
- WebView2가 창을 숨겼을 때도 Web Audio를 끊지 않는지 실제 확인. 끊기면 소리 처리를 Rust(WASAPI)로 옮기는 걸 검토.
- 마이크 권한 창: WebView2는 처음에 권한을 묻는다 → Tauri 쪽에서 자동 허용할지.
