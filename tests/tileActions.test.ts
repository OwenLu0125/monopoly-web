import { describe, expect, it } from 'vitest'
import { BOARD, SPACE } from '../src/game/board'
import { applyAction } from '../src/game/engine'
import { buildAllowed, mortgageAllowed, sellAllowed, unmortgageAllowed } from '../src/game/logic'
import { canStartTrade, tileActionReason } from '../src/game/tileActions'
import type { TileAction } from '../src/game/tileActions'
import type { GameState } from '../src/game/types'
import { fresh, give, patchPlayer, ready } from './helpers'

const rules = {
  BUILD: buildAllowed,
  SELL_BUILDING: sellAllowed,
  MORTGAGE: mortgageAllowed,
  UNMORTGAGE: unmortgageAllowed,
} satisfies Record<TileAction, typeof buildAllowed>
const actions = Object.keys(rules) as TileAction[]

const bare = ready(fresh())
const complete = give(give(bare, SPACE.mediterranean, 0), SPACE.baltic, 0)
const player = complete.players[0]!.id

describe('地產操作停用原因', () => {
  it('與既有的允許函式及實際執行結果相符', () => {
    const scenarios = [
      bare,
      give(bare, SPACE.mediterranean, 0),
      give(complete, SPACE.reading, 1),
      complete,
      give(complete, SPACE.baltic, 0, { mortgaged: true }),
      patchPlayer(give(complete, SPACE.baltic, 0, { mortgaged: true }), 0, { money: 0 }),
      give(complete, SPACE.baltic, 0, { buildings: 1 }),
      { ...complete, housesRemaining: 0 },
      { ...give(give(complete, SPACE.mediterranean, 0, { buildings: 4 }), SPACE.baltic, 0, { buildings: 4 }), hotelsRemaining: 0 },
      { ...give(give(complete, SPACE.mediterranean, 0, { buildings: 4 }), SPACE.baltic, 0, { buildings: 5 }), housesRemaining: 3 },
      { ...patchPlayer(complete, 0, { inJail: true }), phase: 'awaitJail' as const },
    ]
    for (const state of scenarios) {
      for (const { id } of BOARD) {
        for (const type of actions) {
          const allowed = tileActionReason(state, player, id, type) === null
          expect(allowed, `${type} on tile ${id}`).toBe(rules[type](state, player, id))
          expect(allowed, `${type} on tile ${id}`).toBe(applyAction(state, { type, spaceId: id }) !== state)
        }
      }
    }
  })

  it('顯示同色組、平均興建、銀行庫存及抵押的原因', () => {
    const oneHouse = give(complete, SPACE.mediterranean, 0, { buildings: 1 })
    expect(tileActionReason(give(bare, SPACE.baltic, 0), player, SPACE.baltic, 'BUILD')).toBe('尚未集齊同色')
    expect(tileActionReason(oneHouse, player, SPACE.mediterranean, 'BUILD')).toBe('須平均興建')
    expect(tileActionReason(oneHouse, player, SPACE.baltic, 'MORTGAGE')).toBe('須先賣光同色房屋')
    expect(tileActionReason({ ...complete, housesRemaining: 0 }, player, SPACE.baltic, 'BUILD')).toBe('銀行房屋不足')
    expect(tileActionReason(give(complete, SPACE.mediterranean, 0, { mortgaged: true }), player, SPACE.baltic, 'BUILD')).toBe('同色有抵押')
    expect(tileActionReason(patchPlayer(complete, 0, { money: 0 }), player, SPACE.baltic, 'BUILD')).toBe('現金不足')
  })

  it('籌款時由欠款玩家操作，只開放賣房與抵押', () => {
    const mortgaged = give(complete, SPACE.reading, 0, { mortgaged: true })
    const debt: GameState = {
      ...give(give(mortgaged, SPACE.water, 0), SPACE.parkPlace, 0, { buildings: 1 }),
      currentPlayerIndex: 1,
      phase: 'awaitDebt',
      pending: { type: 'debt', debtorId: player, creditorId: 'bank', amount: 2000, reason: '測試' },
    }
    for (const { id } of BOARD) {
      for (const type of actions) {
        const allowed = tileActionReason(debt, player, id, type) === null
        expect(allowed).toBe((type === 'SELL_BUILDING' || type === 'MORTGAGE') && rules[type](debt, player, id))
        expect(allowed).toBe(applyAction(debt, { type, spaceId: id }) !== debt)
      }
    }
    expect(tileActionReason(debt, player, SPACE.baltic, 'BUILD')).toBe('籌款期間只能賣房或抵押')
    expect(canStartTrade(debt, false)).toBe(false)
  })

  it('限制非當前玩家、電腦玩家、動畫及決策階段', () => {
    expect(tileActionReason(ready(complete, 1), player, SPACE.baltic, 'BUILD')).toBe('不是你的回合')
    expect(tileActionReason(patchPlayer(complete, 0, { isAI: true }), player, SPACE.baltic, 'BUILD')).toBe('不是你的回合')
    expect(tileActionReason(complete, player, SPACE.baltic, 'BUILD', true)).toBe('請等棋子移動完畢')
    expect(tileActionReason({ ...complete, phase: 'awaitBuy' }, player, SPACE.baltic, 'BUILD')).toBe('不是你的回合')
    expect(canStartTrade(complete, false)).toBe(true)
    expect(canStartTrade(complete, true)).toBe(false)
  })
})
