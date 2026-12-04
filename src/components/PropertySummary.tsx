import { RAILROAD_RENT, isOwnable } from '../game/board'
import { buildingLabel, formatMoney } from '../game/format'
import { calculateRent } from '../game/logic'
import type { GameState, Space } from '../game/types'
import { Piece } from './Artwork'

export function PropertySummary({ game, space }: { game: GameState; space: Space }) {
  if (!isOwnable(space)) return null
  const own = game.ownership[space.id]
  const owner = game.players.find(({ id }) => id === own?.ownerId)
  const rent = calculateRent(game, space.id, 1)
  const rentLabel = owner
    ? space.kind === 'utility' && !own?.mortgaged ? `骰點 × ${rent}` : formatMoney(rent)
    : space.kind === 'utility' ? '骰點 × 4 起' : formatMoney(space.kind === 'railroad' ? RAILROAD_RENT[1] : space.rents[0])

  return <div className="property-summary">
    <div className="property-owner">
      {owner ? <><Piece token={owner.token} /><strong>{owner.name}</strong></> : <strong>待售 · {formatMoney(space.price)}</strong>}
      {owner && <span>{own?.mortgaged ? '抵押中' : '未抵押'}</span>}
    </div>
    <div>{owner ? '目前租金' : '基本租金'} {rentLabel}{space.kind === 'property' && <> · {own?.buildings === 5 ? '旅館 ×1' : buildingLabel(own?.buildings ?? 0)}</>}</div>
  </div>
}
