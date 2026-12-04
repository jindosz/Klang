// 설정의 "측정자" 줄과 그 화면: 그래프에 맞추기 켜고 끄기, 선호 측정자 추가·순서 바꾸기·빼기.
// 기기를 그래프에 넣을 때 이 순서로 측정자를 고른다(measurerOrder.ts). 측정자마다 리그·보정이 달라 같은 측정자끼리 비교해야 정확하다
import { useMemo, useState } from 'react'
import { measurerOptions } from '../listFilter'
import { setMeasurerPrefs, useMeasurerPrefs } from '../measurerPrefs'
import { useCatalogDevices } from '../useCatalogDevices'
import { ArrowUpIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon } from './Icons'
import { Help } from './Help'
import { Modal } from './Modal'
import { Select } from './Select'
import { ToggleButton } from './ToggleButton'

/** 설정 한 줄: "측정자 · 선호 측정자 이름" › */
export function MeasurerRow() {
  const prefs = useMeasurerPrefs()
  const [open, setOpen] = useState(false)
  const first = prefs.preferred[0]
  const right = first
    ? `${first}${prefs.preferred.length > 1 ? ` 외 ${prefs.preferred.length - 1}` : ''}`
    : prefs.autoMatch
      ? '그래프에 맞추기'
      : '기본'
  return (
    <>
      <button type="button" className="settings-row settings-link account-entry" onClick={() => setOpen(true)}>
        <span>측정자</span>
        <span className="account-entry-value muted small">{right}</span>
        <ChevronRightIcon />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="측정자">
        <MeasurerBody />
      </Modal>
    </>
  )
}

function MeasurerBody() {
  const prefs = useMeasurerPrefs()
  const { catalogDevices } = useCatalogDevices()
  // 고를 수 있는 측정자: 목록 전체(헤드폰·이어폰)에서 잰 기기가 많은 순
  const options = useMemo(
    () => measurerOptions((catalogDevices ?? []).filter((d) => d.primary).map((d) => d.measurers)),
    [catalogDevices],
  )
  const chosen = new Set(prefs.preferred)

  function move(i: number, delta: number) {
    const list = [...prefs.preferred]
    const j = i + delta
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setMeasurerPrefs({ ...prefs, preferred: list })
  }

  return (
    <div className="settings measurer-settings">
      <div className="settings-row">
        <span>그래프에 있는 측정자 먼저</span>
        <ToggleButton small on={prefs.autoMatch} onChange={(on) => setMeasurerPrefs({ ...prefs, autoMatch: on })}>
          {prefs.autoMatch ? '켜짐' : '꺼짐'}
        </ToggleButton>
      </div>
      <p className="settings-group-title">선호 측정자</p>
      {prefs.preferred.length === 0 && <p className="muted small">아직 없어요. 아래에서 추가해요.</p>}
      <ol className="measurer-list">
        {prefs.preferred.map((m, i) => (
          <li key={m} className="settings-row">
            <span className="measurer-name">
              <span className="muted">{i + 1}</span> {m}
            </span>
            <span className="settings-row-actions">
              <button type="button" className="icon-btn small" title="위로" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUpIcon size={16} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="아래로"
                disabled={i === prefs.preferred.length - 1}
                onClick={() => move(i, 1)}
              >
                <ChevronDownIcon size={16} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="빼기"
                onClick={() => setMeasurerPrefs({ ...prefs, preferred: prefs.preferred.filter((x) => x !== m) })}
              >
                <CloseIcon size={16} />
              </button>
            </span>
          </li>
        ))}
      </ol>
      <Select
        className="measurer-add"
        value=""
        disabled={!catalogDevices}
        onChange={(e) => {
          if (e.target.value) setMeasurerPrefs({ ...prefs, preferred: [...prefs.preferred, e.target.value] })
        }}
      >
        <option value="">{catalogDevices ? '측정자 추가…' : '목록을 불러오는 중…'}</option>
        {options
          .filter((o) => !chosen.has(o.key))
          .map((o) => (
            <option key={o.key} value={o.key}>
              {`${o.label} (${o.count.toLocaleString()})`}
            </option>
          ))}
      </Select>
      <Help>
        기기를 그래프에 넣을 때 어느 측정자의 측정치를 쓸지 정해요. 측정자마다 측정 장비·보정이 달라서 같은 측정자끼리 비교해야
        정확해요. 순서: 기기 목록의 측정자 필터 → 그래프에 이미 있는 측정자(켜져 있을 때, 많은 순) → 선호 측정자(위부터) → 기본(AutoEQ
        추천). 그 측정자가 잰 측정치가 없는 기기는 다음 순서로 넘어가요. EQ 화면의 [다른 기기]도 맞은편 기기의 측정자가 없으면 선호
        측정자를 써요.
      </Help>
    </div>
  )
}
