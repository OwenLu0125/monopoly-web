import { useEffect, useState } from 'react'
import { BoardView } from './components/Board'
import { ConfirmDialog, DeedDialog, GameOverDialog, RulesDialog, TradeDialog } from './components/Overlays'
import { Setup } from './components/Setup'
import { Sidebar } from './components/Sidebar'
import { loadGame } from './game/storage'
import { TOKEN_META } from './game/tokens'
import { useGame } from './hooks/useGame'

export function App() {
  const { game, positions, animating, savedAt, dispatch, start, resume, abandon } = useGame()
  const [rules, setRules] = useState(false)
  const [trade, setTrade] = useState(false)
  const [deed, setDeed] = useState<number | null>(null)
  const [confirmNew, setConfirmNew] = useState(false)

  useEffect(() => {
    if (game?.pending?.type === 'trade') setTrade(false)
  }, [game])

  if (!game) {
    return (
      <Setup
        onStart={start}
        onContinue={() => {
          const saved = loadGame()
          if (saved) resume(saved)
        }}
      />
    )
  }

  const current = game.players[game.currentPlayerIndex]
  const showTrade = trade || game.pending?.type === 'trade'

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <strong>經典大富翁</strong>
          <span>第 {game.turnNumber} 回合</span>
        </div>
        {current && game.phase !== 'gameOver' && (
          <span className="turn-pill" style={{ background: TOKEN_META[current.token].color }}>
            {TOKEN_META[current.token].emoji} {current.isAI ? `${current.name} 的電腦回合` : `請 ${current.name} 操作`}
          </span>
        )}
        <div className="action-row">
          <button type="button" className="btn ghost" onClick={() => setRules(true)}>規則</button>
          <button type="button" className="btn ghost" onClick={() => setConfirmNew(true)}>新遊戲</button>
        </div>
      </header>
      <div className="layout">
        <div className="board-column">
          <BoardView game={game} positions={positions} animating={animating} onAction={dispatch} onSelect={setDeed} />
        </div>
        <Sidebar
          game={game}
          animating={animating}
          savedAt={savedAt}
          onAction={dispatch}
          onTrade={() => setTrade(true)}
          onRules={() => setRules(true)}
          onSelect={setDeed}
        />
      </div>
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      {deed !== null && <DeedDialog game={game} spaceId={deed} onClose={() => setDeed(null)} />}
      {showTrade && (
        <TradeDialog
          game={game}
          onClose={() => setTrade(false)}
          onAction={(action) => {
            dispatch(action)
            if (action.type !== 'PROPOSE_TRADE') setTrade(false)
          }}
        />
      )}
      {game.phase === 'gameOver' && (
        <GameOverDialog
          game={game}
          onAgain={() => {
            setDeed(null)
            setTrade(false)
            abandon()
          }}
        />
      )}
      {confirmNew && (
        <ConfirmDialog
          title="開始新的一局？"
          body="目前的棋局會從這台瀏覽器移除。"
          confirmLabel="新遊戲"
          onClose={() => setConfirmNew(false)}
          onConfirm={() => {
            setConfirmNew(false)
            setTrade(false)
            setDeed(null)
            abandon()
          }}
        />
      )}
    </div>
  )
}
