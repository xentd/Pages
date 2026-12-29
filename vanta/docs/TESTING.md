# Testing

Run `npm test`. Results below are from 29 December 2026, on Linux with Node 22 and Chrome.

## Passed

**Game maths** (`tests/odds.mjs`): every game's return, by exact calculation where one exists and by up to 6 million simulated rounds where it doesn't; all 2,598,960 poker hands; every Blackjack rule; hashing against Node's own; whole-cent rounding on 120,000 payouts; fixed seeds that must always give the same results.

**The slots** (`tests/slots.mjs`): two are worked out exactly. The other four win by touching, falling or holding, so C copies of their rules (`tests/abyss.c`, `tests/more.c`) play them, and the test checks that the copies still use the real numbers and agree with the real rules.

| Slot | Return | Buying the feature | How |
| --- | --- | --- | --- |
| Ember Sevens | 96.385% | Not sold | Exact |
| Midnight Vault | 96.542% | 95.997% | Exact, before the 5,000× ceiling |
| Abyss | 96.416% ± 0.015 | 95.473% ± 0.025 | 2.5 billion spins, 30 million buys |
| Wyrmhold | 96.938% ± 0.049 | 95.982% ± 0.015 | 400 million spins, 100 million buys |
| Fox Storm | 96.108% ± 0.093 | 97.079% ± 0.038 | 250 million spins, 60 million buys |
| Iron Rush | 96.748% ± 0.048 | 96.549% ± 0.020 | 900 million spins, 200 million buys |

The ± is one standard error. A real return is very likely, but not certain, to be within two of them.

**The server** (`tests/server.test.mjs`): 52 tests against real servers. Every game replayed from its revealed seed; buying a feature; live tables, where the result stays hidden until betting closes and everyone at the table is settled once; closed countries; hidden information; bad bets; bets, taps and cash-outs sent many times at once; two servers on one database; deposit addresses, networks and counted confirmations; the vault; forged, altered, stale and repeated payment messages; limits, breaks and self-exclusion; two-step codes; roles; cross-site requests; a server killed mid-game; backup and restore; an older database moved up to this version; a database edited by hand; the live-money gate; faked visitor addresses; strangers trying to lock someone out; one-time password resets; provider messages that never arrive; extra coins sent to a used address; notifications; off-site backups sent to a stand-in bucket, encrypted, and restored; start-up refusals; the demo's code never being handed out. A film exists for every line the dealers say.

**Load** (`tests/load.mjs`, run by hand): 300 people playing at once for 20 seconds on two cores, shared with the players themselves. Over 500 bets a second, none refused, half answered in about 0.4 seconds and 99% within 0.85. With 50 people, 63 and 140 milliseconds. The books added up after both.

**In the browser**, on test money: all 15 table and instant games played by pressing their buttons, on a phone size without the server and a desktop size with it, comparing the wallet to the backend each time; both speed tables on both sizes, with the dealers' films playing, and the two original live tables the day before; every new slot's features and every feature buy; joining, depositing, withdrawing, the vault, limits, breaks, reminders and two-step sign-in; no overlapping text on the slots or the fifteen other games at three screen sizes; no faults found by axe's automatic WCAG 2.2 AA checks, apart from low contrast on the Spin button for the moment it's fading in, on the lobby, new slots, live tables, three of the redrawn games, wallet and account; offline play; the 17 checks in the Test lab.

Also this time: all 21 games and the live tables on a phone turned sideways, where slots used to run off the screen and live tables hid the cloth; the password reset from the console to signing in; the inbox; and a server that can't be reached, which says so and never turns into the demo.

**Loading**, on a simulated slow phone connection (1.6 Mbps, 150 ms, over HTTP/2, five runs): the banner's words appear in 2.1 seconds and nothing on the page moves. The list of start-up files in `index.html` earns its place: without it the words take 2.6 seconds and the largest part of the page settles at 7.4 instead of 2.1.

Wallets from every earlier version, new visitors, damaged saves, and Chrome with 3D switched off were each opened and checked. The page doesn't jump while it loads.

**By eye**: frames from all four dealers' films, and the deposit QR codes, which were also read back by a scanner library.

## Found and fixed

- Payouts rounded to the nearest cent, so one-cent bets could return more than they should. They now round down.
- The browser decided every wallet bet. The server does now.
- HiLo's edge was labelled 1.00% and is 1.00% **a guess**. Crash cashed out by hand costs up to 1.98%, not 1.00%.
- The 3D wheel kept drawing behind the dealer and froze slower machines. It now stops when it's hidden.
- Abyss was too small to read on a phone with the browser's bars showing.
- A running slot total said “Won” while it was still less than the bet. It says “Paid”.
- Leaving a game part way through ended it. Rounds now wait for you.
- Wallets saved by the very first version were brought over with nothing in them. They keep their balance now, and anyone who lost theirs gets it back.
- The footer flashed up before the lobby and pushed the page about.
- Without 3D graphics, a warning was printed over the dealer and slots could be spun on empty reels. Live tables now work without 3D, and the other games say what they need.
- Shared links had no picture and an out-of-date description.
- The server had never been told about the dealers' films, so its copy of the site couldn't play them.
- A feature bought with a badly sized bet crashed the request. It's now refused.
- Midnight Vault's bought free spins were labelled 95.4% and return 96.0%.
- “undefined” was printed under every game without a pay table.
- Poker's pay table covered the lettering on its felt, and Blackjack's cards were laid so tightly that slices of hidden symbols showed.
- Covers with playing cards showed impossible ones, such as a seven with nine spades. The cards on them are now drawn exactly and placed in the picture.
- Two styles with the same name broke the new VIP panel.
- Buttons, labels and scrolling lists that screen readers and keyboards couldn't use properly.

## Not run

- Real phones, Safari and Firefox. Phone results come from Chrome set to phone sizes.
- 3D speed on real graphics hardware. The Test lab measures it on your own device.
- Whether the sounds and voices sound right to a person. They load and play, and speech recognition was used to check the dealers’ words.
- Real people sharing a live table over the internet.
- The Docker image, more than 300 people at once, long uptimes, or hosting anywhere but one machine.
- Off-site backups to a real bucket. The signing matches Amazon's published example.
- Any real payment provider, or a real provider's sandbox.

## Needs someone independent

- The random number generator, every game's return and the fairness method, by an approved test house.
- A penetration test and code review by people who didn't write it.
- Screen reader testing with people who use one.
- The legal position.

Nothing here has been certified, and nothing on the site says it has.
