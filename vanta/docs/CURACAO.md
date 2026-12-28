# A Curaçao licence

An engineer's notes, not legal advice. Checked on 28 December 2026 against the Curaçao Gaming Authority's portal and the Gambling Commission's website. Rules and fees change, so confirm everything with a gambling solicitor before paying for anything.

## What it would and wouldn't cover

A Curaçao licence would **not** let Vanta take players in Great Britain. The Gambling Commission has [said so directly](https://www.gamblingcommission.gov.uk/about-us/freedomofinformation/operator-interstorm). You need [its own licence](https://www.gamblingcommission.gov.uk/licensees-and-businesses/licences-and-fees/remote-casino-operating-licence) if anyone in Great Britain can play, **or** if any of the equipment is there, wherever the company is based. Running without one is an offence under [section 33 of the Gambling Act 2005](https://www.legislation.gov.uk/ukpga/2014/17/section/1/notes). Many other countries have their own rules too.

Living in the UK while running a company licensed elsewhere raises its own legal and tax questions. Ask about that first.

**Vanta has no licence.** Nothing on the site says it does. The Authority doesn't allow its seal to be shown until it has issued the licence, so the seal isn't in the code.

## What the Authority asks for, and where Vanta stands

From the [Authority's portal](https://portal.gamingcontrolcuracao.org/):

| Needed | Where it stands |
| --- | --- |
| A company formed under Curaçao law and based there | **Not done.** Needs a notary |
| A managing director who lives in Curaçao | **Not done** |
| Personal history forms for every owner and key person. No conviction for financial crime in the last eight years | **Not done.** Only you can fill these in |
| Business plan, source of funds, enough cash to pay prizes | **Not done** |
| Application and corporate information forms | **Not done.** Sent through the portal |
| Responsible gambling policy | The tools are built: limits, reminders, breaks and self-exclusion. The written policy isn't |
| A disputes service | **Not done.** Needs an agreement with one |
| Registration in goAML, and money-laundering controls | **Not done.** Large and unusual withdrawals already wait for review |
| Identity and age checks | **Not built.** Needs an outside service |
| Records, incident reports and change reports | Every bet, payment and staff action is kept and can't be edited. The reports aren't written |
| Games and random numbers tested | Tested here only. Needs a recognised test house |

The Authority aims for eight weeks for each of two stages once it has everything, and can extend both. A [legal guide](https://www.legal500.com/guides/?p=152912) puts the application fee at €4,592, plus €150 for each owner. Licence fees, the company, the director, testing and advice come on top. One [adviser's estimate](https://globallawexperts.com/news/curacao-gaming-license-in-2027-requirements-cost-and-timeline-2) for the first year starts at around €70,000.

## Closing countries

Built and tested. Set these on the server, behind a proxy that says where people are:

```
TRUST_PROXY=1
BLOCKED_COUNTRIES=GB,US
COUNTRY_HEADER=cf-ipcountry
```

People there can't join, pay in or play. Anyone the proxy can't place is turned away too. Withdrawals, limits and breaks keep working, so nobody's money is trapped. This stops ordinary visitors and not a VPN, so a licence would need identity checks as well.

## Real dealers

The dealers on the live tables are virtual, and the site says so. Real ones come from a licensed studio, which will want to see a licence first. `js/dealers.js` is where filmed clips go in.
