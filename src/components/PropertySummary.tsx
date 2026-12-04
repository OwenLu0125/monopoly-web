import { RAILROAD_RENT, isOwnable } from '../game/board'
import { buildingLabel, formatMoney } from '../game/format'
import { calculateRent } from '../game/logic'
import type { GameState, OwnableSpace, Space } from '../game/types'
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

export function RentDetails({ space }: { space: OwnableSpace }) {
  const rows = space.kind === 'railroad'
    ? RAILROAD_RENT.slice(1).map((rent, index) => [`持有 ${index + 1} 條鐵路`, formatMoney(rent)])
    : space.kind === 'utility'
      ? [['持有一家', '骰點 × 4'], ['持有兩家', '骰點 × 10'], ['機會卡送達', '骰點 × 10']]
      : ['空地', '一棟房屋', '兩棟房屋', '三棟房屋', '四棟房屋', '旅館'].map((label, index) =>
        [label, formatMoney(space.rents[index] ?? 0)])

  return <>
    <table className="rent-table" aria-label="租金明細">
      <tbody>
        {rows.map(([label, rent]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{rent}</td>
          </tr>
        ))}
      </tbody>
    </table>
    {space.kind === 'property' && <p className="rent-note">同色全收且未蓋房、未抵押時，空地租金加倍。</p>}
  </>
}
