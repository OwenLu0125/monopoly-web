export function formatMoney(amount: number): string {
  const rounded = Math.round(amount)
  const sign = rounded < 0 ? '-' : ''
  const body = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}$${body}`
}

export function buildingLabel(buildings: number): string {
  if (buildings <= 0) return '空地'
  if (buildings >= 5) return '旅館'
  return `房屋 ×${buildings}`
}
