import "server-only";
import { planSchema } from "./study-plan";
import { aggregateStudyTime, istWeekStart, trackSubjectOptions } from "./study-time";

import { createSupabaseAdminClient } from "@/lib/supabase";
import type {
  AppSettings,
  PomodoroDaySummary,
  PomodoroSessionRecord,
  StudyDayRecord,
  StudyTaskRecord,
} from "@/lib/types";

type AppSettingRow = {
  key: keyof AppSettings;
  value: unknown;
};

type StudyDayRow = {
  user_id: string;
  date: string;
  target: string;
  studied: string;
  tasks: unknown;
  completed: boolean;
  rolled_from_date: string | null;
  updated_at: string;
};

type StoredStudyDaySetting = {
  key: string;
  value: StudyDayRecord;
  updated_at: string;
};

type PomodoroSessionRow = {
  id: string;
  user_id: string;
  intention: string | null;
  focus_minutes: number;
  break_minutes: number;
  completed_at: string;
};

type StudyTimeRow = { intention: string | null; focus_minutes: number; completed_at: string; subject?: string | null };

const defaultProductivitySettings: AppSettings = {
  dailyFocusMinutes: 120,
  weeklyReviewTarget: 25,
  weeklyPomodoroTarget: 10,
};

function getProductivityClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function normalizeTask(task: Partial<StudyTaskRecord>): StudyTaskRecord | null {
  const text = typeof task.text === "string" ? task.text.trim() : "";

  if (!text) {
    return null;
  }

  return {
    id: typeof task.id === "string" && task.id ? task.id : crypto.randomUUID(),
    text,
    completed: Boolean(task.completed),
    carriedFromDate: typeof task.carriedFromDate === "string" ? task.carriedFromDate : null,
    priority: task.priority === "important" ? "important" : "normal",
  };
}

function normalizeTasks(tasks: StudyTaskRecord[]) {
  return tasks
    .map((task) => normalizeTask(task))
    .filter((task): task is StudyTaskRecord => Boolean(task));
}

function toStudyDayRecord(row: StudyDayRow): StudyDayRecord {
  const rawTasks = Array.isArray(row.tasks) ? row.tasks : [];
  const tasks = rawTasks
    .map((task) => normalizeTask(task as Partial<StudyTaskRecord>))
    .filter((task): task is StudyTaskRecord => Boolean(task));

  if (tasks.length === 0 && row.target.trim()) {
    tasks.push({
      id: `legacy-${row.date}`,
      text: row.target.trim(),
      completed: Boolean(row.completed),
      carriedFromDate: row.rolled_from_date,
      priority: row.rolled_from_date ? "important" : "normal",
    });
  }

  return {
    date: row.date,
    target: row.target,
    studied: row.studied,
    completed: Boolean(row.completed),
    tasks,
    rolledFromDate: row.rolled_from_date,
    updatedAt: row.updated_at,
  };
}

// Keep legacy free-text intentions readable without a database migration.
const taskPrefix = "study-atlas:task:v1:";
function decodeIntention(value:string|null) {
  if (value?.startsWith(taskPrefix)) {
    try {
      const [date,id,intention] = JSON.parse(value.slice(taskPrefix.length));
      if ([date,id,intention].every(v=>typeof v==="string")) return {task:{date,id},intention};
    } catch { /* A legacy title can start with the prefix. */ }
  }
  return {intention:value};
}

function toPomodoroSessionRecord(row: PomodoroSessionRow): PomodoroSessionRecord {
  return {
    id: row.id,
    ...decodeIntention(row.intention),
    focusMinutes: row.focus_minutes,
    breakMinutes: row.break_minutes,
    completedAt: row.completed_at,
  };
}

function isMissingSubjectColumn(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === "PGRST204" || error?.code === "42703";
}

function localDateKey(isoDate: string) {
  return new Date(Date.parse(isoDate)+330*60000).toISOString().slice(0,10);
}

function nextDateKey(date: string) {
  const nextDate = new Date(`${date}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return nextDate.toISOString().slice(0, 10);
}

function isMissingStudyDaysTable(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

function studyDaySettingKey(date: string) {
  return `studyDay:${date}`;
}

function studyDayRecordFromPayload(value: unknown, key: string, updatedAt: string): StudyDayRecord | null {
  const date = key.replace(/^studyDay:/, "");
  const record = value as Partial<StudyDayRecord> | null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !record) {
    return null;
  }

  return {
    date,
    target: typeof record.target === "string" ? record.target : "",
    studied: typeof record.studied === "string" ? record.studied : "",
    completed: Boolean(record.completed),
    tasks: Array.isArray(record.tasks) ? normalizeTasks(record.tasks as StudyTaskRecord[]) : [],
    rolledFromDate: typeof record.rolledFromDate === "string" ? record.rolledFromDate : null,
    updatedAt,
  };
}

async function listStudyDaysFromSettings(userId: string, startDate: string, endDate: string) {
  const supabase = getProductivityClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("key,value,updated_at")
    .eq("user_id", userId)
    .gte("key", studyDaySettingKey(startDate))
    .lte("key", studyDaySettingKey(endDate))
    .order("key", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as StoredStudyDaySetting[])
    .map((row) => studyDayRecordFromPayload(row.value, row.key, row.updated_at))
    .filter((day): day is StudyDayRecord => Boolean(day))
    .filter((day) => day.date >= startDate && day.date <= endDate);
}

export async function getSupabaseAppSettings(userId: string): Promise<AppSettings> {
  const supabase = getProductivityClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("key,value")
    .eq("user_id", userId)
    .in("key", ["dailyFocusMinutes", "weeklyFocusHours", "monthlyFocusHours", "weeklyReviewTarget", "weeklyPomodoroTarget", "studyPlan"]);

  if (error) throw new Error(error.message);

  const values = new Map(((data ?? []) as AppSettingRow[]).map(row => [row.key, row.value]));
  const plan = planSchema.safeParse(values.get("studyPlan"));
  return {
    weeklyFocusHours: Number(values.get("weeklyFocusHours")) || 0,
    monthlyFocusHours: Number(values.get("monthlyFocusHours")) || 0,
    dailyFocusMinutes: Number(values.get("dailyFocusMinutes")) || defaultProductivitySettings.dailyFocusMinutes,
    weeklyReviewTarget: Number(values.get("weeklyReviewTarget")) || defaultProductivitySettings.weeklyReviewTarget,
    weeklyPomodoroTarget: Number(values.get("weeklyPomodoroTarget")) || defaultProductivitySettings.weeklyPomodoroTarget,
    ...(plan.success ? { studyPlan: plan.data } : {}),
  };
}

export async function updateSupabaseAppSettings(userId: string, input: Partial<AppSettings>): Promise<AppSettings> {
  const updatedAt = new Date().toISOString();
  const rows = Object.entries(input).map(([key, value]) => ({
    user_id: userId,
    key,
    value,
    updated_at: updatedAt,
  }));
  const supabase = getProductivityClient();
  const { error } = await supabase
    .from("app_settings")
    .upsert(rows, { onConflict: "user_id,key" });

  if (error) {
    throw new Error(error.message);
  }

  return getSupabaseAppSettings(userId);
}

export async function listSupabaseStudyDays(userId: string, startDate: string, endDate: string): Promise<StudyDayRecord[]> {
  const supabase = getProductivityClient();
  const { data, error } = await supabase
    .from("study_days")
    .select("user_id,date,target,studied,tasks,completed,rolled_from_date,updated_at")
    .eq("user_id", userId)
    .gte("date", startDate)
    .lte("date", endDate)
    .order("date", { ascending: true });

  if (error) {
    if (isMissingStudyDaysTable(error)) {
      return listStudyDaysFromSettings(userId, startDate, endDate);
    }
    throw new Error(error.message);
  }

  return ((data ?? []) as StudyDayRow[]).map(toStudyDayRecord);
}

export async function upsertSupabaseStudyDay(input: {
  userId: string;
  date: string;
  tasks: StudyTaskRecord[];
  expected?: string | null;
}): Promise<StudyDayRecord> {
  const client = getProductivityClient();
  const {userId, date, expected} = input;
  const tasks = normalizeTasks(input.tasks);
  const changes = {
    target: tasks.map(task => task.text).join("\n"),
    tasks,
    completed: tasks.length > 0 && tasks.every(task => task.completed),
    updated_at: new Date().toISOString(),
  };
  const conflict = () => new Error("Plan changed on another device. Reload and try again.");
  const table = client.from("study_days");
  const row = {user_id:userId, date, ...changes};
  // Compare at write time. Null means the planner saw no existing day.
  const write = expected === undefined ? table.upsert(row, {onConflict:"user_id,date"})
    : expected === null ? table.insert(row)
    : table.update(changes).eq("user_id",userId).eq("date",date).eq("updated_at",expected);
  const {data,error} = await write.select().maybeSingle();
  if (!isMissingStudyDaysTable(error)) {
    if (error?.code === "23505" || (!error && !data)) throw conflict();
    if (error) throw new Error(error.message);
    return toStudyDayRecord(data as StudyDayRow);
  }

  // Older installations keep the entire record in a single settings value.
  const key = studyDaySettingKey(date);
  const previous = (await listStudyDaysFromSettings(userId,date,date))[0];
  const version = previous?.updatedAt ?? null;
  if (expected !== undefined && expected !== version) throw conflict();
  const value: StudyDayRecord = {
    date, tasks, target:changes.target, completed:changes.completed,
    studied: previous?.studied ?? "", rolledFromDate:previous?.rolledFromDate ?? null,
    updatedAt: changes.updated_at,
  };
  const settings = client.from("app_settings");
  const payload = {value, updated_at:value.updatedAt};
  const save = version === null ? settings.insert({user_id:userId,key,...payload})
    : settings.update(payload).eq("user_id",userId).eq("key",key).eq("updated_at",version);
  const result = await save.select("updated_at").maybeSingle();
  if (result.error?.code === "23505") throw conflict();
  if (result.error) throw new Error(result.error.message);
  if (!result.data) throw conflict();
  return {...value, updatedAt:result.data.updated_at};
}

export async function insertSupabasePomodoroSession(input: {
  task?: PomodoroSessionRecord["task"];
  sessionId?: string;
  completedAt?: string;
  userId: string;
  intention: string | null;
  /** Paper key from resolveFocusSubject; null or absent when the session has no paper. */
  subject?: string | null;
  focusMinutes: number;
  breakMinutes: number;
}) {
  const supabase = getProductivityClient();
  const row = {
    id: input.sessionId ?? crypto.randomUUID(),
    user_id: input.userId,
    intention: input.task
      ? taskPrefix + JSON.stringify([input.task.date,input.task.id,input.intention ?? ""])
      : input.intention?.trim() || null,
    focus_minutes: input.focusMinutes,
    break_minutes: input.breakMinutes,
    completed_at: input.completedAt ?? new Date().toISOString(),
  };
  let { error } = await supabase.from("pomodoro_sessions").insert(input.subject ? { ...row, subject: input.subject } : row);
  // Until 202612170003_focus_session_subject.sql is applied, save the session without its paper.
  if (input.subject && isMissingSubjectColumn(error)) {
    ({ error } = await supabase.from("pomodoro_sessions").insert(row));
  }

  // A response can be lost after the insert commits. Verify ownership before acknowledging a replay.
  if (error?.code === "23505" && input.sessionId) {
    const { data } = await supabase.from("pomodoro_sessions")
      .select("id").eq("id", input.sessionId).eq("user_id", input.userId).maybeSingle();
    if (data) return;
  }

  if (error) {
    throw new Error(error.message);
  }
}

export async function listSupabasePomodoroSessions(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<PomodoroSessionRecord[]> {
  const rows = await listSupabasePomodoroSessionRows(userId, startDate, endDate);
  return rows.map(toPomodoroSessionRecord);
}

export function summarizePomodoroDays(rows: PomodoroSessionRecord[]): PomodoroDaySummary[] {
  const summaries = new Map<string, PomodoroDaySummary>();
  for (const row of rows) {
    const date = localDateKey(row.completedAt);
    const current = summaries.get(date) ?? { date, sessions: 0, minutes: 0 };
    current.sessions += 1;
    current.minutes += row.focusMinutes;
    summaries.set(date, current);
  }
  return Array.from(summaries.values()).sort((a, b) => a.date.localeCompare(b.date));
}

const pageSize = 500;

export async function getSupabasePomodoroTotals(userId: string) {
  const supabase = getProductivityClient();
  let sessions = 0;
  let minutes = 0;
  while (true) {
    const { data, error } = await supabase.from("pomodoro_sessions")
      .select("focus_minutes")
      .eq("user_id", userId)
      .order("completed_at")
      .order("id")
      .range(sessions, sessions + pageSize - 1);
    if (error) throw new Error(error.message);
    sessions += data.length;
    for (const row of data) minutes += row.focus_minutes;
    if (data.length < pageSize) return { sessions, minutes };
  }
}

async function listSupabasePomodoroSessionRows(userId: string, startDate: string, endDate: string) {
  const supabase = getProductivityClient();
  const rows: PomodoroSessionRow[] = [];
  while (true) {
    const { data, error } = await supabase.from("pomodoro_sessions")
      .select("id,user_id,intention,focus_minutes,break_minutes,completed_at")
      .eq("user_id", userId)
      .gte("completed_at", startDate + "T00:00:00+05:30")
      .lt("completed_at", nextDateKey(endDate) + "T00:00:00+05:30")
      .order("completed_at")
      .order("id")
      .range(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

/** Focus minutes per paper key, in total and this IST week, for the named Course Track papers. */
export async function getSupabaseStudyTimeByPaper(userId: string, paperNames: string[]) {
  const supabase = getProductivityClient();
  const rows: StudyTimeRow[] = [];
  let withSubject = true;
  while (true) {
    const { data, error } = await supabase.from("pomodoro_sessions")
      .select(withSubject ? "intention,focus_minutes,completed_at,subject" : "intention,focus_minutes,completed_at")
      .eq("user_id", userId)
      .order("completed_at")
      .order("id")
      .range(rows.length, rows.length + pageSize - 1);
    if (withSubject && isMissingSubjectColumn(error)) {
      // The migration is not applied yet: match sessions by title only.
      withSubject = false;
      rows.length = 0;
      continue;
    }
    if (error) throw new Error(error.message);
    const page = data as unknown as StudyTimeRow[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return aggregateStudyTime(
    rows.map(row => ({
      subject: row.subject,
      intention: decodeIntention(row.intention).intention,
      focusMinutes: row.focus_minutes,
      completedAt: row.completed_at,
    })),
    trackSubjectOptions(paperNames),
    istWeekStart(new Date()),
  );
}
