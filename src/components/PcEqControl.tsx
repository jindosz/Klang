// EQ 화면의 "PC에 적용(시험)" 칸. PC 브라우저(크롬·엣지)에서만 보인다.
// VB-CABLE로 받은 Windows 소리에 이 EQ를 걸어 고른 장치로 내보낸다(실제 일은 pcEq.ts).
// 걸어 둔 EQ를 고치면 바로 반영된다(값만 바꿔서 끊김 없음).
import { useEffect } from 'react'
import type { PhoneEqSettings } from '../eqDevice'
import { applyPcEq, chooseInput, chooseOutput, pcEqSupported, refreshDevices, stopPcEq, testPcEq, usePcEq, usePcEqLevel } from '../pcEq'
import { openExternal } from '../platform'
import { Help } from './Help'
import { Select } from './Select'
import { ToggleButton } from './ToggleButton'

interface Props {
  presetId: string
  name: string
  /** 밴드, 또는 자동 계산 직후면 곡선(curve)도: 곡선이 있으면 곡선 그대로 건다(폰과 같은 규칙) */
  eq: PhoneEqSettings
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
        {s.running && (
          <button type="button" className="small" onClick={testPcEq} disabled={s.testing}>
            소리 확인
          </button>
        )}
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
              <option value="">자동(켜기 전에 듣던 장치)</option>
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
      {s.running && s.sinkName && <p className="small muted">→ {s.sinkName}(으)로 내보내는 중</p>}
      {s.testing && <LevelMeter />}

      <Help label="PC에 적용하는 법">
        <ol>
          <li>
            무료 가상 장치 <b>VB-CABLE</b>(vb-audio.com)을 설치하고 PC를 다시 켜요
          </li>
          <li>
            받기 = <b>CABLE Output</b>, 내보내기 = 자동(켜기 전에 듣던 장치) 또는 실제 헤드폰·DAC를 고르고 [PC에 적용]
          </li>
          <li>
            켜면 Windows 소리 출력이 <b>CABLE Input</b>으로 바뀌어 다른 앱 소리가 Klang을 거쳐요. 끄거나 Klang을 닫으면 원래
            장치로 돌아가요
          </li>
          <li>켜져 있는 동안 키보드 볼륨 키는 실제 장치 볼륨을 바꿔요</li>
        </ol>
        <p>소리가 한 번 돌아가서 수십 ms 늦어요. 음악 청음에는 괜찮고, 게임·영상은 살짝 어긋날 수 있어요.</p>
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

/** 들어오는 소리 막대(-60dB ~ 0dB). 3초 넘게 조용하면 원인 안내 */
function LevelMeter() {
  const { db, quiet } = usePcEqLevel()
  const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
  return (
    <div className="pc-eq-level">
      <span className="small muted">들어오는 소리</span>
      <div className="pc-eq-level-bar" role="meter" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted">
        삐 소리가 두 번 들리면 내보내기는 정상이에요. 음악을 틀었을 때 막대가 움직이면 받기도 정상이에요.
      </p>
      {quiet && (
        <p className="small warn-text">
          소리가 안 들어와요. 음악을 틀어 보세요. 그래도 막대가 안 움직이면 Windows 소리 출력이 CABLE Input인지, 받기가
          CABLE Output인지 확인해 주세요
        </p>
      )}
    </div>
  )
}
