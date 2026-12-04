import type { TokenId } from './types'

export const TOKEN_META: Record<TokenId, { label: string; emoji: string; color: string }> = {
  car: { label: '汽車', emoji: '🚗', color: '#d7263d' },
  dog: { label: '小狗', emoji: '🐶', color: '#1b6ca8' },
  hat: { label: '禮帽', emoji: '🎩', color: '#0f8a4b' },
  ship: { label: '帆船', emoji: '⛵', color: '#d68910' },
}

export const TOKEN_IDS = Object.keys(TOKEN_META) as TokenId[]
