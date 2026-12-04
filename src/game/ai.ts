import { JAIL_FINE, isOwnable, propertiesInColor, spaceAt, unmortgageCost } from './board'
import type { Action, GameState, Player, TradeOffer } from './types'
import {
  bestBuildId,
  bestMortgageId,
  bestSellId,
  countRailroads,
  countUtilities,
  currentPlayer,
  evaluateTrade,
  incomeTaxAmounts,
  ownsFullColor,
  playerById,
  strategicValue,
  unmortgageAllowed,
  wouldComplete,
} from './logic'

function hasMonopoly(state: GameState, playerId: string): boolean {
  return (['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'] as const).some((color) =>
    ownsFullColor(state, playerId, color),
  )
}

function maxBid(state: GameState, playerId: string, spaceId: number): number {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return 0
  const player = playerById(state, playerId)
  const completes = wouldComplete(state, playerId, spaceId)
  let willing = Math.floor(space.price * 0.8)
  if (completes) willing = Math.floor(space.price * 1.5)
  else if (space.kind === 'property') {
    const owned = propertiesInColor(space.color).filter((item) => state.ownership[item.id]?.ownerId === playerId).length
    if (owned > 0) willing = Math.floor(space.price * 1.1)
  } else if (space.kind === 'railroad' && countRailroads(state, playerId) > 0) willing = Math.floor(space.price * 1.25)
  else if (space.kind === 'utility' && countUtilities(state, playerId) > 0) willing = Math.floor(space.price * 1.15)
  const reserve = completes ? 0 : 80
  return Math.max(0, Math.min(player.money - reserve, willing))
}

function wantsToBuy(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return false
  const player = playerById(state, playerId)
  if (player.money < space.price) return false
  const left = player.money - space.price
  if (wouldComplete(state, playerId, spaceId)) return true
  if ((space.kind === 'railroad' && countRailroads(state, playerId) > 0) || (space.kind === 'utility' && countUtilities(state, playerId) > 0)) {
    return left >= 50
  }
  if (space.price <= 140) return left >= 100
  return left >= 200
}

function debtAction(state: GameState, playerId: string): Action {
  const sellId = bestSellId(state, playerId)
  if (sellId !== null) return { type: 'SELL_BUILDING', spaceId: sellId }
  const mortgageId = bestMortgageId(state, playerId)
  if (mortgageId !== null) return { type: 'MORTGAGE', spaceId: mortgageId }
  return { type: 'DECLARE_BANKRUPTCY' }
}

function jailAction(state: GameState, player: Player): Action {
  const monopoly = hasMonopoly(state, player.id)
  if (player.jailAttempts >= 2 && player.money < JAIL_FINE) {
    const raised = debtAction(state, player.id)
    if (raised.type !== 'DECLARE_BANKRUPTCY') return raised
    return { type: 'ROLL' }
  }
  if (player.jailAttempts >= 2) return { type: 'ROLL' }
  if (player.jailCards.length > 0 && (monopoly || player.jailAttempts >= 1)) return { type: 'USE_JAIL_CARD' }
  if (monopoly && player.money >= JAIL_FINE) return { type: 'PAY_JAIL' }
  return { type: 'ROLL' }
}

function developedEnough(state: GameState, playerId: string): boolean {
  return Object.values(state.ownership).some((own) => own.ownerId === playerId && own.buildings >= 3)
}

function rollAction(state: GameState, player: Player): Action {
  if (player.money >= 500) {
    for (const space of Object.keys(state.ownership).map(Number)) {
      const tile = spaceAt(space)
      if (tile.kind !== 'property' || !ownsFullColor(state, player.id, tile.color)) continue
      if (!unmortgageAllowed(state, player.id, space)) continue
      if (player.money - unmortgageCost(tile.price) >= 350) return { type: 'UNMORTGAGE', spaceId: space }
    }
  }
  const buildId = bestBuildId(state, player.id)
  if (buildId !== null) {
    const tile = spaceAt(buildId)
    if (tile.kind === 'property') {
      const reserve = developedEnough(state, player.id) ? 120 : 200
      if (player.money - tile.houseCost >= reserve) return { type: 'BUILD', spaceId: buildId }
    }
  }
  return { type: 'ROLL' }
}

const JAIL_CARD_VALUE = 80

export function decideAiTrade(state: GameState, offer: TradeOffer): { accept: boolean; reason: string } {
  const verdict = evaluateTrade(state, offer)
  if (!verdict.ok) return { accept: false, reason: verdict.reason }
  const target = playerById(state, offer.toId)
  let delta = offer.offerMoney - offer.requestMoney
  for (const id of offer.offerProperties) delta += strategicValue(state, id, target.id)
  for (const id of offer.requestProperties) delta -= Math.round(strategicValue(state, id, target.id) * 1.15)
  if (offer.offerJailCard) delta += JAIL_CARD_VALUE
  if (offer.requestJailCard) delta -= Math.round(JAIL_CARD_VALUE * 1.15)
  const completes = offer.offerProperties.some((id) => wouldComplete(state, target.id, id))
  const cashAfter = target.money + offer.offerMoney - offer.requestMoney
  if (cashAfter < 50) return { accept: false, reason: '成交後現金過少' }
  if (completes && delta >= 0) return { accept: true, reason: '這筆交易能幫我集齊同色' }
  if (delta >= 60) return { accept: true, reason: '這筆交易划算' }
  return { accept: false, reason: '這筆交易對我不划算' }
}

export function nextAiAction(state: GameState): Action | null {
  if (state.phase === 'gameOver') return null
  const pending = state.pending
  if (pending?.type === 'auction') {
    const actor = playerById(state, pending.toActId)
    if (!actor.isAI) return null
    const space = spaceAt(pending.spaceId)
    if (!isOwnable(space)) return { type: 'AUCTION_PASS' }
    const cap = maxBid(state, actor.id, pending.spaceId)
    const min = pending.highBid + 1
    if (cap < min) return { type: 'AUCTION_PASS' }
    const step = Math.max(10, Math.round(space.price * 0.1))
    let amount = pending.highBid === 0 ? Math.min(cap, Math.max(min, Math.round(space.price * 0.5))) : Math.min(cap, pending.highBid + step)
    if (amount < min) amount = min
    amount = Math.min(amount, actor.money)
    if (amount < min) return { type: 'AUCTION_PASS' }
    return { type: 'AUCTION_BID', amount }
  }
  if (pending?.type === 'debt') {
    const debtor = playerById(state, pending.debtorId)
    if (!debtor.isAI) return null
    if (debtor.money >= pending.amount) return { type: 'RAISE_FUNDS' }
    return debtAction(state, debtor.id)
  }
  if (pending?.type === 'trade') {
    const target = playerById(state, pending.offer.toId)
    if (!target.isAI) return null
    const decision = decideAiTrade(state, pending.offer)
    return decision.accept ? { type: 'ACCEPT_TRADE' } : { type: 'REJECT_TRADE', reason: decision.reason }
  }
  if (pending?.type === 'buy') {
    const player = playerById(state, pending.playerId)
    if (!player.isAI) return null
    return wantsToBuy(state, player.id, pending.spaceId) ? { type: 'BUY' } : { type: 'DECLINE_BUY' }
  }
  if (pending?.type === 'tax') {
    const player = playerById(state, pending.playerId)
    if (!player.isAI) return null
    const amounts = incomeTaxAmounts(state, player.id)
    return { type: 'CHOOSE_TAX', mode: amounts.percent < amounts.flat ? 'percent' : 'flat' }
  }
  if (pending) return null
  const player = currentPlayer(state)
  if (!player.isAI) return null
  if (state.phase === 'awaitJail') return jailAction(state, player)
  if (state.phase === 'awaitRoll') return rollAction(state, player)
  return null
}
