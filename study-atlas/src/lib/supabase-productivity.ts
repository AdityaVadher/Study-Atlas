import "server-only";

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
  value: number | string | null;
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
      id: crypto.randomUUID(),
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

function toPomodoroSessionRecord(row: PomodoroSessionRow): PomodoroSessionRecord {
  return {
    id: row.id,
    intention: row.intention,
    focusMinutes: row.focus_minutes,
    breakMinutes: row.break_minutes,
    completedAt: row.completed_at,
  };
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
  return error?.code === "PGRST205" || error?.message?.includes("study_days");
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
    .like("key", "studyDay:%")
    .order("key", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as StoredStudyDaySetting[])
    .map((row) => studyDayRecordFromPayload(row.value, row.key, row.updated_at))
    .filter((day): day is StudyDayRecord => Boolean(day))
    .filter((day) => day.date >= startDate && day.date <= endDate);
}

async function upsertStudyDayInSettings(input: {
  userId: string;
  date: string;
  tasks: StudyTaskRecord[];
  updatedAt: string;
  rolledFromDate?: string | null;
  studied?: string;
}) {
  const supabase = getProductivityClient();
  const tasks = normalizeTasks(input.tasks);
  const record: StudyDayRecord = {
    date: input.date,
    target: tasks.map((task) => task.text).join("\n"),
    studied: input.studied ?? "",
    completed: tasks.length > 0 && tasks.every((task) => task.completed),
    tasks,
    rolledFromDate: input.rolledFromDate ?? null,
    updatedAt: input.updatedAt,
  };
  const { error } = await supabase.from("app_settings").upsert(
    {
      user_id: input.userId,
      key: studyDaySettingKey(input.date),
      value: record,
      updated_at: input.updatedAt,
    },
    { onConflict: "user_id,key" },
  );

  if (error) {
    throw new Error(error.message);
  }

  return record;
}

export async function getSupabaseAppSettings(userId: string): Promise<AppSettings> {
  const supabase = getProductivityClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("key,value")
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  const values = new Map(
    ((data ?? []) as AppSettingRow[]).map((row) => [row.key, Number(row.value)]),
  );

  return {
    dailyFocusMinutes: values.get("dailyFocusMinutes") || defaultProductivitySettings.dailyFocusMinutes,
    weeklyReviewTarget: values.get("weeklyReviewTarget") || defaultProductivitySettings.weeklyReviewTarget,
    weeklyPomodoroTarget: values.get("weeklyPomodoroTarget") || defaultProductivitySettings.weeklyPomodoroTarget,
  };
}

export async function updateSupabaseAppSettings(userId: string, input: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSupabaseAppSettings(userId);
  const next: AppSettings = {
    dailyFocusMinutes: input.dailyFocusMinutes ?? current.dailyFocusMinutes,
    weeklyReviewTarget: input.weeklyReviewTarget ?? current.weeklyReviewTarget,
    weeklyPomodoroTarget: input.weeklyPomodoroTarget ?? current.weeklyPomodoroTarget,
  };
  const updatedAt = new Date().toISOString();
  const rows = Object.entries(next).map(([key, value]) => ({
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

  return next;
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
}): Promise<StudyDayRecord> {
  const supabase = getProductivityClient();
  const updatedAt = new Date().toISOString();
  const tasks = normalizeTasks(input.tasks);
  const completed = tasks.length > 0 && tasks.every((task) => task.completed);

  const { error } = await supabase.from("study_days").upsert(
    {
      user_id: input.userId,
      date: input.date,
      target: tasks.map((task) => task.text).join("\n"),
      studied: "",
      tasks,
      completed,
      rolled_from_date: null,
      updated_at: updatedAt,
    },
    { onConflict: "user_id,date" },
  );

  if (error) {
    if (isMissingStudyDaysTable(error)) {
      const saved = await upsertStudyDayInSettings({
        userId: input.userId,
        date: input.date,
        tasks,
        updatedAt,
      });
      await syncCarryForwardTasks({ userId: input.userId, date: input.date, tasks, updatedAt, useSettingsStore: true });
      return saved;
    }
    throw new Error(error.message);
  }

  await syncCarryForwardTasks({ userId: input.userId, date: input.date, tasks, updatedAt });

  const { data: saved, error: savedError } = await supabase
    .from("study_days")
    .select("user_id,date,target,studied,tasks,completed,rolled_from_date,updated_at")
    .eq("user_id", input.userId)
    .eq("date", input.date)
    .single();

  if (savedError || !saved) {
    throw new Error(savedError?.message ?? "The study day could not be saved.");
  }

  return toStudyDayRecord(saved as StudyDayRow);
}

async function syncCarryForwardTasks(input: {
  userId: string;
  date: string;
  tasks: StudyTaskRecord[];
  updatedAt: string;
  useSettingsStore?: boolean;
}) {
  if (input.useSettingsStore) {
    const tomorrow = nextDateKey(input.date);
    const unfinishedCarryForwardTasks = input.tasks
      .filter((task) => !task.completed)
      .map((task) => ({
        id: crypto.randomUUID(),
        text: task.text,
        completed: false,
        carriedFromDate: input.date,
        priority: "important" as const,
      }));

    if (unfinishedCarryForwardTasks.length > 0) {
      await upsertStudyDayInSettings({
        userId: input.userId,
        date: tomorrow,
        tasks: unfinishedCarryForwardTasks,
        updatedAt: input.updatedAt,
        rolledFromDate: input.date,
      });
    }

    return;
  }

  const supabase = getProductivityClient();
  const tomorrow = nextDateKey(input.date);
  const unfinishedCarryForwardTasks = input.tasks
    .filter((task) => !task.completed)
    .map((task) => ({
      id: crypto.randomUUID(),
      text: task.text,
      completed: false,
      carriedFromDate: input.date,
      priority: "important" as const,
    }));

  const { data: nextDay, error: nextDayError } = await supabase
    .from("study_days")
    .select("user_id,date,target,studied,tasks,completed,rolled_from_date,updated_at")
    .eq("user_id", input.userId)
    .eq("date", tomorrow)
    .maybeSingle();

  if (nextDayError) {
    throw new Error(nextDayError.message);
  }

  const existingNextDay = nextDay ? toStudyDayRecord(nextDay as StudyDayRow) : null;
  const keptNextTasks = (existingNextDay?.tasks ?? []).filter((task) => task.carriedFromDate !== input.date);

  if (unfinishedCarryForwardTasks.length > 0) {
    const mergedNextTasks = [...unfinishedCarryForwardTasks, ...keptNextTasks];
    const { error } = await supabase.from("study_days").upsert(
      {
        user_id: input.userId,
        date: tomorrow,
        target: mergedNextTasks.map((task) => task.text).join("\n"),
        studied: existingNextDay?.studied ?? "",
        tasks: mergedNextTasks,
        completed: false,
        rolled_from_date: input.date,
        updated_at: input.updatedAt,
      },
      { onConflict: "user_id,date" },
    );

    if (error) {
      throw new Error(error.message);
    }

    return;
  }

  if (!existingNextDay) {
    return;
  }

  if (keptNextTasks.length === 0 && !existingNextDay.studied.trim()) {
    const { error } = await supabase
      .from("study_days")
      .delete()
      .eq("user_id", input.userId)
      .eq("date", tomorrow)
      .eq("rolled_from_date", input.date);

    if (error) {
      throw new Error(error.message);
    }

    return;
  }

  if (keptNextTasks.length !== existingNextDay.tasks.length) {
    const { error } = await supabase
      .from("study_days")
      .update({
        target: keptNextTasks.map((task) => task.text).join("\n"),
        tasks: keptNextTasks,
        completed: keptNextTasks.length > 0 && keptNextTasks.every((task) => task.completed),
        updated_at: input.updatedAt,
      })
      .eq("user_id", input.userId)
      .eq("date", tomorrow);

    if (error) {
      throw new Error(error.message);
    }
  }
}

export async function insertSupabasePomodoroSession(input: {
  sessionId?: string;
  completedAt?: string;
  userId: string;
  intention: string | null;
  focusMinutes: number;
  breakMinutes: number;
}) {
  const supabase = getProductivityClient();
  const { error } = await supabase.from("pomodoro_sessions").insert({
    id: input.sessionId ?? crypto.randomUUID(),
    user_id: input.userId,
    intention: input.intention?.trim() || null,
    focus_minutes: input.focusMinutes,
    break_minutes: input.breakMinutes,
    completed_at: input.completedAt ?? new Date().toISOString(),
  });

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
