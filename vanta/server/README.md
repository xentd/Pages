# Running the server

## Put it online

Any host that runs a Dockerfile, or Node 22.16, and keeps a disk will do. On Railway:

1. Make a service from this repository, and set the root directory to `vanta`. It builds from the `Dockerfile`.
2. Add a volume mounted at `/data`.
3. Set `VANTA_KEY` and `OWNER_CODE`, then generate a domain.
4. Set `SITE_URL` to that domain, so shared links show the right picture.
5. Open the domain, choose **Join**, and use your owner code.

Make a key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Keep a copy somewhere safe, and never put it in the repository.

In production the server refuses to start without a key and, on Railway, without a volume or with `DATA_DIR` anywhere else. That's on purpose: it would otherwise run happily and lose every account at the next deploy.

Run one copy at a time. Chat, live bets and rate limits live in its memory.

## The demo and the real thing

The server hands out the whole site, so there's nothing else to host. The page and the server have to share one address, because the sign-in cookie is only ever sent to the address that made it. A page on GitHub Pages can't sign people in to a server somewhere else.

So there are two copies, and neither can be mistaken for the other:

|                     | GitHub Pages                          | Your server                     |
| ------------------- | ------------------------------------- | ------------------------------- |
| Money               | Demo, made in the browser             | Test, kept in the database      |
| Accounts            | None. Saved on that device only       | Yes, on every device            |
| Who decides results | The browser                           | The server                      |
| Label               | “Demo” in the menu, header and wallet | “Test” in the header and wallet |

The server never hands out the demo's code, so it can't fall back to it. If the server can't be reached, the page says so.

Once your server is up, put its address in `HOME` in `js/config.js` and merge that. GitHub Pages then sends everyone to it. Add `?demo` to the address to see the demo again.

## Settings

| Variable                                           | What it does                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `VANTA_KEY`                                        | 64 hex characters. Encrypts unrevealed seeds, two-step secrets and off-site backups. Needed in production                                  |
| `OWNER_CODE`                                       | Makes the first account the owner. If it's missing, one is printed at start-up                                                             |
| `DATA_DIR`                                         | Where the database and backups live. The Dockerfile sets `/data`                                                                           |
| `SITE_URL`                                         | The address people use, such as `https://play.example.com/`                                                                                |
| `SIGNUP`                                           | `invite` (the default), `open` or `closed`                                                                                                 |
| `TRUST_PROXY`                                      | `1` behind a host's proxy. The Dockerfile sets it. It turns on secure cookies                                                              |
| `CLIENT_IP_HEADER`                                 | The header your host puts the visitor's address in. Railway's is found by itself. Elsewhere, the last address in `X-Forwarded-For` is used |
| `RUN_AS`                                           | The user number to become after taking over the disk. The Dockerfile sets `1000`                                                           |
| `BACKUP_S3_ENDPOINT`, `_BUCKET`, `_KEY`, `_SECRET` | A bucket for off-site backups, in any S3-compatible store                                                                                  |
| `BACKUP_S3_REGION`, `BACKUP_S3_KEPT`               | Its region, `auto` by default, and how many copies to keep                                                                                 |
| `BACKUPS_KEPT`                                     | Copies kept on the server's own disk. Defaults to 14                                                                                       |
| `RULES`                                            | `uk` applies the UK pace rules to test play: five seconds between rounds, no autobet, no faster play                                       |
| `REVIEW_WITHDRAWALS_OVER`                          | Withdrawals above this many dollars wait for approval. Defaults to 5000                                                                    |
| `BLOCKED_COUNTRIES`, `COUNTRY_HEADER`              | Two-letter codes to turn away, and the header that says where a visitor is                                                                 |
| `BLOCKED_WORDS`                                    | Words to refuse in names and chat, separated by commas                                                                                     |
| `PORT`                                             | Set by most hosts. Defaults to 8787                                                                                                        |

Keep the secrets in your host's settings. Nothing in the repository holds one.

## Backups

One is made every day in `DATA_DIR/backups`, opened and checked before it counts. **Console** makes one on demand.

Those sit on the same disk as the database, so set up a bucket too. Each backup is then encrypted with `VANTA_KEY` and copied there. **Console** shows when the last copy went, or why it failed.

To go back to one, stop the server and run one of these:

```
npm run restore -- /data/backups/vanta-20261227-040000.db
npm run restore -- offsite
npm run restore -- offsite vanta-20261227-040000.db
```

Both off-site forms need the bucket settings, and `offsite` alone takes the newest. Restoring checks the backup, keeps the database it replaces, and refuses to run while the server is up. Backups never include the key. Without the same `VANTA_KEY`, an off-site copy can't be opened at all.

## Someone can't sign in

There's no email on an account. Check it's really them, then open **Console**, **Players**, **Reset password** and give them the code. It works once, for a day. Everything else is signed out, and their withdrawals wait for a person for the next day.

## If it pauses itself

Once an hour, and at every start, the server proves its books and its audit log. If either is wrong, betting and payments stop and **Console** says why. Balances aren't touched. Restore a backup, or find out what changed the file.

## Payments running late

If the provider's message never arrives, the server asks the provider about the payment itself. Anything still unfinished after half an hour is listed in **Console**.

## How much it can take

`node tests/load.mjs 300 20` opens 300 accounts and plays for 20 seconds. On a two-core machine that was also running the players, it settled over 500 bets a second with none refused. With 50 people, half the bets were answered within 63 ms and 99% within 140 ms.

## Looking after people

Once strangers can sign up and chat, somebody has to moderate it, and UK privacy and online safety rules may apply to you.
