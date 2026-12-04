import { useState } from 'react'
import { HatMark } from './HatMark'
import { peekSave } from '../game/storage'
import { TOKEN_IDS, TOKEN_META } from '../game/tokens'
import type { NewGameConfig, TokenId } from '../game/types'

interface Draft {
  name: string
  isAI: boolean
  token: TokenId
}

const NAMES = ['玩家一', '玩家二', '玩家三', '玩家四']

function freshDraft(count: number): Draft[] {
  return Array.from({ length: count }, (_, index) => ({
    name: NAMES[index] ?? `玩家${index + 1}`,
    isAI: index > 0,
    token: TOKEN_IDS[index] ?? 'car',
  }))
}

export function Setup({ onStart, onContinue }: { onStart: (config: NewGameConfig) => void; onContinue: () => void }) {
  const save = peekSave()
  const [count, setCount] = useState(2)
  const [players, setPlayers] = useState<Draft[]>(() => freshDraft(2))
  const [rules, setRules] = useState(false)

  const setCountAndPlayers = (next: number) => {
    setCount(next)
    setPlayers((current) => {
      const copy = current.slice(0, next)
      while (copy.length < next) {
        const used = new Set(copy.map((player) => player.token))
        copy.push({
          name: NAMES[copy.length] ?? `玩家${copy.length + 1}`,
          isAI: true,
          token: TOKEN_IDS.find((token) => !used.has(token)) ?? 'ship',
        })
      }
      return copy
    })
  }

  return (
    <main className="setup-screen">
      <section className="setup-card">
        <div className="setup-intro">
          <div className="setup-emblem" aria-hidden="true">
            <span className="crest"><HatMark /></span>
          </div>
          <p className="eyebrow">熱座 · 2 到 4 人 · 可加入電腦</p>
          <h1>經典大富翁</h1>
          <p className="lede">在同一台裝置上輪流擲骰、買地、蓋房。規則依經典 40 格棋盤，棋局存在這台瀏覽器。</p>
        </div>
        <div className="setup-form">
          {save && (
            <button type="button" className="btn btn-continue" onClick={onContinue}>
              繼續上次的棋局 · {save.names} · 第 {save.turn} 回合
            </button>
          )}
          <h2>玩家設定</h2>
          <div className="count-row" role="group" aria-label="玩家人數">
            {[2, 3, 4].map((value) => (
              <button key={value} type="button" className={value === count ? 'is-on' : ''} aria-pressed={value === count} onClick={() => setCountAndPlayers(value)}>
                {value} 人
              </button>
            ))}
          </div>
          <ul className="setup-players">
            {players.map((player, index) => (
              <li key={index}>
                <input
                  aria-label={`${player.name}的名稱`}
                  value={player.name}
                  maxLength={10}
                  onChange={(event) => setPlayers((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))}
                />
                <button
                  type="button"
                  className={player.isAI ? 'is-on' : ''}
                  onClick={() => setPlayers((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, isAI: !item.isAI } : item))}
                >
                  {player.isAI ? '電腦' : '人類'}
                </button>
                <div className="token-pick">
                  {TOKEN_IDS.map((token) => {
                    const taken = players.some((item, itemIndex) => itemIndex !== index && item.token === token)
                    return (
                      <button
                        key={token}
                        type="button"
                        disabled={taken}
                        className={player.token === token ? 'is-on' : ''}
                        style={{ background: TOKEN_META[token].color }}
                        onClick={() => setPlayers((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, token } : item))}
                        aria-label={TOKEN_META[token].label}
                        aria-pressed={player.token === token}
                      >
                        {TOKEN_META[token].emoji}
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-roll"
              onClick={() => onStart({ players: players.map((player) => ({ name: player.name, isAI: player.isAI, token: player.token })) })}
            >
              開始遊戲
            </button>
            <button type="button" className="btn ghost" onClick={() => setRules(true)}>先看規則</button>
          </div>
          <p className="disclaimer">非官方粉絲向作品，與孩之寶（Hasbro）無關。</p>
        </div>
      </section>
      {rules && <RulesInline onClose={() => setRules(false)} />}
    </main>
  )
}

function RulesInline({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-labelledby="setup-rules" onClick={(event) => event.stopPropagation()}>
        <h2 id="setup-rules">開局前知道這些就夠了</h2>
        <p>每人 $1,500，從起點出發。走到無主地可以買，不買就拍賣。集齊同色可以蓋房，租金會變高。付不出錢就破產，最後留下的人獲勝。</p>
        <p>輪到人類玩家時，把裝置交給那一位。電腦玩家會自己擲骰、買地和蓋房。</p>
        <button type="button" className="btn" onClick={onClose}>好</button>
      </div>
    </div>
  )
}
