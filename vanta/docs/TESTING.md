# Testing

Run `npm test`. Results below are from 29 and 30 December 2026, on Linux with Node 22 and Chrome.

## Passed

**Game maths** (`tests/odds.mjs`): every game's return, by exact calculation where one exists and by up to 6 million simulated rounds where it doesn't; all 2,598,960 poker hands; every Blackjack rule; every way the five new originals and both Blackjack side bets can fall, counted exactly; hashing against Node's own; whole-cent rounding on 120,000 payouts; fixed seeds that must always give the same results.

**The slots** (`tests/slots.mjs`): two are worked out exactly. The other six win by touching, falling, holding or growing, so C copies of their rules (`tests/abyss.c`, `tests/more.c`, `tests/new.c`) play them, and the test checks that the copies still use the real numbers and agree with the real rules.

| Slot | Return | Buying the feature | How |
| --- | --- | --- | --- |
| Ember Sevens | 96.385% | Not sold | Exact |
| Midnight Vault | 96.542% | 95.997% | Exact, before the 5,000× ceiling |
| Abyss | 96.416% ± 0.015 | 95.473% ± 0.025 | 2.5 billion spins, 30 million buys |
| Wyrmhold | 96.938% ± 0.049 | 95.982% ± 0.015 | 400 million spins, 100 million buys |
| Fox Storm | 96.108% ± 0.093 | 97.079% ± 0.038 | 250 million spins, 60 million buys |
| Iron Rush | 96.748% ± 0.048 | 96.549% ± 0.020 | 900 million spins, 200 million buys |
| Thunderhall | 97.056% ± 0.029 | 95.332% ± 0.030 | 1.2 billion spins, 60 million buys |
| Tomb of Khepri | 96.870% ± 0.020 | 96.281% ± 0.014 | 1.5 billion spins, 80 million buys |

The ± is one standard error. A real return is very likely, but not certain, to be within two of them.

| New original or side bet | Return, exactly |
| --- | --- |
| Gems | 99.00% |
| Cases | 98.90% to 99.00% |
| Balloon | 98.27% to 99.00% |
| Sic Bo | 96.30% to 97.22%, by spot |
| Dragon Tiger | 96.15% on every spot |
| Perfect Pairs | 95.82% |
| 21+3 | 96.39% |

**The server** (`tests/server.test.mjs`): 53 tests against real servers. Every game replayed from its revealed seed; buying a feature; live tables, where the result stays hidden until betting closes and everyone at the table is settled once; closed countries; hidden information; bad bets; side bets, which can't be placed alone or used to reach a table's minimum; bets, taps and cash-outs sent many times at once; two servers on one database; deposit addresses, networks and counted confirmations; the vault; forged, altered, stale and repeated payment messages; limits, breaks and self-exclusion; two-step codes; roles; cross-site requests; a server killed mid-game; backup and restore; an older database moved up to this version; a database edited by hand; the live-money gate; faked visitor addresses; strangers trying to lock someone out; one-time password resets; provider messages that never arrive; extra coins sent to a used address; notifications; off-site backups sent to a stand-in bucket, encrypted, and restored; start-up refusals; the demo's code never being handed out. A film exists for every line the dealers say.

**Night Race** (`tests/odds.mjs`): every price in all 24 races, worked out exactly. Each returns 95.25% to 96.00%.

**Three Card Poker** (`tests/odds.mjs`): every hand against every dealer hand, 407 million pairs. The ante returns 96.627% and Pair Plus 97.683%. Queen, six, four is confirmed as the exact line where matching the ante starts to pay.

**Casino Hold'em**: the hand rankings match all 2,598,960 five-card deals, and seven-card hands match the best of their 21 fives. The house edge can't be counted in full, so `tests/holdem-edge.c` measures it: a billion deals played by always calling, plus the exact saving from folding on 30,000 sampled hands. It came to 2.160% of the ante, give or take 0.18, folding 18% of hands. That needs the best choice every time, which most players won't make.

**Football** (`tests/football.test.mjs`): 13 tests. A real server reads a stand-in for OpenLigaDB, which replays the real 2025/26 Bundesliga season in OpenLigaDB's format with the dates moved. Singles, accumulators, called-off matches and corrected kick-offs are settled to the cent; made-up prices, matches and stakes are refused; bets close at kick-off; repeated and simultaneous requests can't bet twice or overspend; limits and breaks apply; bets survive a restart; and old prices are never taken when the source is down.

The prices were tuned on four seasons of seven leagues (9,199 matches) and checked on a fifth season that wasn't used for tuning (2,061 matches). Adding last season's strengths cut the error on that fifth season from 1.0253 to 1.0176 (log loss, lower is better). Results given about a 35% chance happened 36.4% of the time, 45% happened 42.7%, 55% happened 52.6% and 64% happened 66.8%. A dollar on every home win would have returned $0.96, against a target of $0.95. Total goals and both teams to score are weaker: over 2.5 goals would have returned $1.00 and under 2.5 $0.90. A season swings by several cents either way, so this is a check on the method and not a promised return.

Against the live source on 29 December 2026, all 1,372 matches in the four leagues were read and none was over a day late with no score. The Premier League table it gives matched a separately published one, and so did the next round's kick-off times. The server took a bet on a real match, and that day's three real Premier League scores settled correctly.

In the browser, the demo's bets were placed, left, and settled to the cent on coming back 3, 30 and 200 days later, with the source both down and up.

**Safari's engine.** Ten pages, all 31 games and three live tables were opened at phone width in WebKitGTK 2.52, which shares its engine with Safari, and one round was started in every game. No script errors, missing pictures or sideways overflow. It isn't an iPhone: sound, video playback, touch and speed can still differ there.

**Load** (`tests/load.mjs`, run by hand): 300 people playing at once for 20 seconds on two cores, shared with the players themselves. Over 500 bets a second, none refused, half answered in about 0.4 seconds and 99% within 0.85. With 50 people, 63 and 140 milliseconds. The books added up after both.

**In the browser**, on test money: all 20 table and instant games, and the Blackjack Lounge with side bets, played by pressing their buttons, on a phone size without the server and a desktop size with it, comparing the wallet to the backend each time; both speed tables on both sizes, with the dealers' films playing, and the two original live tables the day before; the new slots' free spins and feature buys, and the older slots' the day before; joining, depositing, withdrawing, the vault, limits, breaks, reminders and two-step sign-in; no overlapping text on the slots or older games at three screen sizes, or the five new originals at six; no faults found by axe's automatic WCAG 2.2 AA checks, apart from low contrast on the Spin button for the moment it's fading in, on the lobby, new slots, live tables, three of the redrawn games, wallet and account; offline play; the 17 checks in the Test lab.

Also this time: every new game and the Lounge on a phone turned sideways (the older games were done the day before); the password reset from the console to signing in; the inbox; and a server that can't be reached, which says so and never turns into the demo.

**Loading**, on a simulated slow phone connection (1.6 Mbps, 150 ms, over HTTP/2, five runs): the banner's words appear in 2.2 seconds, the largest part of the page settles at 2.6, and nothing moves. Without the list of start-up files in `index.html` that's 2.7 and 8.2.

Wallets from every earlier version, new visitors, damaged saves, and Chrome with 3D switched off were each opened and checked. The page doesn't jump while it loads.

**By eye**: frames from all five dealers' films, and the deposit QR codes, which were also read back by a scanner library.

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
- Two class names used by the slots also matched Dice and Limbo, which pushed parts of both out of place.
- Past results on the live tables' cards were green on red.
- Buttons, labels and scrolling lists that screen readers and keyboards couldn't use properly.

## Not run

- A bet on a real match from placing to paying out, on one server left running. The two halves were tested separately.
- Real phones, Safari itself and Firefox. Phone results come from Chrome set to phone sizes.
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
