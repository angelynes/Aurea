import type { Metadata } from "next";
import Link from "next/link";
import { AureaLogo } from "@/components/aurea-logo";
import { LandingCta } from "@/components/landing-cta";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Aurea — a calmer planner for your day" },
  description: "Plan your day, cook the week, write things down and look after yourself in one calm planner that syncs between your phone and laptop. Free, no ads.",
  openGraph: {
    title: "Aurea — a calmer planner for your day",
    description: "Today, calendar, projects, kitchen, notebook and life in one calm planner. Free, no ads, syncs between your devices.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Aurea" }],
    type: "website",
  },
};

type IconName = "today" | "calendar" | "projects" | "kitchen" | "notebook" | "life" | "bolt" | "bell" | "sync" | "search" | "back" | "moon";

const ICONS: Record<IconName, React.ReactNode> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  projects: <><rect x="4" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="16" y="4" width="4" height="7" rx="1.5" /></>,
  kitchen: <><path d="M5 11h14a7 7 0 0 1-14 0z" /><path d="M9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3" /></>,
  notebook: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 12h7M9 16h5" /></>,
  life: <><path d="M12 20.5V11" /><path d="M12 13c0-4 2.6-6.6 7-7 .2 4.6-2.6 7-7 7z" /><path d="M12 15.5c0-3.3-2.2-5.4-6-5.7-.2 3.8 2.2 5.7 6 5.7z" /></>,
  bolt: <path d="M13 3 5 14h6l-1 7 8-11h-6z" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  sync: <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>,
  back: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-2" /></>,
  moon: <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z" />,
};

function Icon({ name }: { name: IconName }) {
  return <span className="lp-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg></span>;
}

const spaces: { icon: IconName; title: string; text: string }[] = [
  { icon: "today", title: "Today", text: "Your schedule as a simple time list, your to-dos beside it, and a 20-second check-in for mood, sleep and water." },
  { icon: "calendar", title: "Calendar", text: "Month and week views that show what’s actually scheduled. Google Calendar and Apple .ics events sit right alongside." },
  { icon: "projects", title: "Projects", text: "A To do, In progress, Done board for each project, with checklists, progress updates and your own colors." },
  { icon: "kitchen", title: "Kitchen", text: "Plan the week’s meals, save recipes with photos, and get a grocery list sorted by store and aisle." },
  { icon: "notebook", title: "Notebook", text: "Notes with headings, checklists, tables and toggles, kept in folders." },
  { icon: "life", title: "Life", text: "Goals for the year, a wellness log, your reading list, and the birthdays and memories worth keeping." },
];

const littleThings: { icon: IconName; title: string; text: string }[] = [
  { icon: "bolt", title: "Quick add that understands you", text: "Type “Dinner with Mia fri 7pm #personal” and Aurea fills in the day, time and category." },
  { icon: "bell", title: "Reminders that arrive", text: "As many as you need, even when Aurea is closed. Plus a gentle nudge if you haven’t checked in." },
  { icon: "sync", title: "Phone and laptop, in sync", text: "Sign in with Google and your planner follows you. Edits from both devices are merged, never lost." },
  { icon: "search", title: "Find anything", text: "Search every task, checklist, routine and project update. Press ⌘K from anywhere." },
  { icon: "back", title: "Catch up honestly", text: "Forgot to tick something off yesterday? Mark it done on the day it happened, and log past meals too." },
  { icon: "moon", title: "Easy on the eyes", text: "A calm light theme by day and a soft dark one at night, following your device." },
];

const schedule = [
  { time: "8:00", title: "Morning routine", color: "#e9d7ae" },
  { time: "12:30", title: "Lunch · Miso salmon bowl", color: "#f1dcd6", now: true },
  { time: "19:00", title: "Drive to LA", color: "#d8c9f0" },
];

const todos = [
  { title: "Update expense sheet", meta: "0/2 subtasks" },
  { title: "Book dentist", meta: "Personal" },
  { title: "Finish essay draft", meta: "Due today · Work" },
  { title: "Pick up groceries", meta: "Trader Joe’s list · 9 items" },
];

function Todo({ title, meta }: { title: string; meta: string }) {
  return <div className="lp-todo"><span className="lp-box" /><span><b>{title}</b><small>{meta}</small></span></div>;
}

export default function LandingPage() {
  return <div className="landing lp">
    <header className="lp-nav">
      <Link className="lp-brand" href="/" aria-label="Aurea home"><AureaLogo size={30} />Aurea</Link>
      <nav aria-label="Site"><a href="#inside">What’s inside</a><a href="#install">Install</a><a href="#privacy">Privacy</a></nav>
      <LandingCta className="lp-button small" newLabel="Open Aurea" />
    </header>

    <main>
      <section className="lp-hero lp-wrap">
        <div className="lp-hero-copy">
          <span className="lp-eyebrow">PERSONAL PLANNER</span>
          <h1>A calmer place for everything your day needs.</h1>
          <p>Plan your day, cook the week, write things down and look after yourself, all in one quiet planner that syncs between your phone and laptop.</p>
          <div className="lp-actions"><LandingCta className="lp-button" newLabel="Start planning, it’s free" /><a href="#inside">See what’s inside ↓</a></div>
          <p className="lp-fine">Free · No ads · iPhone, Android and desktop</p>
        </div>
        <div className="lp-card lp-preview" aria-hidden="true">
          <div className="lp-preview-head">
            <div><span className="lp-mini-eyebrow gold">TODAY</span><strong>Friday, December 4</strong><em>December: slow mornings, early nights</em></div>
            <small>2 of 6 done</small>
          </div>
          <div className="lp-two">
            <div>
              <span className="lp-mini-eyebrow">SCHEDULE</span>
              {schedule.map((item) => <div className="lp-slot" key={item.time}><time>{item.time}</time><i style={{ background: item.color }} /><span className={item.now ? "now" : ""}>{item.title}</span>{item.now && <em>Now</em>}</div>)}
              <div className="lp-checkin"><strong>How are you today?</strong><div><span>Okay</span><span className="on">Good</span><span>Great</span><small>7 h 30 sleep</small></div></div>
            </div>
            <div><span className="lp-mini-eyebrow">TO DO</span>{todos.map((todo) => <Todo key={todo.title} {...todo} />)}</div>
          </div>
        </div>
      </section>

      <section id="inside" className="lp-wrap lp-section">
        <div className="lp-intro"><span className="lp-eyebrow">WHAT’S INSIDE</span><h2>Six calm spaces, one planner.</h2><p>Everything connects: a meal with a time shows on your schedule, a book can open its own note, and a goal can fill in from a project’s progress.</p></div>
        <div className="lp-spaces">{spaces.map((space) => <article key={space.title} className="lp-card lp-space"><Icon name={space.icon} /><h3>{space.title}</h3><p>{space.text}</p></article>)}</div>
      </section>

      <section className="lp-band">
        <div className="lp-wrap lp-split">
          <div className="lp-split-copy"><span className="lp-eyebrow">KITCHEN</span><h2>Know what’s for dinner before 5pm.</h2><p>Plan the week in a few taps from your own recipes. Aurea adds up the ingredients, groups them by store and aisle, and keeps your staples one tap away.</p></div>
          <div className="lp-card lp-demo lp-two" aria-hidden="true">
            <div><span className="lp-mini-eyebrow">THIS WEEK</span><div className="lp-meals"><div style={{ background: "#f7ebe6" }}><b>Mon</b> · Lemon chicken orzo</div><div style={{ background: "#eef2e6" }}><b>Tue</b> · Miso salmon bowls</div><div style={{ background: "#f0ebfa" }}><b>Wed</b> · Leftovers</div><div style={{ background: "#f5f0dc" }}><b>Thu</b> · Tomato basil pasta</div></div></div>
            <div><span className="lp-mini-eyebrow">GROCERIES · BY STORE</span><p className="lp-store">Trader Joe’s</p><Todo title="Salmon fillets" meta="2 · Seafood" /><Todo title="Baby spinach" meta="1 bag · Produce" /><Todo title="White miso" meta="1 tub · Pantry" /></div>
          </div>
        </div>
      </section>

      <section className="lp-wrap lp-split reverse lp-section">
        <div className="lp-card lp-demo lp-two" aria-hidden="true">
          <div><span className="lp-mini-eyebrow">2026 GOALS</span>{[["Land a data analyst role", 62], ["Read 12 books", 75], ["Move 3 times a week", 48]].map(([title, value]) => <div className="lp-goal" key={title}><span>{title}</span><i><b style={{ width: `${value}%` }} /></i></div>)}</div>
          <div><span className="lp-mini-eyebrow">NOTEBOOK</span><div className="lp-note"><strong>Trip to Kyoto</strong><span>○ Book ryokan</span><span>✓ Rail pass</span><span>› Packing list</span></div></div>
        </div>
        <div className="lp-split-copy"><span className="lp-eyebrow">LIFE &amp; NOTEBOOK</span><h2>Room for the bigger picture.</h2><p>Set a word for the year and goals that fill in from your projects and routines. Track how you feel in a year of colored squares, keep a reading shelf, and never miss a birthday again.</p></div>
      </section>

      <section className="lp-wrap lp-section lp-little">
        <h2>And the little things that make it work</h2>
        <div className="lp-little-grid">{littleThings.map((item) => <div key={item.title} className="lp-little-item"><Icon name={item.icon} /><div><h3>{item.title}</h3><p>{item.text}</p></div></div>)}</div>
      </section>

      <section id="install" className="lp-band">
        <div className="lp-wrap">
          <div className="lp-intro"><span className="lp-eyebrow">INSTALL</span><h2>Install it like an app</h2><p>No app store needed. Aurea installs straight from your browser and opens full screen, like any other app.</p></div>
          <div className="lp-install">
            <article className="lp-card"><h3>iPhone &amp; iPad</h3><ol><li>Open Aurea in <strong>Safari</strong></li><li>Tap <strong>Share</strong></li><li>Tap <strong>Add to Home Screen</strong></li></ol></article>
            <article className="lp-card"><h3>Android</h3><ol><li>Open Aurea in <strong>Chrome</strong></li><li>Tap the <strong>⋮</strong> menu</li><li>Tap <strong>Install app</strong></li></ol></article>
            <article className="lp-card"><h3>Laptop</h3><ol><li>Open Aurea in your browser</li><li>In Chrome or Edge, click <strong>install</strong> in the address bar</li><li>Keep it in your dock</li></ol></article>
          </div>
        </div>
      </section>

      <section id="privacy" className="lp-wrap lp-section lp-closing">
        <div className="lp-split-copy"><span className="lp-eyebrow">PRIVACY</span><h2>Your planner is yours</h2><p>No ads. No tracking. Your data is never sold. Export a backup or delete your account any time, right from Settings.</p><Link href="/privacy">Read the privacy policy →</Link></div>
        <div className="lp-final"><h2>Give your day some breathing room.</h2><LandingCta className="lp-button light" newLabel="Open Aurea" /></div>
      </section>
    </main>

    <footer className="lp-footer lp-wrap">
      <span>© 2026 Aurea</span>
      <span className="lp-footer-links"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link>{SUPPORT_EMAIL && <a href={`mailto:${SUPPORT_EMAIL}`}>Contact</a>}</span>
    </footer>
  </div>;
}
