import { useEffect, useRef, useState } from 'react'
import { COLOR_META, SPACE } from '../game/board'
import { ownsFullColor } from '../game/logic'
import type { ColorGroup, GameState } from '../game/types'
import { playSound } from './sound'

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const rollDuration = 460

export function entriesSince(before: GameState, after: GameState) {
  return after.log.filter((entry) => entry.id > before.logSeq)
}

export function readRoll(before: GameState, after: GameState) {
  for (const entry of entriesSince(before, after)) {
    if (entry.tone !== 'money') continue
    const match = / 擲出 ([1-6]) \+ ([1-6])(?: = \d{1,2}(?:，雙骰)?)?$/.exec(entry.message)
    if (match) return { id: entry.id, dice: [Number(match[1]), Number(match[2])] as [number, number] }
  }
  return null
}

export type Celebration = { id: number; label: string; space: number | null; large?: boolean; purchase?: boolean; color?: ColorGroup }

export function useCelebrations(game: GameState | null, animating: boolean) {
  const previous = useRef(game)
  const [celebration, setCelebration] = useState<Celebration | null>(null)

  useEffect(() => {
    if (animating) return
    const before = previous.current
    previous.current = game
    if (!game) {
      setCelebration(null)
      return
    }
    if (!before || before === game) return

    const entries = entriesSince(before, game)
    const changedMoney = game.players.some((player, i) => player.money !== before.players[i]?.money)
    const purchase = entries.some(({ message }) => /買下「|拍得「/.test(message))
    const go = entries.some(({ message }) => message.includes('經過起點，獲得'))
    const won = game.phase === 'gameOver' && before.phase !== 'gameOver' && game.winnerId
    const jailed = game.players.some((player, i) => player.inJail && !before.players[i]?.inJail)
    const drew = game.cardSeq !== before.cardSeq
    const rent = entries.some(({ message }) => / 支付 .*（.*租金.*）/.test(message))
    const colors = Object.keys(COLOR_META) as ColorGroup[]
    const monopoly = colors.find((color) => game.players.some(({ id }) => ownsFullColor(game, id, color) && !ownsFullColor(before, id, color)))
    const purchasedSpace = Object.keys(game.ownership).map(Number)
      .find((id) => game.ownership[id]?.ownerId && !before.ownership[id]?.ownerId)

    if (won) playSound('win')
    else if (jailed) playSound('jail')
    else if (purchase || monopoly) playSound('buy')
    else if (rent) playSound('rent')
    else if (changedMoney) playSound('cash')
    if (drew && !won) playSound('card')

    const id = game.logSeq
    if (won) setCelebration({ id, label: '棋局勝利', space: null, large: true })
    else if (monopoly) setCelebration({ id, label: '集齊%0', color: monopoly, space: purchasedSpace ?? null, large: true, purchase })
    else if (purchase) setCelebration({ id, label: '地產入手', space: purchasedSpace ?? null, purchase })
    else if (go) setCelebration({ id, label: '起點獎金', space: SPACE.go })
  }, [game, animating])

  useEffect(() => {
    if (!celebration) return
    const timer = window.setTimeout(() => setCelebration(null), 1750)
    return () => window.clearTimeout(timer)
  }, [celebration])

  return game ? celebration : null
}
