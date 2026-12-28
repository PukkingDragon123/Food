# Crumbcraft Studio

A Windows workshop for making games with Claude, built from the Crumbcraft bakery: its wood, paper, sounds, fonts and the flat upstairs. Clawd, a plush critter in a kimono and a chef's hat, lives there and does what the agent is really doing. It runs on the official Claude Agent SDK. The game in this repository is only read, never changed.

## Install

1. Open the **Actions** tab of this repository, choose the latest **Studio installer** run, and download **Crumbcraft-Studio-Setup**.
2. Unzip it and double-click `Crumbcraft-Studio-Setup.exe`. Windows may say it does not know the publisher, because the installer is not signed: choose **More info**, then **Run anyway**.
3. The first start looks for your `ANTHROPIC_API_KEY`, your projects and your old conversations. Reading them is free.

To run it from this folder instead, double-click `Start Crumbcraft Studio.cmd`. It needs Node.js 22.13 or newer and offers to install it.

## The rooms

| Room | What it is for |
|---|---|
| Home | The flat in 3D. Click a thing to go where it belongs; your games hang on the line above |
| Build, Brainstorm | Two Claudes on the same project: one changes files, the other only thinks along, so you can talk while it works |
| Board | Ideas you had, tasks to build, finished work to look at |
| Library | Your models, pictures and sounds, a million free Sketchfab models, references, memory, the project book |
| Create | A video editor that cuts your takes by itself, takes any video apart and cuts yours the same way, a slop check for films and posts, a playbook read out of 54 Roblox videos, and packs of your own assets ready to sell |
| Kamishibai (in Create) | Films go out by themselves. **The show** is the line: one film a day to TikTok, Instagram, YouTube and more, over one free Buffer key. **Make many** thinks up several films that really differ, says the price, makes missing shots with Blender, Roblox Studio or your running game under a limit you set, and cuts, checks and saves them on this computer for free. **Goal** is a daruma with a number on it: likes, views, followers, Roblox favourites or visits, or Steam wishlists, counted for real, with an honest guess of when you get there. **Autopilot** works towards it every week: it cuts long recordings into clips, makes new films under a weekly limit, puts them in the line (after your yes, unless you say otherwise) and learns from the numbers. It never buys likes and never uses other people's videos. Comments and numbers come back here |
| Tools | Blender, Roblox Studio and other servers. Claude Duet has its own page here: switch a game on and Duet can work on it, also from your phone. That uses Anthropic's Remote Control and your Claude plan, never the API key, and the studio shows each step and keeps its own agents out of the files Duet is editing |
| Shop | Mon, the studio's play money, comes from finished work and buys clothes for Clawd and things for the flat. It has nothing to do with real spending |

**Sounds and songs.** Every sound is a recording, none is made by the computer. 58 cut sounds come with the studio, and 3,800 more from the USC film sound archive (CC0) are searched on your computer and fetched when used. Songs come from thousands of albums that small labels gave to the Internet Archive for free use, also in films that earn money; one is picked for each film by itself, and its maker is thanked under the post. Famous songs belong to their labels, so they never go into the file. For Reels, **Post it** offers Instagram's own songs and Instagram adds the one you choose. For TikTok and Shorts, Buffer reminds you on your phone and you add the song there.

Downloading from Sketchfab needs a free account: paste its API token once under **Library, Assets, Sketchfab**. Every model keeps its maker and license in `CREDITS`, and only what you made yourself can go into a pack.

New here? Type `tutorial` into the search (Ctrl and K): eleven short chapters with the real things, and a stamp for each.

When Claude uses your mouse, a red slip stays on top: **Wait** makes him pause, **Give it back** lets him go on, **Stop**, Escape twice or a move of the mouse ends it.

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

`engine/` does the work and holds the data (SQLite), `electron/` is the shell and the key vault, `src/` is the window, and `shared/types.ts` is what they agree on. Art comes from `../public/assets` at build time; its credits travel with it. Everything else in `art/` is made by the scripts in `scripts/art`: Blender (`bpy`) builds the flat, bakes its light and photographs every room, the menu shelf and the objects. Models from Sketchfab are listed with their makers in `art/CREDITS_sketchfab.tsv`. Clawd is Anthropic's critter, fine in a program of your own, not for selling.
