export type TokenId = 'car' | 'dog' | 'hat' | 'ship'

export type ColorGroup =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue'

export type DeckName = 'chance' | 'community'

export type SpaceKind =
  | 'go'
  | 'property'
  | 'railroad'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'community'
  | 'jail'
  | 'freeParking'
  | 'goToJail'

interface SpaceBase {
  id: number
  name: string
  shortName: string
}

export interface SimpleSpace extends SpaceBase {
  kind: 'go' | 'jail' | 'freeParking' | 'goToJail' | 'chance' | 'community'
}

export interface TaxSpace extends SpaceBase {
  kind: 'tax'
  tax: 'income' | 'luxury'
  amount: number
}

export interface PropertySpace extends SpaceBase {
  kind: 'property'
  color: ColorGroup
  price: number
  /** Index 0 is base rent, 1–4 houses, 5 hotel. */
  rents: readonly [number, number, number, number, number, number]
  houseCost: number
}

export interface RailroadSpace extends SpaceBase {
  kind: 'railroad'
  price: number
}

export interface UtilitySpace extends SpaceBase {
  kind: 'utility'
  price: number
}

export type Space = SimpleSpace | TaxSpace | PropertySpace | RailroadSpace | UtilitySpace
export type OwnableSpace = PropertySpace | RailroadSpace | UtilitySpace

export type CardEffect =
  | { type: 'advance'; to: number; collectGo: boolean }
  | { type: 'nearestRailroad' }
  | { type: 'nearestUtility' }
  | { type: 'money'; amount: number }
  | { type: 'jailCard' }
  | { type: 'goBack'; steps: number }
  | { type: 'goToJail' }
  | { type: 'repairs'; perHouse: number; perHotel: number }
  | { type: 'payEach'; amount: number }
  | { type: 'collectEach'; amount: number }

export interface Card {
  id: string
  deck: DeckName
  text: string
  effect: CardEffect
}

export interface Player {
  id: string
  name: string
  isAI: boolean
  token: TokenId
  money: number
  position: number
  inJail: boolean
  /** Failed jail rolls so far. The third failed roll forces the fine. */
  jailAttempts: number
  bankrupt: boolean
  jailCards: DeckName[]
}

export interface Ownership {
  ownerId: string | null
  mortgaged: boolean
  /** 0–4 houses, 5 = hotel. */
  buildings: number
}

export type Phase =
  | 'awaitRoll'
  | 'awaitJail'
  | 'awaitBuy'
  | 'awaitAuction'
  | 'awaitTax'
  | 'awaitDebt'
  | 'awaitTrade'
  | 'gameOver'

export interface TradeOffer {
  fromId: string
  toId: string
  offerMoney: number
  requestMoney: number
  offerProperties: number[]
  requestProperties: number[]
  offerJailCard?: boolean
  requestJailCard?: boolean
}

export type Pending =
  | { type: 'buy'; spaceId: number; playerId: string }
  | {
      type: 'auction'
      spaceId: number
      highBid: number
      highBidderId: string | null
      passed: string[]
      toActId: string
    }
  | { type: 'tax'; playerId: string }
  | { type: 'debt'; debtorId: string; creditorId: string | 'bank'; amount: number; reason: string }
  | { type: 'trade'; offer: TradeOffer }

export type Effect =
  | { type: 'moveSteps'; playerId: string; steps: number; collectGo: boolean }
  | { type: 'moveTo'; playerId: string; to: number; collectGo: boolean }
  | { type: 'moveBack'; playerId: string; steps: number }
  | { type: 'resolveSpace'; playerId: string }
  | { type: 'pay'; fromId: string; toId: string | 'bank'; amount: number; reason: string }
  | { type: 'collect'; playerId: string; amount: number; reason: string }
  | { type: 'goToJail'; playerId: string }
  | { type: 'leaveJailMove'; playerId: string; steps: number }
  | { type: 'drawCard'; playerId: string; deck: DeckName }
  | { type: 'afterLanding'; playerId: string }
  | { type: 'repairs'; playerId: string; perHouse: number; perHotel: number }
  | { type: 'collectEach'; playerId: string; amount: number; reason: string }
  | { type: 'payEach'; playerId: string; amount: number; reason: string }

export interface LogEntry {
  id: number
  /** Traditional Chinese text, also present in saves from before localization. */
  message: string
  english?: string
  tone: 'info' | 'good' | 'bad' | 'money'
}

export interface RentContext {
  railroadDouble: boolean
  utilityTenTimes: boolean
}

export interface GameState {
  version: 1
  players: Player[]
  currentPlayerIndex: number
  phase: Phase
  ownership: Record<number, Ownership>
  housesRemaining: number
  hotelsRemaining: number
  chanceDeck: Card[]
  chanceDiscard: Card[]
  communityDeck: Card[]
  communityDiscard: Card[]
  log: LogEntry[]
  logSeq: number
  dice: [number, number] | null
  doublesCount: number
  pending: Pending | null
  queue: Effect[]
  lastMove: { id: number; playerId: string; path: number[]; resolution: number } | null
  moveSeq: number
  /** Groups every hop from a single dice roll, including card moves. */
  resolution: number
  lastCard: { drawId: number; cardId: string; text: string; deck: DeckName } | null
  cardSeq: number
  rentContext: RentContext | null
  winnerId: string | null
  turnNumber: number
}

export type Action =
  | { type: 'ROLL'; dice?: [number, number] }
  | { type: 'BUY' }
  | { type: 'DECLINE_BUY' }
  | { type: 'AUCTION_BID'; amount: number }
  | { type: 'AUCTION_PASS' }
  | { type: 'CHOOSE_TAX'; mode: 'flat' | 'percent' }
  | { type: 'BUILD'; spaceId: number }
  | { type: 'SELL_BUILDING'; spaceId: number }
  | { type: 'MORTGAGE'; spaceId: number }
  | { type: 'UNMORTGAGE'; spaceId: number }
  | { type: 'PAY_JAIL' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'DECLARE_BANKRUPTCY' }
  | { type: 'RAISE_FUNDS' }
  | { type: 'PROPOSE_TRADE'; offer: TradeOffer }
  | { type: 'ACCEPT_TRADE' }
  | { type: 'REJECT_TRADE'; reason?: string }
  | { type: 'CANCEL_TRADE' }

export interface NewGamePlayer {
  name: string
  isAI: boolean
  token: TokenId
}

export interface NewGameConfig {
  players: NewGamePlayer[]
}
