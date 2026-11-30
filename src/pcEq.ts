// PC(웹)에서 다른 앱 소리에 EQ 걸기(시험, 2026-11-30).
// 브라우저는 다른 앱 소리를 직접 못 바꾸므로, Windows 소리를 무료 가상 장치 VB-CABLE로 보내고
//   CABLE Output(브라우저에는 마이크로 보임) → Web Audio EQ(피크 필터) → 고른 실제 장치(헤드폰·DAC)
// 로 돌려 내보낸다. 소리가 한 번 돌아가서 수십 ms 늦다(청음에는 괜찮음).
// 화면과 따로 두어서 EQ 화면을 떠나도 소리는 계속 나온다. 화면은 usePcEq()로 상태를 읽는다.
// 웹의 피크 필터(BiquadFilter 'peaking')는 Klang EQ 계산(eq.ts)과 같은 RBJ 공식이라 밴드 값을 그대로 넣는다.
import { useSyncExternalStore } from 'react'
import type { EqSettings } from './eqExport'
import { readPref, writePref } from './localPrefs'
import { isAndroidApp } from './platform'

export interface PcEqState {
  running: boolean
  /** 켜는 중(장치 열기) */
  starting: boolean
  error: string
  /** 소리를 받을 장치(브라우저에는 마이크) */
  inputs: MediaDeviceInfo[]
  /** 내보낼 장치 */
  outputs: MediaDeviceInfo[]
  inputId: string
  outputId: string
  /** 걸어 둔 EQ(id·이름) */
  applied: { id: string; name: string } | null
  /** 브라우저가 알려 주는 지연(ms, 받는 쪽 지연은 빠져 있어 실제는 조금 더 길다) */
  latencyMs: number | null
}

const INPUT_KEY = 'pcEq.input'
const OUTPUT_KEY = 'pcEq.output'

let state: PcEqState = {
  running: false,
  starting: false,
  error: '',
  inputs: [],
  outputs: [],
  inputId: readPref<string>(INPUT_KEY, ''),
  outputId: readPref<string>(OUTPUT_KEY, ''),
  applied: null,
  latencyMs: null,
}
const subscribers = new Set<() => void>()
function set(patch: Partial<PcEqState>) {
  state = { ...state, ...patch }
  subscribers.forEach((n) => n())
}

export function usePcEq(): PcEqState {
  return useSyncExternalStore(
    (n) => {
      subscribers.add(n)
      return () => subscribers.delete(n)
    },
    () => state,
  )
}

/** 이 브라우저에서 쓸 수 있는지: PC 브라우저(폰 웹·안드로이드 앱 제외)이고, 마이크 입력과 출력 장치 고르기(크롬·엣지)가 될 때 */
export function pcEqSupported(): boolean {
  return (
    !isAndroidApp() &&
    typeof navigator !== 'undefined' &&
    !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof AudioContext !== 'undefined' &&
    'setSinkId' in AudioContext.prototype
  )
}

/** VB-CABLE 장치 이름 */
const isCableOutput = (d: MediaDeviceInfo) => /CABLE Output/i.test(d.label)
const isCableInput = (d: MediaDeviceInfo) => /CABLE Input/i.test(d.label)

/**
 * 장치 목록 새로 읽기. 브라우저는 마이크 권한을 받기 전엔 장치 이름을 숨겨서,
 * askPermission이면 마이크를 잠깐 열어 권한을 받은 뒤 다시 읽는다
 */
export async function refreshDevices(askPermission = false): Promise<void> {
  try {
    if (askPermission) {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      s.getTracks().forEach((t) => t.stop())
    }
    const all = await navigator.mediaDevices.enumerateDevices()
    const inputs = all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications')
    // CABLE Input으로 내보내면 소리가 다시 들어와 끝없이 돈다 → 목록에서 뺀다
    const outputs = all.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'communications' && !isCableInput(d))
    const patch: Partial<PcEqState> = { inputs, outputs, error: '' }
    // 처음이거나 고른 장치가 없어졌으면: 받는 쪽은 CABLE Output을, 내보내는 쪽은 기본 장치를 고른다
    if (!inputs.some((d) => d.deviceId === state.inputId)) patch.inputId = inputs.find(isCableOutput)?.deviceId ?? ''
    if (!outputs.some((d) => d.deviceId === state.outputId)) patch.outputId = outputs.find((d) => d.deviceId === 'default')?.deviceId ?? outputs[0]?.deviceId ?? ''
    set(patch)
  } catch (err) {
    set({ error: permissionText(err) })
  }
}

function permissionText(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return '마이크 권한이 막혀 있어요. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요'
  if (name === 'NotFoundError') return '받을 장치를 찾지 못했어요'
  return err instanceof Error ? err.message : String(err)
}

export function chooseInput(id: string): void {
  writePref(INPUT_KEY, id)
  set({ inputId: id })
  if (state.running && lastEq) void restart()
}

export function chooseOutput(id: string): void {
  writePref(OUTPUT_KEY, id)
  set({ outputId: id })
  if (ctx && state.running) {
    ctx.setSinkId(id).catch((err: unknown) => set({ error: `내보낼 장치를 바꾸지 못했어요: ${err instanceof Error ? err.message : err}` }))
  }
}

// ---- 소리 길 ----

/** 출력 장치 고르기(크롬 110+·엣지). 타입스크립트 기본 타입에는 아직 없어서 직접 적는다 */
type SinkAudioContext = AudioContext & { setSinkId(sinkId: string): Promise<void> }

let ctx: SinkAudioContext | null = null
let stream: MediaStream | null = null
let source: MediaStreamAudioSourceNode | null = null
let preampNode: GainNode | null = null
let filterNodes: BiquadFilterNode[] = []
let lastEq: { id: string; name: string; eq: EqSettings } | null = null

const dbToGain = (db: number) => Math.pow(10, db / 20)
/** 값을 바꿀 때 툭 튀지 않게 이 시간(초)에 걸쳐 옮긴다 */
const RAMP_S = 0.03

/** 필터 줄을 다시 잇는다(개수가 바뀔 때) */
function connectChain(eq: EqSettings) {
  if (!ctx || !source) return
  source.disconnect()
  preampNode?.disconnect()
  filterNodes.forEach((f) => f.disconnect())
  preampNode = ctx.createGain()
  preampNode.gain.value = dbToGain(eq.preamp)
  filterNodes = eq.filters.map((f) => {
    const node = ctx!.createBiquadFilter()
    node.type = 'peaking'
    node.frequency.value = f.freq
    node.gain.value = f.gain
    node.Q.value = f.q
    return node
  })
  const chain: AudioNode[] = [source, preampNode, ...filterNodes, ctx.destination]
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1])
}

/** 이 EQ를 PC 소리에 건다(이미 켜져 있으면 값만 바꿔 끊김 없이) */
export async function applyPcEq(id: string, name: string, eq: EqSettings): Promise<void> {
  lastEq = { id, name, eq }
  if (state.running && ctx) {
    updateValues(eq)
    set({ applied: { id, name } })
    return
  }
  await restart()
}

/** 켜져 있을 때 값만 바꾸기. 필터 개수가 달라졌으면 줄을 다시 잇는다(아주 짧게 끊길 수 있음) */
function updateValues(eq: EqSettings) {
  if (!ctx || !preampNode) return
  if (eq.filters.length !== filterNodes.length) {
    connectChain(eq)
    return
  }
  const t = ctx.currentTime
  preampNode.gain.setTargetAtTime(dbToGain(eq.preamp), t, RAMP_S)
  eq.filters.forEach((f, i) => {
    const node = filterNodes[i]
    node.frequency.setTargetAtTime(f.freq, t, RAMP_S)
    node.gain.setTargetAtTime(f.gain, t, RAMP_S)
    node.Q.setTargetAtTime(f.q, t, RAMP_S)
  })
}

async function restart(): Promise<void> {
  if (!lastEq) return
  await closeAudio()
  set({ starting: true, error: '' })
  try {
    const input = state.inputs.find((d) => d.deviceId === state.inputId)
    if (!state.inputId) throw new Error('받을 장치(CABLE Output)를 골라 주세요')
    if (input && !isCableOutput(input)) {
      // 실제 마이크를 고르면 내 목소리에 EQ가 걸려 나온다. 막지는 않고 알리기만
      console.warn('CABLE Output이 아닌 장치를 받는 쪽으로 골랐어요', input.label)
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: { exact: state.inputId },
        // 통화용 처리(메아리 제거·잡음 제거·자동 음량)를 끄지 않으면 음악이 뭉개진다
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 2 },
      },
    })
    const track = stream.getAudioTracks()[0]
    // 장치가 빠지면(케이블 제거 등) 멈추고 알린다
    track.addEventListener('ended', () => void stopPcEq('받는 장치가 끊겼어요'))
    const rate = track.getSettings().sampleRate
    ctx = new AudioContext({ latencyHint: 'interactive', ...(rate ? { sampleRate: rate } : {}) }) as SinkAudioContext
    if (state.outputId) await ctx.setSinkId(state.outputId)
    source = ctx.createMediaStreamSource(stream)
    connectChain(lastEq.eq)
    if (ctx.state === 'suspended') await ctx.resume()
    set({
      running: true,
      starting: false,
      applied: { id: lastEq.id, name: lastEq.name },
      latencyMs: Math.round(((ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0)) * 1000) || null,
    })
  } catch (err) {
    await closeAudio()
    set({ running: false, starting: false, applied: null, error: permissionText(err) })
  }
}

async function closeAudio() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  source = null
  preampNode = null
  filterNodes = []
  const c = ctx
  ctx = null
  if (c) await c.close().catch(() => {})
}

/** 끄기. Windows 출력이 아직 CABLE이면 소리가 안 나므로 화면에서 되돌리기를 안내한다 */
export async function stopPcEq(error = ''): Promise<void> {
  lastEq = null
  await closeAudio()
  set({ running: false, starting: false, applied: null, latencyMs: null, error })
}
