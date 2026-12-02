# Changelog
# Aurea V1.2.4

## Task subtasks

- Normal tasks now support a customizable subtask/checklist section.
- Subtasks can be added, renamed, removed, and checked independently.
- Today shows subtasks beneath unscheduled tasks and compact progress on scheduled cards.
- Project cards show subtasks and their progress.
- Completing every subtask completes the parent task; reopening a subtask reopens the parent task.
- Completing the parent task marks its subtasks complete for that occurrence.
- Duplicated tasks copy the subtask structure but start with fresh completion history.

## Project task ordering

- Tasks in each project Kanban column are now sorted by their saved order.
- Desktop users can drag a task onto another task to reorder it.
- Mobile users can use up/down controls on each project card.
- Moving between To Do / In Progress / Completed still works with drag-and-drop.

## Undated project backlog

- Project tasks may now intentionally have no date.
- The task editor includes an **Undated** control when a project is selected.
- Undated project tasks stay visible in Projects but do not appear on Today or Calendar.
- Standalone non-project tasks still receive a date so they cannot disappear from the planner.
- Project cards show an **Undated** badge when no date is assigned.

## Data / migration

- Planner state version is now 6.
- Task subtask completion state is stored inside the existing `public.app_state` JSON data.
- No Supabase SQL/database migration is required.
- Existing V1.2.x cloud/local state is normalized automatically.

# Aurea V1.2.2 — scheduling & polish pass

This patch adds the September 18 feedback items.

## Added

- Custom task durations using minutes, hours, or days.
- Custom routine/habit durations using minutes, hours, or days.
- Duplicate action for existing tasks.
- Duplicate action for existing routines/habits.
- Day timelines can extend into the next calendar day.
  - Day start can be any hour from 12 AM through 11 PM.
  - Day end can be any later hour, including any hour on the following day.
  - Example: Monday can display 12 AM Monday through 4 AM Tuesday.
  - Early Tuesday tasks/routines/calendar events appear in Monday's extended timeline when that window is enabled.
  - Next-day timeline labels are marked with `+1`.
- Longer task durations that cross midnight now auto-complete at the true end time instead of at midnight.

## Changed

- Suggested category palettes are now lighter, softer pastels across Lavender, Minimal, Blush, and Aqua.
- Existing categories using Aurea's old built-in palette colors migrate to the new lighter equivalents. Custom colors are left alone.
- Duration labels now understand multi-hour and multi-day values.
- Long duration time ranges show next-day offsets such as `11:00 PM - 1:00 AM (+1d)`.

## Fixed

- Profile picture controls now remove default button padding and force the image to fill a circular crop.
- Uploaded profile images are center-cropped to a square before syncing; the UI applies the final circular mask.
- Sidebar avatars use centered `object-fit: cover` cropping.

No database migration is required. All new behavior uses the existing `public.app_state` JSON state.

# Aurea V1.2.1

Small behavior and polish fixes from live testing.

- Scheduled **tasks** now auto-complete when their scheduled end time passes, using the Aurea account/device timezone setting. A task with no duration completes when its scheduled start time passes.
- Scheduled **habits/routines never auto-complete or auto-cross**. They still require a personal check.
- Removes the legacy project tagline `An all-in-one planner, with day-to-day tasks and project manager` from existing synced project descriptions. Project headers show only the description the user entered; otherwise the line stays empty.
- Profile photos are center-cropped and exported as a circular transparent PNG, and are also force-clipped to a circle in the UI.

No Supabase schema change is required.

# Aurea V1.2 — Planning, routines, calendar & personalization

## Today
- Scheduled task metadata now shows a readable start–end range and a separate duration label.
- Locations are clickable Google Maps links.
- Past scheduled items are crossed based on the time zone selected in Settings.
- Evening Review lists all unfinished tasks, supports multi-select, and can bulk move selected items to tomorrow, a chosen date, or keep them overdue.
- Task Status is hidden when there is no project; selecting a project exposes Status and defaults it to To Do.
- Habits are now independent repeatable routines with custom weekday repetition, subtasks, their own color, optional scheduled time, optional duration, and optional reminder.
- Scheduled routines remain in Habits and also appear on the timeline; both views share the same completion state.

## Calendar
- Google Calendar read-only sync beta added through Google OAuth.
- Existing `.ics` import remains for Apple Calendar exports and other calendars.
- Direct live Apple Calendar access is intentionally deferred to the native iPhone/iPad build because browser/PWA code cannot use iOS EventKit directly.

## Projects
- Project Notes became a timestamped update/comment history.
- Updates can be created, edited, and deleted.
- The project header now shows the user-entered description; if no description exists, it stays empty.

## Settings & account
- Supabase sessions remain persisted on the device.
- Added email OTP/code verification so installed Home Screen users can sign in without needing the email link to return to the PWA.
- Added Google and Apple OAuth buttons (provider setup required in Supabase).
- Added profile picture upload, resized locally before storage.
- Added four persistent themes: Lavender, Minimal, Blush, Aqua.
- Onboarding asks for name and theme.
- Category color suggestions change with the selected theme, while a custom color picker remains available.
- Added explicit time-zone selection including Pacific Time.

## Native app direction
- The web/PWA stays the Mac/browser version.
- A native iPhone/iPad companion is the next platform milestone; that is where direct Apple Calendar/EventKit access, native deep links, and stronger background notifications should live.

# Aurea V1.1 — Feedback fixes

## Today
- Compact progress strip; quote removed.
- Timeline uses exact minute positioning rather than grouping an event into its starting hour.
- Dragging into the timeline snaps to 15-minute increments.
- Scheduled tasks are draggable and can be dropped into Unscheduled.
- Scheduled one-off task deletion offers **Move to unscheduled today** or **Delete task**.
- Repeating task deletion offers **Delete this event only**, **Delete this & future**, or **Delete entire series**.
- New tasks default to no duration and no reminder. Status is only shown when editing an existing task.
- Location appears at the right of timeline cards. A **Notes** marker appears when notes are present.
- Repeat options: Daily, Weekdays, Weekends, Weekly/selected days, Monthly, Yearly.
- Habits use one weekday picker and support occurrence/future/series deletion.
- Unscheduled tasks can be reordered by drag on desktop and arrows on mobile.

## Projects
- Added Project Notes for progress updates.
- Added an Archived Projects section and Unarchive action.

## Settings
- Your Day settings are edited as a draft and saved together with one Save button.
- Manual cloud sync now sees the just-saved settings immediately.
- Categories can be moved up/down and deleted.

## Navigation
- Sidebar **+ New task** now opens the Today task composer.
