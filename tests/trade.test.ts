import { describe, expect, it } from 'vitest'
import { SPACE } from '../src/game/board'
import { decideAiTrade } from '../src/game/ai'
import { applyAction } from '../src/game/engine'
import { describeTradeSwap, evaluateTrade } from '../src/game/logic'
import { checkInvariants } from '../src/game/invariants'
import { fresh, give, patchPlayer, ready } from './helpers'

function offer(partial: Partial<{ offerMoney: number; requestMoney: number; offerProperties: number[]; requestProperties: number[]; offerJailCard: boolean; requestJailCard: boolean }> = {}) {
  return {
    fromId: 'p1',
    toId: 'p2',
    offerMoney: 0,
    requestMoney: 0,
    offerProperties: [] as number[],
    requestProperties: [] as number[],
    ...partial,
  }
}

describe('trade transfers and logs', () => {
  it('exchanges cash and deeds mid-turn after doubles, keeps the extra roll, and logs the items', () => {
    let state = ready(fresh())
    state = give(state, SPACE.reading, 0)
    state = give(state, SPACE.states, 1)
    state = { ...state, doublesCount: 1, dice: [4, 4] }
    state = patchPlayer(state, 0, { money: 2422, position: SPACE.virginia })
    state = patchPlayer(state, 1, { money: 4276, isAI: true, position: SPACE.water })

    const deal = offer({ offerMoney: 200, offerProperties: [SPACE.reading], requestProperties: [SPACE.states] })
    expect(evaluateTrade(state, deal).ok).toBe(true)
    expect(describeTradeSwap(state, deal).sentence).toBe('甲 以 「瑞丁鐵路」、$200 換得 「州大道」')

    state = applyAction(state, { type: 'PROPOSE_TRADE', offer: deal })
    expect(state.phase).toBe('awaitTrade')
    expect(state.log.at(-1)?.message).toContain('提案交易：甲 以 「瑞丁鐵路」、$200 換得 「州大道」')

    state = applyAction(state, { type: 'ACCEPT_TRADE' })
    expect(state.phase).toBe('awaitRoll')
    expect(state.doublesCount).toBe(1)
    expect(state.pending).toBeNull()
    expect(state.ownership[SPACE.reading]?.ownerId).toBe('p2')
    expect(state.ownership[SPACE.states]?.ownerId).toBe('p1')
    expect(state.players[0]?.money).toBe(2222)
    expect(state.players[1]?.money).toBe(4476)
    expect(state.log.at(-1)?.message).toBe('甲 以 「瑞丁鐵路」、$200 換得 「州大道」，乙 接受')
    expect(state.log.at(-1)?.english).toBe('甲 trades Reading Railroad, $200 for States Avenue. 乙 accepted')
    expect(checkInvariants(state)).toEqual([])

    state = applyAction(state, { type: 'ROLL', dice: [4, 2] })
    expect(state.players[0]?.position).toBe(SPACE.freeParking)
    expect(state.log.some((entry) => entry.message.includes('擲出 4 + 2'))).toBe(true)
  })

  it('does not move assets when a built colour group is offered, and rejects hotel trades', () => {
    let state = ready(fresh())
    state = give(state, SPACE.mediterranean, 1, { buildings: 5 })
    state = give(state, SPACE.baltic, 1, { buildings: 5 })
    state = give(state, SPACE.stJames, 0, { buildings: 5 })
    state = give(state, SPACE.tennessee, 0, { buildings: 5 })
    state = give(state, SPACE.newYork, 0, { buildings: 5 })
    state = give(state, SPACE.reading, 0)
    const blocked = evaluateTrade(state, offer({ offerProperties: [SPACE.stJames], requestProperties: [SPACE.reading] }))
    expect(blocked.ok).toBe(false)
    if (blocked.ok) throw new Error('expected block')
    expect(blocked.reason).toContain('房屋')
    const alsoBlocked = evaluateTrade(state, offer({ requestProperties: [SPACE.mediterranean], offerMoney: 200 }))
    expect(alsoBlocked.ok).toBe(false)
  })

  it('transfers a get-out-of-jail card and logs it', () => {
    let state = ready(fresh())
    state = patchPlayer(state, 0, { jailCards: ['chance'] })
    state = patchPlayer(state, 1, { isAI: true, money: 400 })
    const deal = offer({ offerJailCard: true, requestMoney: 80 })
    expect(evaluateTrade(state, deal).ok).toBe(true)
    state = applyAction(state, { type: 'PROPOSE_TRADE', offer: deal })
    state = applyAction(state, { type: 'ACCEPT_TRADE' })
    expect(state.players[0]?.jailCards).toEqual([])
    expect(state.players[1]?.jailCards).toEqual(['chance'])
    expect(state.players[0]?.money).toBe(1580)
    expect(state.players[1]?.money).toBe(320)
    expect(state.log.at(-1)?.message).toContain('免獄卡')
    expect(state.log.at(-1)?.message).toContain('$80')
  })

  it('logs a clear reason when the computer declines an unprofitable trade', () => {
    let state = ready(fresh())
    state = give(state, SPACE.parkPlace, 1)
    state = patchPlayer(state, 1, { isAI: true, money: 800 })
    const deal = offer({ requestProperties: [SPACE.parkPlace], offerMoney: 10 })
    const decision = decideAiTrade(state, deal)
    expect(decision.accept).toBe(false)
    expect(decision.reason).toBe('這筆交易對我不划算')
    state = applyAction(state, { type: 'PROPOSE_TRADE', offer: deal })
    state = applyAction(state, { type: 'REJECT_TRADE', reason: decision.reason })
    expect(state.ownership[SPACE.parkPlace]?.ownerId).toBe('p2')
    expect(state.players[0]?.money).toBe(1500)
    expect(state.log.at(-1)?.message).toBe('乙 拒絕：這筆交易對我不划算')
    expect(state.log.at(-1)?.english).toBe("乙 rejected the trade: This trade isn't a good deal for me.")
  })
})
