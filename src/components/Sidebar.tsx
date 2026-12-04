import { COLOR_META, isOwnable, spaceAt } from '../game/board'
import { buildingLabel, formatMoney } from '../game/format'
import {
  buildAllowed,
  canCoverDebt,
  currentPlayer,
  mortgageAllowed,
  playerById,
  sellAllowed,
  unmortgageAllowed,
} from '../game/logic'
import { TOKEN_META } from '../game/tokens'
import type { Action, GameState } from '../game/types'
import { useEffect, useRef } from 'react'

function actorId(game: GameState): string | null {
  if (game.phase === 'gameOver') return null
  if (game.pending?.type === 'debt') return game.pending.debtorId
  if (game.phase === 'awaitRoll' || game.phase === 'awaitJail') return currentPlayer(game).id
  return null
}

export function Sidebar({
  game,
  animating,
  savedAt,
  onAction,
  onTrade,
  onRules,
  onSelect,
}: {
  game: GameState
  animating: boolean
  savedAt: number | null
  onAction: (action: Action) => void
  onTrade: () => void
  onRules: () => void
  onSelect: (id: number) => void
}) {
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = logRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [game.log.length])

  const managerId = actorId(game)
  const manager = managerId ? playerById(game, managerId) : null
  const debt = game.pending?.type === 'debt' ? game.pending : null
  const canManage = Boolean(manager && !manager.isAI && !animating && managerId)
  const owned = manager
    ? Object.keys(game.ownership)
        .map(Number)
        .filter((id) => game.ownership[id]?.ownerId === manager.id)
        .sort((a, b) => a - b)
    : []

  return (
    <aside className="sidebar">
      <div className="side-tools">
        <button type="button" className="btn ghost" onClick={onRules}>
          規則
        </button>
        <button type="button" className="btn ghost" onClick={onTrade} disabled={!canManage || game.phase === 'awaitDebt'}>
          提案交易
        </button>
        <span className="save-flag">{savedAt ? '已自動存檔' : '尚未存檔'}</span>
      </div>

      {debt && (
        <section className="panel debt-panel">
          <h2>需要籌款</h2>
          <p>
            {playerById(game, debt.debtorId).name} 須支付 {formatMoney(debt.amount)}（{debt.reason}）
            {debt.creditorId === 'bank' ? '給銀行' : `給 ${playerById(game, debt.creditorId).name}`}。
          </p>
          {canManage && debt.debtorId === manager?.id && (
            <div className="action-row">
              <button type="button" className="btn" onClick={() => onAction({ type: 'RAISE_FUNDS' })} disabled={!canCoverDebt(game, debt.debtorId, debt.amount)}>
                自動籌款
              </button>
              <button type="button" className="btn danger" onClick={() => onAction({ type: 'DECLARE_BANKRUPTCY' })} disabled={canCoverDebt(game, debt.debtorId, debt.amount)}>
                宣告破產
              </button>
            </div>
          )}
        </section>
      )}

      <section className="panel">
        <h2>玩家</h2>
        <ul className="player-list">
          {game.players.map((player, index) => {
            const meta = TOKEN_META[player.token]
            const active = index === game.currentPlayerIndex && game.phase !== 'gameOver'
            return (
              <li key={player.id} className={`player-card ${active ? 'is-active' : ''} ${player.bankrupt ? 'is-out' : ''}`}>
                <div className="player-head">
                  <span className="token token-lg" style={{ background: meta.color }}>{meta.emoji}</span>
                  <div>
                    <strong>{player.name}</strong>
                    <span className="meta">
                      {player.isAI ? '電腦' : '人類'}
                      {player.inJail ? ` · 獄中 ${player.jailAttempts}/3` : ''}
                      {player.jailCards.length > 0 ? ` · 免獄卡 ${player.jailCards.length}` : ''}
                      {player.bankrupt ? ' · 破產' : ''}
                    </span>
                  </div>
                  <b className="money">{player.bankrupt ? '—' : formatMoney(player.money)}</b>
                </div>
                <div className="swatches">
                  {Object.keys(game.ownership).map(Number).filter((id) => game.ownership[id]?.ownerId === player.id).map((id) => {
                    const space = spaceAt(id)
                    const tint = space.kind === 'property' ? COLOR_META[space.color].hex : '#444'
                    return <i key={id} title={space.name} style={{ background: tint }} />
                  })}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {manager && (
        <section className="panel">
          <h2>{manager.name}的資產</h2>
          {owned.length === 0 && <p className="hint">還沒有地產。</p>}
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
                    <span>{space.shortName}</span>
                    <em>{own?.mortgaged ? '已抵押' : space.kind === 'property' ? buildingLabel(own?.buildings ?? 0) : '持有'}</em>
                  </button>
                  {canManage && (
                    <span className="deed-actions">
                      {space.kind === 'property' && (
                        <>
                          <button type="button" disabled={!buildAllowed(game, manager.id, id)} onClick={() => onAction({ type: 'BUILD', spaceId: id })}>+</button>
                          <button type="button" disabled={!sellAllowed(game, manager.id, id)} onClick={() => onAction({ type: 'SELL_BUILDING', spaceId: id })}>−</button>
                        </>
                      )}
                      {own?.mortgaged ? (
                        <button type="button" disabled={!unmortgageAllowed(game, manager.id, id) || game.phase === 'awaitDebt'} onClick={() => onAction({ type: 'UNMORTGAGE', spaceId: id })}>
                          贖回
                        </button>
                      ) : (
                        <button type="button" disabled={!mortgageAllowed(game, manager.id, id)} onClick={() => onAction({ type: 'MORTGAGE', spaceId: id })}>
                          抵押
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
        <h2>紀錄</h2>
        <div className="log" ref={logRef}>
          {game.log.map((entry) => (
            <p key={entry.id} className={`tone-${entry.tone}`}>{entry.message}</p>
          ))}
        </div>
      </section>
    </aside>
  )
}
