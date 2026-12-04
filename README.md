# 🌙 Aurea Planner

**One calm place for your day, projects, meals, notes and life, synced across laptop and phone.**

### [Try the live app](https://my-aurea-planner.vercel.app)

![Aurea welcome page](docs/screenshots/welcome.png)

![Aurea Today view](docs/screenshots/today.png)

---

## Why I built it

I was juggling a to-do app, a project board, a habit tracker, a calendar, a meal planner and a notes app, and none of them talked to each other. Aurea's core idea is that **one item shows up everywhere it belongs without being duplicated**: a project task lives in its project, appears on Today when it's due, and lands on the schedule when it has a time. A planned dinner with a time shows on your schedule too, a book on your reading list can open its own note, and a yearly goal can fill in from a project's progress.

I use it every day, and it has gone through 6+ versions driven by my own feedback and friends' testing.

## What it does

| | |
|---|---|
| **Today** | Your schedule as a time list next to your to-dos, routines with their steps, today's menu, a 20-second daily check-in (mood, sleep from bed and wake times, water, steps), and an evening review that rolls unfinished tasks forward |
| **Calendar** | Month view of scheduled items, a vertical week view, Google Calendar sync and `.ics` import, birthdays and important dates |
| **Projects** | Kanban board (To Do → In Progress → Done), undated backlog, checklists, progress updates, pastel or custom colors |
| **Kitchen** | Weekly meal plan, recipes with photos and scaling, a grocery list combined by store and aisle, staples, grocery runs, and logging meals after the fact |
| **Notebook** | Rich notes with headings, lists, checklists, tables and toggles, organized in folders |
| **Life** | Word of the year, goals that track a linked project, routine or reading goal, monthly intentions, a year-in-pixels mood grid, wellness history and cycle, workouts, a reading shelf, important dates, a bucket list and monthly memories |
| **Everywhere** | Natural-language quick add (`Dinner with Mia fri 7pm #personal`), reminders even when the app is closed, mark tasks done on a past day, ⌘K search, cloud sync, installable on iPhone and Android, automatic light and dark mode |

## Built with

**Next.js · TypeScript · Supabase** (auth, database, scheduled reminders) **· Vercel** (hosting) **· Web Push · Resend** (email) **· Google Calendar API · TipTap** (rich text) **· Vitest**

```mermaid
flowchart LR
    U[Laptop / Phone / PWA] --> A[Next.js app on Vercel]
    A --> S[Supabase Auth<br/>Google, email code]
    A --> D[(Supabase database<br/>planner state)]
    A --> G[Google Calendar API<br/>read-only]
    A --> P[Web Push<br/>reminders when closed]
    S --> R[Resend<br/>sign-in emails]
```

## Interesting problems I solved

- **Sync without losing edits:** the planner is one document per user, merged with a three-way merge (list items by id, fields one by one), so a change on the phone and a change on the laptop both survive instead of one overwriting the other
- **Recurring items:** daily, weekdays, weekly on chosen days, monthly, yearly, or custom, with "delete this one / this and future / whole series"
- **Time zones everywhere:** scheduled tasks complete themselves after their end time in the user's chosen time zone, timelines can run past midnight, and a task checked off on a past day is recorded on that day
- **Quick add parser:** turns plain text into a date, time or time range, category, project and repeat rule
- **Grocery list maths:** ingredients from every planned meal are scaled to servings, combined across recipes, and grouped by store and aisle
- **Reminders that arrive:** a Supabase cron job calls the app every minute, which finds due reminders per time zone and sends each push only once
- **Phone sign-in:** switched home-screen sign-in to a one-time code because magic links opened a separate Safari tab
- **Linked completion:** checking every subtask completes the parent; reopening one reopens it, and the state stays in sync across all views

## How I built it

I owned the product design, feature decisions, data model, and testing, and built the code using AI-assisted development. Every feature in this README came from a real problem I hit while using the app. Core logic (dates, recurrence, sync merging, quick add, kitchen maths, life stats) is covered by automated tests.

## What's next

- Sync steps from the iPhone Health app through a Shortcut
- Search across recipes and Notebook notes
- Native iPhone/iPad app for Apple Calendar access, widgets, and reliable notifications ([plan](docs/NATIVE-APP-PLAN.md))

## Run locally

```bash
npm install
npm run dev   # http://localhost:3000
npm test      # run the test suite
```

Requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Full setup: [docs/SETUP.md](docs/SETUP.md) · Version history: [docs/CHANGELOG.md](docs/CHANGELOG.md)

---

Made by [Angelyne Susanto](https://github.com/angelynes) · [LinkedIn](https://www.linkedin.com/in/angelyne-susanto/)
