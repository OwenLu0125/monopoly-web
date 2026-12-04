import { useEffect, useState } from 'react'
import { COLOR_META, isOwnable, spaceAt, spaceGrid } from '../game/board'
import { incomeTaxAmounts } from '../game/logic'
import { formatMoney } from '../game/format'
import { TOKEN_META } from '../game/tokens'
import type { Action, GameState, Player, Space } from '../game/types'
import { Dice } from './Dice'
import { HatMark } from './HatMark'

const CORNERS = {
  go: { icon: '←', label: '起點', detail: '領 $200' },
  jail: { icon: '▥', label: '監獄', detail: '探監' },
  freeParking: { icon: '', label: '免費停車', detail: '無獎金' },
  goToJail: { icon: '↙', label: '進監獄', detail: '不領錢' },
} as const

function playersAt(game: GameState, positions: Record<string, number>, spaceId: number): Player[] {
  return game.players.filter((player) => !player.bankrupt && positions[player.id] === spaceId)
}

function SpaceTile({
  space,
  game,
  positions,
  animating,
  onSelect,
}: {
  space: Space
  game: GameState
  positions: Record<string, number>
  animating: boolean
  onSelect: (id: number) => void
}) {
  const place = spaceGrid(space.id)
  const own = isOwnable(space) ? game.ownership[space.id] : undefined
  const owner = own?.ownerId ? game.players.find((player) => player.id === own.ownerId) : undefined
  const color = space.kind === 'property' ? COLOR_META[space.color] : undefined
  const here = playersAt(game, positions, space.id)
  const current = game.players[game.currentPlayerIndex]
  const bar = color ? <div className="bar" style={{ background: color.hex }} /> : null
  const corner = space.kind in CORNERS ? CORNERS[space.kind as keyof typeof CORNERS] : null
  const buildingDescription = own?.buildings && (own.buildings >= 5 ? '旅館' : `${own.buildings}棟房屋`)
  const description = [
    space.name,
    isOwnable(space) && formatMoney(space.price),
    owner && `${owner.name}持有`,
    own?.mortgaged && '抵押中',
    buildingDescription,
    ...here.map((player) => player.name),
  ].filter(Boolean).join('，')
  return (
    <button
      type="button"
      className={`space side-${place.side} kind-${space.kind} ${here.some((player) => player.id === current?.id) ? 'is-current' : ''}`}
      style={{
        gridColumn: place.gridColumn,
        gridRow: place.gridRow,
      }}
      onClick={() => onSelect(space.id)}
      title={description}
      aria-label={description}
    >
      {(place.side === 'top' || place.side === 'left') && bar}
      <div className="body">
        {corner ? (
          <>
            <span className="corner-icon" aria-hidden="true">{corner.icon}</span>
            <strong>{corner.label}</strong>
            <span className="kicker">{corner.detail}</span>
          </>
        ) : (
          <>
            <span className="space-name">{space.shortName}</span>
            {isOwnable(space) && !owner && <span className="space-price">{formatMoney(space.price)}</span>}
            {own && own.buildings > 0 && (
              <span className="buildings">
                {own.buildings >= 5 ? <b className="hotel-pip" /> : Array.from({ length: own.buildings }, (_, index) => <i key={index} />)}
              </span>
            )}
            {own?.mortgaged && <span className="mortgage-pip">押</span>}
          </>
        )}
      </div>
      {(place.side === 'bottom' || place.side === 'right') && bar}
      {owner && <span className="ownership-mark" style={{ color: TOKEN_META[owner.token].color }} aria-hidden="true" />}
      {here.length > 0 && (
        <span className="tokens" aria-hidden="true">
          {here.map((player) => (
            <span
              key={player.id}
              className={`token ${player.id === current?.id ? `token-live ${animating ? 'token-step' : ''}` : ''}`}
              style={{ background: TOKEN_META[player.token].color }}
              title={player.name}
            >
              {TOKEN_META[player.token].emoji}
            </span>
          ))}
        </span>
      )}
    </button>
  )
}

export function BoardView({
  game,
  positions,
  animating,
  onAction,
  onSelect,
}: {
  game: GameState
  positions: Record<string, number>
  animating: boolean
  onAction: (action: Action) => void
  onSelect: (id: number) => void
}) {
  const current = game.players[game.currentPlayerIndex]
  const humanTurn = Boolean(current && !current.isAI)
  const pending = game.pending
  const [bid, setBid] = useState(10)
  const [cardHidden, setCardHidden] = useState(0)

  useEffect(() => {
    if (pending?.type === 'auction') setBid(Math.max(1, pending.highBid + 10))
  }, [pending])

  const canRoll = !animating && humanTurn && (game.phase === 'awaitRoll' || game.phase === 'awaitJail')
  const buy = pending?.type === 'buy' ? spaceAt(pending.spaceId) : null
  const buyer = pending?.type === 'buy' ? game.players.find((player) => player.id === pending.playerId) : undefined
  const auction = pending?.type === 'auction' ? pending : null
  const auctionSpace = auction ? spaceAt(auction.spaceId) : null
  const auctionActor = auction ? game.players.find((player) => player.id === auction.toActId) : undefined
  const tax = pending?.type === 'tax' ? incomeTaxAmounts(game, pending.playerId) : null
  const taxpayer = pending?.type === 'tax' ? game.players.find((player) => player.id === pending.playerId) : undefined
  const showCard = game.lastCard && game.lastCard.drawId !== cardHidden

  let status = '準備開始'
  if (!current) status = '遊戲結束'
  else if (game.phase === 'gameOver') status = '遊戲結束'
  else if (animating) status = `${current.name} 移動中`
  else if (game.phase === 'awaitJail') status = `${current.name} 在監獄裡`
  else if (game.phase === 'awaitRoll' && game.doublesCount > 0) status = `${current.name} 擲出雙骰，再擲一次`
  else if (game.phase === 'awaitRoll') status = `輪到 ${current.name}`
  else if (game.phase === 'awaitBuy') status = '要向銀行購買嗎？'
  else if (game.phase === 'awaitAuction') status = '拍賣進行中'
  else if (game.phase === 'awaitTax') status = '選擇所得稅'
  else if (game.phase === 'awaitDebt') status = '現金不夠，先籌款'
  else if (game.phase === 'awaitTrade') status = '交易提案等待回應'

  return (
    <div className="board-frame">
      <div className="board" role="group" aria-label="大富翁棋盤">
        {game.players.length > 0 &&
          Array.from({ length: 40 }, (_, id) => (
            <SpaceTile key={id} space={spaceAt(id)} game={game} positions={positions} animating={animating} onSelect={onSelect} />
          ))}
        <div className={`board-center ${!animating && (auction || buy || tax || showCard || game.phase === 'awaitJail') ? 'has-decision' : ''}`}>
          <div className="table-brand">
            <span className="crest"><HatMark /></span>
            <div className="brand">經典大富翁</div>
          </div>
          <p className="status" role="status">{status}</p>
          <Dice dice={game.dice} stamp={game.moveSeq + game.cardSeq + (game.dice?.[0] ?? 0) * 10 + (game.dice?.[1] ?? 0)} />
          {showCard && game.lastCard && (
            <div className={`card-banner deck-${game.lastCard.deck}`}>
              <strong>{game.lastCard.deck === 'chance' ? '機會' : '命運'}</strong>
              <p>{game.lastCard.text}</p>
              <button type="button" className="text-btn" onClick={() => setCardHidden(game.lastCard?.drawId ?? 0)}>
                收起
              </button>
            </div>
          )}
          {canRoll && game.phase === 'awaitJail' && current && (
            <div className="action-row">
              <button type="button" className="btn" onClick={() => onAction({ type: 'ROLL' })}>
                擲骰試著出獄
              </button>
              <button type="button" className="btn ghost" disabled={current.money < 50} onClick={() => onAction({ type: 'PAY_JAIL' })}>
                付 $50 出獄
              </button>
              <button type="button" className="btn ghost" disabled={current.jailCards.length === 0} onClick={() => onAction({ type: 'USE_JAIL_CARD' })}>
                使用免獄卡（{current.jailCards.length}）
              </button>
            </div>
          )}
          {canRoll && game.phase === 'awaitRoll' && (
            <div className="action-row">
              <button type="button" className="btn btn-roll" onClick={() => onAction({ type: 'ROLL' })}>
                擲骰
              </button>
              <kbd>空白鍵</kbd>
            </div>
          )}
          {!animating && buy && isOwnable(buy) && buyer && !buyer.isAI && (
            <div className="decision-card buy-card" style={{ borderTopColor: buy.kind === 'property' ? COLOR_META[buy.color].hex : undefined }}>
              <strong>{buy.name}</strong>
              <div className="action-row">
                <button type="button" className="btn" disabled={buyer.money < buy.price} onClick={() => onAction({ type: 'BUY' })}>
                  購買 {formatMoney(buy.price)}
                </button>
                <button type="button" className="btn ghost" onClick={() => onAction({ type: 'DECLINE_BUY' })}>
                  放棄並拍賣
                </button>
              </div>
            </div>
          )}
          {!animating && auction && auctionSpace && auctionActor && (
            <div className="decision-card auction-box">
              <strong>拍賣「{auctionSpace.name}」</strong>
              <p>{auction.highBidderId ? `目前 ${formatMoney(auction.highBid)}` : '尚無人出價'} · 輪到 {auctionActor.name}</p>
              {!auctionActor.isAI && (
                <div className="action-row">
                  <input
                    type="number"
                    min={auction.highBid + 1}
                    max={auctionActor.money}
                    value={bid}
                    onChange={(event) => setBid(Number(event.target.value))}
                    aria-label="出價金額"
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={!Number.isInteger(bid) || bid <= auction.highBid || bid > auctionActor.money}
                    onClick={() => onAction({ type: 'AUCTION_BID', amount: bid })}
                  >
                    出價
                  </button>
                  <button type="button" className="btn ghost" onClick={() => onAction({ type: 'AUCTION_PASS' })}>
                    放棄
                  </button>
                </div>
              )}
              {auctionActor.isAI && <p className="hint">電腦考慮中…</p>}
            </div>
          )}
          {!animating && tax && taxpayer && !taxpayer.isAI && (
            <div className="action-row">
              <button type="button" className="btn" onClick={() => onAction({ type: 'CHOOSE_TAX', mode: 'flat' })}>
                固定 {formatMoney(tax.flat)}
              </button>
              <button type="button" className="btn ghost" onClick={() => onAction({ type: 'CHOOSE_TAX', mode: 'percent' })}>
                10% {formatMoney(tax.percent)}
              </button>
            </div>
          )}
          {current?.isAI && game.phase !== 'gameOver' && !animating && !auction && !tax && !buy && <p className="hint">電腦回合</p>}
        </div>
      </div>
    </div>
  )
}
