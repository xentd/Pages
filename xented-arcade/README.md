# XENTED Arcade (Demo)

Premium dark red neon, provably fair mini-games. Static site: no backend, no build step.

**Play credits only.** Credits are virtual: no deposits, withdrawals, wallets, accounts or licence claims.

## Games
Dice, Limbo, Crash, Mines, Plinko, Coin Flip. Published 1% house edge (Plinko shows its exact RTP on the page).

## Provably fair
Outcomes are `HMAC_SHA256(serverSeed, "clientSeed:nonce:round")`, 4 bytes per float. The hash of the server seed is shown before you bet. Rotate your seed to reveal the old one and replay any bet on the Verify page. No code path forces or alters a result.

## Stack
Vanilla JS and CSS, Three.js r128 (vendored, MIT) for the 3D hero, Web Audio for sound, canvas for Crash, Plinko and effects.

## Run / host
Open `index.html`, or serve the folder (GitHub Pages works as is).
