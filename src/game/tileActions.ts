import { isOwnable, spaceAt } from './board'
import {
  buildAllowed, colorHasBuildings, colorHasMortgage, currentPlayer, groupCounts,
  mortgageAllowed, ownsFullColor, sellAllowed, unmortgageAllowed,
} from './logic'
import type { Action, GameState } from './types'

export type TileAction = Extract<Action, { type: 'BUILD' | 'SELL_BUILDING' | 'MORTGAGE' | 'UNMORTGAGE' }>['type']

export function managingActorId(game: GameState): string | null {
  if (game.phase === 'gameOver') return null
  if (game.pending?.type === 'debt') return game.pending.debtorId
  if (!game.pending && (game.phase === 'awaitRoll' || game.phase === 'awaitJail')) return currentPlayer(game).id
  return null
}

export function humanManagingActorId(game: GameState, animating: boolean): string | null {
  const actorId = managingActorId(game)
  const actor = game.players.find(({ id }) => id === actorId)
  return actor && !actor.isAI && !animating ? actor.id : null
}

export function canStartTrade(game: GameState, animating: boolean): boolean {
  return game.phase !== 'awaitDebt' && humanManagingActorId(game, animating) !== null
}

export function tileActionReason(
  game: GameState, playerId: string, spaceId: number, action: TileAction, animating = false,
): string | null {
  if (animating) return '請等棋子移動完畢'
  const player = game.players.find(({ id }) => id === playerId)
  if (!player || player.isAI || managingActorId(game) !== playerId) return '不是你的回合'
  if (game.phase === 'awaitDebt' && (action === 'BUILD' || action === 'UNMORTGAGE')) return '籌款期間只能賣房或抵押'

  const space = spaceAt(spaceId)
  const own = game.ownership[spaceId]
  if (!isOwnable(space) || !own || own.ownerId !== playerId) return '你未持有此地產'

  switch (action) {
    case 'BUILD':
      if (buildAllowed(game, playerId, spaceId)) return null
      if (space.kind !== 'property') return '此格無法蓋房'
      if (!ownsFullColor(game, playerId, space.color)) return '尚未集齊同色'
      if (colorHasMortgage(game, space.color)) return '同色有抵押'
      if (own.buildings >= 5) return '已蓋旅館'
      if (own.buildings !== Math.min(...groupCounts(game, space.color))) return '須平均興建'
      if (player.money < space.houseCost) return '現金不足'
      return own.buildings === 4 ? '銀行旅館不足' : '銀行房屋不足'
    case 'SELL_BUILDING':
      if (sellAllowed(game, playerId, spaceId)) return null
      if (space.kind !== 'property' || own.buildings <= 0) return '沒有房屋可賣'
      if (own.buildings !== Math.max(...groupCounts(game, space.color))) return '須平均出售'
      return '銀行房屋不足'
    case 'MORTGAGE':
      if (mortgageAllowed(game, playerId, spaceId)) return null
      if (own.mortgaged) return '已抵押'
      if (space.kind === 'property' && colorHasBuildings(game, space.color)) return '須先賣光同色房屋'
      return '目前無法抵押'
    case 'UNMORTGAGE':
      if (unmortgageAllowed(game, playerId, spaceId)) return null
      return own.mortgaged ? '現金不足' : '尚未抵押'
  }
}
