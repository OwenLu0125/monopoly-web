import { createInitialState } from '../src/game/engine'
import type { GameState, Ownership, Player, TokenId } from '../src/game/types'

const TOKENS: TokenId[] = ['car', 'dog', 'hat', 'ship']

export function fresh(names: string[] = ['甲', '乙']): GameState {
  return createInitialState(
    {
      players: names.map((name, index) => ({
        name,
        isAI: false,
        token: TOKENS[index] ?? 'car',
      })),
    },
    () => 0,
  )
}

export function patchPlayer(state: GameState, index: number, patch: Partial<Player>): GameState {
  return {
    ...state,
    players: state.players.map((player, playerIndex) => (playerIndex === index ? { ...player, ...patch } : player)),
  }
}

export function give(state: GameState, spaceId: number, ownerIndex: number, own: Partial<Ownership> = {}): GameState {
  const owner = state.players[ownerIndex]
  if (!owner) throw new Error('owner')
  return {
    ...state,
    ownership: {
      ...state.ownership,
      [spaceId]: { ownerId: owner.id, mortgaged: false, buildings: 0, ...own },
    },
  }
}

export function ready(state: GameState, playerIndex = 0): GameState {
  const player = state.players[playerIndex]
  return {
    ...state,
    currentPlayerIndex: playerIndex,
    phase: player?.inJail ? 'awaitJail' : 'awaitRoll',
    pending: null,
    queue: [],
    doublesCount: 0,
    rentContext: null,
  }
}
