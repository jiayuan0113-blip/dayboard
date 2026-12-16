# Dayboard

My own schedule board: a small installable web app that rebuilds the three TickTick pages I use most and adds a daily reflection page. It opens at the same URL on my phone and my Mac.

## Why I built it

I plan my week on my Mac and jot things down on my phone. Most of the time I only need three TickTick pages (schedule, lists and the Eisenhower matrix), and I wanted an end-of-day review right next to them. So I rebuilt those three pages the way I use them and added a reflection page.

## What it does

- **Schedule**: day and week timeline. Drag a task from the Unscheduled tray onto the grid to give it a time, drag a block's bottom edge to change its length, or press and drag on empty time to create one (long-press 0.4 s on touch screens). Things I want to do today without a fixed time sit in a row at the top.
- **Lists**: folders and lists, plus four smart lists (Today, Next 7 days, Inbox, All). Overdue tasks are grouped and can be moved to today in one tap.
- **Matrix**: important × urgent grid. Dragging a card into another quadrant changes its priority; each quadrant is grouped by date.
- **Reflect**: completion rate for each day of the week, what got done and what didn't, one tap to move the rest to tomorrow, and three short prompts (what went well, where I got stuck, the one thing for tomorrow) that save as I type. The "one thing for tomorrow" can be added as tomorrow's task.
- **Quick capture**: typing `#name` in a task title files it into that list, and creates the list if it doesn't exist. On the phone, a + button on every page adds to today (on Schedule) or to the Inbox (everywhere else).
- **Sync** (optional): sign in with email and password, and changes show up on my other devices in real time.
- **AI sorting** (optional, runs on my Mac): tasks I haven't filed yet get a list and a quadrant from Claude, based on how I filed my own earlier tasks.

## Screenshots

All data below is made-up demo data. The interface is in Chinese.

![Week view on a Mac](screenshots/01-week-schedule-desktop.png)
Week view on a Mac: the timeline, with unscheduled tasks on the right ready to drag in.

![Reflect page on a Mac](screenshots/02-reflect-desktop.jpg)
Reflect page: today's completion rate, what's left, and the three prompts.

<table>
  <tr>
    <td><img src="screenshots/03-day-schedule-phone.png" width="250" alt="Day view on a phone"></td>
    <td><img src="screenshots/04-matrix-phone.png" width="250" alt="Matrix on a phone"></td>
    <td><img src="screenshots/05-lists-phone.png" width="250" alt="Lists on a phone"></td>
  </tr>
  <tr>
    <td>Day view on the phone</td>
    <td>Important × urgent matrix</td>
    <td>Smart lists and folders</td>
  </tr>
</table>

## How it's built

React 19, TypeScript, Vite, Tailwind CSS v4, dnd-kit for drag and drop, zustand for state, vite-plugin-pwa for the installable app, and Supabase (Postgres, auth, realtime) for the optional sync.

A few decisions worth pointing out:

- **Local first, sync optional.** Everything is stored in the browser's localStorage. Sync only turns on when Supabase keys are set, and `npm run dev` never connects to the cloud, so working on the code can't touch real data (`src/lib/sync.ts`).
- **Merge records, never overwrite a device.** Each user's data is one JSON row in Postgres, protected by row-level security (`supabase/schema.sql`). A sync never replaces that row wholesale: it merges task by task on `updatedAt`, carries deletions as tombstones, and only writes if the row hasn't changed since it was read. If another device got there first, it reads again and retries, up to 4 times. The first time a device links to the cloud, it keeps a local backup of its data (the last 3 copies) (`src/lib/merge.ts`, `src/lib/sync.ts`).
- **AI sorting without an API key in the app.** `scripts/ai-sort.mjs` runs on my Mac every 2 minutes through launchd. It exits straight away unless the cloud data changed, skips tasks edited less than a minute ago, and sends at most 30 tasks at a time to the local `claude` CLI with no tools and no MCP servers. The prompt includes up to 40 of my own recent filing decisions as examples. It only fills in what is missing, never changes a list or quadrant I set myself, and backs off to once an hour after 3 failures in a row (`scripts/`).

## Status

I built it for myself. Development ran from 28 October to 16 December 2026: 33 commits in my private repo, all written with Claude as my coding agent. This public copy starts from a single snapshot with demo data in place of mine. I deploy it on Vercel and open it from my phone's home screen.

## How to run

```bash
npm install
npm run dev
```

It opens with demo data, kept in your browser only.

Optional sync: create a Supabase project, run `supabase/schema.sql` in its SQL editor, copy `.env.example` to `.env.local` and fill in the project URL and anon key, then run `npm run build && npm run preview` (dev mode never syncs).

Optional AI sorting (macOS, needs the Claude Code CLI and the project's secret key): `zsh scripts/install-ai.sh`.

## Credits

The painting behind the Reflect page is Claude Monet's *Impression, Sunrise* (1872), public domain, via Wikimedia Commons.

## License

MIT
