# Vanta Casino

An online casino platform: thirty-one original games including eight slots, betting on real football, live tables where everyone plays the same round with a dealer who moves and speaks, accounts, a wallet with double-entry books, a cashier and a vault, VIP ranks, safer-play controls and an operator's console. One Node server, one database file, nothing to install.

**Vanta has no gambling licence, and real money is switched off.** Everything runs on test money. The database refuses to hold any other kind. [`docs/REAL-MONEY.md`](docs/REAL-MONEY.md) says what has to happen first.

## Run it

You need Node 22.16 or newer.

```
npm start
```

Open `http://localhost:8787`. The first start prints an owner code. Choose **Join**, enter the code, and that account runs the place. After that, people need an invite from **Console**.

To put it online, see [`server/README.md`](server/README.md).

### Without a server

The same files also work as a plain website, which is how GitHub Pages shows it. Every game plays by the same rules, and the wallet, history and limits are kept in that browser. That copy is a demo, and its menu says so: anyone can edit what their own browser has saved. When the server is hosted, one line in `js/config.js` turns this copy into its front door. [`server/README.md`](server/README.md) explains why the two are kept apart.

## What's in it

| | |
| --- | --- |
| **Slots** | Thunderhall (lightning orbs that multiply every win), Wyrmhold (up to 117,649 ways), Tomb of Khepri (one symbol fills the free spins), Fox Storm (clusters on a board that heats up), Iron Rush (hold and collect), Midnight Vault, Abyss and Ember Sevens. Seven sell their feature, with its return shown before you buy |
| **Live tables** | Roulette and baccarat in shared rounds against the clock, each at two speeds, called by four virtual dealers on film. A fifth, Nadia, has a blackjack table that waits for you. The lobby shows every table's clock and last results |
| **Games** | Heist, Dice, Mines, Crash, Plinko, Tower, Blackjack, Wheel, Limbo, Roulette, Coinflip, Keno, Video Poker, Three Card Poker, Casino Hold’em, HiLo, Baccarat, Gems, Cases, Balloon, Sic Bo, Dragon Tiger and Night Race (a computer-drawn race between invented cars), plus seven tables with their own limits. Blackjack takes two side bets, Perfect Pairs and 21+3 |
| **Football** | Real matches from the Premier League and the top three German leagues, with scores and tables, settled on their real final scores: result, total goals and both teams to score, as singles or accumulators. The prices are Vanta's own, worked out from real results this season and last |
| **Wallet** | Eight coins on their usual networks, addresses with QR codes, counted confirmations, withdrawals, swaps, a vault and a downloadable statement. All test money |
| **Account** | Results, every transaction, every bet, sessions, devices, two-step sign-in |
| **Safer play** | Deposit, loss and spending limits, reminders, breaks and self-exclusion, all enforced by the server |
| **VIP** | Eight ranks, a daily drop, rakeback and weekly challenges |
| **Together** | Live bets, chat and a weekly race. Everything shown was really done by a real account |
| **Notifications** | Payments, ranks, challenges, new sign-ins and password changes |
| **Console** | House results, withdrawals to check, late payments, players, password resets, invites, backups, the audit log and the live-money checklist |

## How it's laid out

| Path | What it does |
| --- | --- |
| `js/core/` | The rules of every game, ranks and safer play. No page code. The server and the browser run the same files |
| `server/` | The server. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains it |
| `js/api.js`, `js/backend/` | How pages reach the server, and the stand-in used without one |
| `js/store.js` | What the pages know about the player |
| `js/games/`, `js/game.js` | One file per game, and the page they share |
| `js/table.js`, `js/livecards.js`, `js/dealers.js`, `server/tables.mjs` | The live tables and their cards, their dealers, and the clock that runs them |
| `js/core/football.js`, `js/football.js`, `server/football.mjs` | Football: the prices and rules, the page, and the server's half |
| `js/3d/` | The 3D engine, models and scenes |
| `js/account.js`, `js/wallet.js`, `js/safer.js`, `js/admin.js` | Dashboard, wallet, safer play and console |
| `js/lab.js` | The Test lab: 17 checks that run on the device in your hand |
| `css/`, `img/`, `sfx/`, `vid/` | Styles, pictures, sounds and the dealers' films |

To add a slot: describe it in `js/core/slots.js`, `slots-more.js` or `slots-new.js`, tune it with `node tests/slots.mjs` and the C players beside it, add its pictures as `img/s-<slot>-<symbol>.webp`, then list it in `js/games/slots.js`.

To add any other game: write its rules in `js/core/games.js`, its table in `js/games/`, its scene in `js/3d/scenes.js` or `more.js`, then list it in `js/games/index.js`.

## Check it

```
npm test
```

[`docs/TESTING.md`](docs/TESTING.md) lists what is tested, what isn't, and what only an outside test house can settle.

The dealers, game covers, slot symbols and the scenes behind the games were drawn with [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo), and the dealers' voices with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). Both are Apache 2.0. Their films were made from those pictures and voices with [JoyVASA](https://github.com/jdh-algo/JoyVASA) and [LivePortrait](https://github.com/KwaiVGI/LivePortrait), both MIT. The dealers aren't real people, and every table that shows one says so.

Football fixtures and scores come from [OpenLigaDB](https://www.openligadb.de/), under the [Open Database License](https://opendatacommons.org/licenses/odbl/). The football page credits it, and has to keep doing so. The season the tests replay, and last season's results behind the prices, are from [openfootball](https://github.com/openfootball/football.json), in the public domain.

Fonts and libraries: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License) and [three.js](https://threejs.org) r188, trimmed to what Vanta uses (MIT).
