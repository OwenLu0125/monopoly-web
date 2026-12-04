import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { formatMoney } from '../game/format'
import { reduceMotion } from '../hooks/feedback'
import type { Celebration } from '../hooks/feedback'

export function Balance({ amount, settling }: { amount: number; settling: boolean }) {
  const displayed = useRef(amount)
  const target = useRef(amount)
  const sequence = useRef(0)
  const [value, setValue] = useState(amount)
  const [change, setChange] = useState({ amount: 0, id: 0 })

  useLayoutEffect(() => {
    if (settling) return
    const delta = amount - target.current
    target.current = amount
    if (delta) setChange({ amount: delta, id: ++sequence.current })
    if (displayed.current === amount) return
    if (reduceMotion()) {
      displayed.current = amount
      setValue(amount)
      return
    }
    const from = displayed.current
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 495)
      displayed.current = Math.round(from + (amount - from) * (1 - (1 - progress) ** 3))
      setValue(displayed.current)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [amount, settling])

  useEffect(() => {
    if (!change.amount) return
    const timer = window.setTimeout(() => setChange({ amount: 0, id: change.id }), 1400)
    return () => window.clearTimeout(timer)
  }, [change])

  return <b className="money" aria-label={formatMoney(amount)}>
    <span aria-hidden="true">{formatMoney(value)}</span>
    {change.amount !== 0 && <MoneyPopup key={change.id} amount={change.amount} />}
  </b>
}

export function MoneyPopup({ amount }: { amount: number }) {
  return <span aria-hidden="true" className={`balance-pop ${amount > 0 ? 'gain' : 'loss'}`}>
    {amount > 0 ? '+' : '−'}{formatMoney(Math.abs(amount))}
  </span>
}

const colors = ['#f6ca78', '#83efe0', '#fcac87', '#f9f0d3']
// Evenly distribute directions without consuming the game's RNG.
export function Burst({ event }: { event: Celebration }) {
  return <span className={`burst ${event.large ? 'burst-large' : ''}`} aria-hidden="true">
    {Array.from({ length: event.large ? 32 : 14 }, (_, index) => {
      const angle = index * 2.39996
      const distance = (event.large ? 96 : 56) + (index * 19 % 52)
      return <i key={index} style={{
        '--dx': `${Math.cos(angle) * distance}px`,
        '--dy': `${Math.sin(angle) * distance}px`,
        '--angle': `${index * 73}deg`,
        '--wait': `${(index % 6) * 18}ms`,
        backgroundColor: colors[index % colors.length],
      } as CSSProperties} />
    })}
  </span>
}
