# Klang PC 앱(Windows) 설치

웹과 같은 화면에, PC 소리(스포티파이 등)에 EQ를 거는 기능이 더해진 Windows 앱이에요.
(지금: 화면, "PC에 적용(시험)" + 출력 자동 전환·볼륨 따라가기·들어오는 소리 막대, 자동 업데이트. 트레이·즉시 복원 지킴이·원음 비교는 다음 단계)

## 1. 받기

- 정식: GitHub `jindosz/Klang` → **Releases** → **pc-latest** → `klang-pc-0.1.<빌드 번호>-setup.exe`
- 미리 보기(작업 중인 판): **Releases** → **pc-preview**

## 2. 설치

1. 받은 `klang-pc-…-setup.exe`를 실행해요.
2. **"Windows의 PC 보호"** 창이 뜨면 **[추가 정보]** → **[실행]**을 눌러요.
   코드 서명(1년에 수십만 원)을 하지 않아서 뜨는 경고예요.
3. 설치는 관리자 권한 없이 사용자 폴더에 돼요. 시작 메뉴에 **Klang**이 생겨요.

## 3. 데이터 옮기기

PC 앱의 데이터는 웹 사이트·안드로이드 앱과 따로 저장돼요. 둘 중 하나로 옮겨요.

- **계정**: 설정 → 계정에서 로그인하면 자동으로 맞춰져요.
  처음 한 번, Firebase 콘솔 → **Authentication** → **설정** → **승인된 도메인**에 **`tauri.localhost`**를 추가해야 PC 앱에서 로그인이 돼요.
- **백업 파일**: 다른 곳에서 설정 → 백업 내보내기 → PC 앱에서 백업 가져오기

## 4. PC 소리에 EQ 걸기(시험)

무료 가상 오디오 장치 **VB-CABLE**이 필요해요(처음 한 번만).

1. https://vb-audio.com/Cable/ 에서 **VBCABLE_Driver_Pack**을 받아 압축을 풀어요.
2. **VBCABLE_Setup_x64.exe**를 마우스 오른쪽 → **관리자 권한으로 실행** → **Install Driver**.
3. PC를 다시 켜요. 소리 출력 목록에 **CABLE Input**이 보이면 성공이에요.

그다음:

1. Klang → EQ 화면 → **PC에 적용** 칸에서 받기 = **CABLE Output**, 내보내기 = **자동**(켜기 전에 듣던 장치) 또는 실제 헤드폰·DAC → **[PC에 적용]**.
2. 켜면 Windows 소리 출력이 자동으로 **CABLE Input**으로 바뀌고, 끄거나 Klang을 닫으면 원래 장치로 돌아가요. Klang이 갑자기 꺼졌다면 다음에 켤 때 되돌려요.
3. 켜져 있는 동안 키보드 볼륨 키는 실제 장치 볼륨을 바꿔요.
4. **들어오는 소리** 막대가 음악에 맞춰 움직이면 정상이에요. 3초 넘게 안 움직이면 "소리가 안 들어와요" 안내가 떠요.

VB-CABLE은 VB-Audio의 후원 방식 무료 프로그램이에요. Klang 설치 파일에는 넣을 수 없어서 따로 받아요.

## 업데이트

- 앱을 열 때(그리고 6시간마다) 새 버전이 있으면 "새 버전 0.1.N이 나왔어요… 업데이트할까요?"를 물어요. [업데이트]를 누르면 앱 안에서 받아 설치하고 다시 켜져요. 설정 → **업데이트 확인**으로 바로 확인할 수도 있어요.
- 정식 판은 `pc-latest`, 미리 보기 판(작업 브랜치)은 `pc-preview`의 새 버전을 확인해요.
- 업데이트 파일은 서명으로 확인해서, 다른 사람이 만든 파일은 설치되지 않아요.
- 새 설치 파일을 직접 받아 실행해도 덮어써져요(데이터는 그대로).

### (처음 한 번) 업데이트 서명 키 넣기 — 저장소 주인만

자동 업데이트 파일(`latest.json`)을 만들려면 GitHub에 서명 키가 있어야 해요. 없으면 설치 파일만 올라가고 자동 업데이트는 안 돼요.

1. Claude가 준 `klang-pc-updater.key`(비밀 키)와 `github-secrets-pc.txt`를 PC의 안전한 곳에 보관해요. **잃어버리면 이미 설치한 앱이 다음 업데이트를 받지 못해요**(새 키로 바꾸면 설치 파일을 한 번 직접 받아야 함).
2. 브라우저에서 https://github.com/jindosz/Klang → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**을 두 번:
   - 이름 `TAURI_SIGNING_PRIVATE_KEY`, 값 = `github-secrets-pc.txt`의 첫 번째 값(비밀 키 파일 내용 전체)
   - 이름 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, 값 = 두 번째 값(비밀번호)
3. 다음 빌드부터 Releases에 `latest.json`이 같이 올라가요. 공개 키는 `src-tauri/tauri.conf.json`에 들어 있어요(공개돼도 괜찮은 값).
