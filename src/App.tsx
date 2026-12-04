import { useEffect, useState } from 'react'
import { BoardView } from './components/Board'
import { ConfirmDialog, DeedDialog, GameOverDialog, RulesDialog, TradeDialog } from './components/Overlays'
import { Setup } from './components/Setup'
import { Sidebar } from './components/Sidebar'
import { loadGame } from './game/storage'
import { Emblem, Piece, PLAYER_COLORS } from './components/Artwork'
import { useSound } from './hooks/sound'
import { useCelebrations } from './hooks/feedback'
import { useGame } from './hooks/useGame'

function SoundButton({ muted, toggle }: { muted: boolean; toggle: () => void }) {
  return <button type="button" className="btn ghost sound-button" aria-pressed={muted} onClick={toggle}>
    <Emblem name={muted ? 'mute' : 'sound'} />{muted ? '靜音' : '音效'}
  </button>
}

export function App() {
  const { game, positions, animating, rolling, roll, savedAt, dispatch, start, resume, abandon } = useGame()
  const { isMuted, toggleSound } = useSound()
  const celebration = useCelebrations(game, animating)
  const soundControl = <SoundButton muted={isMuted} toggle={toggleSound} />
  const [rules, setRules] = useState(false)
  const [trade, setTrade] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [deed, setDeed] = useState<number | null>(null)
  const [confirmNew, setConfirmNew] = useState(false)

  useEffect(() => {
    if (game?.pending?.type === 'trade') setTrade(null)
  }, [game])

  if (!game) {
    return (
      <Setup
        soundControl={soundControl}
        onStart={start}
        onContinue={() => {
          const saved = loadGame()
          if (saved) resume(saved)
        }}
      />
    )
  }

  const current = game.players[game.currentPlayerIndex]
  const showTrade = trade !== null || game.pending?.type === 'trade'

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <strong>經典大富翁</strong>
          <span>第 {game.turnNumber} 回合</span>
        </div>
        {current && game.phase !== 'gameOver' && (
          <span className="turn-pill" style={{ borderColor: PLAYER_COLORS[current.token] }}>
            <Piece token={current.token} /> {current.isAI ? `${current.name} 的電腦回合` : `請 ${current.name} 操作`}
          </span>
        )}
        <div className="action-row">
          {soundControl}
          <button type="button" className="btn ghost" onClick={() => setRules(true)}>規則</button>
          <button type="button" className="btn ghost" onClick={() => setConfirmNew(true)}>新遊戲</button>
        </div>
      </header>
      <div className="layout">
        <div className="board-column">
          <BoardView game={game} positions={positions} animating={animating} rolling={rolling} roll={roll} celebration={celebration} highlight={highlight} onClearHighlight={() => setHighlight(null)} onAction={dispatch} onSelect={setDeed} onTrade={setTrade} />
        </div>
        <Sidebar
          game={game}
          animating={animating}
          savedAt={savedAt}
          highlight={highlight}
          onHighlight={(id) => setHighlight((selected) => selected === id ? null : id)}
          onAction={dispatch}
          onTrade={() => setTrade('')}
          onSelect={setDeed}
        />
      </div>
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      {deed !== null && <DeedDialog game={game} spaceId={deed} onClose={() => setDeed(null)} />}
      {showTrade && (
        <TradeDialog
          game={game}
          initialPartner={trade || undefined}
          onClose={() => setTrade(null)}
          onAction={(action) => {
            dispatch(action)
            if (action.type !== 'PROPOSE_TRADE') setTrade(null)
          }}
        />
      )}
      {game.phase === 'gameOver' && !animating && (
        <GameOverDialog
          game={game}
          celebration={celebration}
          onAgain={() => {
            setDeed(null)
            setTrade(null)
            setHighlight(null)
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
            setTrade(null)
            setDeed(null)
            setHighlight(null)
            abandon()
          }}
        />
      )}
    </div>
  )
}
