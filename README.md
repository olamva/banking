<h1><img src="src/web/app/public/icon.svg" width="32" alt=""> banking</h1>

Personal spending analysis over SpareBank 1 accounts and a credit card. The code pulls raw transactions to disk one time. It then does everything else offline.

```
data/raw/  ──normalize──►  Txn  ──exclude──►  ──categorize──►  SQLite
                                (transfers)   (categories)        │
                                                  pnpm dev ◄──────┘
```

The code flags internal transfers and card bill payments, so that they do not count two times.

## Setup

You need Node 24 or later, for the built-in TypeScript execution and `node:sqlite`. You also need pnpm.

```bash
pnpm install
pnpm dev                            # http://localhost:4000
```

`.env` holds the SB1 credentials, and only the online commands read it. It is not in git, and `data/` and `rules/` are not either, so a fresh clone starts empty.

Copy `.env.example` to `.env`. Register a client in the [SpareBank 1 developer portal](https://developer.sparebank1.no) to get the SB1 values. The receipt values are optional.

## Commands

```bash
ln -s "$PWD/src/bank.ts" ~/.local/bin/banking   # one time. Runs from any directory

banking balances
banking transactions --from 2026-08-01 --to 2026-08-31
banking transaction <id>
banking totals --from 2026-01-01 --to 2026-08-31
```

The CLI writes JSON. It reads this checkout, even when another directory is current. It never calls SB1 or the hosted site. Use `pnpm bank <command>` to skip the link.

```bash
# online. These are the only commands that touch the network
pnpm sb1 login                      # BankID in the browser. Refresh token to the keychain
pnpm sb1 accounts                   # writes data/raw/accounts.json and rules/accounts.json
pnpm receipts login rema            # phone number and SMS code in a Chrome window. Login to the keychain
pnpm receipts login gmail           # Google login in the browser. Refresh token to the keychain
pnpm receipts login coop            # password and SMS code in a Chrome window. Login to the keychain
pnpm receipts rema                  # new receipts to data/raw/receipts/rema/
pnpm receipts trumf                 # needs TRUMF_COOKIE, the Cookie header of a logged-in trumf.no page
pnpm receipts gmail                 # receipt mail to data/raw/receipts/gmail/ as .eml files
pnpm receipts coop                  # Coop app receipts to data/raw/receipts/coop/. Skipped after the seed
                                    # a sync with new receipts rebuilds data/banking.db
                                    # Refresh runs all four. These commands fetch one source
pnpm receipts:seed                  # copy the receipt logins to the hosted site

# offline
pnpm sb1 rebuild                    # rebuild data/banking.db from data/raw/, after a rules edit
pnpm sb1 reconcile                  # does the history explain the balances?
pnpm sb1 match "<pattern>"          # which rows does a rule pattern claim?
pnpm sb1 budget                     # what SB1 last reported as left of its limit

pnpm build                          # vite build -> data/dist. The hosted page only
pnpm rules:push                     # push the rules and new receipts to the hosted site
pnpm rules:pull                     # bring the rules the hosted site holds back here

pnpm dev                            # the dashboard on :4000
pnpm test                           # node --test, no framework
pnpm typecheck
```

## The dashboard

`pnpm dev` runs Vite. The app is `src/web/app/`. `/api/txns`, `/api/refresh` and `/api/rules` are one plugin in `vite.config.ts`. The browser computes everything, because the page imports `src/core/stats.ts` directly. Local work needs no build step.

Eight views. _Transactions_ is the start page and shows the rows. _Overview_ shows the tiles and the charts. _Accounts_ shows the account balances. _Items_ shows the items on the receipts. _Recurring_ shows the subscriptions and bills. _Budgets_ compares the spending of each category with a monthly target. _Trips_ shows the cost of each trip abroad. _Settings_ edits the rule files, and it takes no period and no filter. The period picker, the filter panel and the search box choose what the other views show. Each view hides the filters that do not apply to it. The sidebar links to each section of the open view. A delta compares against one year back. A rolling period, such as the last 30 days, compares against the same number of days before it.

Categories, merchants, accounts, countries and trips each filter as two lists. In a picker, a click cycles: include, then exclude, then off. A meta-click jumps to exclude. An exclusion wins. None means all.

_Accounts_ shows the total balance at the end of the period, its lowest and highest day, a line for the total or for each account, and the money in and out of each account. Only the account filter changes it. The rows reach back from the last balance that Refresh fetched, and a pending row does not count.

_Budgets_ suggests a monthly target for each category from its median month over the last 12 full months. A category is fixed when bills and subscriptions make up half or more of its spending, or when it is _Fixed costs_. Fixed targets follow the median. When the flexible medians together pass the average income left after the fixed and set targets, each flexible target shrinks by the same share. A target that you set goes into `rules/budgets.json` and replaces the suggestion. The tick on each bar marks how much of the period has passed.

_Trips_ finds each trip from the card payments abroad. Three or more payments with at most three days between them make a trip, or seven days in the same country. Travel costs paid in Norway join it from two days before to two days after. A flight booked up to 60 days before joins it too. An earlier flight or a repayment of travel costs shows as a suggestion on the next trip. Add it, and its link goes into `rules/trips.json`. A repayment that you add subtracts from the cost. _Show in Transactions_ filters the rows to the trip.

_Recurring_ finds a rhythm in each payee that the bank or `rules/subscriptions.json` flags. It accepts a fixed interval, the same months each year, or an uneven gap around a fixed interval. It shows the next charge dates and a calendar, and it takes no period. A payee needs two charges. A payee with no charge for longer than its usual gap moves to _Inactive_. The _Recurring_ filter keeps only subscriptions or only bills on any page.

_Logos_ in Settings maps a payee to its website or to an image link. The server fetches the logo from that site once and keeps it in `data/logos/`. No other service sees the list.

Every rule save writes a snapshot to `rules/.history/`. _Undo the last change_ steps back one edit, and the version list restores any older state. Nothing leaves the history. The site edits its own copy, so `pnpm rules:push` stops when the site holds an edit that this machine does not, and it names `pnpm rules:pull`. The pull takes each file that only the site changed and stops only for a file that both sides changed.

Refresh is the only control on the page that touches the network. It fetches the months that can still change, the account balances and new Rema, Trumf, Gmail and Coop receipts. Then it rebuilds `data/banking.db` and reloads the page. A failed receipt source does not stop the others, and the page shows its error. One refresh runs at a time. A typical press is two bank requests.

The page starts a refresh with `/api/refresh/start`, which answers at once. While the refresh runs, the page keeps its data, the Refresh button shows "Refreshing…", and the page asks `/api/refresh/status` every 2 seconds. When the refresh ends, the page reloads its data and shows the result. No request waits for the refresh, so a slow refresh never meets the proxy timeout. The iPhone app still calls `/api/refresh`, which waits for the result.

The hosted server also refreshes itself just after midnight in Oslo, and when it answers the first `/api/txns` or `/api/app` request that comes one hour or more after the last such refresh. That answer does not wait. It carries `refreshing: true`, so the page shows the stored data and the indicator until the new data arrives. `data/visited` holds the time of that last visit refresh in epoch milliseconds. `pnpm dev` refreshes only when you press Refresh.

A month closes four days after it ends, which is the window a late card row books in. Only the open months cost a request. The code drops a pending row rather than counting it, so press Refresh again to collect the tail.

To make the bank restate a month, delete `data/raw/<month>/*.json` and press Refresh. There is no force flag. `pnpm sb1 reconcile` is what tells you a month is owed.

Never share the dashboard. It holds every transaction you have, and so does a screenshot. It has two homes and no third one: `127.0.0.1` here, and the private hosted site below.

### Releases

Add each release as one file in `src/web/app/release-notes/`.
Name it with a short title only, such as `coop-receipts.json`.
After the merge, the `Release stamp` workflow adds the Oslo merge time, such as `2026-11-11T153012-coop-receipts.json`.
It pushes the rename to `main` with the `RELEASE_DEPLOY_KEY` deploy key. Only this key can bypass the `main` ruleset.
Set `bump` to `major`, `minor` or `patch`. The app computes each version from the bumps in name order.
Give each release one to three `highlights`. Each highlight has a `title`, a `detail`, an `area` and a `kind`.
Keep the `title` to 40 characters and the `detail` to 100 characters. Write one sentence where possible.
Set `area` to `transactions`, `overview`, `items`, `receipts`, `filters`, `rules`, `iphone` or `app`.
Set `kind` to `new`, `improved` or `fixed`.
Write short notes for important new features and major changes.
Use `patch` for a fix or a small change that a user can see.
Do not generate notes from commit messages.
Exclude maintenance and internal changes.
Apply the `no release` label to a PR without a release.
CI runs `pnpm release:check` and fails a PR with neither a new release nor the label.
Dependabot PRs need no label.

## The hosted dashboard

The same page runs on an Oracle Cloud Always Free VM, behind Google sign-in, so that a phone can read it away from this wifi. Only an address in `ALLOWED_EMAILS` gets in.

Caddy terminates TLS and passes each request to oauth2-proxy on `127.0.0.1:4180`.
oauth2-proxy runs the Google login exchange and admits only the addresses in `/etc/banking/emails`.
It removes an `X-Forwarded-Email` header that a client sends, and it sets the header from the session.
The manifest and the install icons skip the sign-in, because a browser fetches the manifest without cookies.
The server listens on `127.0.0.1:8080` only and reads the address from `X-Forwarded-Email`.
`allowed()` in `src/auth/session.ts` checks the address against `ALLOWED_EMAILS` a second time.
An empty list denies everybody. `test/web/` checks the access controls.
The proxy test runs only where `oauth2-proxy` is on the `PATH`. CI installs it.

`src/web/server.ts` serves `data/dist` and the same three endpoints, on `node:http` and no framework. `/srv/banking` on the VM mounts at `/data`. It holds `data/raw`, the database, the rules, the request ledger, the SB1 refresh token and the receipt logins in `secrets/`. Off macOS, the code reads each login from `$DATA_DIR/secrets/<name>` instead of the keychain. The image holds only the code and the built page.

`infra/oracle/cloud-init.yaml` installs Podman, Caddy, a swap file and the firewall rules at the first boot.
Podman runs the app and oauth2-proxy as the systemd quadlets in `infra/oracle/`. The app may use 600 MB of memory.
The Deploy workflow runs when a commit on `main` changes the image inputs.
It builds the image and pushes it to `ghcr.io`, so this machine needs no container runtime.
`podman-auto-update.timer` on the VM looks for a new `latest` image every 5 minutes and restarts the app on it.
`pnpm rules:push` owns the rules and the receipts.
The scripts reach the VM through the host `banking` in `~/.ssh/config`. Set `BANKING_SSH` to use another host.

### Traffic

Run `pnpm traffic` to group the last 30 days of requests by browser header and forwarded IP addresses.
The command reads the app journal on the VM over `ssh`, and it needs `jq`.

The report separates allowed, denied, and anonymous requests.
The report shows times in `Europe/Oslo`.
An allowed request passes the email check. Its response can still contain an error.
A request count is not a visit count. One page can request several files.
Compare new visits from each device with the report to identify their browser headers and IP addresses.
Arc can report a Chrome browser header. Safari on an iPhone usually includes `iPhone` in its header.
IP addresses can change or be shared. Headers can be forged. Neither proves who sends a request.

The server records time, method, path, browser header, forwarded IP addresses, access result, status, and duration.
It removes query strings and excludes cookies, authentication headers, email addresses, request bodies, and response bodies.
oauth2-proxy refuses a request without a session or from an address off the list before the server sees it.
This report does not show those requests.

### Setting it up

The SB1 values arrive last, because the developer portal wants a redirect before it issues a client.

1. Create a Google **OAuth client ID** of type **Web application**. Add `https://<domain>/oauth2/callback` to its **Authorised redirect URIs**. It must match exactly.
2. Copy `infra/terraform.tfvars.example` to `infra/terraform.tfvars`. Fill in the GitHub token, the allowlist, the domain and the two Google values. Leave the four SB1 values empty.
3. Run `infra/oracle/launch.sh`. It retries while Oracle has no capacity, and it prints the public IP address. Set `OCI_IDS` to a file with the line `SUB=<subnet OCID>`, `AD` to your availability domain, and `SSH_KEY` to your public key file. The script uses the OCI CLI profile `API`.
4. Add a host `banking` with that address and the user `ubuntu` to `~/.ssh/config`. Point an A record for the domain at the address.
5. Run `infra/oracle/configure.sh`. It puts the settings and the secrets on the VM and starts the services. Run it again after a change in `infra/oracle/`. Each run replaces the cookie secret, so every device signs in again.
6. Run `pnpm rules:push`. The page now works, and it reads an empty database.
7. Register a **second SpareBank 1 client** in the developer portal. The BankID login runs on this machine, so the redirect is a localhost URL. Use a port that the first client does not use.
8. Put the four SB1 values in `infra/terraform.tfvars` and run `infra/oracle/configure.sh` again.
9. Run `pnpm seed:site`. The token goes to the VM instead of the keychain. Do not use `pnpm sb1 login`, which reads `.env` and would put the token of this machine on the site.
10. Run `pnpm receipts login rema`, `pnpm receipts login gmail` and `pnpm receipts login coop`, and fill in the receipt values in `.env`. Then run `pnpm receipts:seed`. For each source in `src/net/receipts.ts`, it copies the keychain login named after the source and each `.env` value whose name starts with the source in capitals and `_`, such as `REMA_SUBSCRIPTION_KEY` or `TRUMF_COOKIE`. The copies go to `/srv/banking/secrets/` on the VM. Run it again when the site reports an expired receipt login. Coop keeps one live login, and a new login ends the earlier one. Only the site fetches Coop receipts. The seed skips Coop when the keychain holds no Coop login. When you use `pnpm receipts login coop`, the seed moves the login to the VM, and the Mac then skips Coop. Run `pnpm receipts:seed` directly after that login.
11. Open the site and press Refresh.

Connect each login again from **Settings → Logins** on the site. SpareBank 1, Coop and Gmail work on a phone: open the login, then paste the address of the last page, which does not load. Rema and Trumf need a computer, and the page lists the steps. The site keeps each login in `/srv/banking/secrets/` and the bank token in `/srv/banking/sb1-refresh-token`. The dev server refuses **Finish**, because the Mac keeps its own logins. The seed overwrites a site login with the login on the Mac, so do not run it after you connect a source on the site.

The last row of **Settings → Logins** asks for a new source. The site sends the name to a T3 Code webhook task, which starts a thread that adds the source. The site reads the webhook URL from `/srv/banking/secrets/T3_WEBHOOK_URL`. The URL holds a token, so keep it out of git.

SB1 rotates the refresh token on every exchange, so two processes on one chain invalidate each other. The second client gives the site an independent chain.

Oracle can stop an idle Always Free VM. Start it again with `oci compute instance action --action START --instance-id <id>`.

### Staying inside the rate limit

The SB1 quota is 60 requests each hour for each API. Every response publishes `x-ratelimit-remaining`. `data/api-budget.json` keeps the last figure and its timestamp, and `sb1.get` refuses when the bank reports zero.

A refresh prices the whole sweep first, and the pricing costs nothing. It stops rather than fails, and a second press resumes it. `accountKey` is repeatable and a date range may be five years wide, so one request covers up to five years and every account.

## The iPhone app

`ios/` holds a native SwiftUI app named Spending. It uses SwiftUI, Swift Charts and the system controls only. It has no packages.
It reads the hosted site, so it works away from this wifi. It never calls the bank itself. **Fetch from the bank** in Settings calls `/api/refresh`, and the first `/api/app` request of each day makes the site refresh.

`GET /api/app` sends one payload that `src/core/app.ts` composes: the totals of each month and year, the categories, the top merchants, the subscriptions, the day series for the charts and every row.
The app sums no money. It shows the figures that `src/core/stats.ts` calculates, so the phone and the dashboard agree to the øre.
The app keeps the last payload on the phone and shows it at once. Pull down on a list to download it again.

The app signs in through oauth2-proxy, with the same Google account as the page:

1. The app opens `/oauth2/start?rd=/app/signed-in` in a system sign-in sheet.
2. After the Google sign-in, `/app/signed-in` sends the `_oauth2_proxy` session cookies to `spending://signed-in`. Only the sign-in sheet receives this address.
3. The app keeps the cookies in the keychain and sends them with each request. oauth2-proxy checks them as it checks the page.

The session ends after the oauth2-proxy cookie lifetime, 7 days by default. The app then shows the last data and a **Sign in** button.
`pnpm ios install` writes the `custom_domain` of `infra/terraform.tfvars` to the ignored `ios/Spending/server.txt`, so the app knows the site.
Without that file, the first screen asks for the address. In the simulator, `http://127.0.0.1:<port>` of `pnpm dev` needs no sign-in.
The handoff sends the cookies only for `Sec-Fetch-Site: same-origin`, after a tap on the `/app/signed-in` page. Safari sends no `Sec-Fetch-User`, so the server does not check it.

A free Apple developer account signs an app for 7 days only. `pnpm ios schedule` keeps the app on the phone. Connect the phone over USB at least once every 5 days:

```bash
pnpm ios install --force   # build and install now
pnpm ios schedule          # a LaunchAgent builds and installs origin/main each time the iPhone connects over USB
pnpm ios unschedule
```

`install` removes a provisioning profile that expires within 5 days, so that Xcode makes a new one. It installs only when the profile or the commit changed.
It installs over USB or wifi. Pair the phone in Xcode once.
A wifi with client isolation, such as eduroam, blocks the install. Use USB on such a network.
Sign in to an Apple account in **Xcode > Settings > Accounts** before the first build.
macOS blocks `~/Documents` for LaunchAgents. `schedule` clones the repository to `~/Library/Application Support/banking-ios/src` and writes `server.txt` there.
`schedule` also compiles `infra/ios-usb.swift`. launchd starts it when an iPhone connects over USB. It accepts the USB event, so launchd does not start it again, and then runs the script.
Each run fetches `origin/main` into that clone and installs it. A failed run shows a notification. The log is `~/Library/Logs/banking-ios.log`.

## Categories

Open a transaction and select **Category rule** to save a pattern for it.
Inspect the matching transactions before saving.
The rule applies to matching past and future transactions. It cannot override an exclusion.
Transaction details show which classification source applies.

**Rules → Review** lists the payees without a category rule. Guessed categories come first, and the sidebar counts them in yellow.
**Rules → Conflicts** lists the category and payee rules that compete, and the sidebar counts them in red.

After an upgrade, select **Rebuild saved transactions** if the Settings page requests it.
This rebuild reads cached files and makes no bank request.

The bank labels its own transactions, and it is wrong often enough to matter. The rules live in `rules/`, and none of them are in git.

`rules/categories.json` maps a case-insensitive substring to a category. The code checks it against the description, the merchant and the account number of the payee.

```json
{ "Eksempelgata 1": "faste_utgifter/boligutgifter" }
```

A pattern inside slashes is a **regex**. `"/\\bleie\\b/"` catches `Leie Juni`, and it does not catch `utleie`. Note the doubled backslash, because this is JSON. A bare street name catches every shop on that street.

Every line must work in any position. Narrow the _pattern_ to fix two lines that compete. Never move a line. A refusal lookahead and a requirement lookahead do this, and they consume nothing:

```json
{
  "/^(?!.*(?:sit kafe|sit storkiosk))(?=.*\\bsit\\b)/": "faste_utgifter/boligutgifter"
}
```

A key can also be a JSON object that adds conditions to the pattern.
`type` is a pattern for the payment type. `direction` is `in` or `out`. `account` is the exact recipient account.
A rule with more conditions wins over a rule with fewer, in any position.

```json
{ "{\"pattern\":\"sas airline\",\"direction\":\"in\"}": "reise/flybilletter" }
```

`pnpm sb1 match "<pattern>"` counts the rows that a pattern claims.
The database preserves the imported payee, so the editor and classifier match the same text.
**Rules → Conflicts** lists conflicting category and payee rules.
Different subcategories count as a conflict.
`pnpm sb1 rebuild` prints category conflict warnings without `DEBUG` and suggests narrower patterns where possible.

The other four files:

- `rules/giro.json` — what the _lump_ transfers of one person are. The row type shows how the money moved and never why.
- `rules/family.json` — relatives. **The sign decides what an entry means.** Money in is `innskudd/familie`. Money out is a repayment. An entry may be an account number.
- `rules/payees.json` — the one name that a payee goes by. A landlord who writes the month into every payment is eleven payees to any count by name.
- `rules/subscriptions.json` — the same patterns, setting `isSubscription`. This is a second axis and not a category.
- `rules/budgets.json` — a monthly target in kroner for each category slug. A category with no entry follows the suggestion.
- `rules/trips.json` — one transaction, by date and amount, to the start date of its trip, or `none` to keep it out of every trip.

`src/core/names.ts` cleans a name that **no** pattern claims: the `, CITY, COUNTRY` card tail, a BankAxept street and city, and ALL CAPS. It never touches a claimed name, because that would return `Ikea` and `H&m`.

A person-to-person Vipps payment needs **no rule**. A bare `Vipps*` marker is not enough, because Vipps bills merchants too. On the card the bank files a peer row as `diverse/overforing`, from `mcc: 4829`. On the deposit accounts Vipps doubles its own marker.

`/categories` in Claude Code suggests patterns for a merchant with real money behind it that lands in `ukategorisert`. Run `pnpm sb1 rebuild` after you accept a change.

## Layout

```
src/net/       may make requests
src/core/      may not. Both Node and the browser import it
src/web/app/   the React app
src/web/server.ts  the hosted site: the page, /api/txns, /api/app, /api/refresh, /api/rules, /app/signed-in
src/auth/      allowed(), the whole access rule. Pure and tested
src/cli.ts     command dispatch
vite.config.ts pnpm dev: the app plus the same three endpoints
infra/         the Oracle VM, the rules push, the rules pull and the iPhone install
ios/           the native iPhone app
test/          node --test, mirroring src/
rules/         the rules as JSON, gitignored
rules/.history/  one file for each version of a rule file. Undo reads it
```

React, Vite, Tailwind and shadcn/ui. The shadcn components live in `src/web/app/ui/`. Copy a new one from the shadcn registry, and change its imports to relative paths with extensions. Everything else uses the Node standard library, including SQLite, HTTP and TypeScript execution. There is no ORM, no chart library and no state manager. The charts are hand-written SVG. `data/raw/` is the source of truth, and the database is derived. Analysis never calls the API. Any code that sums money leaves a test behind.

`AGENTS.md` holds the rest, including the exclusion rules and the reasons for them.
