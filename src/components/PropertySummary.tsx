import { useLanguage } from '../i18n/Language'
import { RAILROAD_RENT, isOwnable } from '../game/board'
import { buildingLabel, formatMoney } from '../game/format'
import { calculateRent } from '../game/logic'
import type { GameState, OwnableSpace, Space } from '../game/types'
import { Piece } from './Artwork'

export function PropertySummary({ game, space }: { game: GameState; space: Space }) {
  const { t, language } = useLanguage()
  if (!isOwnable(space)) return null
  const own = game.ownership[space.id]
  const owner = game.players.find(({ id }) => id === own?.ownerId)
  const rent = calculateRent(game, space.id, 1)
  const rentLabel = owner
    ? space.kind === 'utility' && !own?.mortgaged ? t('骰點 × %0', rent) : formatMoney(rent)
    : space.kind === 'utility' ? t('骰點 × 4 起') : formatMoney(space.kind === 'railroad' ? RAILROAD_RENT[1] : space.rents[0])

  return <div className="property-summary">
    <div className="property-owner">
      {owner ? <><Piece token={owner.token} /><strong>{owner.name}</strong></> : <strong>{t('待售 · %0', formatMoney(space.price))}</strong>}
      {owner && <span>{own?.mortgaged ? t('抵押中') : t('未抵押')}</span>}
    </div>
    <div>{owner ? t('目前租金') : t('基本租金')} {rentLabel}{space.kind === 'property' && <> · {own?.buildings === 5 ? t('旅館 ×1') : buildingLabel(own?.buildings ?? 0, language)}</>}</div>
  </div>
}

export function RentDetails({ space }: { space: OwnableSpace }) {
  const { t } = useLanguage()
  const rows = space.kind === 'railroad'
    ? RAILROAD_RENT.slice(1).map((rent, index) => [t('持有 %0 條鐵路', index + 1), formatMoney(rent)])
    : space.kind === 'utility'
      ? [[t('持有一家'), t('骰點 × 4')], [t('持有兩家'), t('骰點 × 10')], [t('機會卡送達'), t('骰點 × 10')]]
      : [t('空地'), t('一棟房屋'), t('兩棟房屋'), t('三棟房屋'), t('四棟房屋'), t('旅館')].map((label, index) =>
        [label, formatMoney(space.rents[index] ?? 0)])

  return <>
    <table className="rent-table" aria-label={t('租金明細')}>
      <tbody>
        {rows.map(([label, rent]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{rent}</td>
          </tr>
        ))}
      </tbody>
    </table>
    {space.kind === 'property' && <p className="rent-note">{t('同色全收且未蓋房、未抵押時，空地租金加倍。')}</p>}
  </>
}
