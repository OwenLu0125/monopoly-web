import { useMemo, useState } from 'react'
import { COLOR_META, RAILROAD_RENT, isOwnable, mortgageValue, spaceAt, unmortgageCost } from '../game/board'
import { formatMoney } from '../game/format'
import { evaluateTrade, livingPlayers, netWorth, playerById } from '../game/logic'
import { TOKEN_META } from '../game/tokens'
import type { Action, GameState, TradeOffer } from '../game/types'

const RULES: Array<{ title: string; body: string }> = [
  { title: '起點與移動', body: '擲兩顆骰子，依點數前進。經過或停在起點領 $200。擲出雙骰可再擲一次；同一回合連續三次雙骰，立刻進監獄。' },
  { title: '購買、租金與拍賣', body: '停在無主地產可依定價向銀行購買，或放棄並進入拍賣。同色組全收且都未抵押、未蓋房時，空地租金加倍。鐵路租金依持有數為 $25、$50、$100、$200。公用事業持有一家為骰子 4 倍、兩家為 10 倍。抵押中的地產不收租金。' },
  { title: '房屋與旅館', body: '必須先集齊同色組且都未抵押，才能蓋房，而且要平均興建。銀行共有 32 棟房屋與 12 間旅館。旅館是第 5 級。賣回銀行可得半價，也必須平均出售。' },
  { title: '抵押', body: '未蓋房的地產可抵押，取得定價的一半。贖回時要付抵押金再加 10% 利息。同色組只要還有房屋，就不能抵押其中任何一塊。' },
  { title: '監獄', body: '走到「前往監獄」、抽到進監卡，或三次雙骰，都會進監獄，且不領起點獎金。可付 $50、使用免獄卡，或擲出雙骰離開。三次都沒有雙骰就必須付 $50，再依該次點數移動。' },
  { title: '機會、命運與稅', body: '機會與命運依牌面執行。所得稅可選 $200 或總資產的 10%。奢侈稅 $75。免費停車沒有獎金。' },
  { title: '交易、破產與結束', body: '輪到你、且還沒在結算地產時，可和別人交換現金與未蓋房的地產。付不出欠款就破產：欠玩家就把現金和地產交出去，欠銀行則資產收回。只剩一位玩家時，那一位獲勝。棋局會自動存在這台瀏覽器。' },
]

export function RulesDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-labelledby="rules-title" onClick={(event) => event.stopPropagation()}>
        <div className="modal-scroll">
          <h2 id="rules-title">怎麼玩</h2>
          {RULES.map((rule) => (
            <section key={rule.title}>
              <h3>{rule.title}</h3>
              <p>{rule.body}</p>
            </section>
          ))}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  )
}

export function DeedDialog({ game, spaceId, onClose }: { game: GameState; spaceId: number; onClose: () => void }) {
  const space = spaceAt(spaceId)
  const own = isOwnable(space) ? game.ownership[spaceId] : undefined
  const owner = own?.ownerId ? game.players.find((player) => player.id === own.ownerId) : undefined
  const color = space.kind === 'property' ? COLOR_META[space.color] : undefined
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal deed-modal" role="dialog" aria-labelledby="deed-title" onClick={(event) => event.stopPropagation()}>
        {color && <div className="deed-bar" style={{ background: color.hex, color: color.ink }}>{color.label}</div>}
        <h2 id="deed-title">{space.name}</h2>
        {isOwnable(space) ? (
          <>
            <p>定價 {formatMoney(space.price)} · 抵押值 {formatMoney(mortgageValue(space.price))} · 贖回 {formatMoney(unmortgageCost(space.price))}</p>
            <p>{owner ? `${owner.name} 持有` : '目前沒有主人'}{own?.mortgaged ? '，抵押中' : ''}</p>
            {space.kind === 'property' && (
              <table className="rent-table">
                <tbody>
                  {['空地', '一棟房屋', '兩棟房屋', '三棟房屋', '四棟房屋', '旅館'].map((label, index) => (
                    <tr key={label}>
                      <th>{label}</th>
                      <td>{formatMoney(space.rents[index] ?? 0)}{index === 0 ? '（壟斷未蓋房則加倍）' : ''}</td>
                    </tr>
                  ))}
                  <tr>
                    <th>每棟造價</th>
                    <td>{formatMoney(space.houseCost)}</td>
                  </tr>
                </tbody>
              </table>
            )}
            {space.kind === 'railroad' && <p>持有 1 到 4 條鐵路的租金：{RAILROAD_RENT.slice(1).map((rent) => formatMoney(rent)).join('、')}。</p>}
            {space.kind === 'utility' && <p>持有一家時租金為骰子 4 倍，兩家為 10 倍。機會卡送到這裡則固定 10 倍。</p>}
          </>
        ) : (
          <p>
            {space.kind === 'go' && '經過或停在這裡，向銀行領取 $200。'}
            {space.kind === 'jail' && '只是探監，不影響回合。被關進監獄時，棋子也放在這一角。'}
            {space.kind === 'freeParking' && '什麼事都不會發生，也不會累積獎金。'}
            {space.kind === 'goToJail' && '立刻進監獄，不經過起點，不領 $200。'}
            {space.kind === 'chance' && '抽一張機會卡，立刻執行。'}
            {space.kind === 'community' && '抽一張命運卡，立刻執行。'}
            {space.kind === 'tax' && (space.tax === 'income' ? '可選擇付 $200，或付總資產的 10%。' : '支付奢侈稅 $75。')}
          </p>
        )}
        <button type="button" className="btn" onClick={onClose}>關閉</button>
      </div>
    </div>
  )
}

export function GameOverDialog({ game, onAgain }: { game: GameState; onAgain: () => void }) {
  const rows = useMemo(
    () =>
      [...game.players].sort((a, b) => {
        if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1
        return netWorth(game, b.id) - netWorth(game, a.id)
      }),
    [game],
  )
  const winner = game.winnerId ? playerById(game, game.winnerId) : null
  return (
    <div className="modal-back">
      <div className="modal standings-modal" role="dialog" aria-labelledby="over-title">
        <h2 id="over-title">{winner ? `${winner.name} 是最後的大富翁` : '遊戲結束'}</h2>
        <ol className="standings">
          {rows.map((player) => (
            <li key={player.id}>
              <span>{TOKEN_META[player.token].emoji} {player.name}</span>
              <b>{player.bankrupt ? '破產' : formatMoney(netWorth(game, player.id))}</b>
            </li>
          ))}
        </ol>
        <button type="button" className="btn" onClick={onAgain}>再來一局</button>
      </div>
    </div>
  )
}

export function TradeDialog({
  game,
  onClose,
  onAction,
}: {
  game: GameState
  onClose: () => void
  onAction: (action: Action) => void
}) {
  const pending = game.pending?.type === 'trade' ? game.pending.offer : null
  if (pending) {
    const from = playerById(game, pending.fromId)
    const to = playerById(game, pending.toId)
    const describe = (money: number, ids: number[]) => {
      const parts = [money > 0 ? formatMoney(money) : null, ...ids.map((id) => spaceAt(id).name)].filter(Boolean)
      return parts.length > 0 ? parts.join('、') : '無'
    }
    return (
      <div className="modal-back">
        <div className="modal" role="dialog" aria-labelledby="trade-title">
          <h2 id="trade-title">交易提案</h2>
          <dl className="trade-exchange">
            <div>
              <dt>{from.name} 付出</dt>
              <dd>{describe(pending.offerMoney, pending.offerProperties)}</dd>
            </div>
            <div>
              <dt>{to.name} 付出</dt>
              <dd>{describe(pending.requestMoney, pending.requestProperties)}</dd>
            </div>
          </dl>
          {to.isAI ? <p className="hint">電腦正在考慮。</p> : <p>請 {to.name} 決定。</p>}
          {!to.isAI && (
            <div className="action-row">
              <button type="button" className="btn" onClick={() => onAction({ type: 'ACCEPT_TRADE' })}>接受</button>
              <button type="button" className="btn ghost" onClick={() => onAction({ type: 'REJECT_TRADE' })}>拒絕</button>
            </div>
          )}
          <button type="button" className="btn ghost" onClick={() => onAction({ type: 'CANCEL_TRADE' })}>收回提案</button>
        </div>
      </div>
    )
  }
  return <TradeComposer game={game} onClose={onClose} onAction={onAction} />
}

function TradeComposer({
  game,
  onClose,
  onAction,
}: {
  game: GameState
  onClose: () => void
  onAction: (action: Action) => void
}) {
  const me = game.players[game.currentPlayerIndex]
  const others = livingPlayers(game).filter((player) => player.id !== me?.id)
  const [toId, setToId] = useState(others[0]?.id ?? '')
  const [offerMoney, setOfferMoney] = useState(0)
  const [requestMoney, setRequestMoney] = useState(0)
  const [offerProperties, setOfferProperties] = useState<number[]>([])
  const [requestProperties, setRequestProperties] = useState<number[]>([])
  if (!me) return null
  const offer: TradeOffer = { fromId: me.id, toId, offerMoney, requestMoney, offerProperties, requestProperties }
  const verdict = toId ? evaluateTrade(game, offer) : { ok: false as const, reason: '請選擇對象' }
  const mine = Object.keys(game.ownership).map(Number).filter((id) => game.ownership[id]?.ownerId === me.id)
  const theirs = Object.keys(game.ownership).map(Number).filter((id) => game.ownership[id]?.ownerId === toId)
  const toggle = (list: number[], id: number, setList: (ids: number[]) => void) => {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  }
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-labelledby="compose-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="compose-title">提案交易</h2>
        <label>
          對象
          <select value={toId} onChange={(event) => { setToId(event.target.value); setRequestProperties([]) }}>
            {others.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
          </select>
        </label>
        <div className="trade-grid">
          <label>我付出的現金
            <input type="number" min={0} max={me.money} value={offerMoney} onChange={(event) => setOfferMoney(Math.max(0, Math.floor(Number(event.target.value) || 0)))} />
          </label>
          <label>我想收到的現金
            <input type="number" min={0} value={requestMoney} onChange={(event) => setRequestMoney(Math.max(0, Math.floor(Number(event.target.value) || 0)))} />
          </label>
        </div>
        <p>我的地產</p>
        <div className="chips">
          {mine.map((id) => (
            <button type="button" key={id} className={offerProperties.includes(id) ? 'is-on' : ''} onClick={() => toggle(offerProperties, id, setOfferProperties)}>
              {spaceAt(id).shortName}
            </button>
          ))}
        </div>
        <p>對方的地產</p>
        <div className="chips">
          {theirs.map((id) => (
            <button type="button" key={id} className={requestProperties.includes(id) ? 'is-on' : ''} onClick={() => toggle(requestProperties, id, setRequestProperties)}>
              {spaceAt(id).shortName}
            </button>
          ))}
        </div>
        <p className={verdict.ok ? 'hint good-text' : 'hint'}>{verdict.ok ? '這筆交易可以提出。' : verdict.reason}</p>
        <div className="action-row">
          <button type="button" className="btn" disabled={!verdict.ok} onClick={() => onAction({ type: 'PROPOSE_TRADE', offer })}>送出</button>
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>
  )
}

export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }: { title: string; body: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal confirm-modal" role="dialog" aria-labelledby="confirm-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="confirm-title">{title}</h2>
        <p>{body}</p>
        <div className="action-row">
          <button type="button" className="btn danger" onClick={onConfirm}>{confirmLabel}</button>
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>
  )
}
