const PIPS: Record<number, Array<[number, number]>> = {
  1: [[1, 1]],
  2: [[0, 2], [2, 0]],
  3: [[0, 2], [1, 1], [2, 0]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
}

export function Die({ value }: { value: number | null }) {
  const pips = value ? PIPS[value] ?? [] : []
  return (
    <div className={`die ${value ? 'die-live' : 'die-ready'}`} role="img" aria-label={value ? `${value} 點` : '尚未擲骰'}>
      {!value && <span className="die-engraving" aria-hidden="true">◇</span>}
      {pips.map(([row, column]) => (
        <span key={`${row}-${column}`} style={{ gridRow: row + 1, gridColumn: column + 1 }} />
      ))}
    </div>
  )
}

export function Dice({ dice, stamp }: { dice: [number, number] | null; stamp: number }) {
  return (
    <div className="dice-row" key={stamp}>
      <Die value={dice?.[0] ?? null} />
      <Die value={dice?.[1] ?? null} />
    </div>
  )
}
