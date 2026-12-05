import { useLanguage } from '../i18n/Language'
import { useMemo, useState } from 'react'
import { COLOR_META, isOwnable, mortgageValue, spaceAt, unmortgageCost } from '../game/board'
import { formatMoney } from '../game/format'
import { evaluateTrade, livingPlayers, netWorth, playerById } from '../game/logic'
import { Emblem, Piece } from './Artwork'
import { Burst } from './Effects'
import { PropertySummary, RentDetails } from './PropertySummary'
import { Modal } from './Modal'
import type { Celebration } from '../hooks/feedback'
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
  const { t } = useLanguage()
  return (
    <Modal titleId="rules-title" onClose={onClose}>
      <div className="modal-scroll">
        <h2 id="rules-title">{t('怎麼玩')}</h2>
        {RULES.map((rule) => (
          <section key={rule.title}>
            <h3>{t(rule.title)}</h3>
            <p>{t(rule.body)}</p>
          </section>
        ))}
      </div>
      <div className="modal-foot">
        <button type="button" className="btn" onClick={onClose}>{t('知道了')}</button>
      </div>
    </Modal>
  )
}

export function DeedDialog({ game, spaceId, onClose }: { game: GameState; spaceId: number; onClose: () => void }) {
  const { t } = useLanguage()
  const space = spaceAt(spaceId)
  const color = space.kind === 'property' ? COLOR_META[space.color] : undefined
  return (
    <Modal titleId="deed-title" className="deed-modal" onClose={onClose}>
      {color && <div className="deed-bar" style={{ background: color.hex, color: color.ink }}>{t(color.label)}</div>}
      <h2 id="deed-title">{t(space.name)}</h2>
      {isOwnable(space) ? (
        <>
          <PropertySummary game={game} space={space} />
          <details className="deed-details" open={window.matchMedia('(hover: hover) and (pointer: fine)').matches}>
            <summary>{t('地契與租金明細')}</summary>
            <p>{t('定價 %0 · 抵押值 %1 · 贖回 %2', formatMoney(space.price), formatMoney(mortgageValue(space.price)), formatMoney(unmortgageCost(space.price)))}</p>
            <RentDetails space={space} />
            {space.kind === 'property' && <p>{t('每棟造價 %0', formatMoney(space.houseCost))}</p>}
          </details>
        </>
      ) : (
        <p>
          {space.kind === 'go' && t('經過或停在這裡，向銀行領取 $200。')}
          {space.kind === 'jail' && t('只是探監，不影響回合。被關進監獄時，棋子也放在這一角。')}
          {space.kind === 'freeParking' && t('什麼事都不會發生，也不會累積獎金。')}
          {space.kind === 'goToJail' && t('立刻進監獄，不經過起點，不領 $200。')}
          {space.kind === 'chance' && t('抽一張機會卡，立刻執行。')}
          {space.kind === 'community' && t('抽一張命運卡，立刻執行。')}
          {space.kind === 'tax' && (space.tax === 'income' ? t('可選擇付 $200，或付總資產的 10%。') : t('支付奢侈稅 $75。'))}
        </p>
      )}
      <button type="button" className="btn" onClick={onClose}>{t('關閉')}</button>
    </Modal>
  )
}

export function GameOverDialog({ game, onAgain, celebration }: { game: GameState; onAgain: () => void; celebration: Celebration | null }) {
  const { t } = useLanguage()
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
    <Modal titleId="over-title" className="standings-modal">
      <div className="winner-medal"><Emblem name="trophy" />{celebration && <Burst key={celebration.id} event={celebration} />}</div>
      <h2 id="over-title">{winner ? t('%0 是最後的大富翁', winner.name) : t('遊戲結束')}</h2>
      <ol className="standings">
        {rows.map((player) => (
          <li key={player.id}>
            <span><Piece token={player.token} /> {player.name}</span>
            <b>{player.bankrupt ? t('破產') : formatMoney(netWorth(game, player.id))}</b>
          </li>
        ))}
      </ol>
      <button type="button" className="btn" onClick={onAgain}>{t('再來一局')}</button>
    </Modal>
  )
}

export function TradeDialog({
  game,
  initialPartner,
  onClose,
  onAction,
}: {
  game: GameState
  initialPartner?: string
  onClose: () => void
  onAction: (action: Action) => void
}) {
  const { t } = useLanguage()
  const pending = game.pending?.type === 'trade' ? game.pending.offer : null
  if (pending) {
    const from = playerById(game, pending.fromId)
    const to = playerById(game, pending.toId)
    const describe = (money: number, ids: number[], jailCard?: boolean) => {
      const parts = [money > 0 ? formatMoney(money) : null, ...ids.map((id) => t(spaceAt(id).name)), jailCard ? t('免獄卡') : null].filter(Boolean)
      return parts.length > 0 ? parts.join(t('、')) : t('無')
    }
    return (
      <Modal titleId="trade-title">
        <h2 id="trade-title">{t('交易提案')}</h2>
        <dl className="trade-exchange">
          <div>
            <dt>{t('%0 付出', from.name)}</dt>
            <dd>{describe(pending.offerMoney, pending.offerProperties, pending.offerJailCard)}</dd>
          </div>
          <div>
            <dt>{t('%0 付出', to.name)}</dt>
            <dd>{describe(pending.requestMoney, pending.requestProperties, pending.requestJailCard)}</dd>
          </div>
        </dl>
        {to.isAI ? <p className="hint">{t('電腦正在考慮。')}</p> : <p>{t('請 %0 決定。', to.name)}</p>}
        {!to.isAI && (
          <div className="action-row">
            <button type="button" className="btn" onClick={() => onAction({ type: 'ACCEPT_TRADE' })}>{t('接受')}</button>
            <button type="button" className="btn ghost" onClick={() => onAction({ type: 'REJECT_TRADE' })}>{t('拒絕')}</button>
          </div>
        )}
        <button type="button" className="btn ghost" onClick={() => onAction({ type: 'CANCEL_TRADE' })}>{t('收回提案')}</button>
      </Modal>
    )
  }
  return <TradeComposer game={game} initialPartner={initialPartner} onClose={onClose} onAction={onAction} />
}

function TradeComposer({
  game,
  initialPartner,
  onClose,
  onAction,
}: {
  game: GameState
  initialPartner?: string
  onClose: () => void
  onAction: (action: Action) => void
}) {
  const { t } = useLanguage()
  const me = game.players[game.currentPlayerIndex]
  const others = livingPlayers(game).filter((player) => player.id !== me?.id)
  const [toId, setToId] = useState(initialPartner ?? others[0]?.id ?? '')
  const [offerMoney, setOfferMoney] = useState(0)
  const [requestMoney, setRequestMoney] = useState(0)
  const [offerProperties, setOfferProperties] = useState<number[]>([])
  const [requestProperties, setRequestProperties] = useState<number[]>([])
  const [offerJailCard, setOfferJailCard] = useState(false)
  const [requestJailCard, setRequestJailCard] = useState(false)
  if (!me) return null
  const offer: TradeOffer = { fromId: me.id, toId, offerMoney, requestMoney, offerProperties, requestProperties, offerJailCard, requestJailCard }
  const verdict = toId ? evaluateTrade(game, offer) : { ok: false as const, reason: t('請選擇對象') }
  const mine = Object.keys(game.ownership).map(Number).filter((id) => game.ownership[id]?.ownerId === me.id)
  const theirs = Object.keys(game.ownership).map(Number).filter((id) => game.ownership[id]?.ownerId === toId)
  const toggle = (list: number[], id: number, setList: (ids: number[]) => void) => {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  }
  return (
    <Modal titleId="compose-title" onClose={onClose}>
      <h2 id="compose-title">{t('提案交易')}</h2>
      <label>
        {t('對象')}<select value={toId} onChange={(event) => { setToId(event.target.value); setRequestProperties([]); setRequestJailCard(false) }}>
          {others.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
        </select>
      </label>
      <div className="trade-grid">
        <label>{t('我付出的現金')}<input type="number" min={0} max={me.money} value={offerMoney} onChange={(event) => setOfferMoney(Math.max(0, Math.floor(Number(event.target.value) || 0)))} />
        </label>
        <label>{t('我想收到的現金')}<input type="number" min={0} value={requestMoney} onChange={(event) => setRequestMoney(Math.max(0, Math.floor(Number(event.target.value) || 0)))} />
        </label>
      </div>
      <p>{t('我的地產')}</p>
      <div className="chips">
        {mine.map((id) => (
          <button type="button" key={id} className={offerProperties.includes(id) ? 'is-on' : ''} onClick={() => toggle(offerProperties, id, setOfferProperties)}>
            {t(spaceAt(id).shortName)}
          </button>
        ))}
      </div>
      <p>{t('對方的地產')}</p>
      <div className="chips">
        {theirs.map((id) => (
          <button type="button" key={id} className={requestProperties.includes(id) ? 'is-on' : ''} onClick={() => toggle(requestProperties, id, setRequestProperties)}>
            {t(spaceAt(id).shortName)}
          </button>
        ))}
      </div>
      {(me.jailCards.length > 0 || (toId && playerById(game, toId).jailCards.length > 0)) && (
        <div className="trade-jail">
          {me.jailCards.length > 0 && (
            <label className="trade-check">
              <input type="checkbox" checked={offerJailCard} onChange={(event) => setOfferJailCard(event.target.checked)} />
              {t('附上我的免獄卡')}
            </label>
          )}
          {toId && playerById(game, toId).jailCards.length > 0 && (
            <label className="trade-check">
              <input type="checkbox" checked={requestJailCard} onChange={(event) => setRequestJailCard(event.target.checked)} />
              {t('要求對方的免獄卡')}
            </label>
          )}
        </div>
      )}
      <p className={verdict.ok ? 'hint good-text' : 'hint'}>{verdict.ok ? t('這筆交易可以提出。') : t(verdict.reason)}</p>
      <div className="action-row">
        <button type="button" className="btn" disabled={!verdict.ok} onClick={() => onAction({ type: 'PROPOSE_TRADE', offer })}>{t('送出')}</button>
        <button type="button" className="btn ghost" onClick={onClose}>{t('取消')}</button>
      </div>
    </Modal>
  )
}

export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }: { title: string; body: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useLanguage()
  return (
    <Modal titleId="confirm-title" className="confirm-modal" onClose={onClose}>
      <h2 id="confirm-title">{title}</h2>
      <p>{body}</p>
      <div className="action-row">
        <button type="button" className="btn danger" onClick={onConfirm}>{confirmLabel}</button>
        <button type="button" className="btn ghost" onClick={onClose}>{t('取消')}</button>
      </div>
    </Modal>
  )
}
