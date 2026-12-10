// 백업 파일(JSON) 형식과 검사. 화면·DB와 상관없는 순수 함수라 따로 테스트할 수 있다.
//
// 백업에 넣는 것: 기기, 측정치, 타깃, 비교 탭, 저장해 둔 EQ.
// (EQ는 나중에 추가해서 옛 백업에는 없다. 없으면 빈 목록으로 읽는다. 더하기만 한 변경이라 형식 버전은 그대로)
// 고르면 넣는 것: 내 귀 설정(균형·보정, localStorage) — 귀·기기마다 달라 기본은 안 넣고, 내보낼 때 사용자가 정한다(2026-11-21).
// 넣지 않는 것: AutoEQ 목록 보관본(meta) — 언제든 다시 받을 수 있고 크기만 크다.
import type { EarBalance } from './earBalanceStore'
import type { EarProfile } from './earEq'
import type { CompareTab, Device, EqPreset, Measurement, Target } from './types'
import { t } from './i18n'

/** 백업 파일 안의 앱 표시. 앱 이름이 Klang으로 바뀌었어도(2026-11-22) 예전 백업과 맞게 그대로 둔다 */
export const BACKUP_APP = 'audio-gear'
/** 백업 형식 버전. 나중에 형식을 바꾸면 올리고, 가져올 때 옛 버전을 변환한다 */
export const BACKUP_VERSION = 1

export interface BackupData {
  app: typeof BACKUP_APP
  version: number
  exportedAt: string
  devices: Device[]
  measurements: Measurement[]
  targets: Target[]
  tabs: CompareTab[]
  eqPresets: EqPreset[]
  /** 내 귀 설정(내보낼 때 고른 경우만) */
  ear?: EarBackup
}

export interface EarBackup {
  balance: EarBalance | null
  profile: EarProfile | null
}

export interface BackupSummary {
  devices: number
  measurements: number
  targets: number
  tabs: number
  eqPresets: number
}

export function summarize(data: BackupData): BackupSummary {
  return {
    devices: data.devices.length,
    measurements: data.measurements.length,
    targets: data.targets.length,
    tabs: data.tabs.length,
    eqPresets: data.eqPresets.length,
  }
}

// ---- 검사 ----
// 백업 파일은 사용자가 고른 아무 파일일 수 있어서, DB에 넣기 전에 모양을 확인한다.
// unknown: "아직 무슨 값인지 모름". 하나씩 확인해서 안전한 타입으로 좁혀 간다.

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function isCurve(v: unknown): boolean {
  return Array.isArray(v) && v.every((p) => isObject(p) && isNumber(p.freq) && isNumber(p.db))
}

function isDevice(v: unknown): v is Device {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.brand) &&
    isString(v.model) &&
    (v.category === 'headphone' || v.category === 'iem') &&
    typeof v.owned === 'boolean' &&
    isNumber(v.createdAt)
  )
}

function isMeasurement(v: unknown): v is Measurement {
  return isObject(v) && isString(v.id) && isString(v.deviceId) && isString(v.rig) && isCurve(v.curve)
}

function isTarget(v: unknown): v is Target {
  return isObject(v) && isString(v.id) && isString(v.name) && isString(v.rig) && isCurve(v.curve)
}

function isTab(v: unknown): v is CompareTab {
  return isObject(v) && isString(v.id) && isString(v.name) && Array.isArray(v.selections) && isNumber(v.createdAt)
}

function isEqPreset(v: unknown): v is EqPreset {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.name) &&
    isString(v.measurementId) &&
    isString(v.goal) &&
    Array.isArray(v.filters) &&
    v.filters.every((f) => isObject(f) && isNumber(f.freq) && isNumber(f.gain) && isNumber(f.q)) &&
    isNumber(v.createdAt)
  )
}

function isEarResult(v: unknown): boolean {
  return (
    isObject(v) &&
    Array.isArray(v.freqs) &&
    v.freqs.every(isNumber) &&
    Array.isArray(v.thresholds) &&
    v.thresholds.length === v.freqs.length &&
    v.thresholds.every((t) => t === null || isNumber(t)) &&
    Array.isArray(v.atLimit) &&
    isNumber(v.falseAlarms)
  )
}

function isEarBalance(v: unknown): v is EarBalance {
  return isObject(v) && isNumber(v.db) && typeof v.on === 'boolean' && isString(v.measuredAt)
}

function isEarProfile(v: unknown): v is EarProfile {
  return (
    isObject(v) &&
    isString(v.measuredAt) &&
    isEarResult(v.left) &&
    isEarResult(v.right) &&
    isNumber(v.strength) &&
    typeof v.on === 'boolean' &&
    (v.offset === null || (Array.isArray(v.offset) && v.offset.every(isNumber)))
  )
}

/** 내 귀 설정: 모양이 틀리면 버린다(기기·측정치 가져오기는 막지 않음) */
function parseEar(v: unknown): EarBackup | undefined {
  if (!isObject(v)) return undefined
  const balance = v.balance ?? null
  const profile = v.profile ?? null
  if (balance !== null && !isEarBalance(balance)) return undefined
  if (profile !== null && !isEarProfile(profile)) return undefined
  if (balance === null && profile === null) return undefined
  return { balance, profile }
}

/** 모든 항목이 검사를 통과하는지. 하나라도 틀리면 몇 번째가 틀렸는지 알려준다 */
function checkAll<T>(list: unknown, check: (v: unknown) => v is T, label: string): T[] {
  if (!Array.isArray(list)) throw new Error(t('account.backupNoList', { label }))
  const bad = list.findIndex((v) => !check(v))
  if (bad >= 0) throw new Error(t('account.backupBadItem', { label, n: bad + 1 }))
  return list as T[]
}

/**
 * 백업 파일 내용을 읽어 검사한다. 문제가 있으면 이유가 담긴 오류를 던진다.
 * 탭의 선택 중 백업에 없는 측정치를 가리키는 것은 조용히 뺀다.
 */
export function parseBackup(text: string): BackupData {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(t('account.backupNotJson'))
  }
  if (!isObject(raw) || raw.app !== BACKUP_APP) throw new Error(t('account.backupNotKlang'))
  if (!isNumber(raw.version) || raw.version > BACKUP_VERSION) {
    throw new Error(t('account.backupTooNew'))
  }

  const devices = checkAll(raw.devices, isDevice, t('account.backupDevices'))
  const measurements = checkAll(raw.measurements, isMeasurement, t('account.backupMeasurements'))
  const targets = checkAll(raw.targets, isTarget, t('account.backupTargets'))
  const measurementIds = new Set(measurements.map((m) => m.id))
  const tabs = checkAll(raw.tabs, isTab, t('account.backupTabs')).map((tab) => ({
    ...tab,
    selections: tab.selections.filter((s) => measurementIds.has(s.measurementId)),
  }))

  return {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: isString(raw.exportedAt) ? raw.exportedAt : '',
    devices,
    measurements,
    targets,
    tabs,
    eqPresets: raw.eqPresets === undefined ? [] : checkAll(raw.eqPresets, isEqPreset, 'EQ'),
    ear: parseEar(raw.ear),
  }
}

/** 백업 파일 이름. 예: klang-backup-2026-10-22.json */
export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `klang-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}
