// Pure timetable generator: no I/O, so the rules are unit-tested in src/test/planner.test.ts.
// Dates are "YYYY-MM-DD" strings and are compared in UTC to stay timezone-independent.

export type PlanSubject = { id: string; examDate: string; importance: number };
export type PlanTopic = {
  id: string;
  subjectId: string;
  remainingHours: number;
  isPriority: boolean;
  /** 1 = easy, 2 = medium, 3 = hard. Medium when left out. */
  difficulty?: number;
};
export type PlanInput = {
  today: string;
  /** Available hours per weekday, Monday first. */
  weekdayHours: number[];
  subjects: PlanSubject[];
  topics: PlanTopic[];
  /** Hours already studied today, taken off today's available time. */
  usedToday?: number;
};
export type PlannedSession = {
  date: string;
  subjectId: string;
  topicId: string;
  hours: number;
  position: number;
};
export type PlanResult = {
  sessions: PlannedSession[];
  /** Hours that do not fit before the subject's exam. */
  unscheduled: { subjectId: string; hours: number }[];
};

const DAY_MS = 86_400_000;
const STEP = 0.5;
const BLOCK = 1;
const MAX_DAYS = 366;
const IMPORTANCE_WEIGHT: Record<number, number> = { 1: 1, 2: 1.5, 3: 2.25 };
const DIFFICULTY_WEIGHT: Record<number, number> = { 1: 0.8, 2: 1, 3: 1.3 };

/** Rest after a study session: 10 minutes after a full hour, 5 after a shorter one. */
export function breakMinutes(hours: number): number {
  return hours >= 1 ? 10 : 5;
}

const toUTC = (date: string): number => new Date(`${date}T00:00:00Z`).getTime();

export function addDays(date: string, days: number): string {
  return new Date(toUTC(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
}

/** Monday = 0 ... Sunday = 6 */
export function weekdayIndex(date: string): number {
  return (new Date(toUTC(date)).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

export function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const floorStep = (n: number) => Math.floor(n / STEP + 1e-9) * STEP;
const ceilStep = (n: number) => Math.ceil(n / STEP - 1e-9) * STEP;

export function buildPlan(input: PlanInput): PlanResult {
  const remaining = new Map<string, number>();
  for (const topic of input.topics) {
    const hours = ceilStep(Math.max(0, topic.remainingHours));
    if (hours > 0) remaining.set(topic.id, hours);
  }

  const subjects = input.subjects.filter((s) => diffDays(input.today, s.examDate) > 0);
  const topicsBySubject = new Map<string, PlanTopic[]>();
  for (const subject of input.subjects) {
    // Important topics first, then harder ones, otherwise the order the student entered them.
    const own = input.topics.filter((t) => t.subjectId === subject.id);
    const hardFirst = (list: PlanTopic[]) =>
      [...list].sort((a, b) => (b.difficulty ?? 2) - (a.difficulty ?? 2));
    topicsBySubject.set(subject.id, [
      ...hardFirst(own.filter((t) => t.isPriority)),
      ...hardFirst(own.filter((t) => !t.isPriority)),
    ]);
  }
  // Remaining hours with hard topics counting for more, so they get time earlier.
  const subjectLoad = (id: string) =>
    (topicsBySubject.get(id) ?? []).reduce(
      (sum, t) => sum + (remaining.get(t.id) ?? 0) * (DIFFICULTY_WEIGHT[t.difficulty ?? 2] ?? 1),
      0,
    );
  const subjectRemaining = (id: string) =>
    (topicsBySubject.get(id) ?? []).reduce((sum, t) => sum + (remaining.get(t.id) ?? 0), 0);

  const sessions: PlannedSession[] = [];
  const lastExam = subjects.reduce((max, s) => (s.examDate > max ? s.examDate : max), input.today);
  const horizon = Math.min(diffDays(input.today, lastExam), MAX_DAYS);

  for (let offset = 0; offset < horizon; offset++) {
    const date = addDays(input.today, offset);
    let capacity = input.weekdayHours[weekdayIndex(date)] ?? 0;
    if (offset === 0) capacity -= input.usedToday ?? 0;
    capacity = floorStep(Math.max(0, capacity));

    const blocksToday = new Map<string, number>();
    const daySessions: PlannedSession[] = [];

    while (capacity >= STEP) {
      let best: PlanSubject | undefined;
      let bestScore = 0;
      for (const subject of subjects) {
        const daysLeft = diffDays(date, subject.examDate);
        if (daysLeft <= 0) continue; // never study a subject on or after its exam day
        if (subjectRemaining(subject.id) <= 0) continue;
        const left = subjectLoad(subject.id);
        const weight = IMPORTANCE_WEIGHT[subject.importance] ?? 1.5;
        // Workload pressure: more (and harder) hours left and a closer exam push a subject up;
        // each block already given today halves it so the day stays varied.
        const score = ((weight * left) / daysLeft) * 0.5 ** (blocksToday.get(subject.id) ?? 0);
        if (score > bestScore) {
          best = subject;
          bestScore = score;
        }
      }
      if (!best) break;

      const topic = (topicsBySubject.get(best.id) ?? []).find((t) => (remaining.get(t.id) ?? 0) > 0);
      if (!topic) break;
      const left = remaining.get(topic.id) ?? 0;
      const hours = Math.min(BLOCK, capacity, left);
      remaining.set(topic.id, left - hours);
      capacity -= hours;
      blocksToday.set(best.id, (blocksToday.get(best.id) ?? 0) + 1);

      // Each block is its own session, so a large topic is split into short sittings.
      daySessions.push({
        date,
        subjectId: best.id,
        topicId: topic.id,
        hours,
        position: daySessions.length,
      });
    }
    sessions.push(...daySessions);
  }

  const unscheduled = input.subjects
    .map((s) => ({ subjectId: s.id, hours: subjectRemaining(s.id) }))
    .filter((u) => u.hours > 0);

  return { sessions, unscheduled };
}
