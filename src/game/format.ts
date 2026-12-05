import { localized, translator, type Language } from '../i18n/translate'

export function formatMoney(amount: number): string {
  const rounded = Math.round(amount)
  const sign = rounded < 0 ? '-' : ''
  const body = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}$${body}`
}

export function buildingLabel(buildings: number, language: Language = 'zh-Hant'): string {
  const t = translator(language)
  if (buildings <= 0) return t('空地')
  if (buildings >= 5) return t('旅館')
  return t('房屋 ×%0', buildings)
}

export function paymentReason(reason: string) {
  // Version 1 saves store payment reasons as text, including the property name for rent.
  const rent = /^「(.+)」租金$/.exec(reason)?.[1]
  return rent ? localized('「%0」租金', localized(rent)) : localized(reason)
}
