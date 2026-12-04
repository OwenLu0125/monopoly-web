import { describe, expect, it } from 'vitest'
import { BOARD, RAILROAD_RENT, SPACE, mortgageValue, unmortgageCost } from '../src/game/board'
import { CHANCE_CARDS, COMMUNITY_CARDS } from '../src/game/cards'
import { calculateRent, incomeTaxAmounts, netWorth } from '../src/game/logic'
import { mulberry32, rollDie, shuffle } from '../src/game/random'
import { fresh, give, patchPlayer } from './helpers'

describe('board and decks', () => {
  it('has 40 spaces in order and the classic groups', () => {
    expect(BOARD).toHaveLength(40)
    BOARD.forEach((space, index) => expect(space.id).toBe(index))
    expect(BOARD[SPACE.go]?.kind).toBe('go')
    expect(BOARD[SPACE.jail]?.kind).toBe('jail')
    expect(BOARD[SPACE.freeParking]?.kind).toBe('freeParking')
    expect(BOARD[SPACE.goToJail]?.kind).toBe('goToJail')
    expect(BOARD[SPACE.boardwalk]).toMatchObject({ kind: 'property', price: 400, color: 'darkBlue' })
    expect(BOARD[SPACE.parkPlace]).toMatchObject({ price: 350 })
    expect(BOARD[SPACE.mediterranean]).toMatchObject({ color: 'brown', price: 60, rents: [2, 10, 30, 90, 160, 250] })
    expect(BOARD[SPACE.incomeTax]).toMatchObject({ tax: 'income' })
    expect(BOARD[SPACE.luxuryTax]).toMatchObject({ tax: 'luxury', amount: 75 })
    expect(CHANCE_CARDS).toHaveLength(16)
    expect(COMMUNITY_CARDS).toHaveLength(16)
    expect(new Set([...CHANCE_CARDS, ...COMMUNITY_CARDS].map((card) => card.id)).size).toBe(32)
  })

  it('shuffles deterministically and dice stay in range', () => {
    const once = shuffle([1, 2, 3, 4, 5], mulberry32(3))
    expect(shuffle([1, 2, 3, 4, 5], mulberry32(3))).toEqual(once)
    expect(once.slice().sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5])
    const rng = mulberry32(9)
    for (let i = 0; i < 200; i++) {
      const face = rollDie(rng)
      expect(face).toBeGreaterThanOrEqual(1)
      expect(face).toBeLessThanOrEqual(6)
    }
  })
})

describe('rent', () => {
  it('doubles unimproved monopoly rent and uses the building table', () => {
    let state = fresh()
    state = give(state, SPACE.mediterranean, 1)
    state = give(state, SPACE.baltic, 1)
    expect(calculateRent(state, SPACE.baltic, 7)).toBe(8)
    state = give(state, SPACE.baltic, 1, { buildings: 1 })
    expect(calculateRent(state, SPACE.baltic, 7)).toBe(20)
    state = give(state, SPACE.mediterranean, 1, { buildings: 1 })
    state = give(state, SPACE.baltic, 1, { buildings: 2 })
    expect(calculateRent(state, SPACE.baltic, 7)).toBe(60)
    state = give(state, SPACE.baltic, 1, { buildings: 5 })
    state = give(state, SPACE.mediterranean, 1, { buildings: 5 })
    expect(calculateRent(state, SPACE.boardwalk, 7)).toBe(0)
    state = give(state, SPACE.boardwalk, 0, { buildings: 5 })
    state = give(state, SPACE.parkPlace, 0, { buildings: 4 })
    expect(calculateRent(state, SPACE.boardwalk, 7)).toBe(2000)
  })

  it('drops the monopoly bonus when any lot is mortgaged, and mortgaged rent is zero', () => {
    let state = give(fresh(), SPACE.mediterranean, 1, { mortgaged: true })
    state = give(state, SPACE.baltic, 1)
    expect(calculateRent(state, SPACE.baltic, 4)).toBe(4)
    expect(calculateRent(state, SPACE.mediterranean, 4)).toBe(0)
  })

  it('scales railroads and utilities, including card modifiers', () => {
    let state = fresh()
    for (const [index, id] of [SPACE.reading, SPACE.pennRR, SPACE.boRR, SPACE.shortLine].entries()) {
      state = give(state, id, 0)
      expect(calculateRent(state, SPACE.reading, 8)).toBe(RAILROAD_RENT[index + 1])
    }
    expect(calculateRent(state, SPACE.reading, 8, { railroadDouble: true })).toBe(400)
    state = give(state, SPACE.reading, 0, { mortgaged: true })
    expect(calculateRent(state, SPACE.reading, 8)).toBe(0)
    expect(calculateRent(state, SPACE.pennRR, 8)).toBe(200)

    state = give(fresh(), SPACE.electric, 1)
    expect(calculateRent(state, SPACE.electric, 7)).toBe(28)
    state = give(state, SPACE.water, 1)
    expect(calculateRent(state, SPACE.water, 7)).toBe(70)
    expect(calculateRent(state, SPACE.water, 7, { utilityMultiplier: 10 })).toBe(70)
    state = give(fresh(), SPACE.electric, 1)
    expect(calculateRent(state, SPACE.electric, 6, { utilityMultiplier: 10 })).toBe(60)
  })
})

describe('worth and mortgage math', () => {
  it('counts cash, deeds and buildings', () => {
    let state = patchPlayer(fresh(), 0, { money: 1000 })
    state = give(state, SPACE.parkPlace, 0, { buildings: 2 })
    state = give(state, SPACE.reading, 0, { mortgaged: true })
    const worth = netWorth(state, 'p1')
    expect(worth).toBe(1000 + 350 + 400 + mortgageValue(200))
    const tax = incomeTaxAmounts(state, 'p1')
    expect(tax.flat).toBe(200)
    expect(tax.percent).toBe(Math.floor(worth * 0.1))
    expect(unmortgageCost(350)).toBe(175 + 18)
    expect(unmortgageCost(200)).toBe(110)
  })
})
