import { describe, expect, it } from 'vitest'
import { nextAiAction } from '../src/game/ai'
import { SPACE } from '../src/game/board'
import { CHANCE_CARDS, COMMUNITY_CARDS } from '../src/game/cards'
import { applyAction, createInitialState } from '../src/game/engine'
import { checkInvariants } from '../src/game/invariants'
import { buildAllowed, evaluateTrade, sellAllowed } from '../src/game/logic'
import { mulberry32 } from '../src/game/random'
import { hydrateState, serializeState } from '../src/game/storage'
import type { GameState } from '../src/game/types'
import { fresh, give, patchPlayer, ready } from './helpers'

function money(state: GameState, index: number): number {
  return state.players[index]?.money ?? -1
}

describe('movement, purchase and passing Go', () => {
  it('starts a 2–4 player game and rejects other counts', () => {
    const state = fresh(['甲', '乙', '丙'])
    expect(state.players.map((player) => player.money)).toEqual([1500, 1500, 1500])
    expect(state.phase).toBe('awaitRoll')
    expect(() => createInitialState({ players: [{ name: '只', isAI: false, token: 'car' }] })).toThrow()
  })

  it('offers a purchase and collects salary when passing Go', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 39 }))
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.players[0]?.position).toBe(SPACE.mediterranean)
    expect(state.phase).toBe('awaitBuy')
    expect(state.pending).toMatchObject({ type: 'buy', spaceId: SPACE.mediterranean })
    expect(money(state, 0)).toBe(1700)
    state = applyAction(state, { type: 'BUY' })
    expect(state.ownership[SPACE.mediterranean]?.ownerId).toBe('p1')
    expect(money(state, 0)).toBe(1640)
    expect(state.doublesCount).toBe(1)
    expect(state.phase).toBe('awaitRoll')
    expect(state.currentPlayerIndex).toBe(0)
  })

  it('auctions a declined property to the highest bidder', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 0 }))
    state = applyAction(state, { type: 'ROLL', dice: [1, 2] })
    expect(state.pending).toMatchObject({ type: 'buy', spaceId: SPACE.baltic })
    state = applyAction(state, { type: 'DECLINE_BUY' })
    expect(state.phase).toBe('awaitAuction')
    expect(state.pending).toMatchObject({ toActId: 'p2', highBid: 0 })
    state = applyAction(state, { type: 'AUCTION_BID', amount: 40 })
    state = applyAction(state, { type: 'AUCTION_PASS' })
    expect(state.ownership[SPACE.baltic]?.ownerId).toBe('p2')
    expect(money(state, 1)).toBe(1460)
    expect(state.currentPlayerIndex).toBe(1)
  })

  it('leaves the lot unsold when everyone passes', () => {
    let state = ready(fresh())
    state = applyAction(state, { type: 'ROLL', dice: [1, 2] })
    state = applyAction(state, { type: 'DECLINE_BUY' })
    state = applyAction(state, { type: 'AUCTION_PASS' })
    state = applyAction(state, { type: 'AUCTION_PASS' })
    expect(state.ownership[SPACE.baltic]?.ownerId).toBeNull()
    expect(state.phase).toBe('awaitRoll')
    expect(state.currentPlayerIndex).toBe(1)
  })
})

describe('jail and doubles', () => {
  it('sends a player to jail on the third double without moving', () => {
    let state = ready(fresh())
    state = applyAction(state, { type: 'ROLL', dice: [2, 2] })
    expect(state.phase).toBe('awaitTax')
    state = applyAction(state, { type: 'CHOOSE_TAX', mode: 'flat' })
    expect(state.players[0]?.position).toBe(4)
    expect(state.doublesCount).toBe(1)
    state = applyAction(state, { type: 'ROLL', dice: [3, 3] })
    expect(state.players[0]?.position).toBe(SPACE.jail)
    expect(state.doublesCount).toBe(2)
    expect(state.phase).toBe('awaitRoll')
    state = applyAction(state, { type: 'ROLL', dice: [4, 4] })
    expect(state.players[0]?.inJail).toBe(true)
    expect(state.players[0]?.position).toBe(SPACE.jail)
    expect(state.currentPlayerIndex).toBe(1)
    expect(money(state, 0)).toBe(1300)
  })

  it('does not pay salary when sent directly to jail', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 28 }))
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.players[0]?.inJail).toBe(true)
    expect(state.players[0]?.position).toBe(SPACE.jail)
    expect(money(state, 0)).toBe(1500)
    expect(state.currentPlayerIndex).toBe(1)
  })

  it('lets doubles, a fine, or a card get a player out', () => {
    let state = ready(patchPlayer(fresh(), 0, { inJail: true, position: SPACE.jail }))
    state = { ...state, phase: 'awaitJail' }
    state = applyAction(state, { type: 'ROLL', dice: [3, 3] })
    expect(state.players[0]?.inJail).toBe(false)
    expect(state.players[0]?.position).toBe(16)
    expect(state.phase).toBe('awaitBuy')
    state = applyAction(state, { type: 'DECLINE_BUY' })
    state = applyAction(state, { type: 'AUCTION_PASS' })
    state = applyAction(state, { type: 'AUCTION_PASS' })
    expect(state.currentPlayerIndex).toBe(1)

    state = ready(patchPlayer(fresh(), 0, { inJail: true, position: SPACE.jail, jailCards: ['chance'] }))
    state = { ...state, phase: 'awaitJail' }
    state = applyAction(state, { type: 'USE_JAIL_CARD' })
    expect(state.players[0]?.inJail).toBe(false)
    expect(state.players[0]?.jailCards).toEqual([])
    expect(state.chanceDiscard.some((card) => card.effect.type === 'jailCard')).toBe(true)
    expect(state.phase).toBe('awaitRoll')

    state = ready(patchPlayer(fresh(), 0, { inJail: true, position: SPACE.jail, money: 80 }))
    state = { ...state, phase: 'awaitJail' }
    state = applyAction(state, { type: 'PAY_JAIL' })
    expect(money(state, 0)).toBe(30)
    expect(state.phase).toBe('awaitRoll')
  })

  it('charges the fine after three failed jail rolls, then moves', () => {
    let state = ready(patchPlayer(fresh(), 0, { inJail: true, position: SPACE.jail, jailAttempts: 2, money: 40 }))
    state = give(state, SPACE.reading, 0)
    state = { ...state, phase: 'awaitJail' }
    state = applyAction(state, { type: 'ROLL', dice: [1, 2] })
    expect(state.phase).toBe('awaitDebt')
    state = applyAction(state, { type: 'MORTGAGE', spaceId: SPACE.reading })
    expect(state.players[0]?.inJail).toBe(false)
    expect(state.players[0]?.position).toBe(13)
    expect(money(state, 0)).toBe(90)
  })
})

describe('building, mortgage, tax, cards and trades', () => {
  it('builds and sells evenly, and blocks an incomplete set', () => {
    let state = ready(fresh())
    state = give(state, SPACE.stJames, 0)
    state = give(state, SPACE.tennessee, 0)
    expect(buildAllowed(state, 'p1', SPACE.stJames)).toBe(false)
    state = give(state, SPACE.newYork, 0)
    state = applyAction(state, { type: 'BUILD', spaceId: SPACE.stJames })
    expect(state.ownership[SPACE.stJames]?.buildings).toBe(1)
    expect(money(state, 0)).toBe(1400)
    expect(applyAction(state, { type: 'BUILD', spaceId: SPACE.stJames })).toBe(state)
    state = applyAction(state, { type: 'BUILD', spaceId: SPACE.tennessee })
    state = applyAction(state, { type: 'BUILD', spaceId: SPACE.newYork })
    expect(sellAllowed(state, 'p1', SPACE.stJames)).toBe(true)
    state = applyAction(state, { type: 'SELL_BUILDING', spaceId: SPACE.tennessee })
    expect(applyAction(state, { type: 'SELL_BUILDING', spaceId: SPACE.tennessee })).toBe(state)
    state = give(state, SPACE.stJames, 0, { buildings: 4 })
    state = give(state, SPACE.tennessee, 0, { buildings: 4 })
    state = give(state, SPACE.newYork, 0, { buildings: 4 })
    state = { ...state, housesRemaining: 32 - 12, hotelsRemaining: 12 }
    const hotel = applyAction(state, { type: 'BUILD', spaceId: SPACE.newYork })
    expect(hotel.ownership[SPACE.newYork]?.buildings).toBe(5)
    expect(hotel.housesRemaining).toBe(24)
    expect(hotel.hotelsRemaining).toBe(11)
    const blocked = { ...state, hotelsRemaining: 0 }
    expect(applyAction(blocked, { type: 'BUILD', spaceId: SPACE.newYork })).toBe(blocked)
  })

  it('mortgages and unmortgages, and refuses rent on a mortgaged railroad', () => {
    let state = ready(give(fresh(), SPACE.oriental, 0))
    state = applyAction(state, { type: 'MORTGAGE', spaceId: SPACE.oriental })
    expect(state.ownership[SPACE.oriental]?.mortgaged).toBe(true)
    expect(money(state, 0)).toBe(1550)
    state = applyAction(state, { type: 'UNMORTGAGE', spaceId: SPACE.oriental })
    expect(state.ownership[SPACE.oriental]?.mortgaged).toBe(false)
    expect(money(state, 0)).toBe(1495)

    state = ready(give(fresh(), SPACE.reading, 1))
    state = patchPlayer(state, 0, { position: 3 })
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(money(state, 0)).toBe(1475)
    expect(money(state, 1)).toBe(1525)
    expect(state.log.some((entry) => entry.english === '甲 paid $25 to 乙 (rent on Reading Railroad).')).toBe(true)
    state = ready(give(state, SPACE.reading, 1, { mortgaged: true }), 0)
    state = patchPlayer(state, 0, { position: 3, money: 1475 })
    state = patchPlayer(state, 1, { money: 1525 })
    const noRent = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(money(noRent, 0)).toBe(1475)
    expect(money(noRent, 1)).toBe(1525)
  })

  it('lets the player choose the cheaper income tax', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 2 }))
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.phase).toBe('awaitTax')
    state = applyAction(state, { type: 'CHOOSE_TAX', mode: 'percent' })
    expect(money(state, 0)).toBe(1500 - 150)
  })

  it('resolves an advance-to-go card and a doubled railroad card', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 5 }))
    state = { ...state, chanceDeck: CHANCE_CARDS.filter((card) => card.id === 'chance-go'), chanceDiscard: [] }
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.players[0]?.position).toBe(SPACE.go)
    expect(money(state, 0)).toBe(1700)
    expect(state.lastCard?.cardId).toBe('chance-go')
    expect(state.log.some((entry) => entry.english === '甲 drew a Chance card: Move to GO and take $200 from the bank.')).toBe(true)

    state = ready(give(patchPlayer(fresh(), 0, { position: 34 }), SPACE.reading, 1))
    state = { ...state, chanceDeck: CHANCE_CARDS.filter((card) => card.id === 'chance-rr-1'), chanceDiscard: [] }
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.players[0]?.position).toBe(SPACE.reading)
    expect(money(state, 0)).toBe(1650)
    expect(money(state, 1)).toBe(1550)
  })

  it('charges ten times the utility dice from the chance card', () => {
    const utility = CHANCE_CARDS.find((card) => card.id === 'chance-utility')
    if (!utility) throw new Error('card')
    let state = ready(give(patchPlayer(fresh(), 0, { position: 5 }), SPACE.electric, 1))
    state = { ...state, chanceDeck: [utility], chanceDiscard: [] }
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] }, () => 0)
    expect(state.players[0]?.position).toBe(SPACE.electric)
    expect(money(state, 0)).toBe(1480)
    expect(money(state, 1)).toBe(1520)
  })

  it('draws the next community card when sent back three spaces', () => {
    const back = CHANCE_CARDS.find((card) => card.id === 'chance-back3')
    const doctor = COMMUNITY_CARDS.find((card) => card.id === 'cc-doctor')
    if (!back || !doctor) throw new Error('card')
    let state = ready(patchPlayer(fresh(), 0, { position: 34 }))
    state = { ...state, chanceDeck: [back], communityDeck: [doctor] }
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.players[0]?.position).toBe(33)
    expect(money(state, 0)).toBe(1450)
  })

  it('exchanges cash and deeds, and rejects a built street', () => {
    let state = ready(fresh())
    state = give(state, SPACE.baltic, 0)
    state = give(state, SPACE.reading, 1)
    const offer = {
      fromId: 'p1',
      toId: 'p2',
      offerMoney: 100,
      requestMoney: 0,
      offerProperties: [SPACE.baltic],
      requestProperties: [SPACE.reading],
    }
    expect(evaluateTrade(state, offer).ok).toBe(true)
    state = applyAction(state, { type: 'PROPOSE_TRADE', offer })
    expect(state.phase).toBe('awaitTrade')
    state = applyAction(state, { type: 'ACCEPT_TRADE' })
    expect(state.ownership[SPACE.baltic]?.ownerId).toBe('p2')
    expect(state.ownership[SPACE.reading]?.ownerId).toBe('p1')
    expect(money(state, 0)).toBe(1400)
    expect(money(state, 1)).toBe(1600)

    state = give(ready(fresh()), SPACE.oriental, 0, { buildings: 1 })
    state = give(state, SPACE.vermont, 0, { buildings: 1 })
    state = give(state, SPACE.connecticut, 0, { buildings: 1 })
    state = give(state, SPACE.reading, 1)
    const blocked = evaluateTrade(state, {
      fromId: 'p1',
      toId: 'p2',
      offerMoney: 0,
      requestMoney: 0,
      offerProperties: [SPACE.oriental],
      requestProperties: [SPACE.reading],
    })
    expect(blocked.ok).toBe(false)
  })
})

describe('bankruptcy, saves and computer players', () => {
  it('ends the game when one player remains', () => {
    let state = ready(patchPlayer(fresh(), 0, { position: 37, money: 100 }))
    state = give(state, SPACE.boardwalk, 1, { buildings: 5 })
    state = give(state, SPACE.parkPlace, 1, { buildings: 4 })
    state = give(state, SPACE.mediterranean, 0)
    state = { ...state, housesRemaining: 28, hotelsRemaining: 11 }
    state = applyAction(state, { type: 'ROLL', dice: [1, 1] })
    expect(state.phase).toBe('awaitDebt')
    expect(state.pending).toMatchObject({ amount: 2000, creditorId: 'p2' })
    state = applyAction(state, { type: 'DECLARE_BANKRUPTCY' })
    expect(state.phase).toBe('gameOver')
    expect(state.winnerId).toBe('p2')
    expect(state.players[0]?.bankrupt).toBe(true)
    expect(state.ownership[SPACE.mediterranean]?.ownerId).toBe('p2')
    expect(money(state, 1)).toBe(1600)
    expect(checkInvariants(state)).toEqual([])
  })

  it('round-trips a game through JSON', () => {
    let state = ready(fresh())
    state = applyAction(state, { type: 'ROLL', dice: [2, 3] })
    state = applyAction(state, { type: 'BUY' })
    const restored = hydrateState(serializeState(state))
    expect(restored?.players[0]?.money).toBe(state.players[0]?.money)
    expect(restored?.ownership[SPACE.reading]?.ownerId).toBe('p1')
    expect(restored?.lastMove).toBeNull()
  })

  it('buys, taxes and declines with the computer policy', () => {
    const rich = ready(patchPlayer(fresh(), 0, { isAI: true, position: 0 }))
    let state = applyAction(rich, { type: 'ROLL', dice: [1, 2] })
    expect(nextAiAction(state)).toEqual({ type: 'BUY' })
    const poor = ready(patchPlayer(fresh(), 0, { isAI: true, money: 100, position: 0 }))
    state = applyAction(poor, { type: 'ROLL', dice: [1, 2] })
    expect(nextAiAction(state)).toEqual({ type: 'DECLINE_BUY' })
    const taxed = ready(patchPlayer(fresh(), 0, { isAI: true, position: 39 }))
    state = applyAction(taxed, { type: 'ROLL', dice: [2, 3] })
    expect(nextAiAction(state)).toEqual({ type: 'CHOOSE_TAX', mode: 'percent' })
  })

  it('plays complete computer games without breaking the bank', () => {
    let finished = 0
    for (let seed = 1; seed <= 6; seed++) {
      const rng = mulberry32(seed)
      let state = createInitialState(
        {
          players: [
            { name: '甲', isAI: true, token: 'car' },
            { name: '乙', isAI: true, token: 'dog' },
            { name: '丙', isAI: true, token: 'hat' },
          ],
        },
        rng,
      )
      for (let guard = 0; guard < 2500 && state.phase !== 'gameOver'; guard++) {
        const action = nextAiAction(state)
        expect(action, `seed ${seed} 無動作 ${state.phase}`).not.toBeNull()
        const next = applyAction(state, action!, rng)
        expect(next, `seed ${seed} 卡住 ${action?.type}`).not.toBe(state)
        state = next
        expect(checkInvariants(state), `seed ${seed}: ${checkInvariants(state).join('、')}`).toEqual([])
      }
      if (state.phase === 'gameOver') finished += 1
    }
    expect(finished).toBeGreaterThan(0)
  })
})
