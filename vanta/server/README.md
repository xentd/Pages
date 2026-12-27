# Vanta server

Runs accounts, chat and the weekly race. The 15 games work without it. It needs Node 22.13 or newer and installs nothing.

## Try it on your computer

```
ALLOW_ORIGIN=http://localhost:8000 DATA_DIR=./data node server/index.mjs
```

Put `http://localhost:8787` in `js/config.js`, then serve the site on port 8000.

## Put it online

Any host that runs Node and keeps a disk will do. On Railway:

1. Make a service from this repository. Set the root directory to the folder that holds `package.json`.
2. Add a volume mounted at `/data`. Without one, every account disappears at each deploy.
3. Set the variables below and generate a public domain.
4. Put that `https://` address in `js/config.js`. Accounts, chat and the race then appear on the site.

| Variable | What to set |
| --- | --- |
| `PORT` | Set by most hosts. Defaults to 8787 |
| `DATA_DIR` | Where the database lives, such as `/data` |
| `ALLOW_ORIGIN` | Your site's address with no path. Defaults to `https://xentd.github.io` |
| `ADMIN_NAMES` | Names that can hide messages and mute people, separated by commas. Sign up with them before you share the site |
| `BLOCKED_WORDS` | Words to refuse in names and chat, separated by commas |
| `TRUST_PROXY` | Set to `1` behind a host's proxy, so rate limits see each visitor's own address |

## How it stays fair

- A race bet is locked in before its seed is shown. The seed's hash was given to the player beforehand, so neither side can change the result.
- The server works out every race result and balance. The browser only draws it.
- Demo wallet bets never count, because a player can edit anything saved in their own browser.

## What it keeps

Names, scrambled passwords (scrypt), race scores and recent chat. There are no emails, so a lost password can't be reset. People can delete their own account and messages.

Once strangers can chat, somebody has to moderate it, and UK privacy and online safety rules may apply to you.

Run `node tests/server.mjs` after any change.
