// Windows PC 앱에서 다른 앱 소리에 EQ 걸기(시험, 2026-11-30. 웹 사이트에서는 끔).
// 브라우저는 다른 앱 소리를 직접 못 바꾸므로, Windows 소리를 무료 가상 장치 VB-CABLE로 보내고
//   CABLE Output(브라우저에는 마이크로 보임) → Web Audio EQ(피크 필터) → 고른 실제 장치(헤드폰·DAC)
// 로 돌려 내보낸다. 소리가 한 번 돌아가서 수십 ms 늦다(청음에는 괜찮음).
// 화면과 따로 두어서 EQ 화면을 떠나도 소리는 계속 나온다. 화면은 usePcEq()로 상태를 읽는다.
// 웹의 피크 필터(BiquadFilter 'peaking')는 Klang EQ 계산(eq.ts)과 같은 RBJ 공식이라 밴드 값을 그대로 넣는다.
import { useSyncExternalStore } from 'react'
import type { PhoneEqSettings } from './eqDevice'
import { minPhaseFir } from './firCurve'
import { FINE_GRID } from './similarity'
import { readPref, writePref } from './localPrefs'
import { t } from './i18n'
import { isPcApp } from './platform'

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
  /** EQ 소리를 실제로 내보내는 장치 이름(화면 표시: 엉뚱한 장치로 나가는지 확인용) */
  sinkName: string
  /** [소리 확인] 중(삐 소리 + 들어오는 소리 막대, 약 8초) */
  testing: boolean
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
  sinkName: '',
  testing: false,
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

/** 쓸 수 있는지: Windows PC 앱에서만(웹 사이트는 EQ 파일을 만들어 넘기는 용도). 마이크 입력과 출력 장치 고르기가 될 때 */
export function pcEqSupported(): boolean {
  return (
    isPcApp() &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof AudioContext !== 'undefined' &&
    'setSinkId' in AudioContext.prototype
  )
}

/**
 * EQ 소리를 내보낼 장치 id. 직접 고른 실제 장치면 그것, "자동"(빈 값)·"기본 장치"·CABLE이면
 * 켜기 전 원래 장치(originalName, Windows가 알려 준 이름)와 이름이 같은 장치. 못 찾으면 null.
 * (켜면 Windows 기본 출력이 CABLE로 바뀌어서 "기본 장치"로 내보내면 소리가 다시 CABLE로 들어와 돈다)
 */
export function pickSinkId(
  outputs: { deviceId: string; label: string }[],
  chosenId: string,
  originalName: string,
): string | null {
  const real = (d: { deviceId: string; label: string }) =>
    d.deviceId !== 'default' && d.deviceId !== 'communications' && !/CABLE Input/i.test(d.label)
  const chosen = outputs.find((d) => d.deviceId === chosenId)
  if (chosen && real(chosen)) return chosen.deviceId
  // 크롬 계열은 USB 장치 이름 뒤에 " (31b2:0011)" 같은 장치 번호를 붙인다 → 떼고 비교
  const norm = (name: string) => name.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim().toLowerCase()
  const want = norm(originalName)
  const match = outputs.find((d) => real(d) && norm(d.label) === want)
  return match?.deviceId ?? null
}

/** 소리 크기(dBFS, 실효값). 아주 조용하면 -100 */
export function levelDb(samples: Float32Array): number {
  let sum = 0
  for (const v of samples) sum += v * v
  const rms = Math.sqrt(sum / Math.max(1, samples.length))
  return rms < 1e-5 ? -100 : 20 * Math.log10(rms)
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
    // CABLE Input으로 내보내면 소리가 다시 들어와 끝없이 돈다 → 목록에서 뺀다.
    // "기본 장치"도 뺀다: 켜면 기본 출력이 CABLE로 바뀌어 같은 문제가 생김(대신 화면의 "자동" = 켜기 전 원래 장치)
    const outputs = all.filter(
      (d) => d.kind === 'audiooutput' && d.deviceId !== 'communications' && d.deviceId !== 'default' && !isCableInput(d),
    )
    const patch: Partial<PcEqState> = { inputs, outputs, error: '' }
    // 처음이거나 고른 장치가 없어졌으면: 받는 쪽은 CABLE Output을, 내보내는 쪽은 기본 장치를 고른다
    if (!inputs.some((d) => d.deviceId === state.inputId)) patch.inputId = inputs.find(isCableOutput)?.deviceId ?? ''
    if (state.outputId && !outputs.some((d) => d.deviceId === state.outputId)) patch.outputId = ''
    set(patch)
  } catch (err) {
    set({ error: permissionText(err) })
  }
}

function permissionText(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return t('pc.eng.micBlocked')
  if (name === 'NotFoundError') return t('pc.eng.noInputDevice')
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
    const sink = pickSinkId(state.outputs, id, originalName) ?? ''
    set({ sinkName: state.outputs.find((d) => d.deviceId === sink)?.label ?? sink })
    ctx.setSinkId(sink).catch((err: unknown) => set({ error: t('pc.eng.sinkChangeFailed', { error: err instanceof Error ? err.message : String(err) }) }))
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
let lastEq: { id: string; name: string; eq: PhoneEqSettings } | null = null
/** 켜기 전 Windows 기본 출력 이름(PC 앱이 알려 줌). "자동" 내보내기 장치 */
let originalName = ''
let analyser: AnalyserNode | null = null
let levelTimer: ReturnType<typeof setInterval> | null = null

const dbToGain = (db: number) => Math.pow(10, db / 20)
/** Windows 기본 출력을 바꾼 뒤 소리 통로를 열기 전에 기다리는 시간 */
const SWITCH_SETTLE_MS = 400
/** 값을 바꿀 때 툭 튀지 않게 이 시간(초)에 걸쳐 옮긴다 */
const RAMP_S = 0.03

/** 곡선 그대로 걸 때의 컨볼버(필터 대신). 없으면 밴드(피크 필터)로 거는 중 */
let convolver: ConvolverNode | null = null
/** 지금 컨볼버에 넣은 곡선(같으면 다시 만들지 않음) */
let curveKey = ''

/**
 * 소리 줄을 다시 잇는다(처음, 필터 개수가 바뀔 때, 곡선 그대로 ↔ 밴드가 바뀔 때, 곡선이 바뀔 때).
 * 곡선이 있으면(EQ 화면의 자동 계산 직후, 폰과 같은 규칙) 목표 곡선을 최소 위상 임펄스 응답으로 만들어
 * 컨볼버로 그대로 걸고, 프리앰프는 곡선의 가장 큰 부스트만큼 낮춘다. 아니면 프리앰프 + 피크 필터
 */
function connectChain(eq: PhoneEqSettings) {
  if (!ctx || !source) return
  source.disconnect()
  preampNode?.disconnect()
  filterNodes.forEach((f) => f.disconnect())
  convolver?.disconnect()
  convolver = null
  filterNodes = []
  preampNode = ctx.createGain()
  let middle: AudioNode[]
  if (eq.curve) {
    preampNode.gain.value = dbToGain(-Math.max(0, ...eq.curve))
    convolver = ctx.createConvolver()
    convolver.normalize = false
    const fir = minPhaseFir(eq.curve, FINE_GRID, ctx.sampleRate)
    const buffer = ctx.createBuffer(1, fir.length, ctx.sampleRate)
    buffer.copyToChannel(fir, 0)
    convolver.buffer = buffer
    curveKey = eq.curve.join(',')
    middle = [convolver]
  } else {
    preampNode.gain.value = dbToGain(eq.preamp)
    filterNodes = eq.filters.map((f) => {
      const node = ctx!.createBiquadFilter()
      node.type = 'peaking'
      node.frequency.value = f.freq
      node.gain.value = f.gain
      node.Q.value = f.q
      return node
    })
    curveKey = ''
    middle = filterNodes
  }
  const chain: AudioNode[] = [source, preampNode, ...middle, ctx.destination]
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1])
  // 들어오는 소리 크기 재기(EQ 전, 소리 길에는 영향 없음)
  if (analyser) source.connect(analyser)
}

/** 이 EQ를 PC 소리에 건다(이미 켜져 있으면 값만 바꿔 끊김 없이) */
export async function applyPcEq(id: string, name: string, eq: PhoneEqSettings): Promise<void> {
  lastEq = { id, name, eq }
  if (state.running && ctx) {
    updateValues(eq)
    set({ applied: { id, name } })
    return
  }
  await restart()
}

/** 켜져 있을 때 값만 바꾸기(끊김 없음). 곡선 그대로 ↔ 밴드, 곡선 내용, 필터 개수가 바뀌면 줄을 다시 잇는다 */
function updateValues(eq: PhoneEqSettings) {
  if (!ctx || !preampNode) return
  if (eq.curve) {
    if (!convolver || eq.curve.join(',') !== curveKey) connectChain(eq)
    return
  }
  if (convolver || eq.filters.length !== filterNodes.length) {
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
    if (!state.inputId) throw new Error(t('pc.eng.pickInput'))
    if (input && !isCableOutput(input)) {
      // 실제 마이크를 고르면 내 목소리에 EQ가 걸려 나온다. 막지는 않고 알리기만
      console.warn('Input device is not CABLE Output', input.label)
    }
    // 1) Windows 기본 출력을 CABLE Input으로 먼저 바꾸고 원래 장치를 기억(src-tauri/src/winaudio.rs).
    //    소리 통로를 연 뒤에 바꾸면 막 열린 출력이 기본 장치 변경에 휘말려 소리가 안 나거나 끊겼다(2026-11-30 실사용).
    //    바뀐 게 자리 잡을 때까지 잠깐 기다린다
    const begin = await pcAudio<{ originalName: string }>('pc_audio_begin')
    originalName = begin.originalName
    await new Promise((r) => setTimeout(r, SWITCH_SETTLE_MS))
    const sink = pickSinkId(state.outputs, state.outputId, originalName)
    if (sink === null) throw new Error(t('pc.eng.sinkNotFound', { name: originalName }))
    // 2) CABLE Output 받기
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
    track.addEventListener('ended', () => void stopPcEq(t('pc.eng.inputLost')))
    const rate = track.getSettings().sampleRate
    // 3) 처음부터 내보낼 장치로 연다(기본 장치로 열었다가 옮기지 않음)
    const options = { latencyHint: 'interactive', sinkId: sink, ...(rate ? { sampleRate: rate } : {}) } as AudioContextOptions
    ctx = new AudioContext(options) as SinkAudioContext
    // sinkId를 만들 때 못 받는 엔진이면 따로 지정
    if ((ctx as SinkAudioContext & { sinkId?: string }).sinkId !== sink) await ctx.setSinkId(sink)
    source = ctx.createMediaStreamSource(stream)
    analyser = ctx.createAnalyser()
    analyser.fftSize = 2048
    connectChain(lastEq.eq)
    if (ctx.state === 'suspended') await ctx.resume()
    set({
      running: true,
      starting: false,
      applied: { id: lastEq.id, name: lastEq.name },
      latencyMs: Math.round(((ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0)) * 1000) || null,
      sinkName: state.outputs.find((d) => d.deviceId === sink)?.label ?? sink,
    })
  } catch (err) {
    await closeAudio()
    await pcAudio('pc_audio_end').catch(() => {})
    set({ running: false, starting: false, applied: null, error: permissionText(err) })
  }
}

async function closeAudio() {
  stopLevel()
  analyser = null
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  source = null
  preampNode = null
  filterNodes = []
  convolver = null
  curveKey = ''
  const c = ctx
  ctx = null
  if (c) await c.close().catch(() => {})
}

/** 끄기: EQ를 멈추고 Windows 기본 출력을 원래 장치로 되돌린다 */
export async function stopPcEq(error = ''): Promise<void> {
  lastEq = null
  await closeAudio()
  // Windows 기본 출력을 원래 장치로
  await pcAudio('pc_audio_end').catch((e) => (error ||= t('pc.eng.restoreFailed', { error: String(e) })))
  set({ running: false, starting: false, applied: null, latencyMs: null, sinkName: '', testing: false, error })
}

/** PC 앱(Rust) 명령 부르기. Tauri 부품은 PC 앱에서만 불러온다 */
async function pcAudio<T = void>(cmd: 'pc_audio_begin' | 'pc_audio_end'): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd)
}

// ---- 들어오는 소리 크기(레벨 미터) ----

export interface PcEqLevel {
  /** 지금 소리 크기(dBFS) */
  db: number
  /** 3초 넘게 거의 소리가 없음 → "소리가 안 들어와요" 안내 */
  quiet: boolean
}
/** 이보다 작으면 조용하다고 봄 */
const QUIET_DB = -60
const QUIET_MS = 3000
let level: PcEqLevel = { db: -100, quiet: false }
let quietSince = 0
const levelSubs = new Set<() => void>()

function startLevel() {
  stopLevel()
  quietSince = Date.now()
  const buf = new Float32Array(2048)
  levelTimer = setInterval(() => {
    if (!analyser) return
    analyser.getFloatTimeDomainData(buf)
    const db = levelDb(buf)
    if (db > QUIET_DB) quietSince = Date.now()
    level = { db, quiet: Date.now() - quietSince > QUIET_MS }
    levelSubs.forEach((n) => n())
  }, 100)
}

function stopLevel() {
  if (levelTimer) clearInterval(levelTimer)
  levelTimer = null
  level = { db: -100, quiet: false }
  levelSubs.forEach((n) => n())
}

const TEST_MS = 8000
let testTimer: ReturnType<typeof setTimeout> | null = null

/**
 * [소리 확인]: 켜져 있을 때 EQ 소리가 나가는 장치로 삐 소리(-20dBFS, 1kHz, 0.4초 두 번)를 내고,
 * 약 8초 동안 들어오는 소리 막대를 보여 준다. 삐 소리가 들리면 내보내기는 정상, 막대가 움직이면 받기도 정상
 */
export function testPcEq(): void {
  if (!ctx || !state.running) return
  const t = ctx.currentTime + 0.05
  for (const start of [t, t + 0.6]) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.frequency.value = 1000
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(0.1, start + 0.01)
    g.gain.setValueAtTime(0.1, start + 0.39)
    g.gain.linearRampToValueAtTime(0, start + 0.4)
    osc.connect(g).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.41)
  }
  startLevel()
  set({ testing: true })
  if (testTimer) clearTimeout(testTimer)
  testTimer = setTimeout(() => {
    testTimer = null
    stopLevel()
    set({ testing: false })
  }, TEST_MS)
}

/** 레벨 미터용(0.1초마다 바뀌어서 다른 상태와 따로) */
export function usePcEqLevel(): PcEqLevel {
  return useSyncExternalStore(
    (n) => {
      levelSubs.add(n)
      return () => levelSubs.delete(n)
    },
    () => level,
  )
}
