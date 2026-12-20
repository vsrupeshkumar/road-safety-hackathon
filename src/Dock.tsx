import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { Activity, Clapperboard, Navigation, TriangleAlert } from 'lucide-react'

export const pages = ['Ride monitor', 'Hazard desk', 'Event log', 'Live ride']
const labels = ['Ride', 'Hazards', 'Events', 'Live GPS', 'Play film']
const icons = [null, TriangleAlert, Activity, Navigation, Clapperboard]
export function Tile({ item }: { item: number }) {
  const Icon = icons[item]
  return (
    <span className="tile" data-tile={item} aria-hidden="true">
      {Icon ? (
        <Icon fill={item === 3 ? 'currentColor' : 'none'} />
      ) : (
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeLinecap="round">
          <title>Speedometer</title>
          <path d="M6 30a17 17 0 1 1 28 0" strokeWidth="3.5" />
          <path d="M10 15l2 2m8-7v3m9 1-9 10m-12-1h2m20 0h2" strokeWidth="2.5" />
          <circle cx="20" cy="24" r="3.6" fill="currentColor" stroke="none" />
        </svg>
      )}
    </span>
  )
}
export function Dock({
  page,
  go,
  film,
}: {
  page: number
  go: (n: number) => void
  film: () => void
}) {
  const tray = useRef<HTMLElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const place = () => {
      const active = tray.current?.querySelectorAll('button')[page]
      const m = mark.current
      if (!active || !m) return
      m.style.width = `${active.offsetWidth}px`
      m.style.height = `${active.offsetHeight}px`
      m.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`
      m.dataset.ready = ''
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [page])
  const lift = (event?: PointerEvent<HTMLElement>) => {
    if (event?.pointerType === 'touch') return
    for (const button of tray.current?.querySelectorAll('button') ?? []) {
      const { left, width } = button.getBoundingClientRect()
      const distance = event ? Math.abs(event.clientX - left - width / 2) : Infinity
      const strength = Math.max(0, 1 - distance / (width * 1.55)) ** 2
      button.style.setProperty('--lift-icon', String(strength))
    }
  }
  return (
    <nav
      className="dock"
      aria-label="RoadRelay"
      ref={tray}
      onPointerMove={lift}
      onPointerLeave={() => lift()}
    >
      <span className="dockMark" ref={mark} aria-hidden="true" />
      {labels.map((label, i) => (
        <button
          type="button"
          key={label}
          aria-current={page === i ? 'page' : undefined}
          aria-label={pages[i] ?? label}
          onClick={() => (i === 4 ? film() : go(i))}
        >
          <Tile item={i} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
