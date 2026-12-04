import { BOARD, HOUSE_SUPPLY, HOTEL_SUPPLY, isOwnable, propertiesInColor } from './board'
import type { GameState } from './types'

export function checkInvariants(state: GameState): string[] {
  const errors: string[] = []
  if (state.players.length < 2 || state.players.length > 4) errors.push('玩家人數')
  let houses = state.housesRemaining
  let hotels = state.hotelsRemaining
  if (houses < 0 || hotels < 0) errors.push('銀行庫存為負')
  for (const space of BOARD) {
    if (!isOwnable(space)) continue
    const own = state.ownership[space.id]
    if (!own) {
      errors.push(`缺少所有權 ${space.id}`)
      continue
    }
    if (own.buildings < 0 || own.buildings > 5) errors.push(`建物數量 ${space.name}`)
    if (space.kind !== 'property' && own.buildings !== 0) errors.push(`非街道有建物 ${space.name}`)
    if (own.mortgaged && own.buildings > 0) errors.push(`抵押卻有建物 ${space.name}`)
    if (own.ownerId && !state.players.some((player) => player.id === own.ownerId)) errors.push(`主人不存在 ${space.name}`)
    if (own.ownerId && state.players.find((player) => player.id === own.ownerId)?.bankrupt) errors.push(`破產者仍持有 ${space.name}`)
    if (own.buildings === 5) hotels += 1
    else houses += own.buildings
  }
  if (houses !== HOUSE_SUPPLY) errors.push(`房屋總數 ${houses}`)
  if (hotels !== HOTEL_SUPPLY) errors.push(`旅館總數 ${hotels}`)
  for (const player of state.players) {
    if (player.money < 0) errors.push(`${player.name} 現金為負`)
    if (player.position < 0 || player.position > 39) errors.push(`${player.name} 位置`)
  }
  for (const color of ['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'] as const) {
    const counts = propertiesInColor(color).map((space) => state.ownership[space.id]?.buildings ?? 0)
    if (counts.length > 0 && Math.max(...counts) - Math.min(...counts) > 1) errors.push(`${color} 蓋房不平均`)
  }
  const jail = (deck: 'chance' | 'community') => {
    const piles = [
      ...state.chanceDeck,
      ...state.chanceDiscard,
      ...state.communityDeck,
      ...state.communityDiscard,
    ]
    const inPiles = piles.filter((card) => card.deck === deck && card.effect.type === 'jailCard').length
    const held = state.players.reduce((sum, player) => sum + player.jailCards.filter((item) => item === deck).length, 0)
    return inPiles + held
  }
  if (jail('chance') !== 1) errors.push(`機會免獄卡 ${jail('chance')}`)
  if (jail('community') !== 1) errors.push(`命運免獄卡 ${jail('community')}`)
  if (state.doublesCount < 0 || state.doublesCount > 2) errors.push('雙骰次數')
  const alive = state.players.filter((player) => !player.bankrupt)
  if (state.phase === 'gameOver' && alive.length > 1) errors.push('遊戲結束但仍有多人')
  if (state.phase !== 'gameOver' && alive.length <= 1) errors.push('只剩一人卻未結束')
  if (state.phase !== 'gameOver' && state.players[state.currentPlayerIndex]?.bankrupt) errors.push('輪到破產玩家')
  return errors
}
