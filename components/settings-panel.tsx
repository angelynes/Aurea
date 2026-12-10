"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { resolvedTimeZone } from "@/lib/aurea/date";
import { CATEGORY_COLORS } from "@/lib/aurea/theme";
import { LegalLinks } from "@/components/legal-page";
import { APP_VERSION, SUPPORT_EMAIL } from "@/lib/site";
import { useAurea } from "./aurea-provider";
import type { Category, AureaState } from "@/lib/aurea/types";
import { AureaLogo } from "@/components/aurea-logo";

const SECTIONS = [
  { id: "you", label: "You" },
  { id: "day", label: "Your day" },
  { id: "reminders", label: "Reminders" },
  { id: "categories", label: "Categories" },
  { id: "calendars", label: "Calendars" },
  { id: "account", label: "Account & sync" },
  { id: "data", label: "Data & backup" },
  { id: "help", label: "Help" },
];

const TIME_ZONES = [
  ["auto", "Automatic (this device)"],
  ["America/Los_Angeles", "Pacific Time · Los Angeles"],
  ["America/Denver", "Mountain Time · Denver"],
  ["America/Chicago", "Central Time · Chicago"],
  ["America/New_York", "Eastern Time · New York"],
  ["Asia/Jakarta", "Western Indonesia Time · Jakarta"],
  ["UTC", "UTC"],
] as const;

function hourOptionLabel(hour: number) {
  const normalized = ((hour % 24) + 24) % 24;
  const date = new Date(2020, 0, 1, normalized, 0, 0, 0);
  const label = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(date);
  return hour >= 24 ? `${label} · next day` : label;
}

async function imageFileToAvatar(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Could not open image"));
      image.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) return reject(new Error("Canvas is unavailable"));
        const crop = Math.min(image.width, image.height);
        const sx = (image.width - crop) / 2;
        const sy = (image.height - crop) / 2;
        context.clearRect(0, 0, size, size);
        context.drawImage(image, sx, sy, crop, crop, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsPanel() {
  const {
    state,
    hydrated,
    updateSettings,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategory,
    importState,
    resetState,
    deleteAccount,
    clearImportedEvents,
    cloudConfigured,
    cloudStatus,
    cloudError,
    cloudEmail,
    sendMagicLink,
    verifyEmailOtp,
    signInWithProvider,
    signOutCloud,
    syncNow,
    googleCalendarConnected,
    connectGoogleCalendar,
    syncGoogleCalendar,
    disconnectGoogleCalendar,
    pushSupport,
    pushEnabled,
    enablePush,
    disablePush,
  } = useAurea();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [cloudMessage, setCloudMessage] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [pushBusy, setPushBusy] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState("");
  const [newCategory, setNewCategory] = useState({ name: "", color: "#B29CE4" });
  const [nameDraft, setNameDraft] = useState(state.settings.displayName);
  const [activeSection, setActiveSection] = useState("you");
  // On an iPhone/iPad Home Screen app, Google sign-in finishes in Safari instead of here,
  // so the email code comes first there.
  const [iosHomeScreen, setIosHomeScreen] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIosHomeScreen(standalone && ios);
  }, []);
  const importRef = useRef<HTMLInputElement>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (hydrated) setNameDraft(state.settings.displayName);
  }, [hydrated, state.settings.displayName]);

  // Highlight the section in view in the side index.
  useEffect(() => {
    if (!hydrated) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>(".st-section"));
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActiveSection((visible.target as HTMLElement).dataset.section ?? "you");
    }, { rootMargin: "-10% 0px -70% 0px" });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [hydrated]);

  if (!hydrated) return <div className="loading-screen"><span className="brand-mark"><AureaLogo size={36} />Aurea</span><p>Opening settings…</p></div>;

  async function enableNotifications() {
    if (!("Notification" in window)) { alert("This browser does not support notifications."); return; }
    const permission = await Notification.requestPermission();
    updateSettings({ notificationsEnabled: permission === "granted" });
  }

  async function togglePush() {
    setPushBusy(true);
    const result = pushEnabled ? await disablePush() : await enablePush();
    setPushMessage(result.message);
    setPushBusy(false);
  }

  const pushStatus = !cloudEmail
    ? "Sign in under Account & cloud sync to turn this on."
    : pushSupport === "needs-install"
      ? "On iPhone and iPad, add Aurea to your Home Screen first (Share → Add to Home Screen), then open it from there."
      : pushSupport === "not-configured"
        ? "Not set up on the server yet."
        : pushSupport === "unsupported"
          ? "This browser does not support push reminders."
          : pushEnabled ? "On for this device" : "Off for this device";

  async function confirmDeleteAccount() {
    const answer = window.prompt("This permanently deletes your Aurea account, your planner on every device, its backups and your reminder settings. It cannot be undone.\n\nTip: export a backup first if you want a copy.\n\nType DELETE to confirm.");
    if (answer?.trim().toUpperCase() !== "DELETE") return;
    const result = await deleteAccount();
    alert(result.message);
  }

  function feedbackLink() {
    const device = typeof navigator === "undefined" ? "" : navigator.userAgent;
    const body = `\n\n—\nAurea ${APP_VERSION}\nPage: Settings\nDevice: ${device}`;
    return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Aurea feedback")}&body=${encodeURIComponent(body)}`;
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aurea-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as AureaState;
      importState(parsed);
      alert("Aurea backup restored.");
    } catch {
      alert("That file does not look like a valid Aurea backup.");
    }
    event.target.value = "";
  }

  async function updateAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { alert("Choose an image file."); return; }
    try {
      const profileImage = await imageFileToAvatar(file);
      updateSettings({ profileImage });
    } catch {
      alert("Aurea could not process that image.");
    }
    event.target.value = "";
  }

  function addNewCategory(event: FormEvent) {
    event.preventDefault();
    const name = newCategory.name.trim();
    if (!name) return;
    addCategory({ name, color: newCategory.color });
    setNewCategory({ name: "", color: CATEGORY_COLORS[0] });
  }

  async function connectCloud(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    const result = await sendMagicLink(email.trim());
    setCloudMessage(result.message);
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !otp.trim()) return;
    const result = await verifyEmailOtp(email.trim(), otp.trim());
    setCloudMessage(result.message);
    if (result.ok) setOtp("");
  }

  function moveCategory(id: string, direction: -1 | 1) {
    const index = state.categories.findIndex((category) => category.id === id);
    const target = state.categories[index + direction];
    if (target) reorderCategory(id, target.id);
  }

  const settings = state.settings;
  const dayStartOptions = Array.from({ length: 24 }, (_, hour) => hour);
  const dayEndOptions = Array.from({ length: 47 - settings.dayStartHour }, (_, index) => settings.dayStartHour + 1 + index);
  const cloudLabel = cloudStatus === "synced" ? "Synced" : cloudStatus === "connecting" ? "Syncing…" : cloudStatus === "expired" ? "Sign-in expired" : cloudStatus === "error" ? "Needs attention" : "On this device only";
  const notificationsOn = settings.notificationsEnabled && typeof Notification !== "undefined" && Notification.permission === "granted";

  function saveName() {
    const displayName = nameDraft.trim() || "Profile";
    setNameDraft(displayName);
    if (displayName !== settings.displayName) updateSettings({ displayName, profileSetupComplete: true });
  }

  function jump(id: string) {
    setActiveSection(id);
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <div className="st-layout">
        <nav className="st-index" aria-label="Settings sections">
          <span className="st-index-label">SETTINGS</span>
          {SECTIONS.map((section) => <button key={section.id} type="button" className={activeSection === section.id ? "active" : ""} aria-current={activeSection === section.id ? "true" : undefined} onClick={() => jump(section.id)}>{section.label}</button>)}
          <span className="st-index-foot">Changes save as you go</span>
        </nav>

        <div className="st-main">
          <header className="st-header"><p className="mobile-brand"><AureaLogo size={24} />Aurea</p><h1>Settings</h1><p>Tune Aurea around how you actually plan.</p></header>

          <section id="settings-you" className="st-section" data-section="you">
            <h2>You</h2>
            <div className="st-profile">
              <button type="button" className="st-avatar" onClick={() => avatarRef.current?.click()} aria-label="Change profile photo">{settings.profileImage ? <img src={settings.profileImage} alt="" /> : <span>{(nameDraft || "P").slice(0, 1).toUpperCase()}</span>}</button>
              <span className="st-profile-copy"><strong>{settings.displayName}</strong><small>{cloudEmail ? `${cloudLabel} · ${cloudEmail}` : "Not signed in · saved on this device"}</small></span>
              <span className="st-profile-actions">{settings.profileImage && <button type="button" className="text-button" onClick={() => updateSettings({ profileImage: undefined })}>Remove photo</button>}<button type="button" className="st-pill-button" onClick={() => avatarRef.current?.click()}>{settings.profileImage ? "Change photo" : "Add photo"}</button></span>
              <input ref={avatarRef} hidden type="file" accept="image/*" onChange={updateAvatar} />
            </div>
            <label className="st-row"><span className="st-label">Name</span><input className="st-value-input" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} onBlur={saveName} onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} /></label>
          </section>

          <section id="settings-day" className="st-section" data-section="day">
            <h2>Your day</h2>
            <label className="st-row"><span className="st-label">Time zone<small>Now using {resolvedTimeZone(settings.timeZone)}. Pick a zone to stay on it when you travel.</small></span><select className="st-select" value={settings.timeZone} onChange={(event) => updateSettings({ timeZone: event.target.value })}>{TIME_ZONES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="st-row"><span className="st-label">Schedule shows<small>Pick a next-day hour to keep the day open past midnight.</small></span><span className="st-range"><select className="st-select" aria-label="Schedule starts" value={settings.dayStartHour} onChange={(event) => { const dayStartHour = Number(event.target.value); updateSettings({ dayStartHour, dayEndHour: settings.dayEndHour <= dayStartHour ? dayStartHour + 1 : settings.dayEndHour }); }}>{dayStartOptions.map((hour) => <option key={hour} value={hour}>{hourOptionLabel(hour)}</option>)}</select><span aria-hidden="true">–</span><select className="st-select" aria-label="Schedule ends" value={settings.dayEndHour} onChange={(event) => updateSettings({ dayEndHour: Number(event.target.value) })}>{dayEndOptions.map((hour) => <option key={hour} value={hour}>{hourOptionLabel(hour)}</option>)}</select></span></div>
            <label className="st-row"><span className="st-label">Evening review</span><input className="st-time" type="time" value={settings.eveningReviewTime} onChange={(event) => event.target.value && updateSettings({ eveningReviewTime: event.target.value })} /></label>
            <div className="st-row"><span className="st-label">Week starts on</span><span className="st-segment" role="radiogroup" aria-label="Week starts on"><button type="button" role="radio" aria-checked={!settings.weekStartsMonday} className={!settings.weekStartsMonday ? "on" : ""} onClick={() => updateSettings({ weekStartsMonday: false })}>Sunday</button><button type="button" role="radio" aria-checked={settings.weekStartsMonday} className={settings.weekStartsMonday ? "on" : ""} onClick={() => updateSettings({ weekStartsMonday: true })}>Monday</button></span></div>
                      <div className="st-row"><span className="st-label">Show cycle on Today<small>{settings.showCycleOnToday ? "Cycle day and a Period started button, above your check-in" : "Off. Your cycle stays private in Life › Cycle"}</small></span><button type="button" role="switch" aria-checked={Boolean(settings.showCycleOnToday)} aria-label="Show cycle on Today" className={`st-switch ${settings.showCycleOnToday ? "on" : ""}`} onClick={() => updateSettings({ showCycleOnToday: !settings.showCycleOnToday || undefined })}><span /></button></div>
          </section>

          <section id="settings-reminders" className="st-section" data-section="reminders">
            <h2>Reminders</h2>
            <div className="st-row"><span className="st-label">Notifications on this device<small>{typeof window !== "undefined" && "Notification" in window ? (Notification.permission === "denied" ? "Blocked in your browser settings" : notificationsOn ? "On while Aurea is open" : "Off") : "Not supported in this browser"}</small></span><button type="button" role="switch" aria-checked={notificationsOn} aria-label="Notifications on this device" className={`st-switch ${notificationsOn ? "on" : ""}`} onClick={() => notificationsOn ? updateSettings({ notificationsEnabled: false }) : enableNotifications()}><span /></button></div>
            <div className="st-row"><span className="st-label">Even when Aurea is closed<small>{pushStatus}</small></span><button type="button" role="switch" aria-checked={pushEnabled} aria-label="Reminders when Aurea is closed" className={`st-switch ${pushEnabled ? "on" : ""}`} onClick={togglePush} disabled={pushBusy || !cloudEmail || pushSupport !== "supported"}><span /></button></div>
            <div className="st-row"><span className="st-label">Check-in reminder<small>{settings.checkInReminder ? "Skipped once you’ve checked in that day" : "Off"}</small></span><span className="st-range">{settings.checkInReminder && <input className="st-time" type="time" aria-label="Check-in reminder time" value={settings.checkInReminder} onChange={(event) => event.target.value && updateSettings({ checkInReminder: event.target.value })} />}<button type="button" role="switch" aria-checked={Boolean(settings.checkInReminder)} aria-label="Check-in reminder" className={`st-switch ${settings.checkInReminder ? "on" : ""}`} onClick={() => updateSettings({ checkInReminder: settings.checkInReminder ? undefined : "21:00" })}><span /></button></span></div>
            {pushMessage && <p className="st-note">{pushMessage}</p>}
            <p className="st-note">Task and routine reminders are set on each item.</p>
          </section>

          <section id="settings-categories" className="st-section" data-section="categories">
            <h2>Categories</h2>
            {state.categories.map((category, index) => <CategoryRow key={category.id} category={category} first={index === 0} last={index === state.categories.length - 1} palette={CATEGORY_COLORS} onUpdate={updateCategory} onDelete={deleteCategory} onMove={moveCategory} />)}
            <form className="st-row st-add" onSubmit={addNewCategory}><input type="color" className="st-color" value={newCategory.color} aria-label="New category color" onChange={(event) => setNewCategory((current) => ({ ...current, color: event.target.value }))} /><input className="st-add-input" placeholder="＋ Add category" value={newCategory.name} onChange={(event) => setNewCategory((current) => ({ ...current, name: event.target.value }))} />{newCategory.name.trim() && <button className="st-pill-button" type="submit">Add</button>}</form>
          </section>

          <section id="settings-calendars" className="st-section" data-section="calendars">
            <h2>Calendars</h2>
            <div className="st-row"><span className="st-label">Google Calendar<small>{googleCalendarConnected ? "Connected · reads your main calendar" : "Read-only. Your tasks stay in Aurea."}</small></span>{googleCalendarConnected ? <span className="st-range"><button type="button" className="text-button" onClick={() => { disconnectGoogleCalendar(); setCalendarMessage("Google Calendar disconnected."); }}>Disconnect</button><button type="button" className="st-pill-button" onClick={async () => setCalendarMessage((await syncGoogleCalendar()).message)}>Sync now</button></span> : <button type="button" className="st-pill-button" onClick={async () => setCalendarMessage((await connectGoogleCalendar()).message)}>Connect</button>}</div>
            <div className="st-row"><span className="st-label">Apple Calendar<small>Import an .ics file from the Calendar page. Live Apple Calendar needs the iPhone app.</small></span><button type="button" className="text-button" onClick={() => { if (confirm("Remove imported .ics calendar events?")) clearImportedEvents("ics"); }}>Clear imported</button></div>
            {calendarMessage && <p className="st-note">{calendarMessage}</p>}
          </section>

          <section id="settings-account" className="st-section" data-section="account">
            <h2>Account &amp; sync</h2>
            {cloudConfigured ? cloudEmail ? <>
              <div className="st-row"><span className="st-label">{cloudEmail}<small>{cloudLabel}</small></span><span className="st-range">{cloudStatus === "expired" ? <button type="button" className="st-pill-button" onClick={signOutCloud}>Sign in again</button> : <><button type="button" className="text-button" onClick={signOutCloud}>Sign out</button><button type="button" className="st-pill-button" onClick={syncNow}>Sync now</button></>}</span></div>
              {cloudError && <p className="st-note error" role="alert">{cloudError}</p>}
            </> : <>
              {iosHomeScreen ? <>
                <div className="st-row"><span className="st-label">Sign in with an email code<small>On the Home Screen app, Google sign-in finishes in Safari instead of here. A code keeps you signed in right in this app. Use the same email as your Google account to get the same planner.</small></span></div>
                <div className="st-code-block">
                <form className="st-inline-form" onSubmit={connectCloud}><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" aria-label="Email" autoComplete="email" required /><button className="st-pill-button" type="submit">Send code</button></form>
                <form className="st-inline-form" onSubmit={verifyCode}><input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Code from your email" aria-label="Email code" /><button className="st-pill-button" type="submit" disabled={!email.trim() || !otp.trim()}>Verify</button></form>
                </div>
                <div className="st-row"><span className="st-label">Continue with Google<small>Works in Safari, but won’t sign in this Home Screen app.</small></span><button type="button" className="st-pill-button" onClick={async () => setCloudMessage((await signInWithProvider("google")).message)}>Open</button></div>
              </> : <>
              <div className="st-row"><span className="st-label">Keep your laptop and phone together<small>Sign in to sync your planner across devices.</small></span><button type="button" className="st-pill-button" onClick={async () => setCloudMessage((await signInWithProvider("google")).message)}>Continue with Google</button></div>
              <details className="st-details"><summary>Use an email code instead</summary>
                <p className="st-note">Most reliable when Aurea is on your iPhone Home Screen.</p>
                <form className="st-inline-form" onSubmit={connectCloud}><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" aria-label="Email" autoComplete="email" required /><button className="st-pill-button" type="submit">Send code</button></form>
                <form className="st-inline-form" onSubmit={verifyCode}><input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Code from your email" aria-label="Email code" /><button className="st-pill-button" type="submit" disabled={!email.trim() || !otp.trim()}>Verify</button></form>
              </details>
              </>}
              <p className="st-note">By signing in, you agree to the <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.</p>
              {(cloudMessage || cloudError) && <p className="st-note">{cloudMessage || cloudError}</p>}
            </> : <div className="st-row"><span className="st-label">Cloud sync isn’t set up<small>Add the Supabase environment variables in Vercel, then sign in here.</small></span><span className="st-muted">This device only</span></div>}
          </section>

          <section id="settings-data" className="st-section" data-section="data">
            <h2>Data &amp; backup</h2>
            <button type="button" className="st-row st-row-button" onClick={exportBackup}><span className="st-label">Export a backup<small>Downloads everything as one file</small></span><span className="st-chevron" aria-hidden="true">›</span></button>
            <button type="button" className="st-row st-row-button" onClick={() => importRef.current?.click()}><span className="st-label">Restore a backup</span><span className="st-chevron" aria-hidden="true">›</span></button>
            <input ref={importRef} hidden type="file" accept="application/json,.json" onChange={importBackup} />
            <div className="st-danger"><button type="button" className="text-button danger" onClick={() => { if (confirm("Reset Aurea to a blank planner? This removes your tasks, projects, routines, and imported calendar events.")) resetState(); }}>Reset Aurea</button>{cloudEmail && <button type="button" className="text-button danger" onClick={confirmDeleteAccount}>Delete my account</button>}</div>
          </section>

          <section id="settings-help" className="st-section" data-section="help">
            <h2>Help</h2>
            <a className="st-row st-row-button" href={feedbackLink()}><span className="st-label">Send feedback<small>Opens an email to {SUPPORT_EMAIL} with your app version filled in</small></span><span className="st-chevron" aria-hidden="true">›</span></a>
            <a className="st-row st-row-button" href="/#install"><span className="st-label">Install on your phone</span><span className="st-chevron" aria-hidden="true">›</span></a>
            {settings.welcomeDismissed && <button type="button" className="st-row st-row-button" onClick={() => updateSettings({ welcomeDismissed: false })}><span className="st-label">Show the getting-started steps again</span><span className="st-chevron" aria-hidden="true">›</span></button>}
            <p className="st-note">Aurea {APP_VERSION} · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
          </section>
        </div>
      </div>
      <LegalLinks />
    </>
  );
}

function CategoryRow({ category, first, last, palette, onUpdate, onDelete, onMove }: { category: Category; first: boolean; last: boolean; palette: string[]; onUpdate: (id: string, patch: Partial<Category>) => void; onDelete: (id: string) => void; onMove: (id: string, direction: -1 | 1) => void; }) {
  const [open, setOpen] = useState(false);
  return <div className={`st-category ${open ? "open" : ""}`}>
    <div className="st-row">
      <span className="st-dot" style={{ background: category.color }} aria-hidden="true" />
      <input className="st-category-name" value={category.name} aria-label="Category name" onChange={(event) => onUpdate(category.id, { name: event.target.value })} />
      <button type="button" className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Done" : "Edit"}</button>
    </div>
    {open && <div className="st-category-edit">
      <span className="st-swatches">{palette.map((color) => <button key={color} type="button" aria-label={`Color ${color}`} className={category.color.toLowerCase() === color.toLowerCase() ? "active" : ""} style={{ background: color }} onClick={() => onUpdate(category.id, { color })} />)}<input type="color" className="st-color" aria-label="Custom color" value={category.color} onChange={(event) => onUpdate(category.id, { color: event.target.value })} /></span>
      <span className="st-range"><button type="button" className="st-icon-button" disabled={first} aria-label="Move up" onClick={() => onMove(category.id, -1)}>↑</button><button type="button" className="st-icon-button" disabled={last} aria-label="Move down" onClick={() => onMove(category.id, 1)}>↓</button><button type="button" className="text-button danger" onClick={() => { if (confirm(`Delete ${category.name}? Tasks will remain, but without this category.`)) onDelete(category.id); }}>Delete</button></span>
    </div>}
  </div>;
}
