// 화면에 보여줄 한글 이름표. 선택 상자(select)의 선택지로도 쓴다.
import { t } from './i18n'
import type { Acoustic, Channel, Codec, Connection, Device, DeviceCategory, Measurement, Rig } from './types'

export const categoryLabels: Record<DeviceCategory, string> = {
  headphone: t('common.headphone'),
  iem: t('common.iem'),
}

export const rigLabels: Record<Rig, string> = {
  '5128': 'B&K 5128',
  '711': 'IEC 711',
  gras: 'GRAS',
  other: t('device.rigOther'),
}

export const channelLabels: Record<Channel, string> = {
  avg: t('device.chAvg'),
  L: t('device.chL'),
  R: t('device.chR'),
}

export const connectionLabels: Record<Connection, string> = {
  wired: t('device.connWired'),
  wireless: t('device.connWireless'),
  both: t('device.connBoth'),
}

export const acousticLabels: Record<Acoustic, string> = {
  open: t('device.acOpen'),
  'semi-open': t('device.acSemi'),
  closed: t('device.acClosed'),
}

/** 코덱 목록(선택지 순서: 기본 → 고음질) */
export const CODECS: Codec[] = ['SBC', 'AAC', 'aptX', 'aptX HD', 'aptX Adaptive', 'aptX Lossless', 'LDAC', 'LHDC', 'LC3']

/** 특징 값 묶음(기기에 저장된 값이나 추정값) */
export type Specs = Pick<Device, 'connection' | 'acoustic' | 'anc' | 'codecs'>

/** 기기 특징을 짧은 태그 목록으로. 예: ["무선", "밀폐형", "ANC", "SBC/AAC/LDAC"] */
export function specTags(d: Specs): string[] {
  const tags: string[] = []
  if (d.connection) tags.push(connectionLabels[d.connection])
  if (d.acoustic) tags.push(acousticLabels[d.acoustic])
  if (d.anc) tags.push('ANC') // 유선 ANC 헤드폰도 있다(예: Bose QC15)
  if (d.connection && d.connection !== 'wired' && d.codecs?.length) tags.push(d.codecs.join('/'))
  return tags
}

/** 기기에 특징이 하나라도 입력돼 있는지 */
export function hasSpecs(d: Specs): boolean {
  return !!(d.connection || d.acoustic || d.anc || d.codecs?.length)
}

/** 측정치 출처를 사람이 읽기 좋게. 'local'은 "직접 업로드" */
export function sourceLabel(source: string): string {
  return source === 'local' ? t('device.sourceLocal') : source
}

/** 같은 기기의 측정치끼리 구분하는 짧은 이름: 구성이 있으면 구성, 없으면 출처 */
export function measurementLabel(m: Measurement): string {
  return m.variant || sourceLabel(m.source)
}
