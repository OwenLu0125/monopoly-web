import { useLanguage } from '../i18n/Language'
import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { COLOR_META, mortgageValue, propertiesInColor, unmortgageCost } from '../game/board'
import { formatMoney } from '../game/format'
import { countOwned } from '../game/logic'
import { canStartTrade, managingActorId, tileActionReason } from '../game/tileActions'
import type { TileAction } from '../game/tileActions'
import type { Action, GameState, OwnableSpace } from '../game/types'
import { PropertySummary, RentDetails } from './PropertySummary'

interface TileSelection {
  id: number
  anchor: HTMLButtonElement
}

export function TilePanel({ game, space, anchor, animating, onAction, onTrade, onClose }: {
  game: GameState
  space: OwnableSpace
  anchor: TileSelection['anchor']
  animating: boolean
  onAction: (action: Action) => void
  onTrade: (partner: string) => void
  onClose: (restoreFocus: boolean) => void
}) {
  const { t } = useLanguage()
  const panel = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const usedAction = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    const button = usedAction.current
    if (button && (!button.isConnected || button.disabled)) closeButton.current?.focus({ preventScroll: true })
    usedAction.current = null
  }, [game])
  const own = game.ownership[space.id]
  const owner = game.players.find(({ id }) => id === own?.ownerId)
  const actor = managingActorId(game)
  const canShowActions = owner && !owner.isAI && owner.id === (actor ?? game.players[game.currentPlayerIndex]?.id)
  const canTrade = owner && owner.id !== actor && !owner.bankrupt && canStartTrade(game, animating)
  const color = space.kind === 'property' ? COLOR_META[space.color] : undefined
  const group = space.kind === 'property' ? propertiesInColor(space.color) : []
  const groupPlayerId = owner?.id ?? game.players[game.currentPlayerIndex]?.id
  const groupCount = groupPlayerId ? countOwned(game, groupPlayerId, group.map(({ id }) => id)) : 0
  const actions: { type: TileAction; label: string; icon: string; cash: number }[] = []
  if (space.kind === 'property') {
    actions.push(
      { type: 'BUILD', label: own?.buildings === 4 ? t('蓋旅館') : t('蓋房'), icon: '⌂+', cash: -space.houseCost },
      { type: 'SELL_BUILDING', label: own?.buildings === 5 ? t('賣旅館') : t('賣房'), icon: '⌂−', cash: space.houseCost / 2 },
    )
  }
  actions.push(own?.mortgaged
    ? { type: 'UNMORTGAGE', label: t('贖回'), icon: '↶', cash: -unmortgageCost(space.price) }
    : { type: 'MORTGAGE', label: t('抵押'), icon: '▤', cash: mortgageValue(space.price) })

  useLayoutEffect(() => {
    const node = panel.current
    if (!node) return
    const position = () => {
      const tile = anchor.getBoundingClientRect()
      const { width, height } = node.getBoundingClientRect()
      const gap = 8
      const viewportWidth = document.documentElement.clientWidth
      const viewportHeight = window.innerHeight
      const clampX = (x: number) => Math.max(gap, Math.min(x, viewportWidth - width - gap))
      const clampY = (y: number) => Math.max(gap, Math.min(y, viewportHeight - height - gap))
      const sideY = clampY(anchor.classList.contains('side-bottom') ? tile.top - gap - height
        : anchor.classList.contains('side-top') ? tile.bottom + gap
          : tile.top)
      const left = { x: tile.left - gap - width, y: sideY }
      const right = { x: tile.right + gap, y: sideY }
      const centerX = clampX(tile.left + (tile.width - width) / 2)
      const candidates = [
        ...(tile.left < viewportWidth / 2 ? [left, right] : [right, left]),
        { x: centerX, y: tile.top - gap - height },
        { x: centerX, y: tile.bottom + gap },
      ].filter(({ x, y }) => x === clampX(x) && y === clampY(y))
      const board = anchor.closest('.board')
      const controls = Array.from(board?.querySelectorAll('.board-center :is(.dice-row, .action-row, .decision-card)') ?? [],
        (control) => control.getBoundingClientRect())
      const position = candidates.find(({ x, y }) => controls.every((rect) =>
        x + width <= rect.left || x >= rect.right || y + height <= rect.top || y >= rect.bottom))
      const { x, y } = position ?? candidates[0] ?? { x: clampX(right.x), y: sideY }
      node.style.setProperty('--tile-panel-x', `${x}px`)
      node.style.setProperty('--tile-panel-y', `${y}px`)
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(node)
    observer.observe(anchor)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)

    const dismissOnPointer = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !node.contains(target) && !anchor.contains(target)) onClose(false)
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      onClose(true)
    }
    document.addEventListener('pointerdown', dismissOnPointer)
    document.addEventListener('keydown', dismissOnEscape)
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      document.removeEventListener('pointerdown', dismissOnPointer)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [anchor, onClose])

  return createPortal(
    <section ref={panel} className="tile-panel" id="tile-panel" role="dialog" aria-modal="false" aria-labelledby="tile-panel-title"
      style={{ '--tile-accent': color?.hex } as CSSProperties}>
      <header className="tile-panel-head">
        <div>
          <h2 id="tile-panel-title">{t(space.name)}</h2>
          {color && <span className="tile-color-progress"><i />{t(color.label)} {groupCount}/{group.length}</span>}
        </div>
        <button ref={closeButton} type="button" className="btn ghost tile-panel-close" aria-label={t('關閉地產面板')} onClick={() => onClose(true)}>×</button>
      </header>
      <PropertySummary game={game} space={space} />
      {canShowActions && <div className="tile-actions">
        {actions.map(({ type, label, icon, cash }) => {
          const reason = tileActionReason(game, owner.id, space.id, type, animating)
          return <div className="tile-action" key={type}>
            <button type="button" className="btn" disabled={reason !== null}
              onClick={(event) => {
                usedAction.current = event.currentTarget
                onAction({ type, spaceId: space.id })
              }}
              aria-describedby={reason ? `tile-reason-${type}` : undefined}>
              <span className="tile-action-icon" aria-hidden="true">{icon}</span>
              <strong>{label}</strong>
              <span>{cash > 0 ? '+' : '−'}{formatMoney(Math.abs(cash))}</span>
            </button>
            {reason && <small id={`tile-reason-${type}`}>{t(reason)}</small>}
          </div>
        })}
      </div>}
      {canTrade && <button type="button" className="btn ghost tile-trade" onClick={() => {
        onClose(true)
        onTrade(owner.id)
      }}>{t('發起交易')}</button>}
      <div className="tile-rent">
        <h3>{t('租金明細')}</h3>
        <RentDetails space={space} />
      </div>
    </section>,
    document.body,
  )
}
