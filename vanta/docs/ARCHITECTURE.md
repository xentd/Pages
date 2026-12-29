# How Vanta works

## The rule behind everything

The page sends choices. The server decides results, holds stakes, works out payouts and writes them down, all in one step. The page is told only what the player may know: a Mines board never includes the mines until the round is over, and a Blackjack hand never includes the dealer's face-down card.

## A bet, start to finish

1. The page sends the game, the choices, the stake and a one-off key. Sending the same key again returns the same bet.
2. In one database transaction the server checks breaks, reminders and limits, takes the next number from the player's seed, moves the stake into the house's *stakes* account, and works out the round.
3. If the round is over, the stake is settled in the same transaction. If not, it stays held, and the player can finish it later on any device.
4. Each move carries how many moves the page has seen. A double tap or a late message changes nothing.

Crash is the one game with a clock, and the server's clock is the only one that counts.

## Rounds can be rebuilt

A round isn't stored as a picture of its cards or tiles. It's stored as a seed, a number, the choices and the moves, with the payout beside them. `js/core/games.js` replays those to the same cards and the same payout every time. The server uses this for every move, the browser uses it to verify bets, and the tests check both agree.

## Fairness

Results come from HMAC-SHA256 of the server seed over `client seed:bet number:block`, 32 bits at a time. Server seeds are 32 random bytes. The player sees the hash of the seed in play **and** of the next one, so neither can be swapped after a client seed is chosen. Seeds are encrypted with AES-256-GCM until revealed, and can't be revealed while a round is open.

## Live tables

A live table runs one round at a time for everyone sitting there. When a round opens, the server makes a seed for it and publishes the hash, before anyone can bet. When betting closes, one database transaction works out the result from that seed, settles every bet and reveals the seed. The result can't be changed to suit the bets, because the hash was already public, and nobody can see it early, because every answer about an open live bet leaves it out.

The server's clock decides what was in time. A bet names the round it's for, so a late one is refused and never slips into the next. If the server stops part way through, the round is settled from the same seed when it starts again. Tables only run while somebody is watching.

The lobby asks for every table at once (`GET tables`) while its cards are on screen. That keeps the rounds turning, doesn't count anyone as sitting down, and never holds a result before betting closes.

The dealers are virtual and only announce what the server decided. Each line has a short film in `vid/`, which starts and ends on the same pose so any two can follow each other. The page fetches the result's film once betting has closed and the result is public. Nadia's blackjack table is an ordinary one-player table with a dealer on it: she reacts to moves the server has already accepted.

A table's minimum applies to the main bet. Blackjack's side bets are part of the stake, settled on the first cards and paid with the rest of the round.

## Football

Everything else here is decided by a random number. Football isn't: the matches are real, and so are the scores bets are settled on.

**Where matches come from.** `server/football.mjs` reads each league's season from OpenLigaDB twice an hour, and every five minutes while a match is being played. Volunteers run it and type in the scores, so it's asked no more often than that, and a score only counts from two and a half hours after kick-off, when slips have usually been put right. If it can't be reached for six hours, betting stops and open bets wait. The demo reads the same address from the browser, at most once in ten minutes.

**Where prices come from.** Not from a bookmaker. `js/core/football.js` works out how strong each side's attack and defence are, turns that into goals each can expect, then into the chance of every bet, and keeps 5%. For the Premier League and Bundesliga it starts from last season's strengths, kept in `js/core/last-season.js`. Run `node tests/last-season.mjs 2026-27` once next summer; until then the new season falls back to its own results. The two lower leagues have no complete public-domain record, so they always do. It knows nothing about injuries, line-ups or news, so somebody who does can beat it. That's fine for test money. It would not be for real money, which needs a proper odds supplier and somebody watching what's being bet.

**A bet.** The page sends the match, the pick and the price it was shown. The server checks the match hasn't started and works out its own price. If the two differ, the bet is refused and the new price is sent back. The stake moves to the house's *stakes* account and stays there, for days if need be. Once a minute the server settles what it can: one lost leg loses an accumulator, and a match not played within fourteen days drops out of it, or returns a single's stake. A settled bet can't be edited, even if the source changes its score later.

**Accumulators** multiply prices as whole numbers and round down once, at the end. One bet can return up to $250,000.

## Slots

A whole spin, free spins included, is decided the moment it starts, and the page only plays it back. Ember Sevens and Midnight Vault stop real reels, so their returns are worked out exactly. Abyss refills after each win, so `tests/abyss.c` played 2.5 billion drops of it. The three in `slots-more.js` are measured the same way by `tests/more.c`, and the two in `slots-new.js` by `tests/new.c`. Every number is in [`TESTING.md`](TESTING.md).

Two rules about how they're shown: what the reels show is what was drawn, with nothing added to look like a near miss, and a spin that pays back less than it cost is shown as a loss.

## The books

Every movement is a transfer with two or more entries that add up to zero in each asset. Amounts are whole cents. Payouts always round down.

| Account | Holds |
| --- | --- |
| player `cash` | what a player can bet |
| player `held` | withdrawals in progress |
| house `stakes` | bets in open rounds and unsettled football bets |
| house `bank` | what the games have won or lost |
| house `rewards` | what promotions have cost |
| house `clearing` | what the payment provider has brought in and sent out |
| house `exchange` | the two sides of swaps |

The database enforces the parts that matter most: transfers must balance to be posted, a player can't go below zero, one event can't be posted twice, settled rounds and history can't be edited or deleted, and live-money accounts can't exist. `reconcile()` proves the lot every hour, and play stops if it fails.

Wallets hold US dollar value in a named coin pocket, which is what the wallet has always shown. An account's asset is just a code and a number of decimal places, so native units (pence, satoshis) are new rows, not a new design.

## Payments

`server/payments.mjs` handles any provider that offers four calls: create a deposit, create a payout, check a signed message, check an address. `server/sandbox.mjs` is the only one there is. It's a stand-in written for Vanta, not a real provider's test system. It behaves like one, with confirmations, signed webhooks over HTTP, retries and failures, and it moves nothing. Its addresses all start with `SANDBOX-`, and withdrawals refuse any that don't.

A player asks for a coin and a network and gets one open address for the pair, which takes any amount over the minimum. Confirmations are counted from the provider's messages, and nothing is credited before the last one. The vault is a second cash account beside the one bets come from, so money in it can't be staked, and taking it out needs the password.

A slot's feature costs a set number of bets. The stake has to be an exact multiple, the payout is worked out on one bet, and the UK rules switch buying off.

Deposits are credited only from a signed webhook, once, for the amount that arrived. Withdrawals need the password again, are held from the moment they're asked for, and can't be cancelled by the player. Large ones, and money that came in and went out with little play, wait for a person. Nobody can approve their own.

Providers lose messages, so once a minute the server asks about any payment that has gone quiet. The answer goes through the same door as a webhook, so nothing is credited twice. More coins sent to an address that has already been used become a new deposit, told apart by their transaction.

## Accounts

scrypt passwords (N=65536), sessions in `HttpOnly`, `SameSite=Strict` cookies, optional two-step codes with recovery codes, rate limits on everything, a strict content security policy, and a custom header plus origin check on every change. The audit log is chained by hash.

There's no email on an account, so a forgotten password goes through an operator, who makes a one-time code. Using it signs out every device, tells the player, and sends withdrawals to a person for a day, so a stolen code can't empty an account quietly.

Wrong passwords are counted for each name and address together. A stranger can't lock someone out by guessing at their name.

`server/notices.mjs` keeps each player's last notifications: payments, ranks, challenges and anything to do with security.

## Choices worth knowing

- **SQLite, not Postgres.** One server on one disk is simpler to run, back up and reason about. With 300 people playing at once on two cores it settled over 500 bets a second and refused none (`tests/load.mjs`), which is far more than this needs today. The limits are real, though: one copy, one disk, and a short gap at each deploy. Past that, it needs Postgres, and chat, live bets and rate limits need somewhere shared to live. The SQL sits in `server/*.mjs` and is ordinary, but the triggers would need rewriting.
- **No framework and no packages.** Less to patch, and nothing between the code and what it does.
- **The browser backend is a copy of the rules, not of the security.** It exists so the site still works as a static page.
