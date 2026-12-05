import { useLanguage } from '../i18n/Language'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { COLOR_META, SPACE, isOwnable, spaceAt, spaceGrid } from '../game/board'
import { incomeTaxAmounts } from '../game/logic'
import { formatMoney } from '../game/format'
import type { Action, GameState, Player, Space } from '../game/types'
import { Dice } from './Dice'
import { HatMark } from './HatMark'
import { CityArt, Emblem, PlayerMarker, PLAYER_COLORS } from './Artwork'
import { PropertySummary } from './PropertySummary'
import { Burst } from './Effects'
import { reduceMotion } from '../hooks/feedback'
import type { Celebration, readRoll } from '../hooks/feedback'
import { humanManagingActorId, tileActionReason } from '../game/tileActions'
import { TilePanel } from './TilePanel'
import { separateBoardMarkers } from './boardMarkerLayout'

const CORNERS = {
  go: { label: '起點', detail: '領 $200' },
  jail: { label: '監獄', detail: '探監' },
  freeParking: { label: '免費停車', detail: '無獎金' },
  goToJail: { label: '進監獄', detail: '不領錢' },
} as const

const compactBoardQuery = '(max-width: 640px)'

function subscribeToCompactBoard(onChange: () => void) {
  const query = window.matchMedia(compactBoardQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function isCompactBoard() {
  return window.matchMedia(compactBoardQuery).matches
}

// The full English names remain in the space labels and property details.
const COMPACT_SPACE_NAMES: Partial<Record<number, string>> = {
  [SPACE.community1]: 'CC',
  [SPACE.baltic]: 'Balt. Ave.',
  [SPACE.chance1]: 'Ch.',
  [SPACE.chance2]: 'Ch.',
  [SPACE.chance3]: 'Chance',
  [SPACE.incomeTax]: 'Tax',
  [SPACE.luxuryTax]: 'Tax',
  [SPACE.reading]: 'Rd. RR',
  [SPACE.oriental]: 'Ori. Ave.',
  [SPACE.vermont]: 'Vt. Ave.',
  [SPACE.connecticut]: 'Ct. Ave.',
  [SPACE.stCharles]: 'St. Chas',
  [SPACE.electric]: 'Electric',
  [SPACE.states]: 'States',
  [SPACE.virginia]: 'Virginia',
  [SPACE.stJames]: 'St. Jas.',
  [SPACE.tennessee]: 'Tenn.',
  [SPACE.newYork]: 'N.Y.',
  [SPACE.kentucky]: 'Ky. Ave.',
  [SPACE.indiana]: 'Ind. Ave.',
  [SPACE.illinois]: 'Ill. Ave.',
  [SPACE.atlantic]: 'Atl. Ave.',
  [SPACE.ventnor]: 'Vent. Ave.',
  [SPACE.water]: 'Water',
  [SPACE.marvin]: 'M. Gdn.',
  [SPACE.pacific]: 'Pacific',
  [SPACE.northCarolina]: 'N.C.',
  [SPACE.pennsylvania]: 'Pa. Ave.',
  [SPACE.shortLine]: 'Short RR',
  [SPACE.parkPlace]: 'Park Pl.',
  [SPACE.boardwalk]: 'Bdwk.',
}

function playersAt(game: GameState, positions: Record<string, number>, spaceId: number): Player[] {
  return game.players.filter((player) => !player.bankrupt && (positions[player.id] ?? player.position) === spaceId)
}

function SpaceTile({
  space,
  game,
  positions,
  highlight,
  purchaseId,
  selected,
  panelOpen,
  compact,
  manager,
  onSelect,
}: {
  space: Space
  game: GameState
  positions: Record<string, number>
  highlight: string | null
  purchaseId?: number
  selected: boolean
  panelOpen: boolean
  compact: boolean
  manager: string | null
  onSelect: (id: number, tile: HTMLButtonElement) => void
}) {
  const { t, language } = useLanguage()
  const [preview, setPreview] = useState<DOMRect | null>(null)
  const place = spaceGrid(space.id)
  function showPreview(tile: HTMLButtonElement) {
    if (!panelOpen && isOwnable(space) && window.matchMedia('(hover: hover)').matches) setPreview(tile.getBoundingClientRect())
  }

  useEffect(() => {
    if (!preview) return
    const hide = () => setPreview(null)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('keydown', onKey)
    }
  }, [preview])
  const own = isOwnable(space) ? game.ownership[space.id] : undefined
  const previous = useRef(own)
  const [changed, setChanged] = useState(false)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = own
    if (!before?.ownerId || before.ownerId !== own?.ownerId) return
    if (before.buildings !== own.buildings || before.mortgaged !== own.mortgaged) setChanged(true)
  }, [own])

  useEffect(() => {
    if (!changed) return
    const timer = window.setTimeout(() => setChanged(false), 700)
    return () => window.clearTimeout(timer)
  }, [changed])

  const owner = own?.ownerId ? game.players.find((player) => player.id === own.ownerId) : undefined
  const color = space.kind === 'property' ? COLOR_META[space.color] : undefined
  const here = playersAt(game, positions, space.id)
  const current = game.players[game.currentPlayerIndex]
  const bar = color ? <div className="bar" style={{ background: color.hex }} /> : null
  const isCurrent = game.phase !== 'gameOver' && here.some((player) => player.id === current?.id)
  const emphasis = highlight ? owner?.id === highlight ? 'owner-highlight' : 'owner-dim' : ''
  const corner = space.kind in CORNERS ? CORNERS[space.kind as keyof typeof CORNERS] : null
  const shortLabel = language === 'en' && space.kind === 'community' ? t('命運（棋格）') : t(space.shortName)
  const spaceLabel = compact && language === 'en' ? COMPACT_SPACE_NAMES[space.id] ?? shortLabel : shortLabel
  const buildingDescription = own?.buildings && (own.buildings >= 5 ? t('旅館') : t('%0棟房屋', own.buildings))
  const marks = manager && manager === owner?.id ? [
    space.kind === 'property' && tileActionReason(game, manager, space.id, 'BUILD') === null && { symbol: '+', label: t('可興建') },
    space.kind === 'property' && tileActionReason(game, manager, space.id, 'SELL_BUILDING') === null && { symbol: '−', label: t('可賣房') },
    tileActionReason(game, manager, space.id, 'MORTGAGE') === null && { symbol: '▤', label: t('可抵押') },
    tileActionReason(game, manager, space.id, 'UNMORTGAGE') === null && { symbol: '↶', label: t('可贖回') },
  ].filter((mark) => mark !== false) : []
  const description = [
    t(space.name),
    isOwnable(space) && formatMoney(space.price),
    owner && t('%0持有', owner.name),
    own?.mortgaged && t('抵押中'),
    buildingDescription,
    ...marks.map(({ label }) => label),
    ...here.map((player) => t('%0 號玩家：%1', game.players.indexOf(player) + 1, player.name)),
  ].filter(Boolean).join(t('，'))
  const badge = owner && (
    <span key={purchaseId ?? 'owner'} className={`owner-flag ${purchaseId !== undefined ? 'flag-plant' : ''}`} aria-hidden="true">
      <Emblem name={owner.token} />
    </span>
  )
  return (
    <>
      <button
        type="button"
        data-space={space.id}
        className={`space ${selected ? 'tile-selected' : ''} ${marks.length ? 'tile-actionable' : ''} side-${place.side} kind-${space.kind} ${owner ? 'is-owned' : ''} ${own?.mortgaged ? 'is-mortgaged' : ''} ${emphasis} ${isCurrent ? 'is-current' : ''} ${changed ? 'tile-changed' : ''}`}
        style={{
          gridColumn: place.gridColumn,
          gridRow: place.gridRow,
          '--owner-color': owner && PLAYER_COLORS[owner.token],
        } as CSSProperties}
        onClick={(event) => { setPreview(null); onSelect(space.id, event.currentTarget) }}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') showPreview(event.currentTarget) }}
        onPointerLeave={() => setPreview(null)}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) showPreview(event.currentTarget) }}
        onBlur={() => setPreview(null)}
        aria-haspopup="dialog"
        aria-expanded={isOwnable(space) ? selected : undefined}
        aria-controls={selected ? 'tile-panel' : undefined}
        aria-describedby={!panelOpen && preview ? `tile-preview-${space.id}` : undefined}
        aria-label={description}
      >
        {(place.side === 'top' || place.side === 'left') && bar}
        <div className="body">
          {corner ? (
            <>
              <span className="corner-icon" aria-hidden="true"><Emblem name={space.kind} /></span>
              <strong>{t(corner.label)}</strong>
              <span className="kicker">{t(corner.detail)}</span>
            </>
          ) : (
            <>
              <div className="tile-symbols" aria-hidden="true">
                {badge ?? <span className="tile-icon"><Emblem name={space.kind} /></span>}
                {marks.length > 0 && <span className="tile-action-marks">{marks.map(({ symbol }) => symbol).join(' ')}</span>}
              </div>
              <div className="tile-copy">
                <span className="space-name">{spaceLabel}</span>
                {isOwnable(space) && !owner && <span className="space-price">{formatMoney(space.price)}</span>}
                {own && own.buildings > 0 && (
                  <span className="buildings">
                    {own.buildings >= 5 ? <b className="hotel-pip" /> : Array.from({ length: own.buildings }, (_, index) => <i key={index} />)}
                  </span>
                )}
                {own?.mortgaged && <span className="mortgage-pip">{compact && language === 'en' ? t('抵押（棋格）') : t('抵押')}</span>}
              </div>
            </>
          )}
        </div>
        {(place.side === 'bottom' || place.side === 'right') && bar}
      </button>
      {!panelOpen && preview && createPortal(
        <div className="tile-preview" role="tooltip" id={`tile-preview-${space.id}`}
          style={{
            left: `clamp(8px, ${preview.left + preview.width / 2 - 120}px, 100vw - 248px)`,
            ...(preview.top >= 140 ? { bottom: window.innerHeight - preview.top + 6 } : { top: preview.bottom + 6 }),
          }}>
          <strong>{t(space.name)}</strong>
          <PropertySummary game={game} space={space} />
        </div>,
        document.body,
      )}
    </>
  )
}

function BoardPiece({ player, number, position, slot, count, moving, active }: {
  player: Player; number: number; position: number; slot: number; count: number; moving: boolean; active: boolean
}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const previous = useRef<{ x: number; y: number; position: number } | null>(null)
  const place = spaceGrid(position)

  useLayoutEffect(() => {
    const node = anchor.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    const board = node.parentElement!.getBoundingClientRect()
    const point = { x: rect.left - board.left, y: rect.top - board.top, position }
    const from = previous.current
    previous.current = point
    if (!moving || !from || from.position === position || reduceMotion()) return
    const dx = from.x - point.x
    const dy = from.y - point.y
    const neighboring = [1, 39].includes(Math.abs(from.position - position))
    const arc = neighboring ? 9 : 20
    const hop = node.firstElementChild?.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(1.16,.84)` },
      { offset: .48, transform: `translate(${dx * .5}px, ${dy * .5 - arc}px) scale(.87,1.15)` },
      { offset: .77, transform: 'translateY(1px) scale(1.18,.79)' },
      { offset: .9, transform: 'translateY(-3px) scale(.95,1.06)' },
      { transform: 'none' },
    ], { duration: neighboring ? 101 : 150, easing: 'cubic-bezier(.25,.3,.45,1)' })
    return () => hop?.cancel()
  }, [position, slot, moving])

  const twoColumns = place.side === 'corner' || count > 2

  return <span ref={anchor} className={`board-piece side-${place.side} ${active ? 'piece-active' : ''}`}
    style={{
      gridArea: `${place.gridRow} / ${place.gridColumn}`,
      '--marker-depth': twoColumns ? Math.floor(slot / 2) : slot,
      '--marker-spread': count > 2 ? slot % 2 - .5 : 0,
      '--marker-corner-column': slot % 2,
    } as CSSProperties}
    data-position={position} title={player.name} aria-hidden="true">
    <PlayerMarker token={player.token} number={number} />
  </span>
}

function CardDraw({ card, onClose }: { card: NonNullable<GameState['lastCard']>; onClose: () => void }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return <dialog ref={dialog} className="draw-dialog" aria-labelledby="draw-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className={`draw-card deck-${card.deck}`}>
      <div className="draw-back" aria-hidden="true"><Emblem name={card.deck} /></div>
      <div className="draw-face">
        <Emblem name={card.deck} />
        <h2 id="draw-title">{card.deck === 'chance' ? t('機會') : t('命運')}</h2>
        <p>{t(card.text)}</p>
        <button className="btn" type="button" onClick={onClose}>{t('收起')}</button>
      </div>
    </div>
  </dialog>
}

export function BoardView({
  game,
  positions,
  animating,
  rolling,
  roll,
  celebration,
  highlight,
  onClearHighlight,
  onAction,
  onSelect,
  onTrade,
}: {
  game: GameState
  positions: Record<string, number>
  animating: boolean
  rolling: boolean
  roll: ReturnType<typeof readRoll>
  celebration: Celebration | null
  highlight: string | null
  onClearHighlight: () => void
  onAction: (action: Action) => void
  onSelect: (id: number) => void
  onTrade: (partner: string) => void
}) {
  const { t } = useLanguage()
  const current = game.players[game.currentPlayerIndex]
  const humanTurn = Boolean(current && !current.isAI)
  const pending = game.pending
  const mover = game.players.find(({ id }) => id === game.lastMove?.playerId)
  const boardRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (boardRef.current) separateBoardMarkers(boardRef.current)
  }, [positions, game.players])
  useLayoutEffect(() => {
    const board = boardRef.current
    if (!board) return
    const observer = new ResizeObserver(() => separateBoardMarkers(board))
    observer.observe(board)
    return () => observer.disconnect()
  }, [])
  const [selection, setSelection] = useState<{ id: number; anchor: HTMLButtonElement } | null>(null)
  const [manageMode, setManageMode] = useState(false)
  const manager = humanManagingActorId(game, animating)
  const selectedSpace = selection ? spaceAt(selection.id) : null
  const closePanel = useCallback((restoreFocus: boolean) => {
    if (restoreFocus) selection?.anchor.focus({ preventScroll: true })
    setSelection(null)
  }, [selection])

  useLayoutEffect(() => {
    if (animating || game.phase === 'gameOver') closePanel(false)
  }, [animating, game.phase, closePanel])

  function selectTile(id: number, anchor: HTMLButtonElement) {
    if (!isOwnable(spaceAt(id))) {
      closePanel(false)
      onSelect(id)
    } else if (selection?.id === id) closePanel(true)
    else setSelection({ id, anchor })
  }

  const [bid, setBid] = useState(10)
  const [cardHidden, setCardHidden] = useState(0)
  const [revealedCard, setRevealedCard] = useState(0)

  useLayoutEffect(() => {
    if (!animating && game.lastCard) setRevealedCard(game.lastCard.drawId)
  }, [animating, game.lastCard])

  useEffect(() => {
    if (pending?.type === 'auction') setBid(Math.max(1, pending.highBid + 10))
  }, [pending])

  const compact = useSyncExternalStore(subscribeToCompactBoard, isCompactBoard, () => false)
  const canRoll = !animating && humanTurn && (game.phase === 'awaitRoll' || game.phase === 'awaitJail')
  const buy = pending?.type === 'buy' ? spaceAt(pending.spaceId) : null
  const buyer = pending?.type === 'buy' ? game.players.find((player) => player.id === pending.playerId) : undefined
  const auction = pending?.type === 'auction' ? pending : null
  const auctionSpace = auction ? spaceAt(auction.spaceId) : null
  const auctionActor = auction ? game.players.find((player) => player.id === auction.toActId) : undefined
  const tax = pending?.type === 'tax' ? incomeTaxAmounts(game, pending.playerId) : null
  const taxpayer = pending?.type === 'tax' ? game.players.find((player) => player.id === pending.playerId) : undefined
  const showCard = game.phase !== 'gameOver' && game.lastCard?.drawId === revealedCard && revealedCard !== cardHidden ? game.lastCard : null
  const isDouble = roll && roll.dice[0] === roll.dice[1]
  const burstPlace = celebration?.space != null ? spaceGrid(celebration.space) : null

  let status = t('準備開始')
  if (!current) status = t('遊戲結束')
  else if (game.phase === 'gameOver') status = t('遊戲結束')
  else if (rolling) status = t('擲骰中…')
  else if (animating && isDouble) status = t('雙骰！')
  else if (animating) status = t('%0 移動中', mover?.name ?? current.name)
  else if (game.phase === 'awaitJail') status = t('%0 在監獄裡', current.name)
  else if (game.phase === 'awaitRoll' && game.doublesCount > 0) status = t('%0 擲出雙骰，再擲一次', current.name)
  else if (game.phase === 'awaitRoll') status = t('輪到 %0', current.name)
  else if (game.phase === 'awaitBuy') status = t('要向銀行購買嗎？')
  else if (game.phase === 'awaitAuction') status = t('拍賣進行中')
  else if (game.phase === 'awaitTax') status = t('選擇所得稅')
  else if (game.phase === 'awaitDebt') status = t('現金不夠，先籌款')
  else if (game.phase === 'awaitTrade') status = t('交易提案等待回應')

  const turnStatus = <p className="status" role="status">{status}</p>
  const actions = <div className="turn-actions">
    {animating && <div className="motion-spacer" aria-hidden="true" />}
    {canRoll && game.phase === 'awaitJail' && current && (
      <div className="action-row">
        <button type="button" className="btn" onClick={() => onAction({ type: 'ROLL' })}>
          {t('擲骰試著出獄')}
        </button>
        <button type="button" className="btn ghost" disabled={current.money < 50} onClick={() => onAction({ type: 'PAY_JAIL' })}>
          {t('付 $50 出獄')}
        </button>
        <button type="button" className="btn ghost" disabled={current.jailCards.length === 0} onClick={() => onAction({ type: 'USE_JAIL_CARD' })}>
          {t('使用免獄卡（%0）', current.jailCards.length)}
        </button>
      </div>
    )}
    {canRoll && game.phase === 'awaitRoll' && (
      <div className="action-row">
        <button type="button" className="btn btn-roll" onClick={() => onAction({ type: 'ROLL' })}>
          {t('擲骰')}
        </button>
        <kbd>{t('空白鍵')}</kbd>
      </div>
    )}
    {!animating && buy && isOwnable(buy) && buyer && !buyer.isAI && (
      <div className="decision-card buy-card" style={{ borderTopColor: buy.kind === 'property' ? COLOR_META[buy.color].hex : undefined }}>
        <strong>{t(buy.name)}</strong>
        <div className="action-row">
          <button type="button" className="btn" disabled={buyer.money < buy.price} onClick={() => onAction({ type: 'BUY' })}>
            {t('購買 %0', formatMoney(buy.price))}
          </button>
          <button type="button" className="btn ghost" onClick={() => onAction({ type: 'DECLINE_BUY' })}>
            {t('放棄並拍賣')}
          </button>
        </div>
      </div>
    )}
    {!animating && auction && auctionSpace && auctionActor && (
      <div className="decision-card auction-box">
        <strong>{t('拍賣「%0」', t(auctionSpace.name))}</strong>
        <p>{auction.highBidderId ? t('目前 %0', formatMoney(auction.highBid)) : t('尚無人出價')} · {t('輪到 %0', auctionActor.name)}</p>
        {!auctionActor.isAI && (
          <div className="action-row">
            <input
              type="number"
              min={auction.highBid + 1}
              max={auctionActor.money}
              value={bid}
              onChange={(event) => setBid(Number(event.target.value))}
              aria-label={t('出價金額')}
            />
            <button
              type="button"
              className="btn"
              disabled={!Number.isInteger(bid) || bid <= auction.highBid || bid > auctionActor.money}
              onClick={() => onAction({ type: 'AUCTION_BID', amount: bid })}
            >
              {t('出價')}
            </button>
            <button type="button" className="btn ghost" onClick={() => onAction({ type: 'AUCTION_PASS' })}>
              {t('放棄')}
            </button>
          </div>
        )}
        {auctionActor.isAI && <p className="hint">{t('電腦考慮中…')}</p>}
      </div>
    )}
    {!animating && tax && taxpayer && !taxpayer.isAI && (
      <div className="action-row">
        <button type="button" className="btn" onClick={() => onAction({ type: 'CHOOSE_TAX', mode: 'flat' })}>
          {t('固定 %0', formatMoney(tax.flat))}
        </button>
        <button type="button" className="btn ghost" onClick={() => onAction({ type: 'CHOOSE_TAX', mode: 'percent' })}>
          10% {formatMoney(tax.percent)}
        </button>
      </div>
    )}
    {current?.isAI && game.phase !== 'gameOver' && !animating && !auction && !tax && !buy && <p className="hint">{t('電腦回合')}</p>}
  </div>

  return (
    <div className={`board-frame ${isDouble && !rolling && animating ? 'double-impact' : ''}`}>
      <div className="board-tools">
        {highlight && <button type="button" className="btn ghost" onClick={onClearHighlight}>{t('清除地產醒目顯示')}</button>}
        <button type="button" className="btn ghost" aria-pressed={manageMode} disabled={!manager}
          onClick={() => setManageMode((enabled) => !enabled)}>{t('管理地產')}</button>
      </div>
      <div ref={boardRef} className="board" role="group" aria-label={t('大富翁棋盤')}
        onClick={(event) => { if (!(event.target as Element).closest('button, input')) onClearHighlight() }}>
        {game.players.length > 0 &&
          Array.from({ length: 40 }, (_, id) => (
            <SpaceTile key={id} space={spaceAt(id)} game={game} positions={positions} onSelect={selectTile} highlight={highlight}
              selected={selection?.id === id} panelOpen={selection !== null} compact={compact} manager={manageMode ? manager : null}
              purchaseId={celebration?.purchase && celebration.space === id ? celebration.id : undefined} />
          ))}
        <div className="board-center">
          <CityArt />
          <div className="table-brand">
            <span className="crest"><HatMark /></span>
            <div className="brand">{t('經典大富翁')}</div>
          </div>
          {!compact && turnStatus}
          <Dice key={roll?.id ?? 0} dice={animating ? roll?.dice ?? game.dice : game.dice} rolling={rolling} />
          {!compact && actions}
        </div>
        {game.players.map((player, index) => {
          if (player.bankrupt) return null
          const position = positions[player.id] ?? player.position
          const occupants = playersAt(game, positions, position)
          const slot = occupants.findIndex(({ id }) => id === player.id)
          return <BoardPiece key={player.id} player={player} number={index + 1} position={position}
            slot={Math.max(0, slot)} count={occupants.length} moving={animating && game.lastMove?.playerId === player.id}
            active={game.phase !== 'gameOver' && player.id === current?.id} />
        })}
        {celebration && game.phase !== 'gameOver' && (
          <div className="board-burst" style={{ gridArea: burstPlace ? `${burstPlace.gridRow} / ${burstPlace.gridColumn}` : '2 / 2 / 11 / 11' }}>
            <Burst key={celebration.id} event={celebration} />
          </div>
        )}
      </div>
      {compact && <div className="mobile-turn-controls">
        {turnStatus}
        {actions}
      </div>}
      {celebration && game.phase !== 'gameOver' && <div className="table-toast" key={celebration.id} role="status">{t(celebration.label, ...(celebration.color ? [t(COLOR_META[celebration.color].label)] : []))}</div>}
      {selection && selectedSpace && isOwnable(selectedSpace) && (
        <TilePanel game={game} space={selectedSpace} anchor={selection.anchor} animating={animating}
          onAction={onAction} onTrade={onTrade} onClose={closePanel} />
      )}
      {showCard && <CardDraw key={showCard.drawId} card={showCard} onClose={() => setCardHidden(showCard.drawId)} />}
    </div>
  )
}
