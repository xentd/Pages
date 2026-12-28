# Real money

**Off, on purpose.** This is an engineer's summary and not legal advice. It was checked against the Gambling Commission's website on 28 December 2026, and rules change.

## Why private doesn't mean exempt

Offering gambling to people in Great Britain over the internet [needs a licence](https://www.gamblingcommission.gov.uk/licensees-and-businesses/guide/operating-licences). The Gambling Act does allow some [private gaming](https://www.gamblingcommission.gov.uk/manual/guidance-to-licensing-authorities/part-28-private-gaming), such as a game at home. Whether a website with a house edge could ever fit is a question for a gambling solicitor before anything else is spent. Don't assume that an invite list settles it.

## If the plan is a Curaçao licence

It wouldn't cover players or equipment in Great Britain. See [`CURACAO.md`](CURACAO.md).

## How it's held shut

1. The database won't create a live-money account or payment.
2. There's no live payment provider in the code.
3. `LIVE_MONEY` is `false`, and no setting, button or role can change it.
4. The checklist in **Console** records evidence and opens nothing.

Opening it would take a reviewed code change and a database migration, after everything below.

## What has to come first

The Console tracks these for Great Britain, and a second list for Curaçao: operating licence, software licence, personal licences, legal advice, RNG testing, game testing, a security audit, age and identity checks, GAMSTOP, money-laundering controls, a payment provider that accepts casinos, protected player funds, a disputes service, and data protection. A solicitor should confirm the list.

RNG and game testing must be done by a [test house the Commission has approved](https://www.gamblingcommission.gov.uk/strategy/testing-strategy-for-compliance-with-remote-gambling-and-software-technical/3-procedure-for-testing), with results sent in before release.

## What's already built towards it

| Rule | Where it stands |
| --- | --- |
| Five seconds between casino games, no autoplay, no faster play ([RTS 14](https://www.gamblingcommission.gov.uk/standards/remote-gambling-and-software-technical-standards/rts-14-responsible-product-design)) | Built and enforced by the server. Set for live money, and `RULES=uk` turns it on for testing |
| Slots capped at £5 a spin, or £2 for players aged 18 to 24 ([rules](https://www.gamblingcommission.gov.uk/licensees-and-businesses/guide/online-slots-stake-limit-guidance)) | Built at the lower figure for everyone, because ages aren't checked yet |
| Countries you can't serve are closed | Built. See `BLOCKED_COUNTRIES` |
| One game at a time | Built, same setting |
| Results decided and stored by the server | Built |
| Gross deposit limits, with reductions at once ([RTS 12](https://www.gamblingcommission.gov.uk/consultation-response/definition-of-deposit-limits-in-the-remote-gambling-and-software-technical/annex-2-rts-12-wording-in-full-from-30-june-2026)) | Built. Vanta counts a rolling day, week or 30 days. Check that against the fixed periods in the current wording |
| Net result and time shown during play | Partly. There are live stats and reminders, and live money needs it always on screen |
| Losses never celebrated as wins | Built |
| Six-monthly account reviews, limits offered at sign-up | **Not built** |
| Identity checks, GAMSTOP and anti-money-laundering checks | **Not built**. Each needs an outside service and an agreement with it |
| Pounds | **Not built**. Balances are in dollars. The books can take GBP as a new asset |
