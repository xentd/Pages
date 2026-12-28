# Vanta Casino

An online casino platform: eighteen original games including three slots, live tables where everyone plays the same round, accounts, a wallet with double-entry books, a sandbox cashier, VIP ranks, safer-play controls and an operator's console. One Node server, one database file, nothing to install.

**Real money is switched off.** The platform is built for it, and the database refuses to hold any. [`docs/REAL-MONEY.md`](docs/REAL-MONEY.md) says what has to happen first.

## Run it

You need Node 22.16 or newer.

```
npm start
```

Open `http://localhost:8787`. The first start prints an owner code. Choose **Join**, enter the code, and that account runs the place. After that, people need an invite from **Console**.

To put it online, see [`server/README.md`](server/README.md).

### Without a server

The same files also work as a plain website, which is how GitHub Pages shows it. Every game plays by the same rules, and the wallet, history and limits are kept in that browser. That copy is a demo: anyone can edit what their own browser has saved.

## What's in it

| | |
| --- | --- |
| **Slots** | Midnight Vault, Abyss and Ember Sevens, each with its own rules and features |
| **Live tables** | Roulette and baccarat in shared rounds against the clock, called by virtual dealers who speak |
| **Games** | Heist, Dice, Mines, Crash, Plinko, Tower, Blackjack, Wheel, Limbo, Roulette, Coinflip, Keno, Poker, HiLo and Baccarat, plus six tables with their own limits |
| **Wallet** | Eight coins, deposits, withdrawals, swaps and a downloadable statement |
| **Account** | Results, every transaction, every bet, sessions, devices, two-step sign-in |
| **Safer play** | Deposit, loss and spending limits, reminders, breaks and self-exclusion, all enforced by the server |
| **VIP** | Eight ranks, a daily drop, rakeback and weekly challenges |
| **Together** | Live bets, chat and a weekly race. Everything shown was really done by a real account |
| **Console** | House results, withdrawals to check, players, invites, backups, the audit log and the live-money checklist |

## How it's laid out

| Path | What it does |
| --- | --- |
| `js/core/` | The rules of every game, ranks and safer play. No page code. The server and the browser run the same files |
| `server/` | The server. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains it |
| `js/api.js`, `js/backend/` | How pages reach the server, and the stand-in used without one |
| `js/store.js` | What the pages know about the player |
| `js/games/`, `js/game.js` | One file per game, and the page they share |
| `js/table.js`, `js/dealers.js`, `server/tables.mjs` | The live tables, their dealers, and the clock that runs them |
| `js/3d/` | The 3D engine, models and scenes |
| `js/account.js`, `js/wallet.js`, `js/safer.js`, `js/admin.js` | Dashboard, wallet, safer play and console |
| `js/lab.js` | The Test lab: 17 checks that run on the device in your hand |
| `css/`, `img/`, `sfx/` | Styles, pictures rendered in Blender for this project, and sounds made for it |

To add a slot: describe it in `js/core/slots.js`, tune it with `node tests/slots.mjs`, add its pictures as `img/s-<slot>-<symbol>.webp`, then list it in `js/games/slots.js`.

To add any other game: write its rules in `js/core/games.js`, its table in `js/games/`, its scene in `js/3d/scenes.js`, then list it in `js/games/index.js`.

## Check it

```
npm test
```

[`docs/TESTING.md`](docs/TESTING.md) lists what is tested, what isn't, and what only an outside test house can settle.

The dealers, slot symbols and slot scenes were drawn with [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo), and the dealers' voices with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). Both are Apache 2.0. The dealers aren't real people.

Fonts and libraries: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License) and [three.js](https://threejs.org) r188, trimmed to what Vanta uses (MIT).
