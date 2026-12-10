// 그래프 범례: 색 점(또는 회색 점선 = 목표·타깃)과 이름. FrChart는 범례를 그리지 않아서 필요한 곳에 붙인다.
// onToggle을 주면 이름이 버튼이 되어 눌러서 그 곡선을 숨기고 보인다(숨긴 곡선은 흐리게 + 가운데 줄)
import { seriesColor } from '../selection'
import { t } from '../i18n'

export interface LegendItem {
  /** 켜고 끌 때 쓰는 열쇠(없으면 label) */
  key?: string
  label: string
  /** 팔레트 색 순번. null이면 목표·타깃(회색 점선) */
  colorIndex: number | null
}

interface Props {
  items: LegendItem[]
  /** 숨긴 곡선의 열쇠 */
  hidden?: ReadonlySet<string>
  onToggle?: (key: string) => void
}

export function ChartLegend({ items, hidden, onToggle }: Props) {
  return (
    <p className={onToggle ? 'chart-legend small toggleable' : 'chart-legend small'}>
      {items.map((it) => {
        const key = it.key ?? it.label
        const swatch = (
          <i
            className={it.colorIndex === null ? 'dashed' : undefined}
            style={it.colorIndex === null ? undefined : { background: seriesColor(it.colorIndex) }}
          />
        )
        if (!onToggle)
          return (
            <span key={key}>
              {swatch}
              {it.label}
            </span>
          )
        const off = hidden?.has(key) ?? false
        return (
          <button
            key={key}
            type="button"
            className={off ? 'off' : undefined}
            aria-pressed={!off}
            title={off ? t('compare.showCurve') : t('compare.hideCurve')}
            onClick={() => onToggle(key)}
          >
            {swatch}
            {it.label}
          </button>
        )
      })}
    </p>
  )
}
