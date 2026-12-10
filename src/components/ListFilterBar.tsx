// 기기 목록 필터 칸: 브랜드·측정자 선택, 유선/무선, 오픈/밀폐(헤드폰만), ANC
import { t } from '../i18n'
import { EMPTY_FILTER, activeCount, type ListFilter } from '../listFilter'
import type { DeviceCategory } from '../types'
import { ToggleButton } from './ToggleButton'
import { Select } from './Select'
import { SegmentedGroup } from './SegmentedGroup'

interface Props {
  category: DeviceCategory
  filter: ListFilter
  onChange: (f: ListFilter) => void
  brands: { key: string; label: string; count: number }[]
  /** 측정자 선택지(기기 수가 많은 순) */
  measurers: { key: string; label: string; count: number }[]
}

/** 세그먼트 버튼 한 묶음. value가 null이면 "전체" */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T | null
  options: { value: T; label: string }[]
  onChange: (v: T | null) => void
}) {
  const all = [{ value: null, label: t('device.all') }, ...options]
  return (
    <SegmentedGroup className="small" label={label}>
      {all.map((o) => (
        <button
          key={o.label}
          type="button"
          className={value === o.value ? 'active' : undefined}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </SegmentedGroup>
  )
}

export function ListFilterBar({ category, filter, onChange, brands, measurers }: Props) {
  const set = (patch: Partial<ListFilter>) => onChange({ ...filter, ...patch })

  return (
    <div className="list-filter">
      <Select
        value={filter.brand ?? ''}
        onChange={(e) => set({ brand: e.target.value || null })}
        aria-label={t('device.brandLabel')}
        searchable
        searchPlaceholder={t('device.brandSearch')}
      >
        <option value="">{t('device.allBrands')}</option>
        {brands.map((b) => (
          <option key={b.key} value={b.key}>
            {b.label} ({b.count})
          </option>
        ))}
      </Select>
      {/* 같은 측정자끼리 비교하려고: 고르면 그 측정자가 잰 기기만 남고, 누르면 그 측정자의 측정치를 받는다 */}
      <Select
        value={filter.measurer ?? ''}
        onChange={(e) => set({ measurer: e.target.value || null })}
        aria-label={t('device.measurer')}
        searchable
        searchPlaceholder={t('device.measurerSearch')}
      >
        <option value="">{t('device.allMeasurers')}</option>
        {measurers.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label} ({m.count})
          </option>
        ))}
      </Select>
      {filter.measurer && <p className="muted small">{t('device.measurerHint')}</p>}
      <SpecFilterFields category={category} filter={filter} onChange={onChange} />
      {activeCount(filter) > 0 && (
        <button type="button" className="filter-reset" onClick={() => onChange(EMPTY_FILTER)}>
          {t('device.resetFilter')}
        </button>
      )}
    </div>
  )
}

/**
 * 특징 필터 칸(유선/무선, ANC, 오픈/밀폐는 헤드폰만). 기기 목록 필터와 추천 결과 필터가 함께 쓴다.
 * 바꾸면 filter의 특징 값만 고친 새 필터를 onChange로 넘긴다
 */
export function SpecFilterFields({
  category,
  filter,
  onChange,
}: {
  category: DeviceCategory
  filter: ListFilter
  onChange: (f: ListFilter) => void
}) {
  const set = (patch: Partial<ListFilter>) => onChange({ ...filter, ...patch })
  const specOn = filter.connection || filter.acoustic || filter.anc
  return (
    <>
      <div className="row">
        <Segmented
          label={t('device.connection')}
          value={filter.connection}
          options={[
            { value: 'wired', label: t('device.connWired') },
            { value: 'wireless', label: t('device.connWireless') },
          ]}
          onChange={(connection) => set({ connection })}
        />
        <ToggleButton small on={filter.anc} onChange={(anc) => set({ anc })}>
          ANC
        </ToggleButton>
      </div>
      {/* 이어폰은 거의 모두 밀폐형이라 헤드폰에서만 보여준다 */}
      {category === 'headphone' && (
        <Segmented
          label={t('device.structure')}
          value={filter.acoustic}
          options={[
            { value: 'open', label: t('device.acOpen') },
            { value: 'closed', label: t('device.acClosed') },
          ]}
          onChange={(acoustic) => set({ acoustic })}
        />
      )}
      {specOn && <p className="muted small">{t('device.specFilterNote')}</p>}
    </>
  )
}
