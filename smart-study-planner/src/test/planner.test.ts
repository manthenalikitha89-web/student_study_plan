import { describe, expect, it } from "vitest";

import { breakMinutes, buildPlan, type PlanInput } from "@/lib/planner";

const base: PlanInput = {
  today: "2026-12-21", // a Monday
  weekdayHours: [2, 2, 2, 2, 2, 4, 4],
  subjects: [
    { id: "math", examDate: "2026-12-24", importance: 2 },
    { id: "bio", examDate: "2027-01-10", importance: 2 },
  ],
  topics: [
    { id: "m1", subjectId: "math", remainingHours: 2, isPriority: false },
    { id: "m2", subjectId: "math", remainingHours: 2, isPriority: true },
    { id: "b1", subjectId: "bio", remainingHours: 4, isPriority: false },
  ],
};

const hoursOn = (plan: ReturnType<typeof buildPlan>, date: string) =>
  plan.sessions.filter((s) => s.date === date).reduce((sum, s) => sum + s.hours, 0);

describe("buildPlan", () => {
  it("never plans more than the available hours of a day", () => {
    const plan = buildPlan(base);
    const dates = [...new Set(plan.sessions.map((s) => s.date))];
    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) expect(hoursOn(plan, date)).toBeLessThanOrEqual(4);
    expect(hoursOn(plan, "2026-12-21")).toBe(2);
  });

  it("never plans a subject on or after its exam day", () => {
    const plan = buildPlan(base);
    for (const s of plan.sessions.filter((x) => x.subjectId === "math")) {
      expect(s.date < "2026-12-24").toBe(true);
    }
  });

  it("plans every pending hour when there is enough time", () => {
    const plan = buildPlan(base);
    expect(plan.unscheduled).toEqual([]);
    expect(plan.sessions.reduce((sum, s) => sum + s.hours, 0)).toBe(8);
  });

  it("starts with the subject whose exam is closest", () => {
    const plan = buildPlan(base);
    expect(plan.sessions[0]?.subjectId).toBe("math");
  });

  it("schedules important topics before the other topics of a subject", () => {
    const plan = buildPlan(base);
    const math = plan.sessions.filter((s) => s.subjectId === "math");
    const firstOther = math.findIndex((s) => s.topicId === "m1");
    const lastImportant = math.map((s) => s.topicId).lastIndexOf("m2");
    expect(math[0]?.topicId).toBe("m2");
    expect(lastImportant).toBeLessThan(firstOther);
  });

  it("skips finished topics and takes today's studied hours off today", () => {
    const plan = buildPlan({
      ...base,
      usedToday: 2,
      topics: base.topics.map((t) => (t.id === "m1" ? { ...t, remainingHours: 0 } : t)),
    });
    expect(plan.sessions.some((s) => s.topicId === "m1")).toBe(false);
    expect(hoursOn(plan, "2026-12-21")).toBe(0);
  });

  it("reports hours that do not fit before the exam", () => {
    const plan = buildPlan({
      ...base,
      topics: [{ id: "m1", subjectId: "math", remainingHours: 10, isPriority: false }],
    });
    // Mon, Tue, Wed at 2h each = 6h before the exam on Thursday
    expect(plan.sessions.reduce((sum, s) => sum + s.hours, 0)).toBe(6);
    expect(plan.unscheduled).toEqual([{ subjectId: "math", hours: 4 }]);
  });

  it("divides a large topic into sessions of at most one hour", () => {
    const plan = buildPlan({
      ...base,
      subjects: [{ id: "bio", examDate: "2027-01-10", importance: 2 }],
      topics: [{ id: "b1", subjectId: "bio", remainingHours: 5, isPriority: false }],
    });
    expect(plan.sessions).toHaveLength(5);
    for (const s of plan.sessions) expect(s.hours).toBeLessThanOrEqual(1);
    expect(plan.sessions.filter((s) => s.date === "2026-12-21").map((s) => s.position)).toEqual([
      0, 1,
    ]);
  });

  it("schedules harder topics before easier ones of the same subject", () => {
    const plan = buildPlan({
      ...base,
      subjects: [{ id: "bio", examDate: "2027-01-10", importance: 2 }],
      topics: [
        { id: "easy", subjectId: "bio", remainingHours: 2, isPriority: false, difficulty: 1 },
        { id: "hard", subjectId: "bio", remainingHours: 2, isPriority: false, difficulty: 3 },
      ],
    });
    expect(plan.sessions.map((s) => s.topicId)).toEqual(["hard", "hard", "easy", "easy"]);
  });

  it("starts with the harder subject when everything else is equal", () => {
    const plan = buildPlan({
      ...base,
      subjects: [
        { id: "math", examDate: "2027-01-10", importance: 2 },
        { id: "bio", examDate: "2027-01-10", importance: 2 },
      ],
      topics: [
        { id: "m1", subjectId: "math", remainingHours: 4, isPriority: false, difficulty: 1 },
        { id: "b1", subjectId: "bio", remainingHours: 4, isPriority: false, difficulty: 3 },
      ],
    });
    expect(plan.sessions[0]?.subjectId).toBe("bio");
  });
});

describe("breakMinutes", () => {
  it("gives 10 minutes after a full hour and 5 after a shorter session", () => {
    expect(breakMinutes(1)).toBe(10);
    expect(breakMinutes(0.5)).toBe(5);
  });
});
