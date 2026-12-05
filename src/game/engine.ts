import { CHANCE_CARDS, COMMUNITY_CARDS } from './cards'
import {
  GO_SALARY,
  HOUSE_SUPPLY,
  HOTEL_SUPPLY,
  JAIL_FINE,
  SPACE,
  STARTING_MONEY,
  interestOnMortgage,
  isOwnable,
  nearestRailroad,
  nearestUtility,
  spaceAt,
} from './board'
import { formatMoney, paymentReason } from './format'
import { localized, translator } from '../i18n/translate'
import {
  bestMortgageId,
  bestSellId,
  buildingRefund,
  calculateRent,
  canCoverDebt,
  currentPlayer,
  describeTradeSwap,
  evaluateTrade,
  incomeTaxAmounts,
  livingPlayers,
  nextBuildState,
  nextMortgageState,
  nextSellState,
  nextUnmortgageState,
  patchOwnership,
  patchPlayer,
  playerById,
  returnBuildingsToBank,
} from './logic'
import { rollDie, shuffle } from './random'
import type {
  Action,
  Card,
  DeckName,
  Effect,
  GameState,
  LogEntry,
  NewGameConfig,
  Ownership,
  Phase,
  Player,
  TokenId,
  TradeOffer,
} from './types'

function tradeSentence(state: GameState, offer: TradeOffer) {
  return { zh: describeTradeSwap(state, offer).sentence, en: describeTradeSwap(state, offer, 'en').sentence }
}

function pushLog(state: GameState, message: ReturnType<typeof localized>, tone: LogEntry['tone'] = 'info'): GameState {
  const entry: LogEntry = { id: state.logSeq + 1, message: message.zh, english: message.en, tone }
  return { ...state, log: [...state.log, entry].slice(-250), logSeq: state.logSeq + 1 }
}

function nextPlayerId(state: GameState, fromId: string, predicate: (player: Player) => boolean): string | null {
  const start = state.players.findIndex((player) => player.id === fromId)
  if (start < 0) return null
  for (let step = 1; step <= state.players.length; step++) {
    const player = state.players[(start + step) % state.players.length]
    if (player && predicate(player)) return player.id
  }
  return null
}

function nextAliveIndex(state: GameState, fromIndex: number): number {
  for (let step = 1; step <= state.players.length; step++) {
    const index = (fromIndex + step) % state.players.length
    if (!state.players[index]?.bankrupt) return index
  }
  return fromIndex
}

function endIfWon(state: GameState): GameState {
  if (state.phase === 'gameOver') return state
  const alive = livingPlayers(state)
  if (alive.length > 1) return state
  const winner = alive[0]
  return pushLog(
    {
      ...state,
      phase: 'gameOver',
      winnerId: winner?.id ?? null,
      pending: null,
      queue: [],
      rentContext: null,
    },
    winner ? localized('%0 成為最後的大富翁，遊戲結束！', winner.name) : localized('所有玩家都破產了'),
    'good',
  )
}

function advanceTurn(state: GameState): GameState {
  const ended = endIfWon(state)
  if (ended.phase === 'gameOver') return ended
  const nextIndex = nextAliveIndex(state, state.currentPlayerIndex)
  const player = state.players[nextIndex]
  if (!player) return ended
  return pushLog(
    {
      ...state,
      currentPlayerIndex: nextIndex,
      doublesCount: 0,
      pending: null,
      rentContext: null,
      phase: player.inJail ? 'awaitJail' : 'awaitRoll',
      turnNumber: state.turnNumber + 1,
    },
    localized('輪到 %0', player.name),
  )
}

function rememberMove(state: GameState, playerId: string, path: number[]): GameState {
  if (path.length === 0) return state
  const previous = state.lastMove
  const append = previous && previous.resolution === state.resolution && previous.playerId === playerId
  const full = append ? [...previous.path, ...path] : path
  const id = state.moveSeq + 1
  return { ...state, moveSeq: id, lastMove: { id, playerId, path: full, resolution: state.resolution } }
}

function forwardPath(from: number, steps: number): number[] {
  const path: number[] = []
  for (let i = 1; i <= steps; i++) path.push((from + i) % 40)
  return path
}

function backwardPath(from: number, steps: number): number[] {
  const path: number[] = []
  let pos = from
  for (let i = 0; i < steps; i++) {
    pos = (pos + 39) % 40
    path.push(pos)
  }
  return path
}

function applyPath(state: GameState, playerId: string, path: number[], collectGo: boolean): GameState {
  if (path.length === 0) {
    return { ...state, queue: [{ type: 'resolveSpace', playerId }, ...state.queue] }
  }
  const player = playerById(state, playerId)
  const dest = path[path.length - 1]
  if (dest === undefined) return state
  const passedGo = collectGo && path.includes(SPACE.go)
  let next = patchPlayer(state, playerId, { position: dest, money: player.money + (passedGo ? GO_SALARY : 0) })
  if (passedGo) next = pushLog(next, localized('%0 經過起點，獲得 %1', player.name, formatMoney(GO_SALARY)), 'good')
  next = pushLog(next, localized('%0 停在「%1」', player.name, localized(spaceAt(dest).name)))
  next = rememberMove(next, playerId, path)
  return { ...next, queue: [{ type: 'resolveSpace', playerId }, ...next.queue] }
}

function returnJailCard(state: GameState, deck: DeckName): GameState {
  const source = deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CARDS
  const card = source.find((item) => item.effect.type === 'jailCard')
  if (!card) return state
  if (deck === 'chance') return { ...state, chanceDiscard: [...state.chanceDiscard, card] }
  return { ...state, communityDiscard: [...state.communityDiscard, card] }
}

function releaseProperties(state: GameState, ownerId: string): GameState {
  const ownership: Record<number, Ownership> = { ...state.ownership }
  for (const spaceId of Object.keys(ownership)) {
    const id = Number(spaceId)
    const own = ownership[id]
    if (own?.ownerId === ownerId) ownership[id] = { ownerId: null, mortgaged: false, buildings: 0 }
  }
  return { ...state, ownership }
}

function giveProperty(state: GameState, spaceId: number, toId: string, chargeInterest: boolean): GameState {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return state
  const own = state.ownership[spaceId]
  if (!own) return state
  let next = patchOwnership(state, spaceId, { ownerId: toId, buildings: 0 })
  if (!chargeInterest || !own.mortgaged) return next
  const interest = interestOnMortgage(space.price)
  const creditor = playerById(next, toId)
  if (creditor.money >= interest) {
    next = patchPlayer(next, toId, { money: creditor.money - interest })
    return pushLog(next, localized('%0 為「%1」支付抵押利息 %2', creditor.name, localized(space.name), formatMoney(interest)), 'money')
  }
  next = patchOwnership(next, spaceId, { ownerId: null, mortgaged: false, buildings: 0 })
  return pushLog(next, localized('%0 付不起「%1」的抵押利息，地產收回銀行', creditor.name, localized(space.name)), 'bad')
}

function bankruptPlayer(state: GameState, debtorId: string, creditorId: string | 'bank'): GameState {
  const debtor = playerById(state, debtorId)
  const cash = debtor.money + buildingRefund(state, debtorId)
  let next = returnBuildingsToBank(state, debtorId)
  next = patchPlayer(next, debtorId, { money: 0, bankrupt: true, inJail: false, jailCards: [] })
  if (creditorId === 'bank') {
    for (const deck of debtor.jailCards) next = returnJailCard(next, deck)
    next = releaseProperties(next, debtorId)
    return pushLog(next, localized('%0 對銀行破產，剩餘資產收回銀行', debtor.name), 'bad')
  }
  const creditor = playerById(next, creditorId)
  next = patchPlayer(next, creditorId, {
    money: creditor.money + cash,
    jailCards: [...creditor.jailCards, ...debtor.jailCards],
  })
  next = pushLog(next, localized('%0 破產，將 %1 與名下地產交給 %2', debtor.name, formatMoney(cash), creditor.name), 'bad')
  const ids = Object.keys(next.ownership).map(Number)
  for (const id of ids) {
    if (next.ownership[id]?.ownerId === debtorId) next = giveProperty(next, id, creditorId, true)
  }
  return next
}

function enqueueCard(state: GameState, playerId: string, card: Card): GameState {
  const player = playerById(state, playerId)
  const effect = card.effect
  switch (effect.type) {
    case 'advance':
      return {
        ...state,
        rentContext: null,
        queue: [{ type: 'moveTo', playerId, to: effect.to, collectGo: effect.collectGo }, ...state.queue],
      }
    case 'nearestRailroad':
      return {
        ...state,
        rentContext: { railroadDouble: true, utilityTenTimes: false },
        queue: [{ type: 'moveTo', playerId, to: nearestRailroad(player.position), collectGo: true }, ...state.queue],
      }
    case 'nearestUtility':
      return {
        ...state,
        rentContext: { railroadDouble: false, utilityTenTimes: true },
        queue: [{ type: 'moveTo', playerId, to: nearestUtility(player.position), collectGo: true }, ...state.queue],
      }
    case 'money':
      if (effect.amount >= 0) {
        return { ...state, queue: [{ type: 'collect', playerId, amount: effect.amount, reason: '卡片' }, ...state.queue] }
      }
      return {
        ...state,
        queue: [{ type: 'pay', fromId: playerId, toId: 'bank', amount: -effect.amount, reason: '卡片' }, ...state.queue],
      }
    case 'jailCard':
      return patchPlayer(pushLog(state, localized('%0 獲得免獄卡', player.name), 'good'), playerId, {
        jailCards: [...player.jailCards, card.deck],
      })
    case 'goBack':
      return { ...state, rentContext: null, queue: [{ type: 'moveBack', playerId, steps: effect.steps }, ...state.queue] }
    case 'goToJail':
      return { ...state, queue: [{ type: 'goToJail', playerId }, ...state.queue] }
    case 'repairs':
      return {
        ...state,
        queue: [{ type: 'repairs', playerId, perHouse: effect.perHouse, perHotel: effect.perHotel }, ...state.queue],
      }
    case 'payEach':
      return { ...state, queue: [{ type: 'payEach', playerId, amount: effect.amount, reason: '董事長酬勞' }, ...state.queue] }
    case 'collectEach':
      return { ...state, queue: [{ type: 'collectEach', playerId, amount: effect.amount, reason: '生日紅包' }, ...state.queue] }
    default:
      return state
  }
}

function drawCard(state: GameState, playerId: string, deckName: DeckName, rng: () => number): GameState {
  let deck = [...(deckName === 'chance' ? state.chanceDeck : state.communityDeck)]
  let discard = [...(deckName === 'chance' ? state.chanceDiscard : state.communityDiscard)]
  if (deck.length === 0) {
    if (discard.length === 0) return pushLog(state, localized('牌堆是空的'), 'bad')
    deck = shuffle(discard, rng)
    discard = []
  }
  const card = deck.shift()
  if (!card) return state
  const player = playerById(state, playerId)
  const label = deckName === 'chance' ? '機會' : '命運'
  let next: GameState = {
    ...state,
    cardSeq: state.cardSeq + 1,
    lastCard: { drawId: state.cardSeq + 1, cardId: card.id, text: card.text, deck: deckName },
  }
  if (deckName === 'chance') {
    next = { ...next, chanceDeck: deck, chanceDiscard: card.effect.type === 'jailCard' ? discard : [...discard, card] }
  } else {
    next = {
      ...next,
      communityDeck: deck,
      communityDiscard: card.effect.type === 'jailCard' ? discard : [...discard, card],
    }
  }
  next = pushLog(next, localized('%0 抽到%1：「%2」', player.name, localized(label), localized(card.text)), 'money')
  return enqueueCard(next, playerId, card)
}

function resolveOwnable(state: GameState, playerId: string, spaceId: number, rng: () => number): GameState {
  const space = spaceAt(spaceId)
  if (!isOwnable(space)) return state
  const own = state.ownership[spaceId]
  const player = playerById(state, playerId)
  if (!own?.ownerId) {
    return pushLog(
      { ...state, pending: { type: 'buy', spaceId, playerId }, phase: 'awaitBuy', rentContext: null },
      localized('「%0」沒有主人，可用 %1 購買', localized(space.name), formatMoney(space.price)),
    )
  }
  if (own.ownerId === playerId) {
    return pushLog({ ...state, rentContext: null }, localized('%0 停在自己的「%1」', player.name, localized(space.name)))
  }
  const owner = playerById(state, own.ownerId)
  if (owner.bankrupt) return { ...state, rentContext: null }
  if (own.mortgaged) return pushLog({ ...state, rentContext: null }, localized('「%0」抵押中，不用付租金', localized(space.name)))

  let next = state
  let diceTotal = (state.dice?.[0] ?? 0) + (state.dice?.[1] ?? 0)
  if (space.kind === 'utility' && state.rentContext?.utilityTenTimes) {
    const rolled: [number, number] = [rollDie(rng), rollDie(rng)]
    diceTotal = rolled[0] + rolled[1]
    next = pushLog({ ...next, dice: rolled }, localized('%0 為公用事業租金擲出 %1 + %2', player.name, rolled[0], rolled[1]), 'money')
  }
  const rent = calculateRent(next, spaceId, diceTotal, {
    railroadDouble: Boolean(next.rentContext?.railroadDouble),
    utilityMultiplier: next.rentContext?.utilityTenTimes ? 10 : undefined,
  })
  next = { ...next, rentContext: null }
  if (rent <= 0) return next
  return {
    ...next,
    queue: [{ type: 'pay', fromId: playerId, toId: owner.id, amount: rent, reason: `「${space.name}」租金` }, ...next.queue],
  }
}

function resolveSpace(state: GameState, playerId: string, rng: () => number): GameState {
  const player = playerById(state, playerId)
  if (player.bankrupt) return state
  const space = spaceAt(player.position)
  switch (space.kind) {
    case 'go':
    case 'jail':
    case 'freeParking':
      return { ...state, rentContext: null }
    case 'goToJail':
      return { ...state, queue: [{ type: 'goToJail', playerId }, ...state.queue] }
    case 'tax':
      if (space.tax === 'income') return { ...state, pending: { type: 'tax', playerId }, phase: 'awaitTax', rentContext: null }
      return {
        ...state,
        rentContext: null,
        queue: [{ type: 'pay', fromId: playerId, toId: 'bank', amount: space.amount, reason: '奢侈稅' }, ...state.queue],
      }
    case 'chance':
      return { ...state, queue: [{ type: 'drawCard', playerId, deck: 'chance' }, ...state.queue] }
    case 'community':
      return { ...state, queue: [{ type: 'drawCard', playerId, deck: 'community' }, ...state.queue] }
    default:
      return resolveOwnable(state, playerId, space.id, rng)
  }
}

function sendToJail(state: GameState, playerId: string): GameState {
  const player = playerById(state, playerId)
  let next = patchPlayer(state, playerId, { inJail: true, jailAttempts: 0, position: SPACE.jail })
  next = pushLog(next, localized('%0 進入監獄，本回合結束', player.name), 'bad')
  next = rememberMove(next, playerId, player.position === SPACE.jail ? [] : [SPACE.jail])
  return advanceTurn({ ...next, doublesCount: 0, queue: [], pending: null, rentContext: null })
}

function applyEffect(state: GameState, effect: Effect, rng: () => number): GameState {
  switch (effect.type) {
    case 'moveSteps': {
      const player = playerById(state, effect.playerId)
      if (player.bankrupt) return state
      return applyPath(state, effect.playerId, forwardPath(player.position, effect.steps), effect.collectGo)
    }
    case 'moveTo': {
      const player = playerById(state, effect.playerId)
      if (player.bankrupt) return state
      const steps = (effect.to - player.position + 40) % 40
      return applyPath(state, effect.playerId, forwardPath(player.position, steps), effect.collectGo)
    }
    case 'moveBack': {
      const player = playerById(state, effect.playerId)
      if (player.bankrupt) return state
      return applyPath(state, effect.playerId, backwardPath(player.position, effect.steps), false)
    }
    case 'resolveSpace':
      return resolveSpace(state, effect.playerId, rng)
    case 'pay': {
      if (effect.amount <= 0) return state
      const payer = state.players.find((player) => player.id === effect.fromId)
      if (!payer || payer.bankrupt) return state
      if (payer.money < effect.amount) {
        return {
          ...state,
          queue: [effect, ...state.queue],
          pending: {
            type: 'debt',
            debtorId: payer.id,
            creditorId: effect.toId,
            amount: effect.amount,
            reason: effect.reason,
          },
          phase: 'awaitDebt',
        }
      }
      let next = patchPlayer(state, payer.id, { money: payer.money - effect.amount })
      if (effect.toId === 'bank') {
        return pushLog(next, localized('%0 支付 %1 給銀行（%2）', payer.name, formatMoney(effect.amount), paymentReason(effect.reason)), 'money')
      }
      const creditor = playerById(next, effect.toId)
      next = patchPlayer(next, creditor.id, { money: creditor.money + effect.amount })
      return pushLog(next, localized('%0 支付 %1 給 %2（%3）', payer.name, formatMoney(effect.amount), creditor.name, paymentReason(effect.reason)), 'money')
    }
    case 'collect': {
      if (effect.amount <= 0) return state
      const player = playerById(state, effect.playerId)
      if (player.bankrupt) return state
      return pushLog(
        patchPlayer(state, player.id, { money: player.money + effect.amount }),
        localized('%0 獲得 %1（%2）', player.name, formatMoney(effect.amount), paymentReason(effect.reason)),
        'good',
      )
    }
    case 'goToJail':
      return sendToJail(state, effect.playerId)
    case 'leaveJailMove': {
      const player = playerById(state, effect.playerId)
      if (player.bankrupt) return state
      const freed = patchPlayer(state, effect.playerId, { inJail: false, jailAttempts: 0 })
      return applyPath({ ...freed, doublesCount: 0 }, effect.playerId, forwardPath(player.position, effect.steps), true)
    }
    case 'drawCard':
      return drawCard(state, effect.playerId, effect.deck, rng)
    case 'afterLanding': {
      const player = playerById(state, effect.playerId)
      const cleared = { ...state, rentContext: null }
      if (player.bankrupt || cleared.players[cleared.currentPlayerIndex]?.bankrupt) return advanceTurn(cleared)
      if (player.inJail || cleared.doublesCount <= 0) return advanceTurn(cleared)
      return pushLog({ ...cleared, phase: 'awaitRoll', pending: null }, localized('%0 擲出雙骰，可以再擲一次', player.name), 'good')
    }
    case 'repairs': {
      let houses = 0
      let hotels = 0
      for (const id of Object.keys(state.ownership)) {
        const own = state.ownership[Number(id)]
        const space = spaceAt(Number(id))
        if (space.kind !== 'property' || own?.ownerId !== effect.playerId) continue
        if (own.buildings >= 5) hotels += 1
        else houses += own.buildings
      }
      const amount = houses * effect.perHouse + hotels * effect.perHotel
      const player = playerById(state, effect.playerId)
      if (amount <= 0) return pushLog(state, localized('%0 沒有建物需要修繕', player.name))
      return {
        ...pushLog(state, localized('%0 修繕建物，房屋 %1 棟、旅館 %2 間', player.name, houses, hotels), 'money'),
        queue: [{ type: 'pay', fromId: effect.playerId, toId: 'bank', amount, reason: '修繕費' }, ...state.queue],
      }
    }
    case 'collectEach':
    case 'payEach': {
      const others = state.players.filter((player) => !player.bankrupt && player.id !== effect.playerId)
      if (others.length === 0) return state
      const pays: Effect[] = others.map((player) =>
        effect.type === 'payEach'
          ? { type: 'pay', fromId: effect.playerId, toId: player.id, amount: effect.amount, reason: effect.reason }
          : { type: 'pay', fromId: player.id, toId: effect.playerId, amount: effect.amount, reason: effect.reason },
      )
      return { ...state, queue: [...pays, ...state.queue] }
    }
    default:
      return state
  }
}

function process(state: GameState, rng: () => number): GameState {
  let cursor = state
  for (let guard = 0; guard < 200; guard++) {
    cursor = endIfWon(cursor)
    if (cursor.phase === 'gameOver') return cursor
    if (cursor.pending?.type === 'debt') {
      const debt = cursor.pending
      const debtor = playerById(cursor, debt.debtorId)
      const head = cursor.queue[0]
      if (
        !debtor.bankrupt &&
        debtor.money >= debt.amount &&
        head?.type === 'pay' &&
        head.fromId === debt.debtorId &&
        head.amount === debt.amount
      ) {
        cursor = { ...cursor, pending: null }
        continue
      }
      return cursor
    }
    if (cursor.pending) return cursor
    const effect = cursor.queue[0]
    if (!effect) return cursor
    cursor = applyEffect({ ...cursor, queue: cursor.queue.slice(1) }, effect, rng)
  }
  return advanceTurn(pushLog({ ...cursor, queue: [], pending: null }, localized('系統中止了過長的結算'), 'bad'))
}

function syncPhase(state: GameState): GameState {
  if (state.phase === 'gameOver' || state.winnerId) {
    return state.phase === 'gameOver' ? state : { ...state, phase: 'gameOver' }
  }
  if (state.pending) {
    const phase: Phase =
      state.pending.type === 'buy'
        ? 'awaitBuy'
        : state.pending.type === 'auction'
          ? 'awaitAuction'
          : state.pending.type === 'tax'
            ? 'awaitTax'
            : state.pending.type === 'debt'
              ? 'awaitDebt'
              : 'awaitTrade'
    return state.phase === phase ? state : { ...state, phase }
  }
  const player = state.players[state.currentPlayerIndex]
  if (!player || player.bankrupt) return advanceTurn(state)
  const phase: Phase = player.inJail ? 'awaitJail' : 'awaitRoll'
  return state.phase === phase ? state : { ...state, phase }
}

function normalizeAuction(state: GameState): GameState {
  const pending = state.pending
  if (pending?.type !== 'auction') return state
  const active = livingPlayers(state).filter((player) => !pending.passed.includes(player.id))
  if (pending.highBidderId && active.length === 1 && active[0]?.id === pending.highBidderId) {
    return completeSale(state, pending.highBidderId, pending.highBid, pending.spaceId)
  }
  if (active.length === 0) return completeUnsold(state, pending.spaceId)
  if (!active.some((player) => player.id === pending.toActId)) {
    const next = nextPlayerId(state, pending.toActId, (player) => active.some((item) => item.id === player.id))
    if (!next) return completeUnsold(state, pending.spaceId)
    return { ...state, pending: { ...pending, toActId: next } }
  }
  return state
}

function completeSale(state: GameState, buyerId: string, amount: number, spaceId: number): GameState {
  const buyer = playerById(state, buyerId)
  const space = spaceAt(spaceId)
  if (!isOwnable(space) || buyer.money < amount) return completeUnsold(state, spaceId)
  const next = patchOwnership(patchPlayer(state, buyerId, { money: buyer.money - amount }), spaceId, {
    ownerId: buyerId,
    mortgaged: false,
    buildings: 0,
  })
  return {
    ...pushLog(next, localized('%0 以 %1 拍得「%2」', buyer.name, formatMoney(amount), localized(space.name)), 'good'),
    pending: null,
    rentContext: null,
  }
}

function completeUnsold(state: GameState, spaceId: number): GameState {
  return {
    ...pushLog(state, localized('「%0」流標，仍然沒有主人', localized(spaceAt(spaceId).name))),
    pending: null,
    rentContext: null,
  }
}

function startAuction(state: GameState, spaceId: number): GameState {
  const current = currentPlayer(state)
  const first = nextPlayerId(state, current.id, (player) => !player.bankrupt)
  if (!first) return { ...state, pending: null }
  return normalizeAuction({
    ...pushLog(state, localized('「%0」進入拍賣', localized(spaceAt(spaceId).name)), 'money'),
    pending: { type: 'auction', spaceId, highBid: 0, highBidderId: null, passed: [], toActId: first },
    phase: 'awaitAuction',
    rentContext: null,
  })
}

function transferJailCard(state: GameState, fromId: string, toId: string): GameState {
  const from = playerById(state, fromId)
  const card = from.jailCards[0]
  if (!card) return state
  let next = patchPlayer(state, fromId, { jailCards: from.jailCards.slice(1) })
  next = patchPlayer(next, toId, { jailCards: [...playerById(next, toId).jailCards, card] })
  return next
}

function applyTrade(state: GameState, offer: TradeOffer): GameState {
  const from = playerById(state, offer.fromId)
  const to = playerById(state, offer.toId)
  let next = patchPlayer(state, from.id, { money: from.money - offer.offerMoney + offer.requestMoney })
  next = patchPlayer(next, to.id, { money: to.money - offer.requestMoney + offer.offerMoney })
  for (const id of offer.offerProperties) next = giveProperty(next, id, to.id, true)
  for (const id of offer.requestProperties) next = giveProperty(next, id, from.id, true)
  if (offer.offerJailCard) next = transferJailCard(next, from.id, to.id)
  if (offer.requestJailCard) next = transferJailCard(next, to.id, from.id)
  const swap = tradeSentence(state, offer)
  const accepted = to.isAI ? localized('，%0 接受', to.name) : ''
  return { ...pushLog(next, localized('%0%1', swap, accepted), 'good'), pending: null }
}

function canDevelop(state: GameState): boolean {
  return (state.phase === 'awaitRoll' || state.phase === 'awaitJail') && !state.pending
}

function managingPlayerId(state: GameState): string | null {
  if (state.pending?.type === 'debt') return state.pending.debtorId
  if (canDevelop(state)) return currentPlayer(state).id
  return null
}

function resolveDice(dice: [number, number] | undefined, rng: () => number): [number, number] {
  if (
    dice &&
    Number.isInteger(dice[0]) &&
    Number.isInteger(dice[1]) &&
    dice[0] >= 1 &&
    dice[0] <= 6 &&
    dice[1] >= 1 &&
    dice[1] <= 6
  ) {
    return [dice[0], dice[1]]
  }
  return [rollDie(rng), rollDie(rng)]
}

function reduce(state: GameState, action: Action, rng: () => number): GameState {
  if (state.phase === 'gameOver') return state
  switch (action.type) {
    case 'ROLL': {
      const dice = resolveDice(action.dice, rng)
      if (state.phase === 'awaitJail' && !state.pending) return rollInJail(state, dice)
      if (state.phase !== 'awaitRoll' || state.pending) return state
      return rollFree(state, dice)
    }
    case 'BUY': {
      const pending = state.pending
      if (pending?.type !== 'buy') return state
      const space = spaceAt(pending.spaceId)
      if (!isOwnable(space)) return state
      const player = playerById(state, pending.playerId)
      if (player.money < space.price) return state
      const next = patchOwnership(patchPlayer(state, player.id, { money: player.money - space.price }), space.id, {
        ownerId: player.id,
        mortgaged: false,
        buildings: 0,
      })
      return { ...pushLog(next, localized('%0 以 %1 買下「%2」', player.name, formatMoney(space.price), localized(space.name)), 'good'), pending: null }
    }
    case 'DECLINE_BUY': {
      if (state.pending?.type !== 'buy') return state
      return startAuction({ ...state, pending: null }, state.pending.spaceId)
    }
    case 'AUCTION_BID': {
      const pending = state.pending
      if (pending?.type !== 'auction') return state
      const actor = playerById(state, pending.toActId)
      const amount = Math.floor(action.amount)
      if (!Number.isInteger(amount) || amount <= pending.highBid || amount > actor.money) return state
      const toActId = nextPlayerId(state, actor.id, (player) => !player.bankrupt && !pending.passed.includes(player.id)) ?? actor.id
      return normalizeAuction({
        ...pushLog(state, localized('%0 出價 %1', actor.name, formatMoney(amount)), 'money'),
        pending: { ...pending, highBid: amount, highBidderId: actor.id, toActId },
      })
    }
    case 'AUCTION_PASS': {
      const pending = state.pending
      if (pending?.type !== 'auction') return state
      const actor = playerById(state, pending.toActId)
      const passed = [...pending.passed, actor.id]
      const toActId = nextPlayerId(state, actor.id, (player) => !player.bankrupt && !passed.includes(player.id)) ?? actor.id
      return normalizeAuction({
        ...pushLog(state, localized('%0 放棄出價', actor.name)),
        pending: { ...pending, passed, toActId },
      })
    }
    case 'CHOOSE_TAX': {
      const pending = state.pending
      if (pending?.type !== 'tax') return state
      const amounts = incomeTaxAmounts(state, pending.playerId)
      const amount = action.mode === 'flat' ? amounts.flat : amounts.percent
      const reason = action.mode === 'flat' ? '所得稅 $200' : '所得稅 10%'
      return {
        ...state,
        pending: null,
        queue: [{ type: 'pay', fromId: pending.playerId, toId: 'bank', amount, reason }, ...state.queue],
      }
    }
    case 'BUILD':
    case 'SELL_BUILDING':
    case 'MORTGAGE':
    case 'UNMORTGAGE':
      return manageProperty(state, action)
    case 'PAY_JAIL': {
      if (state.phase !== 'awaitJail' || state.pending) return state
      const player = currentPlayer(state)
      if (player.money < JAIL_FINE) return state
      const next = patchPlayer(state, player.id, { money: player.money - JAIL_FINE, inJail: false, jailAttempts: 0 })
      return { ...pushLog(next, localized('%0 支付 %1 提前出獄', player.name, formatMoney(JAIL_FINE)), 'money'), phase: 'awaitRoll' }
    }
    case 'USE_JAIL_CARD': {
      if (state.phase !== 'awaitJail' || state.pending) return state
      const player = currentPlayer(state)
      const deck = player.jailCards[0]
      if (!deck) return state
      let next = patchPlayer(state, player.id, { jailCards: player.jailCards.slice(1), inJail: false, jailAttempts: 0 })
      next = returnJailCard(next, deck)
      return { ...pushLog(next, localized('%0 使用免獄卡出獄', player.name), 'good'), phase: 'awaitRoll' }
    }
    case 'DECLARE_BANKRUPTCY': {
      const pending = state.pending
      if (pending?.type !== 'debt') return state
      if (canCoverDebt(state, pending.debtorId, pending.amount)) return state
      let next = bankruptPlayer(state, pending.debtorId, pending.creditorId)
      const head = next.queue[0]
      if (head?.type === 'pay' && head.fromId === pending.debtorId) next = { ...next, queue: next.queue.slice(1) }
      return { ...next, pending: null }
    }
    case 'RAISE_FUNDS':
      return raiseFunds(state)
    case 'PROPOSE_TRADE': {
      if (!canDevelop(state)) return state
      const offer: TradeOffer = {
        ...action.offer,
        offerProperties: [...action.offer.offerProperties],
        requestProperties: [...action.offer.requestProperties],
      }
      if (offer.fromId !== currentPlayer(state).id) return state
      if (!evaluateTrade(state, offer).ok) return state
      const to = playerById(state, offer.toId)
      return {
        ...pushLog(state, localized('%0 向 %1 提案交易：%2', currentPlayer(state).name, to.name, tradeSentence(state, offer)), 'money'),
        pending: { type: 'trade', offer },
        phase: 'awaitTrade',
      }
    }
    case 'ACCEPT_TRADE': {
      const pending = state.pending
      if (pending?.type !== 'trade') return state
      const verdict = evaluateTrade(state, pending.offer)
      if (!verdict.ok) return { ...pushLog(state, localized('交易無法完成：%0', localized(verdict.reason)), 'bad'), pending: null }
      return applyTrade(state, pending.offer)
    }
    case 'REJECT_TRADE':
    case 'CANCEL_TRADE': {
      if (state.pending?.type !== 'trade') return state
      const offer = state.pending.offer
      if (action.type === 'CANCEL_TRADE') {
        const who = playerById(state, offer.fromId)
        return { ...pushLog(state, localized('%0 收回交易提案', who.name)), pending: null }
      }
      const who = playerById(state, offer.toId)
      const reason = action.reason ? localized('：%0', localized(action.reason)) : localized('了這筆交易')
      return { ...pushLog(state, localized('%0 拒絕%1', who.name, reason)), pending: null }
    }
    default:
      return state
  }
}

function rollFree(state: GameState, dice: [number, number]): GameState {
  const player = currentPlayer(state)
  const double = dice[0] === dice[1]
  const doublesCount = double ? state.doublesCount + 1 : 0
  let next: GameState = { ...state, dice, doublesCount, rentContext: null, resolution: state.resolution + 1 }
  next = pushLog(next, localized('%0 擲出 %1 + %2 = %3%4', player.name, dice[0], dice[1], dice[0] + dice[1], double ? localized('，雙骰') : ''), 'money')
  if (doublesCount >= 3) {
    next = pushLog(next, localized('%0 連續三次雙骰，立刻前往監獄！', player.name), 'bad')
    return { ...next, queue: [{ type: 'goToJail', playerId: player.id }] }
  }
  return {
    ...next,
    queue: [
      { type: 'moveSteps', playerId: player.id, steps: dice[0] + dice[1], collectGo: true },
      { type: 'afterLanding', playerId: player.id },
    ],
  }
}

function rollInJail(state: GameState, dice: [number, number]): GameState {
  const player = currentPlayer(state)
  let next: GameState = { ...state, dice, doublesCount: 0, rentContext: null, resolution: state.resolution + 1 }
  next = pushLog(next, localized('%0 在獄中擲出 %1 + %2', player.name, dice[0], dice[1]), 'money')
  if (dice[0] === dice[1]) {
    next = patchPlayer(next, player.id, { inJail: false, jailAttempts: 0 })
    next = pushLog(next, localized('%0 擲出雙骰，離開監獄', player.name), 'good')
    return {
      ...next,
      queue: [
        { type: 'moveSteps', playerId: player.id, steps: dice[0] + dice[1], collectGo: true },
        { type: 'afterLanding', playerId: player.id },
      ],
    }
  }
  if (player.jailAttempts >= 2) {
    next = pushLog(next, localized('%0 第三次沒有擲出雙骰，必須支付出獄金', player.name), 'bad')
    return {
      ...next,
      queue: [
        { type: 'pay', fromId: player.id, toId: 'bank', amount: JAIL_FINE, reason: '出獄金' },
        { type: 'leaveJailMove', playerId: player.id, steps: dice[0] + dice[1] },
        { type: 'afterLanding', playerId: player.id },
      ],
    }
  }
  next = patchPlayer(next, player.id, { jailAttempts: player.jailAttempts + 1 })
  return advanceTurn(pushLog(next, localized('%0 留在監獄（第 %1 次失敗）', player.name, player.jailAttempts + 1), 'bad'))
}

function manageProperty(state: GameState, action: Extract<Action, { type: 'BUILD' | 'SELL_BUILDING' | 'MORTGAGE' | 'UNMORTGAGE' }>): GameState {
  const playerId = action.type === 'BUILD' || action.type === 'UNMORTGAGE' ? (canDevelop(state) ? currentPlayer(state).id : null) : managingPlayerId(state)
  if (!playerId) return state
  if ((action.type === 'SELL_BUILDING' || action.type === 'MORTGAGE') && state.phase === 'awaitDebt') {
    if (state.pending?.type !== 'debt' || state.pending.debtorId !== playerId) return state
  }
  const player = playerById(state, playerId)
  if (action.type === 'BUILD') {
    const next = nextBuildState(state, playerId, action.spaceId)
    if (!next) return state
    const buildings = next.ownership[action.spaceId]?.buildings ?? 0
    const label = buildings >= 5 ? localized('蓋了旅館') : localized('蓋了第 %0 棟房屋', buildings)
    return pushLog(next, localized('%0 在「%1」%2', player.name, localized(spaceAt(action.spaceId).name), label), 'good')
  }
  if (action.type === 'SELL_BUILDING') {
    const before = state.ownership[action.spaceId]?.buildings ?? 0
    const next = nextSellState(state, playerId, action.spaceId)
    if (!next) return state
    return pushLog(next, localized('%0 賣出「%1」的%2', player.name, localized(spaceAt(action.spaceId).name), before >= 5 ? localized('旅館') : localized('一棟房屋')), 'money')
  }
  if (action.type === 'MORTGAGE') {
    const next = nextMortgageState(state, playerId, action.spaceId)
    if (!next) return state
    return pushLog(next, localized('%0 抵押「%1」', player.name, localized(spaceAt(action.spaceId).name)), 'money')
  }
  const next = nextUnmortgageState(state, playerId, action.spaceId)
  if (!next) return state
  return pushLog(next, localized('%0 贖回「%1」', player.name, localized(spaceAt(action.spaceId).name)), 'good')
}

function raiseFunds(state: GameState): GameState {
  const pending = state.pending
  if (pending?.type !== 'debt') return state
  let next = state
  const debtorId = pending.debtorId
  for (let guard = 0; guard < 60 && playerById(next, debtorId).money < pending.amount; guard++) {
    const sellId = bestSellId(next, debtorId)
    if (sellId !== null) {
      const sold = nextSellState(next, debtorId, sellId)
      if (!sold) break
      next = pushLog(sold, localized('%0 出售「%1」的建物來籌款', playerById(sold, debtorId).name, localized(spaceAt(sellId).name)), 'money')
      continue
    }
    const mortgageId = bestMortgageId(next, debtorId)
    if (mortgageId !== null) {
      const mortgaged = nextMortgageState(next, debtorId, mortgageId)
      if (!mortgaged) break
      next = pushLog(mortgaged, localized('%0 抵押「%1」來籌款', playerById(mortgaged, debtorId).name, localized(spaceAt(mortgageId).name)), 'money')
      continue
    }
    break
  }
  return next === state ? { ...state } : next
}

export function createInitialState(config: NewGameConfig, rng: () => number = Math.random): GameState {
  if (config.players.length < 2 || config.players.length > 4) throw new Error('需要 2 到 4 位玩家')
  const pool: TokenId[] = ['car', 'dog', 'hat', 'ship']
  const used = new Set<TokenId>()
  const players: Player[] = config.players.map((input, index) => {
    let token = input.token
    if (used.has(token)) token = pool.find((item) => !used.has(item)) ?? 'car'
    used.add(token)
    return {
      id: `p${index + 1}`,
      name: input.name.trim().slice(0, 10) || `玩家${'一二三四'[index] ?? index + 1}`,
      isAI: input.isAI,
      token,
      money: STARTING_MONEY,
      position: 0,
      inJail: false,
      jailAttempts: 0,
      bankrupt: false,
      jailCards: [],
    }
  })
  const ownership: Record<number, Ownership> = {}
  for (const space of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39]) {
    const tile = spaceAt(space)
    if (isOwnable(tile)) ownership[tile.id] = { ownerId: null, mortgaged: false, buildings: 0 }
  }
  const first = players[0]
  if (!first) throw new Error('沒有玩家')
  let state: GameState = {
    version: 1,
    players,
    currentPlayerIndex: 0,
    phase: 'awaitRoll',
    ownership,
    housesRemaining: HOUSE_SUPPLY,
    hotelsRemaining: HOTEL_SUPPLY,
    chanceDeck: shuffle(CHANCE_CARDS, rng),
    chanceDiscard: [],
    communityDeck: shuffle(COMMUNITY_CARDS, rng),
    communityDiscard: [],
    log: [],
    logSeq: 0,
    dice: null,
    doublesCount: 0,
    pending: null,
    queue: [],
    lastMove: null,
    moveSeq: 0,
    resolution: 0,
    lastCard: null,
    cardSeq: 0,
    rentContext: null,
    winnerId: null,
    turnNumber: 1,
  }
  const playerList = (language: 'zh-Hant' | 'en') => {
    const t = translator(language)
    return players.map((player) => player.name + (player.isAI ? t('（電腦）') : '')).join(t('、'))
  }
  const names = { zh: playerList('zh-Hant'), en: playerList('en') }
  state = pushLog(state, localized('遊戲開始。%0。每人 %1。', names, formatMoney(STARTING_MONEY)))
  state = pushLog(state, localized('輪到 %0', first.name))
  return state
}

export function applyAction(state: GameState, action: Action, rng: () => number = Math.random): GameState {
  const reduced = reduce(state, action, rng)
  if (reduced === state) return state
  return syncPhase(process(reduced, rng))
}
