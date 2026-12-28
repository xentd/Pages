# Testing

Run `npm test`. Results below are from 28 December 2026, on Linux with Node 22 and Chrome.

## Passed

**Game maths** (`tests/odds.mjs`): every game's return, by exact calculation where one exists and by up to 6 million simulated rounds where it doesn't; all 2,598,960 poker hands; every Blackjack rule; hashing against Node's own; whole-cent rounding on 120,000 payouts; fixed seeds that must always give the same results.

**The slots** (`tests/slots.mjs`): Ember Sevens returns 96.385% and Midnight Vault 96.542%, both worked out exactly. Abyss returns 96.416%, give or take 0.015%, from 2.5 billion drops of a C copy of the rules (`tests/abyss.c`), which the test checks against the real ones.

**The server** (`tests/server.test.mjs`): 38 tests against real servers. Every game replayed from its revealed seed; live tables, where the result stays hidden until betting closes and everyone at the table is settled once; closed countries; hidden information; bad bets; bets, taps and cash-outs sent many times at once; two servers on one database; forged, altered, stale and repeated payment messages; limits, breaks and self-exclusion; two-step codes; roles; cross-site requests; a server killed mid-game; backup and restore; a database edited by hand; the live-money gate.

**In the browser**: all 15 table and instant games and both live tables played by pressing their buttons, on phone and desktop sizes, with and without the server, comparing the wallet to the backend each time; the slots’ features (free spins, falls, respin and wheel) played on the version without a server; nine rare Blackjack hands; joining, depositing, verifying, limits, breaks, reminders and two-step sign-in; no overlapping text on the slots at six screen sizes, or on six of the older games at two; no faults found by axe's automatic WCAG 2.2 AA checks; offline play; the 17 checks in the Test lab, including every picture and sound.

## Found and fixed

- Payouts rounded to the nearest cent, so one-cent bets could return more than they should. They now round down.
- The browser decided every wallet bet. The server does now.
- HiLo's edge was labelled 1.00% and is 1.00% **a guess**. Crash cashed out by hand costs up to 1.98%, not 1.00%.
- The 3D wheel kept drawing behind the dealer and froze slower machines. It now stops when it's hidden.
- Abyss was too small to read on a phone with the browser's bars showing.
- A running slot total said “Won” while it was still less than the bet. It says “Paid”.
- Leaving a game part way through ended it. Rounds now wait for you.
- Buttons, labels and scrolling lists that screen readers and keyboards couldn't use properly.

## Not run

- Real phones, Safari and Firefox. Phone results come from Chrome set to phone sizes.
- 3D speed on real graphics hardware. The Test lab measures it on your own device.
- Whether the sounds and voices sound right to a person. They load and play, and speech recognition was used to check the dealers’ words.
- Real people sharing a live table over the internet.
- The Docker image, heavy traffic, long uptimes, or hosting anywhere but one machine.
- Any real payment provider, or a real provider's sandbox.

## Needs someone independent

- The random number generator, every game's return and the fairness method, by an approved test house.
- A penetration test and code review by people who didn't write it.
- Screen reader testing with people who use one.
- The legal position.

Nothing here has been certified, and nothing on the site says it has.
