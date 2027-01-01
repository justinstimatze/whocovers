# Who covers

A budget planner for small shows, conferences, workshops, fundraisers and residential classes. It also shows who is covering the cost: ticket buyers,
funders, you, and everyone working for free.

**Try it: https://justinstimatze.github.io/whocovers/**

Answer a few questions, get a worked-out plan, change any line, and copy it to or from a spreadsheet. Plans stay in your browser unless
you save a file or copy a link. A link holds the whole plan after the `#`, which browsers don't send to the host.

## How far to trust it

It is a first estimate for US events, in dollars. Starting prices name their source or say "Guess", so replace them with your own quotes.

Checked against 16 real events, it ran high for conferences and about right for fundraisers in the middle, and missed single events by up to
about 2.6 times, both ways. `CALIBRATION.md` has the numbers, and the app shows those events beside your plan.

What it doesn't do yet:

- track what you've paid or when each cost is due
- several ticket prices, auctions, sponsor tables, weekly room rates or food minimums
- let you edit how far a price could move

Residential classes haven't been checked against any real accounts, because we found none. When the people paying to take part also make the
work, the app shows what each of them gives and gets, including the trip there, and what it would take for a funder to pay everyone.

It has been tested in Chrome and Firefox, not Safari, and nobody who organizes events has reviewed it yet. If you do, please
[say what went wrong](https://github.com/justinstimatze/whocovers/issues).

## Running it

It is a folder of static files with no build step, no dependencies and no server.

    npm start          # http://127.0.0.1:8412
    npm test           # the sums, spreadsheets, links and hostile input
    test/page.sh       # the whole path in headless Chrome (needs uv and google-chrome)

To host your own, upload `site/`. The page blocks itself from sending anything out. Only a header can stop other sites from framing it:
`site/_headers` sets that on Cloudflare Pages and Netlify, and GitHub Pages can't.

- `site/engine.js`: the arithmetic, break-even searches, ranking, cost jumps and suggestions
- `site/events.js`: prices with their sources, and the starter events. Refresh the prices about once a year.
- `site/real.js`: real events shown beside a plan
- `site/sheet.js`: spreadsheet copy and paste. `site/share.js`: links and files, and the checks on anything arriving

MIT licensed. `THIRD-PARTY.md` lists the borrowed code and fonts.
