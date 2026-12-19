# Aurea widgets for iPhone and Mac

A small companion app, **Aurea Widgets**, plus widgets that read and update your Aurea planner.

**Home Screen and Mac desktop widget (small, medium, large, extra large).** Long-press it, choose **Edit Widget**, and pick what it shows:

| Show | What you get |
|---|---|
| Today overview | Date, progress, to-dos, what's next, routines and today's menu |
| To do | Today's tasks and overdue ones, with check-off circles |
| Schedule | What's on now (gold) and next: timed tasks, routines, meals, calendar events |
| Routines | Today's routines, tap to check off |
| Menu & groceries | Today's meals and this week's grocery list, tap to check off |

You can add the widget more than once, for example a medium Overview plus a small Groceries widget.

**Lock Screen widgets (iPhone).** *Aurea at a glance* shows how many tasks are left and what's next.

**Check off.** Tap a circle in the widget. It saves straight to your planner, and the web app picks up the change the next time it syncs.

**Quick add.** The **+** in a widget opens the app's add sheet. You can also say *"Hey Siri, add to Aurea Widgets"*, or use **Add to Aurea** in the Shortcuts app or on the Action button.

---

## One-time setup (about 15 minutes)

### 1. Let the widget talk to your planner (Supabase)
1. Open your Supabase project → **SQL Editor** → **New query**.
2. Paste in all of `supabase/widget.sql` from this repo and click **Run**. You can run it again later without harm.

This adds two small functions. One gives the widget a lighter copy of your planner (no photos). The other saves only what the widget changed, and only if no other device saved in between.

### 2. Add your publishable key
1. In Supabase, go to **Project Settings → API Keys** and copy the **Publishable key** (`sb_publishable_…`). It's the same value as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel.
2. Open `apple/Shared/AureaConfig.swift` and paste it in place of `PASTE_YOUR_PUBLISHABLE_KEY_HERE`.

### 3. Open the project in Xcode and sign it
1. Double-click `apple/AureaWidgets.xcodeproj`.
2. Click the blue **AureaWidgets** project at the top left, then under **Targets** pick **AureaApp** → **Signing & Capabilities**:
   - **Team:** choose *your name (Personal Team)*. If it's missing, use **Add an Account…** and sign in with your Apple ID.
   - **App Groups** should list `group.com.angelynes.aurea` with a tick.
3. Do the same for the **AureaWidgetExtension** target, with the same team and the same App Group.

> **If Xcode says the bundle ID isn't available,** change `com.angelynes.aurea` to something unique, such as `com.angelynes.aurea2`, in four places: AureaApp's Bundle Identifier, AureaWidgetExtension's Bundle Identifier (keep `.widget` on the end), the App Group in both targets, and `appGroup` in `AureaConfig.swift`. The App Group must be the same in all of them.

### 4. Put it on your iPhone
1. Plug in your iPhone and unlock it. Tap **Trust** if asked.
2. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**. It restarts.
3. In Xcode's top bar, choose the **AureaApp** scheme and your iPhone, then press **Run** (▶).
4. The first time, the iPhone may block the app. Go to **Settings → General → VPN & Device Management**, tap your Apple ID, then tap **Trust**. Press Run again.
5. In the app, sign in with your Aurea email. You'll get a 6-digit code by email.
6. Add the widgets: long-press the Home Screen → **Edit → Add Widget** → **Aurea Widgets**. For the Lock Screen, long-press it → **Customize** → **Lock Screen** → add **Aurea at a glance**.

### 5. Put it on your Mac
1. In Xcode's top bar, choose **My Mac** and press **Run**.
2. Sign in the same way.
3. Right-click the desktop → **Edit Widgets** → search **Aurea Widgets**. Drag it to the desktop, or into Notification Center.

---

## iPhone without re-running Xcode every week (SideStore)

SideStore re-signs the app on your iPhone every week, so you don't need Xcode or a cable.
Set up SideStore first (iloader on the Mac → SideStore (Stable), Developer Mode on, and the
WireGuard tunnel from SideStore → Settings → User Customizations). Then:

1. Finish steps 1–3 above (SQL, publishable key, your team on both targets).
2. In Xcode's top bar, choose the **AureaApp** scheme and **Any iOS Device (arm64)**, then
   **Product → Build** (⌘B).
3. **Product → Show Build Folder in Finder**, then open **Products → Debug-iphoneos**. You'll see **AureaApp**.
4. In Finder, make a new folder named exactly **Payload** (capital P) and drag a copy of **AureaApp** into it.
5. Right-click **Payload** → **Compress "Payload"**. Rename **Payload.zip** to **AureaWidgets.ipa** (choose **Use .ipa** when asked).
6. If you installed the app from Xcode before, delete it from the iPhone first.
7. AirDrop **AureaWidgets.ipa** to your iPhone and choose **SideStore**. Or, in SideStore, go to **My Apps → +** and pick the file.
8. Open Aurea Widgets, sign in, and add the widgets.

SideStore re-signs the app before the 7 days are up, as long as the WireGuard tunnel is on.
On a free Apple ID the app and its widget take 2 of your 3 active app slots (SideStore is the third).
When you change the code, repeat steps 2–7. SideStore keeps your sign-in.

## Good to know

- **Free Apple ID, 7-day limit.** Apps you install with a free account stop opening after 7 days, and the iPhone widgets stop updating too. To renew, plug in your iPhone and press **Run** in Xcode again. Your sign-in and widgets stay. A paid developer account ($99/year) removes the limit.
- **Updates aren't instant.** iOS and macOS decide when widgets refresh, usually every 15 to 30 minutes, and the widget moves "now" and "next" along between refreshes. Opening the app refreshes the widgets right away, and checking something off redraws them at once.
- **What it reads.** Tasks, routines, categories, settings, this week's meals and groceries, recipe names and ingredients, and calendar events from 2 days ago to 3 days ahead. Photos never leave Supabase.
- **Shared code.** `Shared/` is used by both the app and the widget. `PlannerToday.swift` copies the Today rules from `lib/aurea/date.ts` and `lib/aurea/kitchen.ts`. If you change which tasks show on Today in the web app, change it there too.

## Troubleshooting

| You see | Fix |
|---|---|
| Widget says "Open Aurea Widgets to sign in" after you signed in | The app and the widget aren't sharing storage. Check that both targets have the **same** App Group, ticked, and that it matches `AureaConfig.appGroup`. |
| "Run supabase/widget.sql in the Supabase SQL Editor first." | Do step 1. |
| "Add your Supabase key…" | Do step 2, then run again. |
| Mac asks whether Aurea can access data from other apps | Click **Allow**. It's the app and its widget sharing your sign-in. |
| Build error | Copy the first red error from Xcode's Issue navigator (the ⚠︎ tab) and send it to Claude. |
