// EQ 화면의 "PC에 적용(시험)" 칸. PC 브라우저(크롬·엣지)에서만 보인다.
// VB-CABLE로 받은 Windows 소리에 이 EQ를 걸어 고른 장치로 내보낸다(실제 일은 pcEq.ts).
// 걸어 둔 EQ를 고치면 바로 반영된다(값만 바꿔서 끊김 없음).
import { useEffect } from 'react'
import type { EqSettings } from '../eqExport'
import { applyPcEq, chooseInput, chooseOutput, pcEqSupported, refreshDevices, stopPcEq, usePcEq } from '../pcEq'
import { openExternal } from '../platform'
import { Help } from './Help'
import { Select } from './Select'
import { ToggleButton } from './ToggleButton'

interface Props {
  presetId: string
  name: string
  eq: EqSettings
}

export function PcEqControl({ presetId, name, eq }: Props) {
  const s = usePcEq()
  const supported = pcEqSupported()

  // 처음 볼 때 장치 목록 읽기(권한이 없으면 이름 없이 나온다 → [장치 찾기] 버튼)
  useEffect(() => {
    if (supported) void refreshDevices()
  }, [supported])

  const on = s.running && s.applied?.id === presetId
  // 걸어 둔 EQ를 고치면 바로 반영(값만 바꿔서 끊김 없음)
  const signature = JSON.stringify([name, eq])
  useEffect(() => {
    if (on) void applyPcEq(presetId, name, eq)
    // eq·name은 signature에 모두 담겨 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, signature, presetId])

  if (!supported) return null

  const named = s.inputs.some((d) => d.label)
  const hasCable = s.inputs.some((d) => /CABLE Output/i.test(d.label))

  return (
    <div className="pc-eq">
      <div className="pc-eq-row">
        <ToggleButton
          on={on}
          onChange={(next) => void (next ? applyPcEq(presetId, name, eq) : stopPcEq())}
          title="VB-CABLE로 받은 PC 소리(스포티파이 등)에 이 EQ를 겁니다"
        >
          {s.starting ? '켜는 중…' : on ? 'PC에 적용 중' : 'PC에 적용'}
        </ToggleButton>
        <span className="small muted">시험</span>
        {on && s.latencyMs !== null && <span className="small muted">· 지연 약 {s.latencyMs}ms+</span>}
        {s.running && !on && s.applied && (
          <span className="small">
            지금 PC에 <strong>{s.applied.name}</strong> 적용 중{' '}
            <button type="button" className="small" onClick={() => void applyPcEq(presetId, name, eq)}>
              이 EQ로 바꾸기
            </button>
          </span>
        )}
      </div>

      {!named ? (
        <button type="button" className="small" onClick={() => void refreshDevices(true)}>
          장치 찾기(마이크 권한 허용)
        </button>
      ) : (
        <div className="pc-eq-devices">
          <label>
            <span className="small muted">받기</span>
            <Select value={s.inputId} onChange={(e) => chooseInput(e.target.value)}>
              {!s.inputId && <option value="">고르세요</option>}
              {s.inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || '이름 없는 장치'}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="small muted">내보내기</span>
            <Select value={s.outputId} onChange={(e) => chooseOutput(e.target.value)}>
              {s.outputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || '이름 없는 장치'}
                </option>
              ))}
            </Select>
          </label>
          <button type="button" className="small" onClick={() => void refreshDevices(true)}>
            장치 새로 찾기
          </button>
        </div>
      )}

      {named && !hasCable && <CableGuide />}
      {s.error && <p className="error small">{s.error}</p>}
      {s.running && (
        <p className="small muted">
          끝나면 Windows 소리 출력을 원래 장치로 되돌려 주세요. CABLE Input인 채로 두면 이 탭을 닫았을 때 소리가 안 나요
        </p>
      )}

      <Help label="PC에 적용하는 법">
        <ol>
          <li>
            무료 가상 장치 <b>VB-CABLE</b>(vb-audio.com)을 설치하고 PC를 다시 켜요
          </li>
          <li>
            Windows 설정 → 소리 → 출력을 <b>CABLE Input</b>으로 바꿔요(이제 다른 앱 소리가 Klang으로 와요)
          </li>
          <li>
            여기서 받기 = <b>CABLE Output</b>, 내보내기 = 실제로 듣는 헤드폰·DAC를 고르고 [PC에 적용]
          </li>
          <li>이 탭(또는 설치한 Klang 창)을 열어 둔 동안만 소리가 나요. 끝나면 출력을 원래 장치로 되돌려요</li>
        </ol>
        <p>소리가 한 번 돌아가서 수십 ms 늦어요. 음악 청음에는 괜찮고, 게임·영상은 살짝 어긋날 수 있어요. 크롬·엣지에서 돼요.</p>
      </Help>
    </div>
  )
}

/** VB-CABLE 공식 받는 곳 */
const VB_CABLE_URL = 'https://vb-audio.com/Cable/'

/** VB-CABLE이 없을 때: 받는 곳 열기 + 설치 3단계 + 다시 찾기 */
function CableGuide() {
  return (
    <div className="cable-guide">
      <strong>VB-CABLE이 필요해요</strong>
      <p className="small muted">PC 소리를 Klang으로 보내는 무료 가상 오디오 장치예요. 처음 한 번만 설치하면 돼요.</p>
      <ol className="small">
        <li>
          아래 버튼으로 공식 사이트를 열고 <b>VBCABLE_Driver_Pack</b>을 받아 압축을 풀어요
        </li>
        <li>
          <b>VBCABLE_Setup_x64.exe</b>를 마우스 오른쪽 → <b>관리자 권한으로 실행</b> → <b>Install Driver</b>
        </li>
        <li>PC를 다시 켠 뒤 [다시 찾기]를 눌러요</li>
      </ol>
      <div className="cable-guide-actions">
        <button type="button" className="primary small" onClick={() => void openExternal(VB_CABLE_URL)}>
          VB-CABLE 받기
        </button>
        <button type="button" className="small" onClick={() => void refreshDevices(true)}>
          다시 찾기
        </button>
      </div>
    </div>
  )
}
