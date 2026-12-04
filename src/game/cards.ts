import { SPACE } from './board'
import type { Card } from './types'

export const CHANCE_CARDS: readonly Card[] = [
  { id: 'chance-boardwalk', deck: 'chance', text: '前進到「木板路」。', effect: { type: 'advance', to: SPACE.boardwalk, collectGo: true } },
  { id: 'chance-go', deck: 'chance', text: '前進到起點，領取 $200。', effect: { type: 'advance', to: SPACE.go, collectGo: true } },
  { id: 'chance-illinois', deck: 'chance', text: '前進到「伊利諾大道」。若經過起點，領取 $200。', effect: { type: 'advance', to: SPACE.illinois, collectGo: true } },
  { id: 'chance-stcharles', deck: 'chance', text: '前進到「聖查爾斯廣場」。若經過起點，領取 $200。', effect: { type: 'advance', to: SPACE.stCharles, collectGo: true } },
  { id: 'chance-rr-1', deck: 'chance', text: '前進到最近的鐵路。若已有主人，支付雙倍租金；若無主，可向銀行購買。', effect: { type: 'nearestRailroad' } },
  { id: 'chance-rr-2', deck: 'chance', text: '前進到最近的鐵路。若已有主人，支付雙倍租金；若無主，可向銀行購買。', effect: { type: 'nearestRailroad' } },
  { id: 'chance-utility', deck: 'chance', text: '前進到最近的公用事業。若已有主人，擲骰並支付點數的 10 倍。', effect: { type: 'nearestUtility' } },
  { id: 'chance-dividend', deck: 'chance', text: '銀行發放股息，領取 $50。', effect: { type: 'money', amount: 50 } },
  { id: 'chance-jailcard', deck: 'chance', text: '免獄卡。可保留這張卡，離開監獄時使用。', effect: { type: 'jailCard' } },
  { id: 'chance-back3', deck: 'chance', text: '後退三步。', effect: { type: 'goBack', steps: 3 } },
  { id: 'chance-jail', deck: 'chance', text: '前往監獄。不要經過起點，不要領取 $200。', effect: { type: 'goToJail' } },
  { id: 'chance-repairs', deck: 'chance', text: '房屋修繕：每棟房屋支付 $25，每間旅館支付 $100。', effect: { type: 'repairs', perHouse: 25, perHotel: 100 } },
  { id: 'chance-speeding', deck: 'chance', text: '超速罰款，支付 $15。', effect: { type: 'money', amount: -15 } },
  { id: 'chance-reading', deck: 'chance', text: '前往「瑞丁鐵路」。若經過起點，領取 $200。', effect: { type: 'advance', to: SPACE.reading, collectGo: true } },
  { id: 'chance-chairman', deck: 'chance', text: '你當選董事長，支付每位其他玩家 $50。', effect: { type: 'payEach', amount: 50 } },
  { id: 'chance-loan', deck: 'chance', text: '建築貸款到期，領取 $150。', effect: { type: 'money', amount: 150 } },
]

export const COMMUNITY_CARDS: readonly Card[] = [
  { id: 'cc-go', deck: 'community', text: '前進到起點，領取 $200。', effect: { type: 'advance', to: SPACE.go, collectGo: true } },
  { id: 'cc-bank-error', deck: 'community', text: '銀行出錯，領取 $200。', effect: { type: 'money', amount: 200 } },
  { id: 'cc-doctor', deck: 'community', text: '醫師診療費，支付 $50。', effect: { type: 'money', amount: -50 } },
  { id: 'cc-stock', deck: 'community', text: '出售股票，獲得 $50。', effect: { type: 'money', amount: 50 } },
  { id: 'cc-jailcard', deck: 'community', text: '免獄卡。可保留這張卡，直到你要離開監獄。', effect: { type: 'jailCard' } },
  { id: 'cc-jail', deck: 'community', text: '前往監獄。不要經過起點，不要領取 $200。', effect: { type: 'goToJail' } },
  { id: 'cc-holiday', deck: 'community', text: '假期基金到期，領取 $100。', effect: { type: 'money', amount: 100 } },
  { id: 'cc-refund', deck: 'community', text: '所得稅退稅，領取 $20。', effect: { type: 'money', amount: 20 } },
  { id: 'cc-birthday', deck: 'community', text: '今天是你的生日，向每位其他玩家收取 $10。', effect: { type: 'collectEach', amount: 10 } },
  { id: 'cc-insurance', deck: 'community', text: '人壽保險到期，領取 $100。', effect: { type: 'money', amount: 100 } },
  { id: 'cc-hospital', deck: 'community', text: '住院費用，支付 $100。', effect: { type: 'money', amount: -100 } },
  { id: 'cc-school', deck: 'community', text: '學費，支付 $50。', effect: { type: 'money', amount: -50 } },
  { id: 'cc-consultancy', deck: 'community', text: '顧問費，領取 $25。', effect: { type: 'money', amount: 25 } },
  { id: 'cc-repairs', deck: 'community', text: '街道修繕：每棟房屋支付 $40，每間旅館支付 $115。', effect: { type: 'repairs', perHouse: 40, perHotel: 115 } },
  { id: 'cc-beauty', deck: 'community', text: '選美比賽第二名，領取 $10。', effect: { type: 'money', amount: 10 } },
  { id: 'cc-inherit', deck: 'community', text: '繼承遺產，領取 $100。', effect: { type: 'money', amount: 100 } },
]
