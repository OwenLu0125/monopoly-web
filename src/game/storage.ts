import type { GameState } from './types'

const KEY = 'classic-monopoly-save-v1'

export interface SaveFile {
  version: 1
  savedAt: number
  state: GameState
}

export function serializeState(state: GameState): string {
  return JSON.stringify(state)
}

export function hydrateState(raw: string): GameState | null {
  try {
    const state = JSON.parse(raw) as GameState
    if (!state || state.version !== 1 || !Array.isArray(state.players) || state.players.length < 2) return null
    if (!state.ownership || !Array.isArray(state.chanceDeck) || !Array.isArray(state.communityDeck)) return null
    return { ...state, lastMove: null }
  } catch {
    return null
  }
}

function readFile(): SaveFile | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(KEY)
  if (!raw) return null
  const file = JSON.parse(raw) as SaveFile
  if (!file || file.version !== 1 || !file.state) return null
  return file
}

export function saveGame(state: GameState): void {
  try {
    const file: SaveFile = { version: 1, savedAt: Date.now(), state: { ...state, lastMove: null } }
    localStorage.setItem(KEY, JSON.stringify(file))
  } catch {
    /* Private mode or a full disk should not interrupt the match. */
  }
}

export function loadGame(): GameState | null {
  try {
    const file = readFile()
    if (!file) return null
    return hydrateState(JSON.stringify(file.state))
  } catch {
    return null
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export function peekSave(): { savedAt: number; turn: number; names: string } | null {
  try {
    const file = readFile()
    if (!file) return null
    return {
      savedAt: file.savedAt,
      turn: file.state.turnNumber,
      names: file.state.players.map((player) => player.name).join('、'),
    }
  } catch {
    return null
  }
}
