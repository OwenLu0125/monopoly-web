import { useLanguage } from '../i18n/Language'
import { BOARD, COLOR_META, isOwnable, spaceAt } from '../game/board'
import { buildingLabel, formatMoney, paymentReason } from '../game/format'
import { canCoverDebt, playerById } from '../game/logic'
import { canStartTrade, humanManagingActorId, managingActorId, tileActionReason } from '../game/tileActions'
import { Piece, PLAYER_COLORS } from './Artwork'
import { Balance } from './Effects'
import type { Action, GameState, Player } from '../game/types'
import { useEffect, useRef } from 'react'

function PropertyGroups({ game, player }: { game: GameState; player: Player }) {
  const { t } = useLanguage()
  const groups = new Map<string, { color: string; properties: { id: number; name: string }[] }>()
  for (const space of BOARD) {
    if (!isOwnable(space) || game.ownership[space.id]?.ownerId !== player.id) continue
    const group = space.kind === 'property' ? COLOR_META[space.color]
      : space.kind === 'railroad' ? { label: '鐵路', hex: '#aabdd4' }
      : { label: '公用事業', hex: '#70d5d2' }
    const entry = groups.get(group.label) ?? { color: group.hex, properties: [] }
    entry.properties.push({ id: space.id, name: t(space.shortName) })
    groups.set(group.label, entry)
  }

  return <span className="property-groups" id={`properties-${player.id}`}>
    {[...groups].map(([label, { color, properties }]) => (
      <span key={label} className="property-group">
        <span className="group-label">{t(label)}</span>
        {properties.map(({ id, name }) => (
          <span key={id} className="property-chip" style={{ borderInlineStartColor: color }}>
            {name}{game.ownership[id]?.mortgaged && t(' · 抵押')}
          </span>
        ))}
      </span>
    ))}
  </span>
}

export function Sidebar({
  game,
  animating,
  savedAt,
  highlight,
  onHighlight,
  onAction,
  onTrade,
  onSelect,
}: {
  game: GameState
  animating: boolean
  savedAt: number | null
  highlight: string | null
  onHighlight: (id: string) => void
  onAction: (action: Action) => void
  onTrade: () => void
  onSelect: (id: number) => void
}) {
  const { t, language } = useLanguage()
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = logRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [game.log.length, language])

  const managerId = managingActorId(game)
  const manager = managerId ? playerById(game, managerId) : null
  const debt = game.pending?.type === 'debt' ? game.pending : null
  const canManage = humanManagingActorId(game, animating) !== null
  const owned = manager
    ? Object.keys(game.ownership)
        .map(Number)
        .filter((id) => game.ownership[id]?.ownerId === manager.id)
        .sort((a, b) => a - b)
    : []

  return (
    <aside className="sidebar">
      <div className="side-tools">
        <button type="button" className="btn ghost" onClick={onTrade} disabled={!canStartTrade(game, animating)}>
          {t('提案交易')}
        </button>
        <span className="save-flag">{savedAt ? t('已自動存檔') : t('尚未存檔')}</span>
      </div>

      {debt && (
        <section className="panel debt-panel">
          <h2>{t('需要籌款')}</h2>
          <p>
            {t('%0 須支付 %1（%2）%3。', playerById(game, debt.debtorId).name, formatMoney(debt.amount), paymentReason(debt.reason), debt.creditorId === 'bank' ? t('給銀行') : t('給 %0', playerById(game, debt.creditorId).name))}
          </p>
          {canManage && debt.debtorId === manager?.id && (
            <div className="action-row">
              <button type="button" className="btn" onClick={() => onAction({ type: 'RAISE_FUNDS' })} disabled={!canCoverDebt(game, debt.debtorId, debt.amount)}>
                {t('自動籌款')}
              </button>
              <button type="button" className="btn danger" onClick={() => onAction({ type: 'DECLARE_BANKRUPTCY' })} disabled={canCoverDebt(game, debt.debtorId, debt.amount)}>
                {t('宣告破產')}
              </button>
            </div>
          )}
        </section>
      )}

      <section className="panel players-panel">
        <h2>{t('玩家')}</h2>
        <p id="ownership-hint" className="hint">{t('選取玩家卡片即可在棋盤上凸顯持有地產。')}</p>
        <ul className="player-list">
          {game.players.map((player, index) => {
            const active = index === game.currentPlayerIndex && game.phase !== 'gameOver'
            return (
              <li key={player.id}>
                <button type="button"
                  className={`player-card ${active ? 'is-active' : ''} ${player.bankrupt ? 'is-out' : ''}`}
                  style={{ borderInlineStartColor: PLAYER_COLORS[player.token] }}
                  aria-pressed={highlight === player.id}
                  aria-label={t('%0的地產醒目顯示', player.name)}
                  aria-describedby={`player-status-${player.id} properties-${player.id} ownership-hint`}
                  onClick={() => onHighlight(player.id)}>
                  <span className="player-head" id={`player-status-${player.id}`}>
                    <Piece token={player.token} number={index + 1} />
                    <span className="player-identity">
                      <strong>{player.name}</strong>{active && <span className="active-indicator">{t('回合中')}</span>}
                      <span className="meta">
                        {player.isAI ? t('電腦') : t('人類')}
                        {player.inJail ? t(' · 獄中 %0/3', player.jailAttempts) : ''}
                        {player.jailCards.length > 0 ? t(' · 免獄卡 %0', player.jailCards.length) : ''}
                        {player.bankrupt ? t(' · 破產') : ''}
                      </span>
                    </span>
                    {player.bankrupt ? <b className="money">—</b> : <Balance amount={player.money} settling={animating} />}
                  </span>
                  <PropertyGroups game={game} player={player} />
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {manager && (
        <section className="panel">
          <h2>{t('%0的資產', manager.name)}</h2>
          {owned.length === 0 && <p className="hint">{t('還沒有地產。')}</p>}
          <ul className="deed-list">
            {owned.map((id) => {
              const space = spaceAt(id)
              if (!isOwnable(space)) return null
              const own = game.ownership[id]
              const tint = space.kind === 'property' ? COLOR_META[space.color].hex : '#6b5432'
              return (
                <li key={id}>
                  <button type="button" className="deed-name" onClick={() => onSelect(id)}>
                    <i style={{ background: tint }} />
                    <span>{t(space.shortName)}</span>
                    <em>{own?.mortgaged ? t('已抵押') : space.kind === 'property' ? buildingLabel(own?.buildings ?? 0, language) : t('持有')}</em>
                  </button>
                  {canManage && (
                    <span className="deed-actions">
                      {space.kind === 'property' && (
                        <>
                          <button type="button" disabled={tileActionReason(game, manager.id, id, 'BUILD') !== null} onClick={() => onAction({ type: 'BUILD', spaceId: id })}>+</button>
                          <button type="button" disabled={tileActionReason(game, manager.id, id, 'SELL_BUILDING') !== null} onClick={() => onAction({ type: 'SELL_BUILDING', spaceId: id })}>−</button>
                        </>
                      )}
                      {own?.mortgaged ? (
                        <button type="button" disabled={tileActionReason(game, manager.id, id, 'UNMORTGAGE') !== null} onClick={() => onAction({ type: 'UNMORTGAGE', spaceId: id })}>
                          {t('贖回')}
                        </button>
                      ) : (
                        <button type="button" disabled={tileActionReason(game, manager.id, id, 'MORTGAGE') !== null} onClick={() => onAction({ type: 'MORTGAGE', spaceId: id })}>
                          {t('抵押')}
                        </button>
                      )}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="panel log-panel">
        <h2>{t('紀錄')}</h2>
        <div className="log" ref={logRef}>
          {game.log.map((entry) => (
            <p key={entry.id} className={`tone-${entry.tone}`}>{language === 'en' ? entry.english ?? entry.message : entry.message}</p>
          ))}
        </div>
      </section>
    </aside>
  )
}
