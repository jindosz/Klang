// 목표 EQ 곡선(dB) → 최소 위상 임펄스 응답(FIR). PC 앱 "곡선 그대로"(Web Audio ConvolverNode)에 쓴다. 순수 함수.
// 폰은 127밴드라 곡선을 그대로 걸 수 있는데, PC는 피크 필터 10~20개로만 걸던 것을 곡선 그대로 걸려고.
// 최소 위상: 같은 크기 응답을 가진 필터 중 소리가 가장 빨리 나오는 것(선형 위상처럼 수십 ms 늦어지지 않음).
// 방법(켑스트럼): 원하는 크기 |H| → log|H|를 역FFT(켑스트럼) → 뒤쪽 절반을 앞쪽으로 접기 → FFT → exp → 역FFT

/** FFT 크기(주파수 칸 개수). 48kHz에서 약 5.9Hz 간격 */
const FFT_SIZE = 8192
/** 남길 임펄스 길이(샘플). 48kHz에서 약 85ms: 20Hz 근처까지 담기에 충분 */
const FIR_LENGTH = 4096

/** 제자리 복소 FFT(radix-2). inverse면 역변환(1/N 포함) */
function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * cr - im[b] * ci
        const ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
  }
}

/** grid(로그 간격 주파수) 위의 곡선을 주파수 f에서 읽기(로그 주파수 직선 보간, 범위 밖은 끝 값) */
function curveAt(curve: number[], grid: number[], f: number): number {
  if (f <= grid[0]) return curve[0] ?? 0
  const last = grid.length - 1
  if (f >= grid[last]) return curve[last] ?? 0
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (grid[mid] <= f) lo = mid
    else hi = mid
  }
  const t = Math.log(f / grid[lo]) / Math.log(grid[hi] / grid[lo])
  return (curve[lo] ?? 0) * (1 - t) + (curve[hi] ?? 0) * t
}

/** 목표 곡선(dB, grid 위) → 최소 위상 임펄스 응답 */
export function minPhaseFir(curve: number[], grid: number[], sampleRate: number): Float32Array<ArrayBuffer> {
  const n = FFT_SIZE
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  // 1) 원하는 크기의 자연로그(양·음 주파수 대칭)
  for (let k = 0; k <= n / 2; k++) {
    const db = curveAt(curve, grid, (k * sampleRate) / n)
    const lnMag = (db / 20) * Math.LN10
    re[k] = lnMag
    if (k > 0 && k < n / 2) re[n - k] = lnMag
  }
  // 2) 켑스트럼
  fft(re, im, true)
  // 3) 접기: 앞쪽은 2배, 뒤쪽은 0(0번·가운데는 그대로) → 최소 위상
  for (let k = 1; k < n / 2; k++) {
    re[k] *= 2
    im[k] *= 2
  }
  for (let k = n / 2 + 1; k < n; k++) {
    re[k] = 0
    im[k] = 0
  }
  // 4) 다시 주파수로 → exp(복소)
  fft(re, im)
  for (let k = 0; k < n; k++) {
    const mag = Math.exp(re[k])
    const ph = im[k]
    re[k] = mag * Math.cos(ph)
    im[k] = mag * Math.sin(ph)
  }
  // 5) 시간으로 → 앞쪽만 남기고 끝을 부드럽게(잘린 자리에서 생기는 물결을 줄임)
  fft(re, im, true)
  const out = new Float32Array(FIR_LENGTH)
  const fade = FIR_LENGTH / 8
  for (let i = 0; i < FIR_LENGTH; i++) {
    const w = i < FIR_LENGTH - fade ? 1 : 0.5 * (1 + Math.cos((Math.PI * (i - (FIR_LENGTH - fade))) / fade))
    out[i] = re[i] * w
  }
  return out
}

/** 임펄스 응답의 주파수 f에서 크기(dB). 확인·시험용 */
export function firResponseDb(fir: Float32Array, sampleRate: number, f: number): number {
  let r = 0
  let i = 0
  const w = (2 * Math.PI * f) / sampleRate
  for (let t = 0; t < fir.length; t++) {
    r += fir[t] * Math.cos(w * t)
    i -= fir[t] * Math.sin(w * t)
  }
  return 20 * Math.log10(Math.hypot(r, i))
}
