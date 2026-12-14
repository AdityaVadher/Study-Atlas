import { z } from "zod";

export const subjectsByGroup = {
  "CA Final": [
    [
      "Financial Reporting",
      "Advanced Financial Management",
      "Advanced Auditing, Assurance and Professional Ethics",
    ],
    [
      "Direct Tax Laws and International Taxation",
      "Indirect Tax Laws",
      "Integrated Business Solutions",
    ],
  ],
  "CA Intermediate": [
    ["Advanced Accounting", "Corporate and Other Laws", "Taxation"],
    [
      "Cost and Management Accounting",
      "Auditing and Ethics",
      "Financial Management and Strategic Management",
    ],
  ],
  "CA Foundation": [
    [
      "Accounting",
      "Business Laws",
      "Quantitative Aptitude",
      "Business Economics",
    ],
  ],
};
export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const groups = ["Group 1", "Group 2", "Both groups"] as const;
export const courses = [
  "CA Final",
  "CA Intermediate",
  "CA Foundation",
  "Other",
] as const;

export const planSchema = z
  .object({
    course: z.string().trim().min(1).max(80),
    group: z.enum(groups).nullable(),
    subjects: z.array(z.string().trim().min(1).max(100)).min(1).max(20),
    examDate: z.iso.date(),
    days: z.array(z.int().min(0).max(6)).min(1).max(7),
    start: z.iso.date(),
  })
  .refine((plan) => {
    const grouped =
      plan.course === "CA Final" || plan.course === "CA Intermediate";
    return (
      grouped === !!plan.group &&
      plan.start <= plan.examDate &&
      new Set(plan.days).size === plan.days.length &&
      new Set(plan.subjects.map((s) => s.toLowerCase())).size ===
        plan.subjects.length
    );
  });
export type StudyPlan = z.infer<typeof planSchema>;

export function todayInIndia(now = Date.now()) {
  return new Date(now + 330 * 60000).toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86400000;
}

export function examLabel(plan: StudyPlan) {
  const attempt = new Date(plan.examDate).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return [plan.course, plan.group, attempt].filter(Boolean).join(" · ");
}

// Rotate only on selected days, continuing across weeks even with a single revision day.
export function revisionSubject(plan: StudyPlan, date: string) {
  if (date < plan.start || date >= plan.examDate) return null;
  const elapsed = daysBetween(plan.start, date);
  const first = (new Date(plan.start).getUTCDay() + 6) % 7;
  if (!plan.days.includes((first + elapsed) % 7)) return null;
  let index = Math.floor(elapsed / 7) * plan.days.length;
  for (let offset = 0; offset < elapsed % 7; offset++) {
    if (plan.days.includes((first + offset) % 7)) index++;
  }
  return plan.subjects[index % plan.subjects.length];
}

export function upcomingRevision(plan: StudyPlan, today: string) {
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.parse(today) + i * 86400000)
      .toISOString()
      .slice(0, 10);
    const subject = revisionSubject(plan, date);
    if (subject)
      return {
        date,
        subject,
        label:
          i === 0 ? "Today" : weekdays[(new Date(date).getUTCDay() + 6) % 7],
      };
  }
  return null;
}

export function planStart(
  plan: StudyPlan,
  previous: StudyPlan | undefined,
  today: string,
) {
  if (
    !previous ||
    previous.course !== plan.course ||
    previous.group !== plan.group ||
    JSON.stringify(previous.days) !== JSON.stringify(plan.days) ||
    JSON.stringify(previous.subjects) !== JSON.stringify(plan.subjects) ||
    previous.examDate < today
  )
    return today;
  return previous.start;
}
