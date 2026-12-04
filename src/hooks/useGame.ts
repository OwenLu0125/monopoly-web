import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { nextAiAction } from '../game/ai'
import { applyAction, createInitialState } from '../game/engine'
import { clearGame, loadGame, saveGame } from '../game/storage'
import type { Action, GameState, NewGameConfig } from '../game/types'

function useTokenMotion(game: GameState | null) {
  const [positions, setPositions] = useState<Record<string, number>>({})
  const [animating, setAnimating] = useState(false)
  const played = useRef(0)

  useLayoutEffect(() => {
    if (!game) return
    const sync = () => setPositions(Object.fromEntries(game.players.map((player) => [player.id, player.position])))
    const move = game.lastMove
    if (!move || move.path.length === 0) {
      played.current = 0
      sync()
      setAnimating(false)
      return
    }
    if (played.current === move.id) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      played.current = move.id
      sync()
      setAnimating(false)
      return
    }
    setAnimating(true)
    setPositions((prev) => {
      const next = { ...prev }
      for (const player of game.players) {
        if (player.id !== move.playerId) next[player.id] = player.position
      }
      return next
    })
    let step = 0
    const ms = move.path.length > 16 ? 42 : 90
    const finish = () => {
      played.current = move.id
      setAnimating(false)
    }
    const timer = window.setInterval(() => {
      const landed = move.path[step]
      step += 1
      if (landed === undefined || step >= move.path.length) {
        if (landed !== undefined) setPositions((prev) => ({ ...prev, [move.playerId]: landed }))
        window.clearInterval(timer)
        finish()
        return
      }
      setPositions((prev) => ({ ...prev, [move.playerId]: landed }))
    }, ms)
    return () => window.clearInterval(timer)
  }, [game])

  return { positions, animating }
}

export function useGame() {
  const [game, setGame] = useState<GameState | null>(() => loadGame())
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const { positions, animating } = useTokenMotion(game)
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
      if (event.code !== 'Space') return
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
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

  return { game, positions, animating, savedAt, dispatch, start, resume, abandon }
}
