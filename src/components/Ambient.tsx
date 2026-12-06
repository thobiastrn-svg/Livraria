import { memo } from 'react'

// fixed pseudo-random layout so the scene is the same on every visit
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

const MOTES = Array.from({ length: 22 }, (_, i) => ({
  left: 28 + rand(i, 1) * 70,
  top: rand(i, 2) * 92,
  size: 1.5 + rand(i, 3) * 1.6,
  dur: 14 + rand(i, 4) * 10,
  delay: -rand(i, 5) * 24,
  dx: Math.round(rand(i, 6) * 60 - 30),
  dy: Math.round(rand(i, 7) * 120 - 60),
}))

const FIREFLIES = Array.from({ length: 8 }, (_, i) => ({
  left: 4 + rand(i, 11) * 90,
  top: 16 + rand(i, 12) * 76,
  dur: 6 + rand(i, 13) * 5,
  delay: -rand(i, 14) * 10,
  blink: 2.2 + rand(i, 15) * 1.8,
  blinkDelay: -rand(i, 16) * 4,
}))

/** The room around the pages: a beam of daylight with dust (light) or a lamp and fireflies (dark). */
export const Ambient = memo(function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="amb-day">
        <div className="amb-beam" />
        {MOTES.map((m, i) => (
          <i
            key={i}
            className="amb-mote"
            style={{ left: `${m.left}%`, top: `${m.top}%`, width: m.size, height: m.size, animationDuration: `${m.dur}s`, animationDelay: `${m.delay}s`, ['--dx' as string]: `${m.dx}px`, ['--dy' as string]: `${m.dy}px` }}
          />
        ))}
      </div>
      <div className="amb-night">
        <div className="amb-lamp" />
        {FIREFLIES.map((f, i) => (
          <span key={i} className="amb-fly" style={{ left: `${f.left}%`, top: `${f.top}%`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}>
            <i style={{ animationDuration: `${f.blink}s`, animationDelay: `${f.blinkDelay}s` }} />
          </span>
        ))}
      </div>
    </div>
  )
})
