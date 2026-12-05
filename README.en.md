# Classic Monopoly

[繁體中文](README.md) · **English**

[Play online](https://owenlu0125.github.io/monopoly-web/)

Play the classic 40-space board game in your browser in English or Traditional Chinese. Each game has 2 to 4 players. Human players take turns on one device, and computer players can join. Your game saves automatically in the current browser.

![The game board and player sidebar in Traditional Chinese](docs/gameplay.png)

This is an unofficial fan project unaffiliated with Hasbro. Monopoly is a trademark of its respective owner.

## Switch languages

Select **English** or **繁體中文** in player setup or at the top of the game. The browser remembers your choice, and you can switch languages during a game.

## Run locally

Requires Node.js 20 or newer.

```bash
npm ci
npm run dev
```

Open the URL printed by Vite, usually <http://127.0.0.1:5173>.

```bash
npm test       # Run the game rules unit tests
npm run build  # Check types and build dist/
npm run preview
```

The browser layout tests cover the board, player markers, and controls in both languages. Run them after building the app.

```bash
npx playwright install chromium
npm run test:layout
```

## Deploy to GitHub Pages

The [CI workflow](.github/workflows/ci.yml) runs tests and builds on pull requests and pushes to `main`. Pushes to `main` also deploy to GitHub Pages.

To enable deployment on your own copy, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**. After the first push to `main`, the site will be available at `https://<account>.github.io/monopoly-web/`. The build uses relative asset paths so it can run under the repository's subpath.

## How to play

1. Set up 2 to 4 players. Choose human or computer for each player, then pick a car, dog, top hat, or sailboat token. The first player in the list goes first.
2. On a human player's turn, pass them the device. Select **Roll dice** or press the space bar.
3. Move around the board by the total on the dice. Collect $200 when you pass or land on GO.
4. When you land on an unowned street, railroad, or utility, you can buy it from the bank at the listed price. If you decline, it goes to auction. Players take turns bidding up to the cash they have.
5. Pay rent when you land on another player's property. Base rent doubles for a complete color group with no buildings or mortgages. Railroad rent is $25, $50, $100, or $200 depending on how many the owner has. Utility rent is 4 times the dice total for one utility and 10 times for both.
6. Once you own a complete color group with no mortgages, you can build houses and hotels. Build and sell evenly across the group. The bank supplies 32 houses and 12 hotels.
7. Mortgage an unimproved property for half its listed price. Lifting the mortgage costs that amount plus 10% interest.
8. Roll doubles to roll again. Three consecutive doubles on one turn send you straight to jail. A Go to Jail space or card also sends you there without collecting $200.
9. To leave jail, pay $50, use a Get Out of Jail card, or roll doubles. If you fail to roll doubles on your third attempt, pay $50 and move by that roll's total.
10. Choose either $200 or 10% of your total assets for income tax. Luxury tax is $75. Free Parking offers no jackpot.
11. During your turn, while no decision is pending, you can propose trades involving cash, unimproved properties, or Get Out of Jail cards.
12. If you cannot pay a debt, you go bankrupt. Your cash and properties go to the player you owe or back to the bank. The last player remaining wins.

The game saves after every action. After refreshing, choose **Resume game** to pick up where you left off. Confirming **New game** clears the previous save.
