import {
  BOARD,
  COLOR_BUILD_ORDER,
  RAILROAD_RENT,
  interestOnMortgage,
  isOwnable,
  mortgageValue,
  propertiesInColor,
  spaceAt,
  unmortgageCost,
} from './board'
import { formatMoney } from './format'
import { translator, type Language } from '../i18n/translate'
import type {
  ColorGroup,
  GameState,
  Ownership,
  Player,
  PropertySpace,
  TradeOffer,
} from './types'

export function playerById(state: GameState, id: string): Player {
  const player = state.players.find((item) => item.id === id)
  if (!player) throw new Error(`找不到玩家 ${id}`)
  return player
}

export function currentPlayer(state: GameState): Player {
  const player = state.players[state.currentPlayerIndex]
  if (!player) throw new Error('目前玩家不存在')
  return player
}

export function livingPlayers(state: GameState): Player[] {
  return state.players.filter((player) => !player.bankrupt)
}

export function ownershipAt(state: GameState, spaceId: number): Ownership {
  const own = state.ownership[spaceId]
  if (!own) throw new Error(`第 ${spaceId} 格沒有所有權資料`)
  return own
}

export function patchPlayer(state: GameState, id: string, patch: Partial<Player>): GameState {
  return {
    ...state,
    players: state.players.map((player) => (player.id === id ? { ...player, ...patch } : player)),
  }
}

export function patchOwnership(state: GameState, spaceId: number, patch: Partial<Ownership>): GameState {
  return {
    ...state,
    ownership: {
      ...state.ownership,
      [spaceId]: { ...ownershipAt(state, spaceId), ...patch },
    },
  }
}

export function countOwned(state: GameState, playerId: string, ids: readonly number[]): number {
  return ids.filter((id) => state.ownership[id]?.ownerId === playerId).length
}

export function countRailroads(state: GameState, playerId: string): number {
  return BOARD.filter((space) => space.kind === 'railroad' && state.ownership[space.id]?.ownerId === playerId).length
}

export function countUtilities(state: GameState, playerId: string): number {
  return BOARD.filter((space) => space.kind === 'utility' && state.ownership[space.id]?.ownerId === playerId).length
}

export function ownsFullColor(state: GameState, playerId: string, color: ColorGroup): boolean {
  return propertiesInColor(color).every((space) => state.ownership[space.id]?.ownerId === playerId)
}

export function colorHasMortgage(state: GameState, color: ColorGroup): boolean {
  return propertiesInColor(color).some((space) => state.ownership[space.id]?.mortgaged)
}

export function colorHasBuildings(state: GameState, color: ColorGroup): boolean {
  return propertiesInColor(color).some((space) => (state.ownership[space.id]?.buildings ?? 0) > 0)
}

export function groupCounts(state: GameState, color: ColorGroup): number[] {
  return propertiesInColor(color).map((space) => state.ownership[space.id]?.buildings ?? 0)
}

export function wouldComplete(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (space.kind !== 'property') return false
  if (state.ownership[spaceId]?.ownerId === playerId) return false
  return propertiesInColor(space.color).every(
    (item) => item.id === spaceId || state.ownership[item.id]?.ownerId === playerId,
  )
}

export function netWorth(state: GameState, playerId: string): number {
  const player = playerById(state, playerId)
  let total = player.money
  for (const space of BOARD) {
    if (!isOwnable(space)) continue
    const own = state.ownership[space.id]
    if (!own || own.ownerId !== playerId) continue
    total += own.mortgaged ? mortgageValue(space.price) : space.price
    if (space.kind === 'property' && own.buildings > 0) {
      total += own.buildings * space.houseCost
    }
  }
  return total
}

export function incomeTaxAmounts(state: GameState, playerId: string): { flat: number; percent: number; worth: number } {
  const worth = netWorth(state, playerId)
  return { flat: 200, percent: Math.floor(worth * 0.1), worth }
}

export interface RentOptions {
  railroadDouble?: boolean
  utilityMultiplier?: number
}

/** Rent charged by the owner of this space. 0 when unowned or mortgaged. */
export function calculateRent(state: GameState, spaceId: number, diceTotal: number, options: RentOptions = {}): number {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return 0
  const own = state.ownership[spaceId]
  if (!own?.ownerId || own.mortgaged) return 0

  if (space.kind === 'railroad') {
    const owned = countRailroads(state, own.ownerId)
    const base = RAILROAD_RENT[owned] ?? 0
    return options.railroadDouble ? base * 2 : base
  }

  if (space.kind === 'utility') {
    const multiplier = options.utilityMultiplier ?? (countUtilities(state, own.ownerId) >= 2 ? 10 : 4)
    return multiplier * Math.max(0, diceTotal)
  }

  if (own.buildings > 0) return space.rents[own.buildings] ?? space.rents[5]
  const monopoly = ownsFullColor(state, own.ownerId, space.color) && !colorHasMortgage(state, space.color)
  const improved = colorHasBuildings(state, space.color)
  if (monopoly && !improved) return space.rents[0] * 2
  return space.rents[0]
}

export function buildAllowed(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (space.kind !== 'property') return false
  const own = state.ownership[spaceId]
  const player = state.players.find((item) => item.id === playerId)
  if (!own || !player || own.ownerId !== playerId || own.mortgaged) return false
  if (player.money < space.houseCost || own.buildings >= 5) return false
  if (!ownsFullColor(state, playerId, space.color) || colorHasMortgage(state, space.color)) return false
  const counts = groupCounts(state, space.color)
  const min = Math.min(...counts)
  if (own.buildings !== min) return false
  if (own.buildings === 4) return state.hotelsRemaining >= 1
  return state.housesRemaining >= 1
}

export function sellAllowed(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (space.kind !== 'property') return false
  const own = state.ownership[spaceId]
  if (!own || own.ownerId !== playerId || own.buildings <= 0) return false
  const counts = groupCounts(state, space.color)
  if (own.buildings !== Math.max(...counts)) return false
  if (own.buildings === 5 && state.housesRemaining < 4) return false
  return true
}

export function mortgageAllowed(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return false
  const own = state.ownership[spaceId]
  if (!own || own.ownerId !== playerId || own.mortgaged) return false
  if (space.kind === 'property' && colorHasBuildings(state, space.color)) return false
  return true
}

export function unmortgageAllowed(state: GameState, playerId: string, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return false
  const own = state.ownership[spaceId]
  const player = state.players.find((item) => item.id === playerId)
  if (!own || !player || own.ownerId !== playerId || !own.mortgaged) return false
  return player.money >= unmortgageCost(space.price)
}

export function nextBuildState(state: GameState, playerId: string, spaceId: number): GameState | null {
  if (!buildAllowed(state, playerId, spaceId)) return null
  const space = spaceAt(spaceId) as PropertySpace
  const own = ownershipAt(state, spaceId)
  const player = playerById(state, playerId)
  const toHotel = own.buildings === 4
  return patchOwnership(
    patchPlayer(
      {
        ...state,
        housesRemaining: state.housesRemaining + (toHotel ? 4 : -1),
        hotelsRemaining: state.hotelsRemaining + (toHotel ? -1 : 0),
      },
      playerId,
      { money: player.money - space.houseCost },
    ),
    spaceId,
    { buildings: own.buildings + 1 },
  )
}

export function nextSellState(state: GameState, playerId: string, spaceId: number): GameState | null {
  if (!sellAllowed(state, playerId, spaceId)) return null
  const space = spaceAt(spaceId) as PropertySpace
  const own = ownershipAt(state, spaceId)
  const player = playerById(state, playerId)
  const fromHotel = own.buildings === 5
  return patchOwnership(
    patchPlayer(
      {
        ...state,
        housesRemaining: state.housesRemaining + (fromHotel ? -4 : 1),
        hotelsRemaining: state.hotelsRemaining + (fromHotel ? 1 : 0),
      },
      playerId,
      { money: player.money + space.houseCost / 2 },
    ),
    spaceId,
    { buildings: own.buildings - 1 },
  )
}

export function nextMortgageState(state: GameState, playerId: string, spaceId: number): GameState | null {
  if (!mortgageAllowed(state, playerId, spaceId)) return null
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return null
  const player = playerById(state, playerId)
  return patchOwnership(patchPlayer(state, playerId, { money: player.money + mortgageValue(space.price) }), spaceId, {
    mortgaged: true,
  })
}

export function nextUnmortgageState(state: GameState, playerId: string, spaceId: number): GameState | null {
  if (!unmortgageAllowed(state, playerId, spaceId)) return null
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return null
  const player = playerById(state, playerId)
  return patchOwnership(patchPlayer(state, playerId, { money: player.money - unmortgageCost(space.price) }), spaceId, {
    mortgaged: false,
  })
}

export function bestSellId(state: GameState, playerId: string): number | null {
  let best: PropertySpace | null = null
  for (const space of BOARD) {
    if (space.kind !== 'property' || !sellAllowed(state, playerId, space.id)) continue
    if (!best || space.houseCost > best.houseCost || (space.houseCost === best.houseCost && space.id < best.id)) {
      best = space
    }
  }
  return best?.id ?? null
}

export function bestMortgageId(state: GameState, playerId: string): number | null {
  let bestId: number | null = null
  let bestScore = Infinity
  for (const space of BOARD) {
    if (!isOwnable(space) || !mortgageAllowed(state, playerId, space.id)) continue
    let score = space.price
    if (space.kind === 'property' && ownsFullColor(state, playerId, space.color)) score += 10000
    if (space.kind === 'railroad') score += 500 * countRailroads(state, playerId)
    if (space.kind === 'utility') score += 400 * countUtilities(state, playerId)
    if (score < bestScore || (score === bestScore && (bestId === null || space.id < bestId))) {
      bestScore = score
      bestId = space.id
    }
  }
  return bestId
}

export function bestBuildId(state: GameState, playerId: string): number | null {
  for (const color of COLOR_BUILD_ORDER) {
    if (!ownsFullColor(state, playerId, color) || colorHasMortgage(state, color)) continue
    const options = propertiesInColor(color).filter((space) => buildAllowed(state, playerId, space.id))
    if (options.length === 0) continue
    options.sort((a, b) => b.rents[0] - a.rents[0] || a.id - b.id)
    return options[0]?.id ?? null
  }
  return null
}

export function maxRaisable(state: GameState, playerId: string): number {
  let cursor = state
  const start = playerById(cursor, playerId).money
  for (let guard = 0; guard < 80; guard++) {
    const sellId = bestSellId(cursor, playerId)
    if (sellId === null) break
    const next = nextSellState(cursor, playerId, sellId)
    if (!next) break
    cursor = next
  }
  for (let guard = 0; guard < 40; guard++) {
    const mortgageId = bestMortgageId(cursor, playerId)
    if (mortgageId === null) break
    const next = nextMortgageState(cursor, playerId, mortgageId)
    if (!next) break
    cursor = next
  }
  return playerById(cursor, playerId).money - start
}

export function canCoverDebt(state: GameState, playerId: string, amount: number): boolean {
  return playerById(state, playerId).money + maxRaisable(state, playerId) >= amount
}

function isIntegerMoney(value: number): boolean {
  return Number.isInteger(value) && value >= 0
}

function groupBlockedByBuildings(state: GameState, spaceId: number): boolean {
  const space = spaceAt(spaceId)
  if (space.kind !== 'property') return false
  return colorHasBuildings(state, space.color)
}


export function tradeBundle(money: number, properties: number[], jailCard = false, language: Language = 'zh-Hant'): string {
  const t = translator(language)
  const parts = [
    ...properties.map((id) => t('「%0」', t(spaceAt(id).name))),
    money > 0 ? formatMoney(money) : null,
    jailCard ? t('免獄卡') : null,
  ].filter((part): part is string => Boolean(part))
  return parts.length ? parts.join(t('、')) : t('無')
}

export function describeTradeSwap(state: GameState, offer: TradeOffer, language: Language = 'zh-Hant'): { given: string; received: string; sentence: string } {
  const from = playerById(state, offer.fromId)
  const to = playerById(state, offer.toId)
  const t = translator(language)
  const given = tradeBundle(offer.offerMoney, offer.offerProperties, offer.offerJailCard, language)
  const received = tradeBundle(offer.requestMoney, offer.requestProperties, offer.requestJailCard, language)
  const sentence = given === t('無') ? t('%0 向 %1 取得 %2', from.name, to.name, received)
    : received === t('無') ? t('%0 把 %1 給了 %2', from.name, given, to.name)
    : t('%0 以 %1 換得 %2', from.name, given, received)
  return { given, received, sentence }
}

export function evaluateTrade(state: GameState, offer: TradeOffer): { ok: true } | { ok: false; reason: string } {
  if (offer.fromId === offer.toId) return { ok: false, reason: '不能和自己交易' }
  const from = state.players.find((player) => player.id === offer.fromId)
  const to = state.players.find((player) => player.id === offer.toId)
  if (!from || !to) return { ok: false, reason: '找不到交易對象' }
  if (from.bankrupt || to.bankrupt) return { ok: false, reason: '破產玩家不能交易' }
  if (!isIntegerMoney(offer.offerMoney) || !isIntegerMoney(offer.requestMoney)) {
    return { ok: false, reason: '金額必須是 0 以上的整數' }
  }
  if (
    offer.offerMoney === 0 &&
    offer.requestMoney === 0 &&
    offer.offerProperties.length === 0 &&
    offer.requestProperties.length === 0 &&
    !offer.offerJailCard &&
    !offer.requestJailCard
  ) {
    return { ok: false, reason: '交易內容是空的' }
  }
  if (offer.offerJailCard && from.jailCards.length === 0) return { ok: false, reason: '你沒有免獄卡可以交易' }
  if (offer.requestJailCard && to.jailCards.length === 0) return { ok: false, reason: '對方沒有免獄卡' }
  const seen = new Set<number>()
  for (const id of [...offer.offerProperties, ...offer.requestProperties]) {
    if (seen.has(id)) return { ok: false, reason: '同一塊地產不能交易兩次' }
    seen.add(id)
    if (!isOwnable(spaceAt(id))) return { ok: false, reason: '只能交易地產、鐵路與公用事業' }
  }
  for (const id of offer.offerProperties) {
    if (state.ownership[id]?.ownerId !== from.id) return { ok: false, reason: '提案人沒有那塊地' }
    if (groupBlockedByBuildings(state, id)) return { ok: false, reason: '請先賣光該色組的房屋再交易' }
  }
  for (const id of offer.requestProperties) {
    if (state.ownership[id]?.ownerId !== to.id) return { ok: false, reason: '對方沒有那塊地' }
    if (groupBlockedByBuildings(state, id)) return { ok: false, reason: '對方該色組還有房屋，不能交易' }
  }
  const fromInterest = offer.requestProperties.reduce((sum, id) => {
    const space = spaceAt(id)
    if (!isOwnable(space) || !state.ownership[id]?.mortgaged) return sum
    return sum + interestOnMortgage(space.price)
  }, 0)
  const toInterest = offer.offerProperties.reduce((sum, id) => {
    const space = spaceAt(id)
    if (!isOwnable(space) || !state.ownership[id]?.mortgaged) return sum
    return sum + interestOnMortgage(space.price)
  }, 0)
  const fromCash = from.money - offer.offerMoney + offer.requestMoney
  const toCash = to.money - offer.requestMoney + offer.offerMoney
  if (from.money < offer.offerMoney || to.money < offer.requestMoney) {
    return { ok: false, reason: '現金不夠支付這筆交易' }
  }
  if (fromCash < fromInterest || toCash < toInterest) {
    return { ok: false, reason: '接手抵押地產時付不起 10% 利息' }
  }
  return { ok: true }
}

export function strategicValue(state: GameState, spaceId: number, forPlayerId: string): number {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return 0
  const own = state.ownership[spaceId]
  let value = own?.mortgaged ? mortgageValue(space.price) * 0.8 : space.price
  if (space.kind === 'property') {
    const ownedOthers = propertiesInColor(space.color).filter(
      (item) => item.id !== spaceId && state.ownership[item.id]?.ownerId === forPlayerId,
    ).length
    const needed = propertiesInColor(space.color).length - 1
    if (own?.ownerId !== forPlayerId && ownedOthers === needed) value *= 2.2
    else if (own?.ownerId !== forPlayerId && ownedOthers > 0) value *= 1.25
    if (own && own.buildings > 0) value += own.buildings * space.houseCost
  }
  if (space.kind === 'railroad' && own?.ownerId !== forPlayerId) {
    value *= 1 + 0.25 * countRailroads(state, forPlayerId)
  }
  if (space.kind === 'utility' && own?.ownerId !== forPlayerId && countUtilities(state, forPlayerId) > 0) {
    value *= 1.2
  }
  return Math.round(value)
}

export function buildingRefund(state: GameState, playerId: string): number {
  let refund = 0
  for (const space of BOARD) {
    if (space.kind !== 'property') continue
    const own = state.ownership[space.id]
    if (own?.ownerId === playerId && own.buildings > 0) refund += (own.buildings * space.houseCost) / 2
  }
  return refund
}

export function returnBuildingsToBank(state: GameState, playerId: string): GameState {
  let houses = state.housesRemaining
  let hotels = state.hotelsRemaining
  const ownership = { ...state.ownership }
  for (const space of BOARD) {
    if (space.kind !== 'property') continue
    const own = ownership[space.id]
    if (!own || own.ownerId !== playerId || own.buildings <= 0) continue
    if (own.buildings === 5) hotels += 1
    else houses += own.buildings
    ownership[space.id] = { ...own, buildings: 0 }
  }
  return { ...state, housesRemaining: houses, hotelsRemaining: hotels, ownership }
}
