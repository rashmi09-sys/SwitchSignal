# Running SwitchSignal on your Mac

This is the first place the REST client can make a real call. The cloud workspace it was built in blocks `api.olostep.com`. Every step below says whether it costs Olostep credits. Steps 1–6 cost nothing.

Copy each block into Terminal as it is. Lines starting with `#` are comments.

## 1. Node 22.18 or later (free)

```sh
node -v
```

If it prints `v22.18.0` or higher (or any `v23`/`v24`), skip to step 2. Otherwise install it with Homebrew:

```sh
# Install Homebrew first if `brew -v` fails: see https://brew.sh
brew install node@22
echo 'export PATH="$(brew --prefix node@22)/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
node -v
```

Or with nvm, if you already use it: `nvm install 22 && nvm use 22`.

## 2. Get the code (free)

The repository is private, so sign in to GitHub first. The GitHub CLI is the simplest way:

```sh
brew install gh
gh auth login          # choose GitHub.com, HTTPS, and log in with the browser
gh repo clone rashmi09-sys/SwitchSignal
cd SwitchSignal
```

## 3. Install and check (free)

```sh
npm ci
npm run check
```

`npm run check` runs the typecheck and every test. All tests should pass. Nothing here calls Olostep.

## 4. Offline demo (free)

These replay saved responses. They spend nothing, and their results are labelled REPLAY and stored separately in `data-replay/`.

```sh
# Synthetic site
npm run cli -- prospect https://agentdocs.test/ --replay tests/fixtures/synthetic

# Real Phase 2B capture: Rezora is judged a vertical AI agent and waits for a customer site
npm run cli -- prospect https://rezora.io --replay tests/fixtures/captured/modeB
```

## 5. Add your key (free)

```sh
cp .env.example .env
open -e .env
```

In TextEdit, fill in:

```
OLOSTEP_API_KEY=<your key from olostep.com/dashboard>
SWITCHSIGNAL_MAX_CREDITS_PER_RUN=8
SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT=8
```

Save and close. `.env` is gitignored; check with `git status` that it never shows up as a file to commit.

## 6. First live call: your balance (free)

```sh
node --env-file=.env src/cli.ts credits
```

This calls `GET /user/credits/info`, which does not use credits. If it prints your balance, the REST client works on your machine. Write the number down.

If it fails:

| You see | Meaning | Fix |
|---|---|---|
| `401` / unauthorized | Key missing or wrong | Copy the key again into `.env`, no quotes or spaces |
| `402` | No credits left | Spending stops automatically; top up first |
| `fetch failed`, `ENOTFOUND`, `ECONNREFUSED` | Network, VPN or proxy blocking api.olostep.com | Try another network or turn the VPN off |
| `ERR_UNKNOWN_FILE_EXTENSION` for `.ts`, or `Unsupported engine` | Node is too old | Step 1 |
| `--env-file` not recognized | Node is too old | Step 1 |

## 7. Estimate before spending (free)

```sh
npm run cli -- estimate
```

Worst case per prospect is about 7 credits (1 homepage, then 1 map and up to 5 pages). These are estimates until live runs report real costs.

## 8. One live prospect (costs credits; needs your approval)

Only after you have decided to spend. With the limit at 8, the run cannot go past 8 credits.

A company that sells to other businesses' customers needs a public website of one of those businesses. For Rezora (AI calling agents for real estate), choose one public real-estate brokerage site yourself:

```sh
node --env-file=.env src/cli.ts prospect https://rezora.io \
  --customer-site "real estate=https://<a public brokerage website>"
```

Without `--customer-site`, it reads Rezora's homepage only (1 credit) and stops at `RECIPE_SELECTED`, saying what it needs.

The output ends with credits **reported by Olostep** (`credits_consumed`), estimated, and any calls whose outcome is unknown. Records are saved in `data/`.

## 9. Reconcile (free)

1. Run `node --env-file=.env src/cli.ts credits` again. The drop should equal the reported credits.
2. Open olostep.com/dashboard → Developer → Logs. Every request the CLI printed should be there, once.
3. If a run printed **ambiguous** or **possibly billed**, look it up in Logs before running anything again.

## 10. Batches (only if you use them)

Olostep bills a batch when it **finishes**, not when it is created, so an unchanged balance does not mean a batch didn't run. The CLI records every batch before submitting it and refuses to submit the same pages again while a batch is unfinished or its outcome is unknown.

```sh
npm run cli -- batch list
node --env-file=.env src/cli.ts batch status <batch_id>        # GET, free
# After checking Developer > Logs for a submission that lost its connection:
npm run cli -- batch resolve <key> --found <batch_id> --by Rashmi
npm run cli -- batch resolve <key> --not-found --by Rashmi
```

## What this does not do

It sends nothing. Outreach drafts and proof pages stay as local drafts until a named person approves them (`proof approve <token> --by <name>`). Approving makes a page servable; it still contacts no one.
