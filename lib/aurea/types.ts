export type TaskStatus = "todo" | "in_progress" | "completed";
export type Recurrence = "none" | "daily" | "weekdays" | "weekends" | "weekly" | "monthly" | "yearly";
/** Aurea has a single look; kept so saved settings stay readable. */
export type ThemeId = "aurea";

export type Category = {
  id: string;
  name: string;
  color: string;
};

export type ProjectUpdate = {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
};

export type Project = {
  id: string;
  name: string;
  description?: string;
  /** Legacy freeform notes. Migrated to updates when possible. */
  notes?: string;
  updates?: ProjectUpdate[];
  color: string;
  status: "active" | "archived";
  createdAt: string;
};

export type TaskSubtask = {
  id: string;
  title: string;
};

export type Task = {
  id: string;
  title: string;
  notes?: string;
  subtasks?: TaskSubtask[];
  categoryId?: string;
  projectId?: string;
  status: TaskStatus;
  dueDate?: string;
  scheduledTime?: string;
  durationMinutes?: number;
  recurrence: Recurrence;
  recurrenceDays?: number[];
  recurrenceEndDate?: string;
  excludedDates?: string[];
  location?: string;
  travelTimeMinutes?: number;
  /** Legacy single reminder; kept in sync with the first entry of `reminders`. */
  reminderMinutes?: number;
  /** Minutes before the start for each reminder (0 = at start). */
  reminders?: number[];
  order?: number;
  completedAt?: string;
  completedDates?: string[];
  createdAt: string;
  updatedAt: string;
};

export type HabitSubtask = {
  id: string;
  title: string;
};

/**
 * A Aurea habit is a repeatable routine. The routine can contain a checklist of
 * subtasks (for example "Morning Routine" → water, skincare, vitamins).
 */
export type Habit = {
  id: string;
  name: string;
  /** Legacy field retained so older cloud states remain readable. */
  categoryId?: string;
  /** Legacy frequency retained for backwards compatibility. New routines use weekdays. */
  frequency: "daily" | "weekdays" | "weekly" | "custom";
  weekdays?: number[];
  scheduledTime?: string;
  durationMinutes?: number;
  /** Legacy single reminder; kept in sync with the first entry of `reminders`. */
  reminderMinutes?: number;
  /** Minutes before the start for each reminder (0 = at start). */
  reminders?: number[];
  color?: string;
  subtasks?: HabitSubtask[];
  recurrenceEndDate?: string;
  excludedDates?: string[];
  active: boolean;
  createdAt: string;
};

export type ExternalCalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  isAllDay?: boolean;
  calendarName?: string;
  location?: string;
  notes?: string;
  source: "apple" | "google" | "ics" | "sample";
};

export type AureaSettings = {
  displayName: string;
  profileImage?: string;
  profileSetupComplete: boolean;
  /** The welcome card on Today was dismissed (or the account already had tasks when it was added). */
  welcomeDismissed?: boolean;
  theme: ThemeId;
  eveningReviewTime: string;
  notificationsEnabled: boolean;
  dayStartHour: number;
  dayEndHour: number;
  weekStartsMonday: boolean;
  /** "auto" uses the device time zone. Otherwise this is an IANA zone. */
  timeZone: string;
};

export type WeeklyReviewNotes = {
  wins?: string;
  focus?: string;
  updatedAt?: string;
};

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type Aisle = "produce" | "meat" | "dairy" | "bakery" | "pantry" | "frozen" | "drinks" | "household" | "other";

export type RecipeIngredient = {
  id: string;
  name: string;
  /** Free text such as "500 g", "2 cups" or "1". */
  amount?: string;
};

export type RecipeStep = {
  id: string;
  text: string;
};

export type Recipe = {
  id: string;
  title: string;
  minutes?: number;
  serves?: number;
  mealType?: MealSlot;
  favorite?: boolean;
  /** Small JPEG data URL, resized before saving. */
  photo?: string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

/** One meal on the plan: a recipe, or just a name ("Leftovers", "Eat out"). */
export type PlannedMeal = {
  id: string;
  date: string;
  slot: MealSlot;
  recipeId?: string;
  title?: string;
  /** HH:mm. Meals with a time also show on Today's schedule and the Calendar. */
  time?: string;
  servings?: number;
  /** Added after the day had passed (a record of what was eaten), so it adds no groceries. */
  logged?: boolean;
  createdAt: string;
};

/** A grocery added by hand (meal ingredients are worked out from the plan). */
export type GroceryItem = {
  id: string;
  name: string;
  amount?: string;
  checked: boolean;
  createdAt: string;
};

export type GroceryStore = {
  id: string;
  name: string;
};

/** A planned trip to the shops, kept as a task so it shows on Today. */
export type GroceryRun = {
  id: string;
  taskId: string;
  storeId?: string;
  weekStart: string;
};

export type KitchenState = {
  recipes: Recipe[];
  meals: PlannedMeal[];
  groceries: GroceryItem[];
  stores: GroceryStore[];
  groceryRuns: GroceryRun[];
  staples: string[];
  /** week start -> keys of meal ingredients checked off that week */
  groceryChecks: Record<string, string[]>;
  /** week start -> keys of checked meal ingredients cleared from that week's list */
  groceryCleared: Record<string, string[]>;
  /** grocery key -> store id, remembered from the last time it was assigned */
  itemStores: Record<string, string>;
  /** grocery key -> aisle, when the person moved an item to another aisle */
  itemAisles: Record<string, Aisle>;
};

export type NoteFolder = {
  id: string;
  name: string;
  createdAt: string;
};

export type Note = {
  id: string;
  title: string;
  body: string;
  folderId?: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NotebookState = {
  folders: NoteFolder[];
  notes: Note[];
};

export type AureaState = {
  version: 6;
  categories: Category[];
  projects: Project[];
  tasks: Task[];
  habits: Habit[];
  habitCompletions: Record<string, string[]>;
  /** habit id -> date key -> completed subtask ids */
  habitSubtaskCompletions: Record<string, Record<string, string[]>>;
  /** task id -> occurrence key -> completed subtask ids. Non-recurring tasks use __task. */
  taskSubtaskCompletions: Record<string, Record<string, string[]>>;
  externalEvents: ExternalCalendarEvent[];
  settings: AureaSettings;
  /** Weekly review notes, keyed by the week's first day (YYYY-MM-DD). */
  weeklyReviews?: Record<string, WeeklyReviewNotes>;
  /** Meal plan, recipes and groceries. */
  kitchen?: KitchenState;
  /** Notebook folders and notes. */
  notebook?: NotebookState;
  /** Sync format of the app that saved this planner (see lib/aurea/sync.ts). */
  syncProtocol?: number;
  lastUpdatedAt: string;
};
