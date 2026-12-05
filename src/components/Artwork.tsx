import type { CSSProperties, ReactNode } from 'react'
import type { Space, TokenId } from '../game/types'

// Original vector artwork. All emblems share a 32-unit grid and rounded strokes.
type IconName = Space['kind'] | TokenId | 'sound' | 'mute' | 'trophy'
const car = <><path d="m5 17 3-7h15l4 7v7H5zM5 17h22M10 21h2m8 0h2M8 24v3m16-3v3"/><path d="M12 10v7"/></>
const icons: Record<IconName, ReactNode> = {
  car, freeParking: car,
  property: <><path d="m3 15 9-8 9 8M6 13v13h13V13m-8 13v-7h4v7M20 26h8V6h-9v7m4-3h2m-2 5h2m-2 5h2"/></>,
  railroad: <><rect x="7" y="4" width="18" height="21" rx="5"/><path d="M7 15h18M12 8h8M10 29l3-4m9 4-3-4m-7-6h1m6 0h1"/></>,
  utility: <path d="M18 3 7 18h8l-1 11 11-15h-8z"/>,
  chance: <><path d="M11 11a5 5 0 1 1 8 4c-2 1-3 2-3 5m0 4v1M4 7l2 2m20 14 2 2m0-18-2 2M4 25l2-2"/></>,
  community: <><path d="M4 14a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v11H4zm0 2h24"/><rect x="13" y="13" width="6" height="7" rx="1"/></>,
  tax: <><path d="M9 4h14v24l-4-2-3 2-3-2-4 2zm4 6h6m-6 5h6m-6 5h3"/><path d="M6 8H4v15h2m20-15h2v15h-2"/></>,
  go: <path d="M28 11H15V5L4 16l11 11v-6h13z"/>,
  jail: <><rect x="5" y="5" width="22" height="22" rx="2"/><path d="M11 5v22m5-22v22m5-22v22M5 12h22"/></>,
  goToJail: <><path d="m3 11 13-7 13 7-4 5H7zm4 5v3c4 5 14 5 18 0v-3m-14 8 5 5 5-5"/><path d="m16 8 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></>,
  dog: <><path d="M10 10 5 6 3 18l6 2c0 5 3 7 7 7s7-2 7-7l6-2-2-12-5 4z"/><path d="M11 16h1m8 0h1m-7 4h4l-2 2z"/></>,
  hat: <><path d="m9 22 2-16h10l2 16M10 17h12"/><ellipse cx="16" cy="23" rx="12" ry="4"/></>,
  ship: <><path d="M16 4v17M16 6l10 13H16m-2-10L6 19h8M4 23h24l-4 5H8z"/></>,
  sound: <path d="M4 13h6l7-6v18l-7-6H4zm17-1q5 4 0 8m3-12q8 8 0 16"/>,
  mute: <path d="M4 13h6l7-6v18l-7-6H4zm18 0 6 6m0-6-6 6"/>,
  trophy: <path d="M10 5h12v10a6 6 0 0 1-12 0zm0 3H5v4a5 5 0 0 0 5 5m12-9h5v4a5 5 0 0 1-5 5m-6 4v6m-6 0h12"/>,
}

export function Emblem({ name }: { name: IconName }) {
  return <svg className="emblem" aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>
}

export const PLAYER_COLORS: Record<TokenId, string> = {
  car: '#c51c43',
  dog: '#154fd1',
  hat: '#08764a',
  ship: '#8629aa',
}

export function PlayerMarker({ token, number }: { token: TokenId; number: number }) {
  return <span className="player-marker" aria-hidden="true" style={{ backgroundColor: PLAYER_COLORS[token] }}>{number}</span>
}

export function Piece({ token, number }: { token: TokenId; number?: number }) {
  return <span aria-hidden="true" className="piece" style={{ '--piece-color': PLAYER_COLORS[token] } as CSSProperties}>
    <Emblem name={token} />
    {number !== undefined && <PlayerMarker token={token} number={number} />}
  </span>
}

export function CityArt() {
  return (
    <svg className="city-art" aria-hidden="true" viewBox="0 0 480 310" fill="none" preserveAspectRatio="xMidYMax slice">
      <g stroke="currentColor">
        <circle cx="240" cy="150" r="132"/><circle cx="240" cy="150" r="122"/><circle cx="240" cy="150" r="105"/>
        <path d="M0 248h480M0 260h480M0 280h480M21 248l23-55h46v55m12 0v-88h38v88m18 0V124h12V99h32v25h12v124m14 0V99h7V74h5V44m0 30h5v25h7v149m14 0v-85h15v-40h32v40h15v85m14 0v-93h32v93m13 0v-55h49l22 55M66 206v30m51-64v63m9-63v63m47-100v101m12-101v101m12-101v101m44-124v124m49-65v65m11-65v65m50-65v65m10-65v65m48-28v28"/>
        <path d="M35 127h22m-11-11v22m342-54h22m-11-11v22M89 80h10m-5-5v10m270 29h10m-5-5v10"/>
      </g>
    </svg>
  )
}
