import { useLanguage } from '../i18n/Language'
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[1, 1]],
  2: [[0, 2], [2, 0]],
  3: [[0, 2], [1, 1], [2, 0]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
}

function Die({ value }: { value: number | null }) {
  const { t } = useLanguage()
  const faces = value ? [value, 7 - value, ...[1, 2, 3, 4, 5, 6].filter((n) => n !== value && n !== 7 - value)] : [2, 5, 1, 6, 3, 4]
  return (
    <div className="die" role="img" aria-label={value ? t('%0 點', value) : t('尚未擲骰')}>
      {faces.map((face, index) => (
        <span className={`die-face face-${index}`} key={face} aria-hidden="true">
          {!value && index === 0 ? <i className="die-inlay" /> : (PIPS[face] ?? []).map(([row, column]) => <i key={`${row}-${column}`} style={{ gridRow: row + 1, gridColumn: column + 1 }} />)}
        </span>
      ))}
    </div>
  )
}

export function Dice({ dice, rolling }: { dice: [number, number] | null; rolling: boolean }) {
  return <div className={`dice-row ${rolling ? 'is-rolling' : ''}`}>
    <Die value={dice?.[0] ?? null} />
    <Die value={dice?.[1] ?? null} />
  </div>
}
