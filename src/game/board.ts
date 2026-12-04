import type { ColorGroup, OwnableSpace, PropertySpace, Space } from './types'

export const STARTING_MONEY = 1500
export const GO_SALARY = 200
export const JAIL_FINE = 50
export const HOUSE_SUPPLY = 32
export const HOTEL_SUPPLY = 12
export const LUXURY_TAX = 75
export const INCOME_TAX_FLAT = 200

export const SPACE = {
  go: 0,
  mediterranean: 1,
  community1: 2,
  baltic: 3,
  incomeTax: 4,
  reading: 5,
  oriental: 6,
  chance1: 7,
  vermont: 8,
  connecticut: 9,
  jail: 10,
  stCharles: 11,
  electric: 12,
  states: 13,
  virginia: 14,
  pennRR: 15,
  stJames: 16,
  community2: 17,
  tennessee: 18,
  newYork: 19,
  freeParking: 20,
  kentucky: 21,
  chance2: 22,
  indiana: 23,
  illinois: 24,
  boRR: 25,
  atlantic: 26,
  ventnor: 27,
  water: 28,
  marvin: 29,
  goToJail: 30,
  pacific: 31,
  northCarolina: 32,
  community3: 33,
  pennsylvania: 34,
  shortLine: 35,
  chance3: 36,
  parkPlace: 37,
  luxuryTax: 38,
  boardwalk: 39,
} as const

export const RAILROAD_IDS = [SPACE.reading, SPACE.pennRR, SPACE.boRR, SPACE.shortLine] as const
export const UTILITY_IDS = [SPACE.electric, SPACE.water] as const
export const RAILROAD_RENT = [0, 25, 50, 100, 200] as const

export const COLOR_META: Record<ColorGroup, { label: string; hex: string; ink: string }> = {
  brown: { label: '棕色', hex: '#8B5A2B', ink: '#fffaf3' },
  lightBlue: { label: '淺藍', hex: '#A5D8F3', ink: '#163246' },
  pink: { label: '粉紅', hex: '#D94A8C', ink: '#fff' },
  orange: { label: '橘色', hex: '#F7941D', ink: '#2b1700' },
  red: { label: '紅色', hex: '#E23B32', ink: '#fff' },
  yellow: { label: '黃色', hex: '#FFE14A', ink: '#2b2500' },
  green: { label: '綠色', hex: '#1F9D55', ink: '#fff' },
  darkBlue: { label: '深藍', hex: '#1A5FB4', ink: '#fff' },
}

export const COLOR_BUILD_ORDER: ColorGroup[] = [
  'orange',
  'red',
  'yellow',
  'pink',
  'green',
  'lightBlue',
  'darkBlue',
  'brown',
]

function property(
  id: number,
  name: string,
  shortName: string,
  color: ColorGroup,
  price: number,
  rents: readonly [number, number, number, number, number, number],
  houseCost: number,
): PropertySpace {
  return { id, kind: 'property', name, shortName, color, price, rents, houseCost }
}

export const BOARD: readonly Space[] = [
  { id: 0, kind: 'go', name: '起點', shortName: '起點' },
  property(1, '地中海大道', '地中', 'brown', 60, [2, 10, 30, 90, 160, 250], 50),
  { id: 2, kind: 'community', name: '命運', shortName: '命運' },
  property(3, '波羅的海大道', '波海', 'brown', 60, [4, 20, 60, 180, 320, 450], 50),
  { id: 4, kind: 'tax', name: '所得稅', shortName: '所得', tax: 'income', amount: INCOME_TAX_FLAT },
  { id: 5, kind: 'railroad', name: '瑞丁鐵路', shortName: '瑞丁', price: 200 },
  property(6, '東方大道', '東方', 'lightBlue', 100, [6, 30, 90, 270, 400, 550], 50),
  { id: 7, kind: 'chance', name: '機會', shortName: '機會' },
  property(8, '佛蒙特大道', '佛蒙', 'lightBlue', 100, [6, 30, 90, 270, 400, 550], 50),
  property(9, '康乃狄克大道', '康州', 'lightBlue', 120, [8, 40, 100, 300, 450, 600], 50),
  { id: 10, kind: 'jail', name: '監獄', shortName: '監獄' },
  property(11, '聖查爾斯廣場', '聖查', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  { id: 12, kind: 'utility', name: '電力公司', shortName: '電力', price: 150 },
  property(13, '州大道', '州道', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  property(14, '維吉尼亞大道', '維州', 'pink', 160, [12, 60, 180, 500, 700, 900], 100),
  { id: 15, kind: 'railroad', name: '賓夕法尼亞鐵路', shortName: '賓鐵', price: 200 },
  property(16, '聖詹姆斯廣場', '聖詹', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  { id: 17, kind: 'community', name: '命運', shortName: '命運' },
  property(18, '田納西大道', '田納', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  property(19, '紐約大道', '紐約', 'orange', 200, [16, 80, 220, 600, 800, 1000], 100),
  { id: 20, kind: 'freeParking', name: '免費停車', shortName: '免費停車' },
  property(21, '肯塔基大道', '肯塔', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  { id: 22, kind: 'chance', name: '機會', shortName: '機會' },
  property(23, '印第安納大道', '印安', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  property(24, '伊利諾大道', '伊利', 'red', 240, [20, 100, 300, 750, 925, 1100], 150),
  { id: 25, kind: 'railroad', name: '巴俄鐵路', shortName: '巴俄', price: 200 },
  property(26, '大西洋大道', '大西', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  property(27, '文特諾大道', '文特', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  { id: 28, kind: 'utility', name: '自來水公司', shortName: '水廠', price: 150 },
  property(29, '馬文花園', '馬文', 'yellow', 280, [24, 120, 360, 850, 1025, 1200], 150),
  { id: 30, kind: 'goToJail', name: '前往監獄', shortName: '進監獄' },
  property(31, '太平洋大道', '太平', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  property(32, '北卡羅來納大道', '北卡', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  { id: 33, kind: 'community', name: '命運', shortName: '命運' },
  property(34, '賓夕法尼亞大道', '賓州', 'green', 320, [28, 150, 450, 1000, 1200, 1400], 200),
  { id: 35, kind: 'railroad', name: '短線鐵路', shortName: '短線', price: 200 },
  { id: 36, kind: 'chance', name: '機會', shortName: '機會' },
  property(37, '公園廣場', '公園', 'darkBlue', 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { id: 38, kind: 'tax', name: '奢侈稅', shortName: '奢侈', tax: 'luxury', amount: LUXURY_TAX },
  property(39, '木板路', '木板路', 'darkBlue', 400, [50, 200, 600, 1400, 1700, 2000], 200),
]

export function spaceAt(id: number): Space {
  const space = BOARD[id]
  if (!space) throw new Error(`棋盤沒有第 ${id} 格`)
  return space
}

export function isOwnable(space: Space): space is OwnableSpace {
  return space.kind === 'property' || space.kind === 'railroad' || space.kind === 'utility'
}

export function ownableSpaces(): OwnableSpace[] {
  return BOARD.filter(isOwnable)
}

export function propertiesInColor(color: ColorGroup): PropertySpace[] {
  return BOARD.filter((space): space is PropertySpace => space.kind === 'property' && space.color === color)
}

export function mortgageValue(price: number): number {
  return price / 2
}

export function interestOnMortgage(price: number): number {
  return Math.round(mortgageValue(price) * 0.1)
}

export function unmortgageCost(price: number): number {
  return mortgageValue(price) + interestOnMortgage(price)
}

export function nearestRailroad(position: number): number {
  for (const id of RAILROAD_IDS) {
    if (id > position) return id
  }
  return SPACE.reading
}

export function nearestUtility(position: number): number {
  for (const id of UTILITY_IDS) {
    if (id > position) return id
  }
  return SPACE.electric
}

export type BoardSide = 'bottom' | 'left' | 'top' | 'right' | 'corner'

export function spaceGrid(index: number): { gridColumn: number; gridRow: number; side: BoardSide } {
  if (index === 0) return { gridColumn: 11, gridRow: 11, side: 'corner' }
  if (index < 10) return { gridColumn: 11 - index, gridRow: 11, side: 'bottom' }
  if (index === 10) return { gridColumn: 1, gridRow: 11, side: 'corner' }
  if (index < 20) return { gridColumn: 1, gridRow: 11 - (index - 10), side: 'left' }
  if (index === 20) return { gridColumn: 1, gridRow: 1, side: 'corner' }
  if (index < 30) return { gridColumn: 1 + (index - 20), gridRow: 1, side: 'top' }
  if (index === 30) return { gridColumn: 11, gridRow: 1, side: 'corner' }
  return { gridColumn: 11, gridRow: 1 + (index - 30), side: 'right' }
}
