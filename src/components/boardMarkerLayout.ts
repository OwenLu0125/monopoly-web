type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

function overlaps(a: Bounds, b: Bounds, gap = 0): boolean {
  return a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap
}

function fitsIn(inner: Bounds, outer: Bounds): boolean {
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom
}

/** Keep each marker near its tile, moving to a free spot in the rim when adjacent spaces share that spot. */
export function separateBoardMarkers(board: HTMLElement) {
  const center = board.querySelector<HTMLElement>('.board-center')
  if (!center) return
  const rim = center.getBoundingClientRect()
  const padding = getComputedStyle(center)
  const core: Bounds = {
    left: rim.left + parseFloat(padding.paddingLeft),
    right: rim.right - parseFloat(padding.paddingRight),
    top: rim.top + parseFloat(padding.paddingTop),
    bottom: rim.bottom - parseFloat(padding.paddingBottom),
  }
  const placed: Bounds[] = []
  const markers = board.querySelectorAll<HTMLElement>('.board-piece')

  for (const marker of markers) {
    const anchor = marker.getBoundingClientRect()
    const step = anchor.width + 4
    const offsets = [0, -1, 1, -2, 2]
      .flatMap(x => [0, -1, 1, -2, 2].map(y => ({ x: x * step, y: y * step })))
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))

    const choice = offsets.find(({ x, y }) => {
      const shifted = { left: anchor.left + x, right: anchor.right + x, top: anchor.top + y, bottom: anchor.bottom + y }
      return fitsIn(shifted, rim) && !overlaps(shifted, core) && placed.every(other => !overlaps(shifted, other, 3))
    }) ?? { x: 0, y: 0 }

    marker.style.setProperty('--marker-nudge-x', `${choice.x}px`)
    marker.style.setProperty('--marker-nudge-y', `${choice.y}px`)
    placed.push({
      left: anchor.left + choice.x, right: anchor.right + choice.x,
      top: anchor.top + choice.y, bottom: anchor.bottom + choice.y,
    })
  }
}
