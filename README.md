<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kunatastic/tokengazer/HEAD/brand/lockup-dark.svg">
  <img alt="tokengazer" src="https://raw.githubusercontent.com/kunatastic/tokengazer/HEAD/brand/lockup-light.svg" height="48">
</picture>

A GitHub-style contribution graph for the AI tokens you burn in Claude Code and Codex. Embed it in your README, resume or portfolio.

**[tokengazer.dev](https://tokengazer.dev)** · [llms.txt](https://tokengazer.dev/llms.txt)

[![tokens](https://tokengazer.dev/kunatastic.svg)](https://tokengazer.dev/kunatastic)

```sh
npx tokengazer
```

It asks if you want to publish, then shows your stats. Nothing is uploaded unless you say yes and sign in with GitHub. After that, your card refreshes twice a day.

You get a link to your live card, an SVG you can use anywhere that shows an image:

```
https://tokengazer.dev/<you>.svg
```

| URL | What |
| --- | --- |
| `/<github-username>.svg` | Embeddable card (cached up to 6h) |
| `/<github-username>` | Profile page with per-model breakdown |
| `/<github-username>.json` | Your daily rows, for building your own view |

## What gets uploaded

Only daily totals per tool and model: `day, tool, model, input, output, cache_read, cache_write, reasoning, estimated`. Prompts, code, file paths and project names never leave your machine. GitHub sign-in asks for no scopes; the server reads your username once and discards the token.

## Where the numbers come from

- **Claude Code:** `~/.claude/projects/**/*.jsonl`. Tokens = input + output + cache reads + cache writes.
- **Codex:** `~/.codex/sessions/**/*.jsonl` (and `.jsonl.zst` on Node ≥ 22.15). Tokens = input + output (cached input and reasoning are already inside those).
- **Estimated history:** Claude Code deletes session logs after 30 days. For older days, tokengazer multiplies your prompt count (from `~/.claude/history.jsonl`) by your median tokens per prompt, and splits by model using `~/.claude/stats-cache.json`. The card counts estimated days the same as measured ones; `/<you>.json` keeps the `estimated` flag per row. To keep exact history, add `"cleanupPeriodDays": 3650` to `~/.claude/settings.json`.
- **Cost** is the API list-price equivalent, not what your subscription costs.

## Commands

| | |
| --- | --- |
| `tokengazer` | Offers to log in if you haven't, then shows a local summary |
| `tokengazer login` | GitHub device login, installs a job that uploads twice a day (launchd on macOS, crontab on Linux), first push |
| `tokengazer push [--force]` | Upload now. Without a terminal, skips if the last upload was under 12 hours ago unless `--force` is given |
| `tokengazer logout [--delete]` | Remove the background job and local key; `--delete` also erases your data from the server |

When a newer version is on npm, interactive runs ask to update. Saying yes moves the background job to the new version and reruns your command with it.

The background job updates itself: before each upload it looks for a newer npm release that is at least 24 hours old and runs that one. If that fails, the installed version uploads instead.

## Development

```sh
cd cli && npm test
cd server && npm test
cd server && npx wrangler d1 execute tokengazer --local --file schema.sql && npm run dev
TOKENGAZER_HOST=http://localhost:8787 node cli/bin/tokengazer.js push
```

### Deploy

1. Create a GitHub OAuth App with **Enable Device Flow** ticked (no client secret needed), and store its client ID and the Worker URL as repo variables `TOKENGAZER_GITHUB_CLIENT_ID` and `TOKENGAZER_HOST`.
2. `cd server && npx wrangler d1 create tokengazer`, put the id in `wrangler.toml`, then `npx wrangler d1 execute tokengazer --remote --file schema.sql && npm run deploy`.
3. Add an `NPM_TOKEN` repo secret, then publish a GitHub release. `.github/workflows/publish.yml` writes `cli/src/config.js` from the variables and runs `npm publish`.
