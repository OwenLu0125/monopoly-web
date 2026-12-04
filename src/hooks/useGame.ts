import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { nextAiAction } from '../game/ai'
import { applyAction, createInitialState } from '../game/engine'
import { clearGame, saveGame } from '../game/storage'
import { readRoll, reduceMotion, rollDuration } from './feedback'
import { playSound } from './sound'
import type { Action, GameState, NewGameConfig } from '../game/types'

function useTableMotion(game: GameState | null) {
  const previous = useRef(game)
  const [positions, setPositions] = useState<Record<string, number>>({})
  const [animating, setAnimating] = useState(false)
  const [roll, setRoll] = useState<ReturnType<typeof readRoll>>(null)
  const [rolling, setRolling] = useState(false)

  useLayoutEffect(() => {
    const before = previous.current
    previous.current = game
    const sync = () => setPositions(Object.fromEntries(game?.players.map((player) => [player.id, player.position]) ?? []))
    const nextRoll = before && game ? readRoll(before, game) : null
    const move = game?.lastMove
    const previousMove = before?.lastMove
    const path = before && move && move.id !== previousMove?.id
      ? move.path.slice(previousMove?.resolution === move.resolution && previousMove.playerId === move.playerId ? previousMove.path.length : 0)
      : []

    setRoll(nextRoll)
    if (nextRoll) playSound('roll')
    if (reduceMotion() || (!nextRoll && !path.length)) {
      sync()
      setAnimating(false)
      setRolling(false)
      return
    }

    setAnimating(true)
    setRolling(Boolean(nextRoll))
    const timers: number[] = []
    const stepDuration = path.length > 16 ? 62 : 105
    const firstStep = nextRoll ? rollDuration + (nextRoll.dice[0] === nextRoll.dice[1] ? 65 : 0) : 0
    if (nextRoll) timers.push(window.setTimeout(() => setRolling(false), rollDuration))
    if (move) path.forEach((position, index) => {
      timers.push(window.setTimeout(() => {
        setPositions((current) => ({ ...current, [move.playerId]: position }))
        playSound('step')
      }, firstStep + index * stepDuration))
    })
    timers.push(window.setTimeout(() => {
      sync()
      setAnimating(false)
    }, firstStep + path.length * stepDuration + (path.length ? 55 : 0)))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [game])

  // Reserve the presentation on the first render of a new action. Passive
  // effects from that render can run before the layout effect's state update.
  const before = previous.current
  const starting = Boolean(game && before && game !== before && !reduceMotion() && (
    (game.lastMove && game.lastMove.id !== before.lastMove?.id) || readRoll(before, game)
  ))
  return { positions, animating: animating || starting, roll, rolling }
}

export function useGame() {
  const [game, setGame] = useState<GameState | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const motion = useTableMotion(game)
  const { animating } = motion
  const animatingRef = useRef(false)
  animatingRef.current = animating

  useEffect(() => {
    if (!game) return
    saveGame(game)
    setSavedAt(Date.now())
  }, [game])

  useEffect(() => {
    if (!game || animating || game.phase === 'gameOver') return
    const action = nextAiAction(game)
    if (!action) return
    const delay = action.type === 'ROLL' ? 680 : 420
    const timer = window.setTimeout(() => {
      setGame((current) => (current ? applyAction(current, action) : current))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [game, animating])

  const dispatch = useCallback((action: Action) => {
    if (animatingRef.current) return
    setGame((current) => (current ? applyAction(current, action) : current))
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || document.querySelector('[role=dialog]:not([aria-modal=false]), dialog[open]')) return
      const target = event.target
      if (target instanceof HTMLButtonElement || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
      if (!game || animatingRef.current) return
      if (game.phase !== 'awaitRoll' && game.phase !== 'awaitJail') return
      const player = game.players[game.currentPlayerIndex]
      if (!player || player.isAI) return
      event.preventDefault()
      dispatch({ type: 'ROLL' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game, dispatch])

  const start = useCallback((config: NewGameConfig) => {
    clearGame()
    setGame(createInitialState(config))
  }, [])

  const resume = useCallback((next: GameState) => {
    setGame(next)
  }, [])

  const abandon = useCallback(() => {
    clearGame()
    setGame(null)
  }, [])

  return { game, ...motion, savedAt, dispatch, start, resume, abandon }
}
