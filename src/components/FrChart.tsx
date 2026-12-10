// FR 곡선 그래프. Chart.js는 React용 라이브러리가 아니라서,
// <canvas> 요소를 useRef로 잡고 useEffect 안에서 직접 차트를 만들고 갱신한다.
import { useEffect, useRef } from 'react'
import {
  Chart,
  LinearScale,
  LineController,
  LineElement,
  LogarithmicScale,
  PointElement,
  Tooltip,
  type ChartDataset,
} from 'chart.js'
import { useResolvedTheme } from '../theme'
import { t } from '../i18n'

// Chart.js는 필요한 부품만 등록해서 쓴다(안 쓰는 기능은 번들에서 빠져 앱이 가벼워짐)
Chart.register(LineController, LineElement, PointElement, LinearScale, LogarithmicScale, Tooltip)

export interface ChartSeries {
  label: string
  /** 팔레트 색 순번. null이면 타깃 곡선(회색 점선) */
  colorIndex: number | null
  /** grid와 같은 길이의 dB 값. 값이 없는 칸은 null */
  values: (number | null)[]
}

interface Props {
  grid: number[]
  series: ChartSeries[]
  /** y축 제목. 예: "dB (1kHz = 0)" */
  yTitle: string
  /** 차이 그래프면 true: 툴팁 값에 +/- 부호를 붙인다 */
  signed?: boolean
  /** 바깥 상자에 더할 CSS 클래스 */
  className?: string
  /** 손으로 끌 수 있는 점(EQ 밴드: x = 주파수, y = 게인). 있으면 점을 그리고 끌기·휠을 받는다 */
  handles?: { x: number; y: number }[]
  /** 점을 끌 때(끈 자리의 주파수·dB) */
  onHandleDrag?: (index: number, x: number, y: number) => void
  /** 점 위에서 마우스 휠(deltaY: 위로 굴리면 음수) */
  onHandleWheel?: (index: number, deltaY: number) => void
  /** 세로축 범위 고정(점을 끌 때 축이 출렁이지 않게) */
  yRange?: [number, number]
}

/** 끌 수 있는 점 데이터셋 이름(툴팁에서 뺀다) */
const HANDLE_LABEL = '__handles'
/** 점을 잡았다고 보는 거리(px): 마우스는 촘촘하게, 손가락은 넉넉하게 */
const GRAB_PX = { mouse: 12, touch: 24 }

// 그래프 점 하나: x = 주파수(Hz), y = dB (값이 없으면 null)
type XY = { x: number; y: number | null }

const X_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]

function formatHz(hz: number): string {
  return hz >= 1000 ? `${+(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)}k` : `${Math.round(hz)}`
}

/** CSS 변수의 실제 색 값을 읽는다. canvas는 var(--series-0) 같은 CSS 문법을 모른다 */
function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** 손가락으로 본 값 표시가 사라지기까지(ms, 손가락을 뗀 뒤) */
const TOOLTIP_HIDE_MS = 1000

export function FrChart({ grid, series, yTitle, signed = false, className, handles, onHandleDrag, onHandleWheel, yRange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<Chart<'line', XY[]> | null>(null)
  // 테마(시스템 설정 또는 설정 팝업에서 고른 값)가 바뀌면 그래프 색을 다시 읽도록 쓴다
  const scheme = useResolvedTheme()
  // 끌기 처리는 처음 한 번 붙여 두는 이벤트에서 하므로, 최신 점·콜백을 ref로 넘긴다
  const handlesRef = useRef(handles)
  const dragCb = useRef(onHandleDrag)
  const wheelCb = useRef(onHandleWheel)
  const draggingRef = useRef(false)
  useEffect(() => {
    handlesRef.current = handles
    dragCb.current = onHandleDrag
    wheelCb.current = onHandleWheel
  })

  // 차트는 처음에 한 번 만들고, 화면이 사라질 때 없앤다
  useEffect(() => {
    const chart = new Chart<'line', XY[]>(canvasRef.current!, {
      type: 'line',
      data: { datasets: [] },
      options: {
        // 곡선이 바뀔 때 스르륵: 새로 넣은 곡선은 아래에서 올라오고, 정규화 등으로 값이 바뀐 곡선은 새 자리로 움직인다.
        // 움직임 줄이기 설정이면 끈다
        animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? false
          : { duration: 450, easing: 'easeOutCubic' },
        // 마우스를 올렸을 때(툴팁·점 표시)는 바로 반응하게
        transitions: { active: { animation: { duration: 0 } } },
        maintainAspectRatio: false, // 부모 요소 크기에 맞춰 늘어난다
        parsing: false,
        spanGaps: false,
        // 마우스를 올린 x 위치에서 모든 곡선의 값을 툴팁에 보여준다(모든 곡선이 같은 grid라 가능)
        interaction: { mode: 'index', intersect: false },
        elements: {
          line: { borderWidth: 2, tension: 0 },
          point: { radius: 0, hoverRadius: 4, hitRadius: 6 },
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 20,
            max: 20000,
            // 로그 축의 기본 눈금 대신 보기 좋은 값만 표시
            afterBuildTicks: (axis) => {
              axis.ticks = X_TICKS.map((value) => ({ value }))
            },
            ticks: { callback: (value) => formatHz(Number(value)), autoSkip: false, maxRotation: 0 },
          },
          y: { title: { display: true } },
        },
        plugins: {
          tooltip: {
            filter: (item) => item.dataset.label !== HANDLE_LABEL,
            callbacks: {
              title: (items) => `${formatHz(items[0].parsed.x ?? 0)}Hz`,
            },
          },
        },
      },
    })
    chartRef.current = chart

    // 손가락으로 눌러 본 값(툴팁)은 뗀 뒤에도 남아 있어서, 손가락을 떼고 1초 지나면 지운다(누르고 있는 동안은 그대로).
    // 길게 누르면 브라우저가 스크롤로 가져가 pointer 신호가 끊기는데(pointercancel) 차트는 touch 신호로 계속 툴팁을 그려서,
    // pointer와 touch 신호를 둘 다 본다. 마우스는 그래프 밖으로 나가면 원래 사라지니 그대로 둔다
    const canvas = canvasRef.current!
    let hideTimer: ReturnType<typeof setTimeout> | undefined
    const hide = () => {
      chart.setActiveElements([])
      chart.tooltip?.setActiveElements([], { x: 0, y: 0 })
      chart.update('none')
    }
    const press = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerType === 'mouse') return
      clearTimeout(hideTimer)
    }
    const release = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerType === 'mouse') return
      clearTimeout(hideTimer)
      hideTimer = setTimeout(hide, TOOLTIP_HIDE_MS)
    }
    // ---- 끌 수 있는 점(EQ 밴드) ----
    // 가장 가까운 점(잡을 수 있는 거리 안)의 순번, 없으면 -1
    const nearest = (e: PointerEvent | WheelEvent, grab: number) => {
      const list = handlesRef.current
      if (!list?.length) return -1
      const sx = chart.scales.x
      const sy = chart.scales.y
      let best = -1
      let bestDist = grab
      list.forEach((h, i) => {
        const d = Math.hypot(sx.getPixelForValue(h.x) - e.offsetX, sy.getPixelForValue(h.y) - e.offsetY)
        if (d <= bestDist) {
          best = i
          bestDist = d
        }
      })
      return best
    }
    let dragIndex = -1
    const dragTo = (e: PointerEvent) => {
      const x = chart.scales.x.getValueForPixel(e.offsetX)
      const y = chart.scales.y.getValueForPixel(e.offsetY)
      if (x !== undefined && y !== undefined) dragCb.current?.(dragIndex, x, y)
    }
    const handleDown = (e: PointerEvent) => {
      const i = nearest(e, e.pointerType === 'mouse' ? GRAB_PX.mouse : GRAB_PX.touch)
      if (i < 0) return
      dragIndex = i
      draggingRef.current = true
      canvas.setPointerCapture(e.pointerId)
      e.preventDefault()
      chart.setActiveElements([])
      chart.tooltip?.setActiveElements([], { x: 0, y: 0 })
    }
    const handleMove = (e: PointerEvent) => {
      if (dragIndex >= 0) {
        dragTo(e)
        return
      }
      // 마우스를 점 위에 올리면 잡을 수 있다는 손 모양
      if (e.pointerType === 'mouse' && handlesRef.current?.length) {
        canvas.style.cursor = nearest(e, GRAB_PX.mouse) >= 0 ? 'grab' : ''
      }
    }
    const handleUp = () => {
      dragIndex = -1
      draggingRef.current = false
    }
    const handleWheel = (e: WheelEvent) => {
      const i = nearest(e, GRAB_PX.mouse)
      if (i < 0 || !wheelCb.current) return
      e.preventDefault() // 점 위에서는 화면 대신 Q를 굴린다
      wheelCb.current(i, e.deltaY)
    }
    canvas.addEventListener('pointerdown', handleDown)
    canvas.addEventListener('pointermove', handleMove)
    canvas.addEventListener('pointerup', handleUp)
    canvas.addEventListener('pointercancel', handleUp)
    canvas.addEventListener('wheel', handleWheel, { passive: false })

    const pressEvents = ['pointerdown', 'touchstart']
    const releaseEvents = ['pointerup', 'pointercancel', 'touchend', 'touchcancel']
    pressEvents.forEach((t) => canvas.addEventListener(t, press, { passive: true }))
    releaseEvents.forEach((t) => canvas.addEventListener(t, release, { passive: true }))
    return () => {
      clearTimeout(hideTimer)
      pressEvents.forEach((t) => canvas.removeEventListener(t, press))
      canvas.removeEventListener('pointerdown', handleDown)
      canvas.removeEventListener('pointermove', handleMove)
      canvas.removeEventListener('pointerup', handleUp)
      canvas.removeEventListener('pointercancel', handleUp)
      canvas.removeEventListener('wheel', handleWheel)
      releaseEvents.forEach((t) => canvas.removeEventListener(t, release))
      chart.destroy()
    }
  }, [])

  // 데이터·색·테마가 바뀔 때마다 차트 내용을 갱신한다
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const text = cssVar('--muted')
    const gridLine = cssVar('--border')

    // 같은 곡선(이름+색)은 같은 데이터 객체를 계속 쓴다. Chart.js는 객체가 같으면 "같은 곡선"으로 보고
    // 바뀐 값만 움직이며, 새 객체는 새 곡선으로 보고 아래에서 올라오게 그린다.
    // (매번 새 객체를 만들면 곡선 하나를 뺄 때 다른 곡선들이 순서대로 밀려 엉뚱하게 움직인다)
    const previous = new Map(chart.data.datasets.map((d) => [datasetKey(d.label, d.order), d]))
    chart.data.datasets = series.map((s): ChartDataset<'line', XY[]> => {
      const order = s.colorIndex === null ? 1 : 0
      const dataset = previous.get(datasetKey(s.label, order)) ?? { label: s.label, data: [] }
      return Object.assign(dataset, {
        label: s.label,
        data: grid.map((x, i) => ({ x, y: s.values[i] })),
        borderColor: s.colorIndex === null ? text : cssVar(`--series-${s.colorIndex}`),
        backgroundColor: s.colorIndex === null ? text : cssVar(`--series-${s.colorIndex}`),
        // 타깃은 점선([선 길이, 빈칸 길이])으로 그리고, 기기 곡선보다 뒤(order가 클수록 뒤)에 둔다
        borderDash: s.colorIndex === null ? [6, 4] : [],
        order,
      })
    })

    // 끌 수 있는 점(EQ 밴드): 선 없이 큰 점만, 곡선들 위에
    if (handles?.length) {
      const dataset = previous.get(datasetKey(HANDLE_LABEL, -1)) ?? { label: HANDLE_LABEL, data: [] }
      const accent = cssVar('--accent')
      chart.data.datasets.push(
        Object.assign(dataset, {
          label: HANDLE_LABEL,
          data: handles.map((h) => ({ x: h.x, y: h.y })),
          showLine: false,
          pointRadius: 6,
          pointHoverRadius: 8,
          pointHitRadius: 0,
          pointBackgroundColor: accent,
          pointBorderColor: cssVar('--card') || '#fff',
          pointBorderWidth: 2,
          borderColor: accent,
          order: -1,
        }),
      )
    }

    const { x, y } = chart.options.scales!
    for (const axis of [x!, y!]) {
      axis.grid = { color: gridLine }
      axis.border = { color: gridLine }
      axis.ticks = { ...axis.ticks, color: text }
    }
    y!.title = { display: true, text: yTitle, color: text }
    y!.min = yRange?.[0]
    y!.max = yRange?.[1]
    chart.options.plugins!.tooltip!.callbacks!.label = (item) => {
      const v = item.parsed.y ?? 0
      return ` ${item.dataset.label}: ${signed && v > 0 ? '+' : ''}${v.toFixed(1)} dB`
    }
    // 끄는 동안은 애니메이션 없이 바로(손을 따라오게)
    chart.update(draggingRef.current ? 'none' : undefined)
  }, [grid, series, yTitle, signed, scheme, handles, yRange])

  return (
    <div className={className ? `chart-box ${className}` : 'chart-box'}>
      {/* 점을 끌 수 있으면 손가락으로 끌 때 화면이 스크롤되지 않게 */}
      <canvas ref={canvasRef} role="img" aria-label={t('compare.chartLabel')} style={handles?.length ? { touchAction: 'none' } : undefined} />
    </div>
  )
}

/** 곡선을 알아보는 열쇠: 이름 + 앞뒤 순서(타깃 여부) */
function datasetKey(label: string | undefined, order: number | undefined): string {
  return `${order ?? 0}|${label ?? ''}`
}
