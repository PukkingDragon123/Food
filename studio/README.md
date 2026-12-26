# Crumbcraft Studio

A Windows workshop for making games with Claude, built from the Crumbcraft bakery: its wood, paper, sounds, fonts and Daifuku the raccoon. It runs on the official Claude Agent SDK. The game in this repository is only read, never changed.

## Install

1. Open the **Actions** tab of this repository, choose the latest **Studio installer** run, and download **Crumbcraft-Studio-Setup**.
2. Unzip it and double-click `Crumbcraft-Studio-Setup.exe`. Windows may say it does not know the publisher, because the installer is not signed: choose **More info**, then **Run anyway**.
3. The first start looks for your `ANTHROPIC_API_KEY`, your projects and your old conversations. Reading them is free.

To run it from this folder instead, double-click `Start Crumbcraft Studio.cmd`. It needs Node.js 22.13 or newer and offers to install it.

## Who pays

| Way | Paid from |
|---|---|
| `ANTHROPIC_API_KEY` | That key's Console organization. Credit included with a Max or Ultra plan works only with a key from the organization you linked on claude.ai, under Settings, Billing |
| Sign in with Claude | Your plan's own limits |
| More keys or sign-ins | Each one's own account |

When one runs out, the studio stops, keeps the work and asks. It never moves to another account by itself and never buys credit. Anthropic offers no way to read a credit balance, so the studio counts down from the amount you enter in **Spending**. A request already under way can go a little over a limit.

## Work from other Claude windows

- **Claude Code and the desktop app's Code tab** keep their sessions on this computer. The studio finds the ones that ran out of usage or stopped half-way, and carries them on from a short handover or from the whole session.
- **Ordinary claude.ai chats and projects** live with Anthropic. Ask for them on claude.ai under Settings, Privacy, Export data. That works without usage left. The studio finds the file in your downloads.

The originals are only read.

## Internet

Open by default: search, reading pages, a real browser that is signed in nowhere, downloads into a project, and finds pinned to the reference wall. Change it under **Settings, Safety**. Each web search costs 1 cent on an API key.

## Where things are kept

Everything is in `%APPDATA%\Crumbcraft Studio`. Keys you paste are locked with Windows' own encryption for your user. **Settings, Your data** exports it all. Closing the studio stops everything it started, unless you allow background work.

## For developers

```
npm ci
npm run dev           build and open
npm run check         types
npm test              the engine against a stand-in API, free
npm run test:window   the real window, start to finish, free
npm run dist          release/Crumbcraft-Studio-Setup.exe (on Windows; Linux also needs Wine)
```

`engine/` does the work and holds the data (SQLite), `electron/` is the shell and the key vault, `src/` is the window, and `shared/types.ts` is what they agree on. Art comes from `../public/assets` at build time; its credits travel with it. Daifuku is the game's first sculpt of him, brought back from this repository's history by `scripts/oldman.py`; `scripts/portrait.mjs` and `scripts/icon.py` take his pictures.
