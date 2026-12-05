import { expect, test, type Page } from '@playwright/test'
import { SPACE } from '../src/game/board'
import { createInitialState } from '../src/game/engine'
import type { GameState, TokenId } from '../src/game/types'

const viewports = [
  { width: 320, height: 740 },
  { width: 390, height: 844 },
  { width: 540, height: 780 },
  { width: 641, height: 760 },
  { width: 768, height: 900 },
  { width: 1024, height: 660 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]

const languages = {
  en: { manage: 'Manage properties', resume: 'Resume game', roll: 'Roll dice', bid: 'Bid', buy: 'Buy for $300' },
  'zh-Hant': { manage: '管理地產', resume: '繼續上次的棋局', roll: '擲骰', bid: '出價', buy: '購買 $300' },
}

type Language = keyof typeof languages

function gameWithPlayers(positions: number[]) {
  const tokens: TokenId[] = ['car', 'dog', 'hat', 'ship']
  const game = createInitialState({
    players: tokens.map((token, index) => ({ name: `Player ${index + 1}`, token, isAI: false })),
  }, () => 0.5)
  game.players.forEach((player, index) => { player.position = positions[index]! })
  return game
}

async function resume(page: Page, language: Language, state: GameState) {
  await page.goto('/')
  await page.evaluate(({ language, state }) => {
    localStorage.setItem('classic-monopoly-language', language)
    localStorage.setItem('classic-monopoly-save-v1', JSON.stringify({ state, version: 1, savedAt: Date.now() }))
  }, { language, state })
  await page.reload()
  await page.getByRole('button', { name: new RegExp(languages[language].resume) }).click()
  await expect(page.locator('.space')).toHaveCount(40)
}

async function boardConflicts(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  return page.locator('.board').evaluate(board => {
    const tolerance = 1
    const overlap = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > tolerance &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > tolerance
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - tolerance && a.right <= b.right + tolerance
      && a.top >= b.top - tolerance && a.bottom <= b.bottom + tolerance
    const items = (parent: Element, selector: string) => [...parent.querySelectorAll(selector)].flatMap(node => {
      const label = node.textContent?.trim() || node.className.toString()
      if (!node.getClientRects().length) return []
      return [{ label, rect: node.getBoundingClientRect() }]
    })
    const collisions = (boxes: ReturnType<typeof items>) => boxes.flatMap((a, i) =>
      boxes.slice(i + 1).filter(b => overlap(a.rect, b.rect)).map(b => `${a.label} overlaps ${b.label}`))
    const failures: string[] = []
    const tileItems = [...board.querySelectorAll('.space')].flatMap(tile => {
      const boxes = items(tile, '.space-name, .space-price, .tile-icon, .owner-flag, .buildings, .mortgage-pip, .tile-action-marks, .corner-icon, .kicker, .body strong')
      const bounds = tile.getBoundingClientRect()
      const label = tile.getAttribute('aria-label') ?? 'tile'
      failures.push(...boxes.filter(box => !inside(box.rect, bounds)).map(box => `${label}: ${box.label} outside tile`))
      failures.push(...collisions(boxes).map(message => `${label}: ${message}`))
      return boxes
    })
    const markers = items(board, '.board-piece .player-marker')
    const controls = items(board, '.board-center :is(button, input, .brand, .status, .crest, .die)')
    const bounds = board.getBoundingClientRect()
    failures.push(...markers.filter(marker => !inside(marker.rect, bounds)).map(marker => `Marker ${marker.label} outside board`))
    failures.push(...collisions(markers).map(message => `Markers: ${message}`))
    for (const marker of markers) {
      for (const item of [...tileItems, ...controls]) {
        if (overlap(marker.rect, item.rect)) failures.push(`Marker ${marker.label} overlaps ${item.label}`)
      }
    }
    return failures
  })
}

async function expectBoardClear(page: Page) {
  await expect.poll(() => boardConflicts(page), { message: 'Board content stays inside its space with no overlaps' }).toEqual([])
}

for (const language of Object.keys(languages) as Language[]) {
  test(`checks all 40 tiles in ${language} at phone, tablet and desktop sizes`, async ({ page }) => {
    await resume(page, language, gameWithPlayers([SPACE.go, SPACE.go, SPACE.go, SPACE.go]))
    const community = page.locator(`[data-space="${SPACE.community2}"]`)
    await expect(community.locator('.space-name')).toHaveText(language === 'en' ? 'Chest' : '命運')
    for (const viewport of viewports) {
      await test.step(`${viewport.width}px, new game`, async () => {
        await page.setViewportSize(viewport)
        await expectBoardClear(page)
        await expect(page.getByRole('button', { name: languages[language].roll, exact: true })).toBeInViewport()
      })
    }

    const owned = gameWithPlayers([SPACE.stJames, SPACE.stJames, SPACE.atlantic, SPACE.pacific])
    for (const id of [SPACE.stJames, SPACE.tennessee, SPACE.newYork, SPACE.atlantic, SPACE.baltic, SPACE.pacific, SPACE.reading]) {
      owned.ownership[id] = { ownerId: 'p1', buildings: 0, mortgaged: false }
    }
    for (const id of [SPACE.stJames, SPACE.tennessee, SPACE.newYork]) owned.ownership[id]!.buildings = 4
    owned.ownership[SPACE.baltic]!.mortgaged = true
    owned.ownership[SPACE.reading]!.mortgaged = true
    await resume(page, language, owned)
    await page.getByRole('button', { name: languages[language].manage }).click()
    for (const viewport of viewports) {
      await test.step(`${viewport.width}px, player markers, flags and management actions`, async () => {
        await page.setViewportSize(viewport)
        await expectBoardClear(page)
      })
    }
  })

  test(`nearby player markers remain separate in ${language}`, async ({ page }) => {
    for (const viewport of [viewports[0]!, viewports[6]!]) {
      await page.setViewportSize(viewport)
      for (const positions of [
        [SPACE.go, SPACE.go, SPACE.mediterranean, SPACE.mediterranean],
        [SPACE.freeParking, SPACE.kentucky, SPACE.newYork, SPACE.freeParking],
        [SPACE.illinois, SPACE.illinois, SPACE.illinois, SPACE.indiana],
      ]) {
        await resume(page, language, gameWithPlayers(positions))
        await expectBoardClear(page)
      }
    }
  })

  test(`buy and auction controls are reachable in ${language}`, async ({ page }) => {
    for (const viewport of [viewports[0]!, viewports[3]!, viewports[6]!]) {
      await page.setViewportSize(viewport)
      const buy = gameWithPlayers([SPACE.northCarolina, SPACE.northCarolina, SPACE.northCarolina, SPACE.northCarolina])
      buy.phase = 'awaitBuy'
      buy.pending = { type: 'buy', spaceId: SPACE.northCarolina, playerId: 'p1' }
      await resume(page, language, buy)
      await expectBoardClear(page)
      await page.getByRole('button', { name: languages[language].buy }).click()

      const auction = gameWithPlayers([SPACE.pennsylvania, SPACE.pennsylvania, SPACE.pennsylvania, SPACE.pennsylvania])
      auction.phase = 'awaitAuction'
      auction.pending = { type: 'auction', spaceId: SPACE.pennsylvania, highBid: 300, highBidderId: 'p2', passed: [], toActId: 'p1' }
      await resume(page, language, auction)
      await expectBoardClear(page)
      await page.getByRole('button', { name: languages[language].bid, exact: true }).click()
    }
  })
}
