# Running the server

## Put it online

Any host that runs Node 22.16 or a Dockerfile and keeps a disk will do. On Railway:

1. Make a service from this repository, and set the root directory to `vanta`.
2. Add a volume mounted at `/data`. Without one, every account disappears at each deploy.
3. Set `DATA_DIR=/data`, `TRUST_PROXY=1`, `VANTA_KEY` and `OWNER_CODE`, then generate a domain.
4. Open the domain, choose **Join**, and use your owner code.

Make a key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Keep a copy somewhere safe.

The server hands out the whole site, so there's nothing else to host. Run one copy at a time: chat, live bets and rate limits live in its memory.

| Variable                  | What it does                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                    | Set by most hosts. Defaults to 8787                                                                                      |
| `DATA_DIR`                | Where the database, key and backups live                                                                                 |
| `VANTA_KEY`               | 64 hex characters. Encrypts unrevealed seeds and two-step secrets. If it's missing, one is made in `DATA_DIR/master.key` |
| `OWNER_CODE`              | Makes the first account the owner. If it's missing, one is printed at start-up                                           |
| `SIGNUP`                  | `invite` (the default), `open` or `closed`                                                                               |
| `TRUST_PROXY`             | Set to `1` behind a host's proxy. It turns on secure cookies and lets rate limits see each visitor                       |
| `RULES`                   | `uk` applies the UK pace rules to test play: five seconds between rounds, no autobet, no faster play                     |
| `REVIEW_WITHDRAWALS_OVER` | Withdrawals above this many dollars wait for approval. Defaults to 5000                                                  |
| `BACKUPS_KEPT`            | Defaults to 14                                                                                                           |
| `BLOCKED_WORDS`           | Words to refuse in names and chat, separated by commas                                                                   |

## Backups

One is made every day in `DATA_DIR/backups`, opened and checked before it counts. **Console** makes one on demand. They sit on the same disk as the database, so copy them somewhere else as well.

To go back to one, stop the server and run:

```
DATA_DIR=/data npm run restore -- /data/backups/vanta-20261227-040000.db
```

It checks the backup, keeps the database it replaces, and refuses to run while the server is up. Backups never include the key. Without the same `VANTA_KEY`, unrevealed seeds and two-step secrets can't be read.

## If it pauses itself

Once an hour, and at every start, the server proves its books and its audit log. If either is wrong, betting and payments stop and **Console** says why. Balances aren't touched. Restore a backup, or find out what changed the file.

## Looking after people

Once strangers can sign up and chat, somebody has to moderate it, and UK privacy and online safety rules may apply to you.
