// 가운데 목록 열: 검색창, 기기 추가 버튼, "선택됨 → 보유 기기 → 찜한 기기 → 전체 기기" 목록
// 전체 기기 = 내가 가진 기기(보유 제외) + AutoEQ 목록의 모든 기기. 수천 개라 가상 스크롤로 그린다.
import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { addFromCatalog, entryFor, normalize, splitBrand, type CatalogDevice } from '../catalog'
import { categoryLabels, measurementLabel, specTags } from '../labels'
import {
  EMPTY_FILTER,
  activeCount,
  brandOptions,
  filterInfo,
  matchesFilter,
  measurerOptions,
  type FilterInfo,
  type ListFilter,
} from '../listFilter'
import { readPref, writePref } from '../localPrefs'
import { graphMeasurers, measurerOrder, pickMeasurer } from '../measurerOrder'
import { getMeasurerPrefs } from '../measurerPrefs'
import { displaySpecs, specHint } from '../specHints'
import { addDevice, listSummaries, setDeviceOwned, setDeviceWishlist, toggleSelection } from '../repo'
import { PALETTE_SIZE, seriesColor } from '../selection'
import type { Device, DeviceCategory } from '../types'
import { useCatalogDevices } from '../useCatalogDevices'
import { useCompareData } from '../useCompareData'
import { AddDeviceDialog } from './AddDeviceDialog'
import { DeviceDetailDialog } from './DeviceDetailDialog'
import { ListFilterBar } from './ListFilterBar'
import { ListGrip } from './ListGrip'
import { VirtualList } from './VirtualList'
import { ArrowUpIcon, ChevronDownIcon, MoreIcon, OwnedIcon, PlusIcon, StarIcon } from './Icons'
import { SegmentedGroup } from './SegmentedGroup'
import { SoundTagList } from './SoundTagList'
import { useSwipeTabs } from './useSwipeTabs'
import { useSoundTagger } from '../useSoundTagger'
import type { SoundTag } from '../soundTags'
import { summarySource } from '../recommend'
import { useLiveQuery } from 'dexie-react-hooks'

interface Props {
  category: DeviceCategory
  /** 선택을 저장할 비교 탭 */
  tabId: string | undefined
  /** 폰 화면에서 목록 위 헤드폰/이어폰 버튼으로 카테고리를 바꿀 때 */
  onCategoryChange: (category: DeviceCategory) => void
}

/** 전체 기기 목록의 한 줄: 내 DB에 있는 기기이거나, 아직 받지 않은 AutoEQ 기기 */
type ListItem = { kind: 'mine'; name: string; device: Device } | { kind: 'catalog'; name: string; entry: CatalogDevice }

/** 가상 스크롤 줄 높이(px). index.css의 .device-row.compact 높이와 같아야 한다 */
const ROW_HEIGHT = 40

const deviceName = (d: Device) => `${d.brand} ${d.model}`
const collator = new Intl.Collator('en')

/** 이름순으로 정렬된 두 목록을 이름순을 유지하며 합친다(이미 정렬된 수만 개를 다시 정렬하지 않으려고) */
function mergeSorted(a: ListItem[], b: ListItem[]): ListItem[] {
  const result: ListItem[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (j >= b.length || (i < a.length && collator.compare(a[i].name, b[j].name) <= 0)) result.push(a[i++])
    else result.push(b[j++])
  }
  return result
}

/**
 * 이름 옆(아래)에 보일 설명: 측정치가 없으면 그 사실, 있으면 입력해 둔 특징 태그.
 * 전체 기기 줄(compact)은 한 줄이라 태그를 앞의 2개만 보여준다
 */
function deviceSub(d: Device, hasMeasurement: boolean, compact = false): Pick<RowProps, 'sub' | 'subEstimated'> {
  if (!hasMeasurement) return { sub: '측정치 없음' }
  // 입력한 특징이 없으면 추정값을 흐리게 보여준다(specHints.ts)
  const { tags, estimated } = displaySpecs(d)
  // 한 줄 목록(compact)은 폭이 좁아 첫 태그(연결 방식)만
  return { sub: (compact ? tags.slice(0, 1) : tags).join(' · ') || undefined, subEstimated: estimated }
}

/** 아직 받지 않은 카탈로그 기기 줄의 설명: 받는 중 / 측정치 없음 / 추정 특징 */
function catalogSub(entry: CatalogDevice, pending: boolean): Pick<RowProps, 'sub' | 'subEstimated'> {
  if (pending) return { sub: '받는 중…' }
  if (!entry.primary) return { sub: '측정치 없음' }
  const hint = specHint(entry.name, entry.category)
  return hint ? { sub: specTags(hint)[0], subEstimated: true } : {}
}

/** 목록을 옆으로 밀 때의 순서(왼쪽 → 오른쪽) */
const CATEGORIES = Object.keys(categoryLabels) as DeviceCategory[]

export function DeviceList({ category, tabId, onCategoryChange }: Props) {
  const { loading, devices, measurementsByDevice, selected } = useCompareData(tabId)
  const { catalogDevices, catalogError, squigReady, squigError, squigProgress } = useCatalogDevices()
  const [query, setQuery] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  // 상세 팝업에 보여줄 기기 id (null이면 닫힘)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  // 측정치를 받는 중인 AutoEQ 기기 이름
  const [pendingName, setPendingName] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  // 손가락으로 목록을 빠르게 옆으로 밀면 헤드폰 ↔ 이어폰(비교 탭 넘기기와 같은 판단)
  const listRef = useRef<HTMLElement>(null)
  const selectCategory = useCallback((id: string) => onCategoryChange(id as DeviceCategory), [onCategoryChange])
  useSwipeTabs(listRef, CATEGORIES, category, selectCategory)
  // 필터는 카테고리마다 따로 기억한다(헤드폰 브랜드를 고른 채 이어폰으로 가도 빈 목록이 되지 않게)
  const [filters, setFilters] = useState<Record<DeviceCategory, ListFilter>>({ headphone: EMPTY_FILTER, iem: EMPTY_FILTER })
  const [filterOpen, setFilterOpen] = useState(false)
  // 접어 둔 구역(selected/owned/wished). 이 브라우저에 기억한다
  const [collapsed, setCollapsed] = useState(() => new Set(readPref<string[]>('list.collapsed', [])))
  function toggleSection(id: SectionId) {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
    writePref('list.collapsed', [...next])
  }
  // 어느 정도 내려가면 "맨 위로" 버튼을 보여준다
  const [showTop, setShowTop] = useState(false)
  const filter = filters[category]
  const setFilter = (f: ListFilter) => setFilters((all) => ({ ...all, [category]: f }))

  // 카탈로그 기기마다 필터 정보(브랜드, 특징 추정값)를 목록이 바뀔 때 한 번만 계산해 둔다
  const catalogInfo = useMemo(
    () =>
      new Map(
        (catalogDevices ?? []).map((e): [CatalogDevice, FilterInfo] => [e, filterInfo(e.name, e.category, e.measurers)]),
      ),
    [catalogDevices],
  )

  // 이름 → AutoEQ 기기. 측정치 없는 내 기기를 클릭했을 때 AutoEQ에서 받아올 수 있는지 찾는 데 쓴다.
  // 목록(6천 개)이 바뀔 때만 다시 만든다
  // 키는 공백·기호를 지운 이름(normalize): 출처마다 표기가 조금 달라도 같은 기기로 찾는다
  const catalogByName = useMemo(() => new Map((catalogDevices ?? []).map((e) => [e.searchKey, e])), [catalogDevices])

  // 성향 태그: 받은 기기는 그 측정치로, 아직 안 받은 목록 기기는 "측정치 미리 받기"로 저장한 요약값(경로로 찾음)으로
  const tagger = useSoundTagger()
  const summaries = useLiveQuery(() => listSummaries(category), [category])
  const summaryByPath = useMemo(() => new Map((summaries ?? []).map((sm) => [sm.path, sm])), [summaries])
  const myTags = (d: Device): SoundTag[] | null => {
    const m = measurementsByDevice.get(d.id)?.[0]
    return m ? tagger({ curve: m.curve, source: m.source }, d.category, m.rig) : null
  }
  const catalogTags = (entry: CatalogDevice): SoundTag[] | null => {
    const sm = entry.primary && summaryByPath.get(entry.primary.path)
    return sm ? tagger({ values: sm.values, source: summarySource(sm) }, sm.category, sm.rig) : null
  }

  /** 내 기기의 측정자들: 저장된 측정치의 출처 + 목록(카탈로그)에서 더 받을 수 있는 측정자 */
  function myMeasurers(d: Device): Set<string> {
    const set = new Set((measurementsByDevice.get(d.id) ?? []).map((m) => m.source))
    for (const m of catalogByName.get(normalize(deviceName(d)))?.measurers ?? []) set.add(m)
    return set
  }

  // 선택된 기기는 "선택됨"으로 올라가고 원래 구역에서는 빠진다
  const selectedDeviceIds = new Set(selected.map((s) => s.device.id))

  // 현재 카테고리 + 검색어로 거른다. 검색은 기기 추가 팝업과 같은 방식(공백·기호 무시)
  const words = query.split(/\s+/).map(normalize).filter(Boolean)
  const matches = (searchKey: string) => words.every((w) => searchKey.includes(w))

  const mine = devices.filter(
    (d) =>
      d.category === category &&
      !selectedDeviceIds.has(d.id) &&
      matches(normalize(deviceName(d))) &&
      matchesFilter(filterInfo(deviceName(d), d.category, myMeasurers(d), d), filter),
  )
  // owned·wishlist는 인덱스가 없어서 JS의 filter로 나눈다. 보유 > 찜 > 전체 순으로 한 곳에만 보인다
  const owned = mine.filter((d) => d.owned)
  const wished = mine.filter((d) => !d.owned && d.wishlist)

  // 카탈로그 쪽(수만 개)은 걸러 내는 데 시간이 걸려서 목록·카테고리·검색어·내 기기가 바뀔 때만 다시 한다.
  // 내 DB에 이미 있는 기기는 카탈로그 쪽에서 빼서 한 번만 보이게 한다
  const catalogItems = useMemo(() => {
    const myKeys = new Set(devices.map((d) => normalize(deviceName(d))))
    const queryWords = query.split(/\s+/).map(normalize).filter(Boolean)
    return (catalogDevices ?? [])
      // 받을 수 있는 측정치가 없는 기기(crinacle 측정만 있는 경우 등)는 눌러도 그릴 수 없어 숨긴다.
      // 그런 기기도 + 팝업 검색에서는 보여서 기기만 등록하고 CSV를 직접 올릴 수 있다
      .filter(
        (e) =>
          e.primary &&
          e.category === category &&
          !myKeys.has(e.searchKey) &&
          queryWords.every((w) => e.searchKey.includes(w)) &&
          matchesFilter(catalogInfo.get(e)!, filter),
      )
      .map((e): ListItem => ({ kind: 'catalog', name: e.name, entry: e }))
  }, [catalogDevices, catalogInfo, devices, category, query, filter])

  // 브랜드 선택지: 지금 카테고리의 내 기기 + 목록에 보이는 카탈로그 기기
  const brands = useMemo(
    () =>
      brandOptions([
        ...devices.filter((d) => d.category === category).map(deviceName),
        ...(catalogDevices ?? []).filter((e) => e.primary && e.category === category).map((e) => e.name),
      ]),
    [catalogDevices, devices, category],
  )
  // 측정자 선택지: 지금 카테고리의 내 기기 + 목록에 보이는 카탈로그 기기. 기기 수가 많은 순
  // (내 DB에 있는 기기는 카탈로그 쪽에서 빼서 두 번 세지 않는다.
  //  myMeasurers는 measurementsByDevice·catalogByName에서 계산되므로 그 둘을 의존값으로 둔다)
  const measurers = useMemo(() => {
    const myKeys = new Set(devices.map((d) => normalize(deviceName(d))))
    return measurerOptions([
      ...devices.filter((d) => d.category === category).map(myMeasurers),
      ...(catalogDevices ?? [])
        .filter((e) => e.primary && e.category === category && !myKeys.has(e.searchKey))
        .map((e) => e.measurers),
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogDevices, devices, category, measurementsByDevice, catalogByName])
  const filterCount = activeCount(filter)
  const mineItems = mine
    .filter((d) => !d.owned && !d.wishlist)
    .map((d): ListItem => ({ kind: 'mine', name: deviceName(d), device: d }))
    .sort((a, b) => collator.compare(a.name, b.name))
  const allItems = mergeSorted(mineItems, catalogItems)

  function full() {
    setNotice(`최대 ${PALETTE_SIZE}개까지 비교할 수 있습니다. 하나를 해제한 뒤 선택하세요.`)
  }

  /**
   * 기기를 누를 때 고를 측정자: 측정자 필터 → 그래프에 있는 측정자(설정 "그래프에 맞추기") → 선호 측정자.
   * available = 이 기기를 잰 측정자(저장된 측정치 + 받을 수 있는 목록 측정치). 아무도 없으면 null(기본 측정치)
   */
  function chooseMeasurer(available: ReadonlySet<string>): string | null {
    const order = measurerOrder({
      filter: filter.measurer,
      graph: graphMeasurers(selected.map((s) => s.measurement.source)),
      prefs: getMeasurerPrefs(),
    })
    return pickMeasurer(order, available)
  }

  async function handleSelectMine(device: Device) {
    setNotice('')
    const list = measurementsByDevice.get(device.id) ?? []
    // 고른 측정자의 측정치: 저장돼 있으면 그것, 아직 안 받았으면 목록에서 받아 온다
    const measurer = chooseMeasurer(myMeasurers(device))
    if (measurer) {
      const same = list.find((m) => m.source === measurer)
      if (!same) {
        const catalogEntry = catalogByName.get(normalize(deviceName(device)))
        if (catalogEntry && entryFor(catalogEntry, measurer)) return handleSelectCatalog(catalogEntry)
      } else {
        if (tabId && (await toggleSelection(tabId, same.id)) === 'full') full()
        return
      }
    }
    const first = list[0]
    if (!first) {
      // 측정치가 없을 때: AutoEQ에 있으면 받아오고(찜만 해 둔 기기 등), 없으면 측정치를 추가할 상세 팝업을 연다
      const catalogEntry = catalogByName.get(normalize(deviceName(device)))
      if (catalogEntry?.primary) return handleSelectCatalog(catalogEntry)
      setDetailId(device.id)
      return
    }
    if (!tabId) return
    if ((await toggleSelection(tabId, first.id)) === 'full') full()
  }

  /** 목록 기기에서 받을 측정치: 고른 측정자(필터·그래프·선호)의 것, 없으면 추천 */
  function catalogTarget(entry: CatalogDevice) {
    return entryFor(entry, chooseMeasurer(entry.measurers)) ?? entry.primary
  }

  /** 목록 기기 클릭: 측정치(catalogTarget: 필터·그래프·선호 측정자, 없으면 추천)를 받아 내 DB에 저장하고 바로 선택한다 */
  async function handleSelectCatalog(entry: CatalogDevice) {
    setNotice('')
    if (!tabId || pendingName) return
    const target = catalogTarget(entry)
    if (!target) {
      setNotice(`${entry.name}: 공개된 측정치가 없어 그래프에 그릴 수 없습니다.`)
      return
    }
    if (selected.length >= PALETTE_SIZE) return full() // 받기 전에 먼저 확인(헛걸음 방지)
    setPendingName(entry.name)
    try {
      const { measurementId } = await addFromCatalog(target, false)
      if (measurementId && (await toggleSelection(tabId, measurementId)) === 'full') full()
    } catch (err) {
      setNotice(`${entry.name}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setPendingName(null)
    }
  }

  /** 아직 받지 않은 AutoEQ 기기 찜: 측정치까지 받아 내 기기로 저장하고 찜 표시 */
  async function handleWishCatalog(entry: CatalogDevice) {
    setNotice('')
    if (pendingName) return
    setPendingName(entry.name)
    try {
      const target = catalogTarget(entry)
      const deviceId = target
        ? (await addFromCatalog(target, false)).deviceId
        : await addDevice({ ...splitBrand(entry.name), category: entry.category, owned: false, notes: '' })
      await setDeviceWishlist(deviceId, true)
    } catch (err) {
      setNotice(`${entry.name}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setPendingName(null)
    }
  }

  /** 아직 받지 않은 목록 기기를 보유로: 측정치까지 받아 보유 기기로 저장 */
  async function handleOwnCatalog(entry: CatalogDevice) {
    setNotice('')
    if (pendingName) return
    setPendingName(entry.name)
    try {
      const target = catalogTarget(entry)
      const deviceId = target
        ? (await addFromCatalog(target, true)).deviceId
        : await addDevice({ ...splitBrand(entry.name), category: entry.category, owned: true, notes: '' })
      await setDeviceOwned(deviceId, true)
    } catch (err) {
      setNotice(`${entry.name}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setPendingName(null)
    }
  }

  async function handleUnselect(measurementId: string) {
    setNotice('')
    if (tabId) await toggleSelection(tabId, measurementId)
  }

  const nothing =
    !loading && catalogDevices !== null && owned.length === 0 && wished.length === 0 && allItems.length === 0

  return (
    <aside className="list-col" ref={listRef}>
      {/* 폰에서만 보임: 잡고 끌어서 목록 높이 조절, 누르면 펼치기/되돌리기(높이는 기억하지 않음) */}
      <ListGrip />
      {/* 폰에서만 보임: 왼쪽 메뉴 대신 목록 위에서 헤드폰/이어폰 전환 */}
      <SegmentedGroup className="list-category mobile-only" label="기기 종류">
        {(Object.keys(categoryLabels) as DeviceCategory[]).map((c) => (
          <button key={c} className={c === category ? 'active' : undefined} onClick={() => onCategoryChange(c)} aria-pressed={c === category}>
            {categoryLabels[c]}
          </button>
        ))}
      </SegmentedGroup>
      <div className="list-search">
        <input type="search" placeholder="기기 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button
          className={filterCount > 0 ? 'filter-btn toggle on' : 'filter-btn toggle'}
          onClick={() => setFilterOpen((o) => !o)}
          aria-expanded={filterOpen}
          title="브랜드·특징으로 거르기"
        >
          필터{filterCount > 0 && <span className="badge">{filterCount}</span>}
        </button>
        <button className="icon-btn" onClick={() => setAddOpen(true)} title="기기 추가" aria-label="기기 추가">
          <PlusIcon />
        </button>
      </div>

      {/* 필터 칸은 늘 그려 두고 열고 닫기만 해서, 스르륵 펼쳐지고 접히게 한다(.collapse, index.css).
          inert: 닫혀 있는 동안 안의 버튼을 누르거나 키보드로 옮겨 갈 수 없게 */}
      <div className={filterOpen ? 'collapse open' : 'collapse'} inert={!filterOpen}>
        <div className="collapse-inner">
          <ListFilterBar category={category} filter={filter} onChange={setFilter} brands={brands} measurers={measurers} />
        </div>
      </div>

      <div className="list-scroll" ref={scrollRef} onScroll={(e) => setShowTop(e.currentTarget.scrollTop > 600)}>
        {notice && <p className="list-notice small">{notice}</p>}

        {/* 선택됨: 그래프에 무엇이 그려지는지 항상 보이도록 카테고리·검색과 상관없이 모두 표시 */}
        {selected.length > 0 && (
          <section className="list-section">
            <SectionTitle id="selected" collapsed={collapsed} onToggle={toggleSection}>
              선택됨 <span className="count">{selected.length}</span>
            </SectionTitle>
            {!collapsed.has('selected') && (
              <ul>
                {selected.map(({ selection, measurement, device }) => (
                  <Row
                    key={selection.measurementId}
                    name={deviceName(device)}
                    owned={device.owned}
                    sub={measurementLabel(measurement)}
                    tags={tagger({ curve: measurement.curve, source: measurement.source }, device.category, measurement.rig)}
                    colorIndex={selection.colorIndex}
                    starred={device.wishlist}
                    onOwn={() => setDeviceOwned(device.id, !device.owned)}
                    onClick={() => handleUnselect(selection.measurementId)}
                    onMore={() => setDetailId(device.id)}
                  />
                ))}
              </ul>
            )}
          </section>
        )}

        {owned.length > 0 && (
          <section className="list-section">
            <SectionTitle id="owned" collapsed={collapsed} onToggle={toggleSection}>
              보유 기기 <span className="count">{owned.length}</span>
            </SectionTitle>
            {!collapsed.has('owned') && (
              <ul>
                {owned.map((d) => (
                  <Row
                    key={d.id}
                    name={deviceName(d)}
                    {...deviceSub(d, measurementsByDevice.has(d.id))}
                    tags={myTags(d)}
                    owned
                    onOwn={() => setDeviceOwned(d.id, false)}
                    onClick={() => handleSelectMine(d)}
                    onMore={() => setDetailId(d.id)}
                  />
                ))}
              </ul>
            )}
          </section>
        )}

        {wished.length > 0 && (
          <section className="list-section">
            <SectionTitle id="wished" collapsed={collapsed} onToggle={toggleSection}>
              찜한 기기 <span className="count">{wished.length}</span>
            </SectionTitle>
            {!collapsed.has('wished') && (
              <ul>
                {wished.map((d) => (
                  <Row
                    key={d.id}
                    name={deviceName(d)}
                    {...deviceSub(d, measurementsByDevice.has(d.id))}
                    tags={myTags(d)}
                    starred
                    onStar={() => setDeviceWishlist(d.id, false)}
                    onOwn={() => setDeviceOwned(d.id, true)}
                    onClick={() => handleSelectMine(d)}
                    onMore={() => setDetailId(d.id)}
                  />
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="list-section">
          <h2>
            전체 기기 <span className="count">{allItems.length.toLocaleString()}</span>
          </h2>
          {catalogDevices === null && !catalogError && <p className="list-empty muted small">AutoEQ 목록을 불러오는 중…</p>}
          {catalogError && <p className="list-empty error small">AutoEQ 목록을 불러오지 못했습니다: {catalogError}</p>}
          {!squigReady && !squigError && (
            <p className="list-empty muted small">
              squig.link 목록을 불러오는 중…
              {squigProgress && ` (사이트 ${squigProgress.done}/${squigProgress.total}, 처음 한 번만)`}
            </p>
          )}
          {squigError && <p className="list-empty error small">squig.link 목록을 불러오지 못했습니다: {squigError}</p>}
          {nothing && <p className="list-empty muted">{query || filterCount ? '조건에 맞는 기기가 없습니다.' : '기기가 없습니다.'}</p>}
          <VirtualList
            items={allItems}
            rowHeight={ROW_HEIGHT}
            scrollRef={scrollRef}
            getKey={(item) => (item.kind === 'mine' ? item.device.id : `catalog:${item.name}`)}
            renderRow={(item, style) =>
              item.kind === 'mine' ? (
                <Row
                  compact
                  style={style}
                  name={item.name}
                  {...deviceSub(item.device, measurementsByDevice.has(item.device.id), true)}
                  tags={myTags(item.device)}
                  onStar={() => setDeviceWishlist(item.device.id, true)}
                  onOwn={() => setDeviceOwned(item.device.id, true)}
                  onClick={() => handleSelectMine(item.device)}
                  onMore={() => setDetailId(item.device.id)}
                />
              ) : (
                <Row
                  compact
                  style={style}
                  name={item.name}
                  {...catalogSub(item.entry, pendingName === item.name)}
                  tags={catalogTags(item.entry)}
                  onStar={() => handleWishCatalog(item.entry)}
                  onOwn={() => handleOwnCatalog(item.entry)}
                  onClick={() => handleSelectCatalog(item.entry)}
                />
              )
            }
          />
        </section>
      </div>

      {showTop && (
        <button
          className="to-top"
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          title="맨 위로"
          aria-label="맨 위로"
        >
          <ArrowUpIcon />
        </button>
      )}

      <AddDeviceDialog open={addOpen} onClose={() => setAddOpen(false)} />
      <DeviceDetailDialog deviceId={detailId} tabId={tabId} onClose={() => setDetailId(null)} />
    </aside>
  )
}

type SectionId = 'selected' | 'owned' | 'wished'

/** 눌러서 접고 펴는 구역 제목. ▾(펼침) / ▸(접힘) */
function SectionTitle({
  id,
  collapsed,
  onToggle,
  children,
}: {
  id: SectionId
  collapsed: Set<string>
  onToggle: (id: SectionId) => void
  children: ReactNode
}) {
  const open = !collapsed.has(id)
  return (
    <h2>
      <button type="button" className="section-toggle" aria-expanded={open} onClick={() => onToggle(id)}>
        <span className="chevron" aria-hidden>
          {/* 접히면 CSS로 -90도 돌려 오른쪽을 가리킨다(돌아가는 애니메이션) */}
          <ChevronDownIcon size={14} />
        </span>
        {children}
      </button>
    </h2>
  )
}

interface RowProps {
  name: string
  /** sub가 추정값이면 true(흐리게, 기울여 표시) */
  subEstimated?: boolean
  /** 이름 아래(compact면 오른쪽)에 작게 보일 설명 */
  sub?: string
  owned?: boolean
  /** 선택된 줄일 때만: 색 순번 */
  colorIndex?: number
  /** 찜한 기기면 별을 채워서 항상 보여준다 */
  starred?: boolean
  /** 별(찜) 버튼을 눌렀을 때. 없으면 별 버튼을 그리지 않는다 */
  onStar?: () => void
  /** 보유 버튼을 눌렀을 때(켜고 끄기). 없으면 보유 버튼을 그리지 않는다 */
  onOwn?: () => void
  /** 가상 스크롤용 한 줄 모양(높이 고정) */
  compact?: boolean
  style?: CSSProperties
  onClick: () => void
  /** 없으면 ⋯ 버튼을 그리지 않는다(아직 받지 않은 AutoEQ 기기) */
  onMore?: () => void
  /** 성향 태그(설명 옆에, 한 줄 목록은 1개·나머지는 2개까지) */
  tags?: SoundTag[] | null
}

function Row({ name, sub, subEstimated, owned, starred, onStar, onOwn, colorIndex, compact, style, onClick, onMore, tags }: RowProps) {
  const isSelected = colorIndex !== undefined
  const className = ['device-row', isSelected && 'selected', compact && 'compact'].filter(Boolean).join(' ')
  // --c: 이 줄의 색. CSS에서 배경(연한 색)과 왼쪽 띠(진한 색)에 쓴다
  const rowStyle = isSelected ? ({ ...style, '--c': seriesColor(colorIndex) } as CSSProperties) : style

  return (
    <li
      className={className}
      style={rowStyle}
      onContextMenu={
        onMore
          ? (e) => {
              e.preventDefault()
              e.stopPropagation()
              onMore()
            }
          : undefined
      }
    >
      <button className="row-main" onClick={onClick} aria-pressed={isSelected} title={name}>
        <span className="device-name">
          {name}
          {isSelected && owned && <span className="tag">보유</span>}
          {isSelected && starred && <span className="tag">찜</span>}
        </span>
        {(sub || (tags && tags.length > 0)) && (
          // 설명과 성향 태그를 한 줄에. 자리가 모자라면 설명이 먼저 잘린다
          <span className="device-subline">
            {sub && (
              <span className={subEstimated ? 'device-sub muted estimated' : 'device-sub muted'} title={subEstimated ? '추정값(이름으로 추정, 확인되지 않음)' : undefined}>
                {sub}
              </span>
            )}
            {/* 한 줄 목록(compact)은 폭이 좁아 가장 두드러진 것 하나만, 나머지는 둘까지(줄바꿈 가능) */}
            <SoundTagList tags={tags ? tags.slice(0, compact ? 1 : 2) : null} />
          </span>
        )}
      </button>
      {onOwn && (
        <button
          className={owned ? 'own-btn on' : 'own-btn'}
          onClick={onOwn}
          aria-pressed={owned ?? false}
          title={owned ? '보유 해제' : '보유 기기로'}
          aria-label={owned ? '보유 해제' : '보유 기기로'}
        >
          <OwnedIcon filled={!!owned} />
        </button>
      )}
      {onStar && (
        <button
          className={starred ? 'star-btn on' : 'star-btn'}
          onClick={onStar}
          aria-pressed={starred ?? false}
          title={starred ? '찜 해제' : '찜하기'}
          aria-label={starred ? '찜 해제' : '찜하기'}
        >
          <StarIcon filled={!!starred} />
        </button>
      )}
      {onMore && (
        <button className="more-btn" onClick={onMore} title="기기 정보·측정치 관리" aria-label="기기 정보">
          <MoreIcon />
        </button>
      )}
    </li>
  )
}
