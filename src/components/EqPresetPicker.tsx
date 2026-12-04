// 저장한 EQ 고르기: 검색 + 즐겨찾기 → 지금 쓰는 기기별 묶음(최근 수정 순). 폰에 적용 중인 EQ 표시.
// PC는 EQ 화면 왼쪽 칸에, 폰은 "EQ 고르기" 시트(팝업) 안에 같은 부품을 쓴다
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAppliedEq, useEqStatus } from '../eqEngine'
import { groupPresets } from '../eqPresetList'
import { setEqPresetFavorite } from '../repo'
import type { EqPreset } from '../types'
import { ContextMenu } from './ContextMenu'
import { PlusIcon, StarIcon, TrashIcon } from './Icons'
import { Modal } from './Modal'

interface Props {
  presets: EqPreset[]
  /** 측정치 id → 지금 쓰는 기기 이름(묶음 제목·검색에 쓴다) */
  deviceNameOf: (measurementId: string) => string
  activeId: string | undefined
  onSelect: (id: string) => void
  onNew: () => void
  newDisabled: boolean
  /** 목록에서 바로 지우기(확인은 받는 쪽에서) */
  onDelete: (preset: EqPreset) => void
  /** 우클릭 메뉴: 복제·이름 바꾸기 */
  onDuplicate: (preset: EqPreset) => void
  onRename: (preset: EqPreset, name: string) => void
}

export function EqPresetPicker({
  presets,
  deviceNameOf,
  activeId,
  onSelect,
  onNew,
  newDisabled,
  onDelete,
  onDuplicate,
  onRename,
}: Props) {
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<{ x: number; y: number; preset: EqPreset } | null>(null)
  const [renaming, setRenaming] = useState<EqPreset | null>(null)
  const [renameText, setRenameText] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)
  const applied = useAppliedEq(useEqStatus())
  const groups = groupPresets(presets, deviceNameOf, query)

  useEffect(() => {
    if (!renaming) return
    const id = requestAnimationFrame(() => {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    })
    return () => cancelAnimationFrame(id)
  }, [renaming])

  function startRename(preset: EqPreset) {
    setRenaming(preset)
    setRenameText(preset.name)
  }

  function submitRename(e: FormEvent) {
    e.preventDefault()
    const next = renameText.trim()
    if (renaming && next && next !== renaming.name) onRename(renaming, next)
    setRenaming(null)
  }

  return (
    <div className="eq-picker">
      <div className="eq-picker-top">
        <input type="search" placeholder="EQ 검색" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="EQ 검색" />
        <button type="button" className="primary" onClick={onNew} disabled={newDisabled}>
          <PlusIcon size={16} /> 새 EQ
        </button>
      </div>

      {presets.length === 0 && <p className="muted small">아직 EQ가 없습니다.</p>}
      {presets.length > 0 && groups.length === 0 && <p className="muted small">결과 없음</p>}

      {groups.map((group) => (
        <section key={group.key} className="eq-group">
          <h3 className="eq-group-title">{group.title}</h3>
          <ul>
            {group.items.map((p) => (
              <li
                key={p.id}
                className="eq-row"
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setMenu({ x: e.clientX, y: e.clientY, preset: p })
                }}
              >
                <button
                  type="button"
                  className={p.id === activeId ? 'eq-item active' : 'eq-item'}
                  aria-pressed={p.id === activeId}
                  onClick={() => onSelect(p.id)}
                >
                  <span className="eq-item-name">{p.name}</span>
                  <span className="muted small">
                    밴드 {p.filters.length}개{applied?.id === p.id && <strong className="eq-applied"> · 폰 적용 중</strong>}
                  </span>
                </button>
                <button
                  type="button"
                  className={p.favorite ? 'star-btn on' : 'star-btn'}
                  onClick={() => setEqPresetFavorite(p.id, !p.favorite)}
                  aria-pressed={!!p.favorite}
                  title={p.favorite ? '즐겨찾기 해제' : '즐겨찾기'}
                  aria-label={p.favorite ? `${p.name} 즐겨찾기 해제` : `${p.name} 즐겨찾기`}
                >
                  <StarIcon filled={!!p.favorite} />
                </button>
                <button
                  type="button"
                  className="row-delete-btn"
                  onClick={() => onDelete(p)}
                  title="EQ 삭제"
                  aria-label={`${p.name} 삭제`}
                >
                  <TrashIcon />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: '이름 바꾸기', onClick: () => startRename(menu.preset) },
            { label: '복제', onClick: () => onDuplicate(menu.preset) },
            {
              label: menu.preset.favorite ? '즐겨찾기 해제' : '즐겨찾기',
              onClick: () => void setEqPresetFavorite(menu.preset.id, !menu.preset.favorite),
            },
            { label: '삭제', danger: true, onClick: () => onDelete(menu.preset) },
          ]}
        />
      )}

      <Modal open={renaming !== null} onClose={() => setRenaming(null)} title="EQ 이름 바꾸기">
        <form className="rename-form" onSubmit={submitRename}>
          <input
            ref={renameInputRef}
            type="text"
            value={renameText}
            onChange={(e) => setRenameText(e.target.value)}
            placeholder="EQ 이름"
            aria-label="EQ 이름"
          />
          <div className="row feedback-actions">
            <button type="button" onClick={() => setRenaming(null)}>
              취소
            </button>
            <button type="submit" className="primary" disabled={!renameText.trim()}>
              저장
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
