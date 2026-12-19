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
  /** Optional grouping shown as a tag and a filter, e.g. Work, Personal, Home, Travel. */
  area?: string;
  /** Optional cover photo (small data URL), with its crop. */
  photo?: string;
  photoPosition?: string;
  photoZoom?: number;
  status: "active" | "archived";
  /** Pinned projects sit at the top of the Projects grid. */
  pinned?: boolean;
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
  /** Caught from the Projects capture bar, waiting to be sorted into a project. */
  inbox?: boolean;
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
  /** Days a week to aim for. Missing means one per repeat day. */
  weeklyGoal?: number;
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
  /** "HH:MM" to be reminded to check in if you haven't yet that day. Unset = off. */
  checkInReminder?: string;
  notificationsEnabled: boolean;
  dayStartHour: number;
  dayEndHour: number;
  weekStartsMonday: boolean;
  /** "auto" uses the device time zone. Otherwise this is an IANA zone. */
  timeZone: string;
  /** Show cycle day and a "period started" button on Today. Off unless turned on in Settings. */
  showCycleOnToday?: boolean;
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
  /** "breakfast" | "lunch" | "dinner" | "snack", or a meal type you added, like "Dessert". */
  mealType?: string;
  /** A short line under the name, e.g. "Braised short ribs". */
  description?: string;
  /** Your own categories: "Korean", "Comfort food", "Meal prep"… */
  tags?: string[];
  favorite?: boolean;
  /** Small JPEG data URL, resized before saving. */
  photo?: string;
  /** CSS object-position for the photo, e.g. "50% 30%", so it crops where you chose. */
  photoPosition?: string;
  /** 1 = fit, up to 3 = zoomed in. */
  photoZoom?: number;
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

/** Something bought on a grocery run. */
export type BoughtItem = { name: string; amount?: string };

/** A trip to the shops, kept as a task so it shows on Today. */
export type GroceryRun = {
  id: string;
  taskId: string;
  storeId?: string;
  weekStart: string;
  /** What was ticked off and bought on this run. */
  items?: BoughtItem[];
};

/** A place you eat out. */
export type Restaurant = {
  id: string;
  name: string;
  cuisine?: string;
  /** Neighborhood, city or address. */
  area?: string;
  notes?: string;
  favorite?: boolean;
  createdAt: string;
  updatedAt: string;
};

/** One thing you ordered on a visit. */
export type DishOrder = { id: string; name: string; loved?: boolean; price?: string };

/** A meal at a restaurant: planned when its day is still ahead, eaten once it has come. */
export type RestaurantVisit = {
  id: string;
  restaurantId: string;
  date: string;
  slot?: MealSlot;
  time?: string;
  dishes: DishOrder[];
  note?: string;
  /** 0.5–5 stars in half steps, for a meal you had. */
  rating?: number;
  createdAt: string;
  updatedAt: string;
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
  /** Meal types you added besides Breakfast, Lunch, Dinner and Snack. */
  mealTypes?: string[];
  /** Your own names for Breakfast, Lunch, Dinner and Snack. */
  mealLabels?: Partial<Record<MealSlot, string>>;
  /** Built-in meals left out of the recipe meal choices. */
  hiddenMeals?: MealSlot[];
  restaurants?: Restaurant[];
  visits?: RestaurantVisit[];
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

export type LifeArea = "health" | "career" | "money" | "home" | "relationships" | "growth" | "fun";

export type LifeGoal = {
  id: string;
  year: number;
  title: string;
  area: LifeArea;
  /** Where progress comes from: a project's tasks, a routine's check-offs, the reading goal, or set by hand. */
  link?: { kind: "project" | "habit" | "reading"; id?: string };
  /** 0–100, used when the goal isn't linked. */
  progress?: number;
  createdAt: string;
};

export type LifeYear = {
  word?: string;
  /** "01".."12" -> the month's intention */
  intentions?: Record<string, string>;
  /** "Q1".."Q4" -> quarterly check-in notes */
  quarters?: Record<string, string>;
  readingGoal?: number;
};

export type CheckIn = {
  /** 1 Low · 2 Meh · 3 Okay · 4 Good · 5 Great */
  mood?: number;
  /** 1 Low · 2 Steady · 3 High */
  energy?: number;
  sleepMinutes?: number;
  /** "HH:MM" went to bed (often the evening before). */
  bedTime?: string;
  /** "HH:MM" woke up. */
  wakeTime?: string;
  water?: number;
  steps?: number;
  periodStarted?: boolean;
  /** ids of vitamins/meds taken */
  taken?: string[];
  line?: string;
  grateful?: string;
  /** The check-in card was closed with Done. */
  done?: boolean;
  updatedAt: string;
};

export type Workout = { id: string; date: string; type: string; minutes: number; feel?: string };

export type ShelfItem = {
  id: string;
  kind: "book" | "course" | "watch" | "listen";
  title: string;
  by?: string;
  status: "want" | "active" | "done";
  /** Pages for books, modules for courses. */
  total?: number;
  current?: number;
  finishedOn?: string;
  rating?: number;
  projectId?: string;
  noteId?: string;
  note?: string;
  createdAt: string;
};

export type ImportantDate = { id: string; title: string; month: number; day: number; note?: string; remindDays?: number };
export type BucketItem = { id: string; title: string; doneOn?: string; createdAt: string };
export type MonthMemory = { line?: string; photo?: string; photoPosition?: string; photoZoom?: number };

export type LifeState = {
  years: Record<string, LifeYear>;
  goals: LifeGoal[];
  checkins: Record<string, CheckIn>;
  vitamins: { id: string; name: string }[];
  workouts: Workout[];
  lowDayIdeas: string[];
  shelf: ShelfItem[];
  dates: ImportantDate[];
  bucket: BucketItem[];
  /** "YYYY-MM" -> one line and a photo */
  months: Record<string, MonthMemory>;
  /** Period tracker: one log per day. */
  cycle?: CycleState;
};

/** 0 None · 1 Spotting · 2 Light · 3 Medium · 4 Heavy */
export type CycleFlow = 0 | 1 | 2 | 3 | 4;

export type CycleDay = {
  flow?: CycleFlow;
  /** Symptom ids (built-in like "cramps", or the name of one of your own). */
  symptoms?: string[];
  /** 1–5 */
  energy?: number;
  /** Marked with "Period started", so a new period begins here even right after another. */
  started?: boolean;
};

export type CycleState = {
  /** "YYYY-MM-DD" -> that day's log */
  days: Record<string, CycleDay>;
  /** Symptoms you added yourself. */
  customSymptoms: string[];
};

export type HomeRoom = { id: string; name: string; color: string };

export type Chore = {
  id: string;
  name: string;
  roomId: string;
  /** Repeats every this many days (7 weekly, 30 monthly). */
  everyDays: number;
  /** "YYYY-MM-DD" it was last done. */
  lastDone?: string;
  showOnToday: boolean;
  createdAt: string;
};

/** One tick. `previous` is the last-done date before it, so an accidental tick can be undone. */
export type ChoreLog = { choreId: string; date: string; previous?: string };

export type HomeState = {
  rooms: HomeRoom[];
  chores: Chore[];
  history: ChoreLog[];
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
  /** Life: year planning, wellness check-ins, reading, dates and memories. */
  life?: LifeState;
  /** Home: rooms and cleaning chores. Groceries stay in kitchen. */
  home?: HomeState;
  /** Sync format of the app that saved this planner (see lib/aurea/sync.ts). */
  syncProtocol?: number;
  lastUpdatedAt: string;
};
