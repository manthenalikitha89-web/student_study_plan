import { Fragment, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Coffee,
  GraduationCap,
  Sparkles,
  Star,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  remainingHours,
  type PlannerActions,
  type PlannerData,
  type Session,
} from "@/hooks/use-planner";
import { addDays, breakMinutes, startOfWeek, weekdayIndex } from "@/lib/planner";
import { cn } from "@/lib/utils";

import { formatDay, formatHours, formatLongDay, subjectColor } from "./format";

export type TimetableView = "day" | "week";

type Props = {
  data: PlannerData;
  actions: PlannerActions;
  today: string;
  view: TimetableView;
  date: string;
  onChange: (next: { view: TimetableView; date: string }) => void;
};

export function Timetable({ data, actions, today, view, date, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const hasPlan = data.sessions.length > 0;
  const days =
    view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i)) : [date];
  const step = view === "week" ? 7 : 1;

  // Pending hours that are not on the timetable: the plan is out of date or does not fit.
  const gaps = data.subjects
    .map((subject) => {
      const needed = data.topics
        .filter((t) => t.subject_id === subject.id)
        .reduce((sum, t) => sum + remainingHours(t, data.sessions), 0);
      const planned = data.sessions
        .filter((s) => s.subject_id === subject.id && !s.is_done)
        .reduce((sum, s) => sum + Number(s.hours), 0);
      return { subject, hours: needed - planned };
    })
    .filter((gap) => gap.hours > 0.01);

  const totalPlanned = data.sessions.reduce((sum, s) => sum + Number(s.hours), 0);
  const totalDone = data.sessions
    .filter((s) => s.is_done)
    .reduce((sum, s) => sum + Number(s.hours), 0);

  // Progress for today, the current week and the whole plan.
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const todaySessions = data.sessions.filter((s) => s.study_date === today);
  const weekSessions = data.sessions.filter(
    (s) => s.study_date >= weekStart && s.study_date <= weekEnd,
  );
  const tasksDone = data.sessions.filter((s) => s.is_done).length;

  // "Part 2 of 4" for topics split over several sessions (sessions arrive in date order).
  const parts = new Map<string, string>();
  const byTopic = new Map<string, Session[]>();
  for (const s of data.sessions) byTopic.set(s.topic_id, [...(byTopic.get(s.topic_id) ?? []), s]);
  for (const list of byTopic.values()) {
    if (list.length > 1) list.forEach((s, i) => parts.set(s.id, `Part ${i + 1} of ${list.length}`));
  }

  const generate = async () => {
    setBusy(true);
    await actions.generate(data, today);
    setBusy(false);
    onChange({ view, date: today });
  };

  return (
    <section className="rounded-xl border bg-card p-5 shadow-paper">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold">3. Your timetable</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasPlan
              ? `${formatHours(totalDone)} studied of ${formatHours(totalPlanned)} planned`
              : "Built from your subjects, exam dates and free hours."}
          </p>
        </div>
        <Button onClick={() => void generate()} disabled={busy || data.subjects.length === 0}>
          <Sparkles /> {hasPlan ? "Regenerate timetable" : "Generate timetable"}
        </Button>
      </div>

      {hasPlan && gaps.length > 0 && (
        <div
          role="status"
          className="mt-4 flex gap-3 rounded-lg border border-highlight bg-highlight/15 p-3 text-sm text-highlight-foreground"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            Not on your timetable yet:{" "}
            {gaps.map((g) => `${formatHours(g.hours)} of ${g.subject.name}`).join(", ")}. Regenerate
            to include it — if it still shows, add more study hours before that exam.
          </p>
        </div>
      )}

      {!hasPlan ? (
        <p className="mt-5 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {data.subjects.length === 0
            ? "Add a subject and its topics, then generate your timetable."
            : "Your details are in. Press Generate timetable to plan your study days."}
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <ProgressCard
              title="Today's goal"
              done={sumHours(todaySessions.filter((s) => s.is_done))}
              total={sumHours(todaySessions)}
              unit="h"
              empty="Nothing planned today"
            />
            <ProgressCard
              title="This week"
              done={sumHours(weekSessions.filter((s) => s.is_done))}
              total={sumHours(weekSessions)}
              unit="h"
              empty="Nothing planned this week"
            />
            <ProgressCard
              title="Tasks completed"
              done={tasksDone}
              total={data.sessions.length}
              unit=""
              empty="No tasks yet"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                aria-label={view === "week" ? "Previous week" : "Previous day"}
                onClick={() => onChange({ view, date: addDays(date, -step) })}
              >
                <ChevronLeft />
              </Button>
              <Button variant="outline" onClick={() => onChange({ view, date: today })}>
                Today
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label={view === "week" ? "Next week" : "Next day"}
                onClick={() => onChange({ view, date: addDays(date, step) })}
              >
                <ChevronRight />
              </Button>
              <span className="ml-2 text-sm font-medium">
                {view === "week"
                  ? `${formatDay(days[0] ?? date)} – ${formatDay(days[6] ?? date)}`
                  : formatLongDay(date)}
              </span>
            </div>
            <div className="inline-flex rounded-md border p-0.5" role="group" aria-label="View">
              {(["day", "week"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => onChange({ view: option, date })}
                  className={cn(
                    "rounded px-3 py-1 text-sm font-medium capitalize transition-colors",
                    view === option
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option === "day" ? "Daily" : "Weekly"}
                </button>
              ))}
            </div>
          </div>

          <div
            className={cn(
              "mt-4 grid gap-3",
              view === "week" && "sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7",
            )}
          >
            {days.map((day) => (
              <DayColumn
                key={day}
                day={day}
                data={data}
                actions={actions}
                parts={parts}
                isToday={day === today}
                large={view === "day"}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

const sumHours = (sessions: Session[]) => sessions.reduce((sum, s) => sum + Number(s.hours), 0);

function ProgressCard({
  title,
  done,
  total,
  unit,
  empty,
}: {
  title: string;
  done: number;
  total: number;
  unit: string;
  empty: string;
}) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const show = (n: number) => (unit ? formatHours(n) : String(n));
  return (
    <div className="min-w-0 rounded-lg border bg-background p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">{percent}%</span>
      </div>
      <Progress className="mt-2" value={percent} aria-label={`${title} progress`} />
      <p className="mt-2 text-xs text-muted-foreground">
        {total > 0 ? `${show(done)} of ${show(total)} ${unit ? "studied" : "done"}` : empty}
      </p>
    </div>
  );
}

function DayColumn({
  day,
  data,
  actions,
  parts,
  isToday,
  large,
}: {
  day: string;
  data: PlannerData;
  actions: PlannerActions;
  parts: Map<string, string>;
  isToday: boolean;
  large: boolean;
}) {
  const sessions = data.sessions.filter((s) => s.study_date === day);
  const exams = data.subjects.filter((s) => s.exam_date === day);
  const planned = sumHours(sessions);
  const doneCount = sessions.filter((s) => s.is_done).length;
  const available = data.weekdayHours[weekdayIndex(day)] ?? 0;

  return (
    <div
      data-testid={`day-${day}`}
      className={cn(
        "min-w-0 rounded-lg border bg-background p-3",
        isToday && "border-primary ring-1 ring-primary",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">
          {formatDay(day)}
          {isToday && <span className="ml-1.5 text-xs font-medium text-primary">Today</span>}
        </h3>
        <span className="shrink-0 text-xs text-muted-foreground">
          {formatHours(planned)} / {formatHours(available)}
        </span>
      </div>
      {sessions.length > 0 && (
        <div className={cn("mt-2", large && "sm:max-w-xl")}>
          <p className="text-xs text-muted-foreground">
            Goal: study {formatHours(planned)} · {doneCount} of {sessions.length} done
          </p>
          <Progress
            className="mt-1 h-1"
            value={Math.round((doneCount / sessions.length) * 100)}
            aria-label={`Progress for ${formatDay(day)}`}
          />
        </div>
      )}
      <ul className={cn("mt-3 space-y-2", large && "sm:max-w-xl")}>
        {exams.map((subject) => (
          <li
            key={subject.id}
            className="flex items-center gap-2 rounded-md bg-primary px-2.5 py-2 text-xs font-semibold text-primary-foreground"
          >
            <GraduationCap className="size-4 shrink-0" />
            <span className="truncate">{subject.name} exam</span>
          </li>
        ))}
        {sessions.map((session, index) => (
          <Fragment key={session.id}>
            <SessionCard
              session={session}
              data={data}
              actions={actions}
              part={parts.get(session.id)}
            />
            {index < sessions.length - 1 && (
              <li className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Coffee className="size-3.5" /> {breakMinutes(Number(session.hours))} min break
              </li>
            )}
          </Fragment>
        ))}
        {sessions.length === 0 && exams.length === 0 && (
          <li className="py-3 text-center text-xs text-muted-foreground">Free day</li>
        )}
      </ul>
    </div>
  );
}

function SessionCard({
  session,
  data,
  actions,
  part,
}: {
  session: Session;
  data: PlannerData;
  actions: PlannerActions;
  part: string | undefined;
}) {
  const subject = data.subjects.find((s) => s.id === session.subject_id);
  const topic = data.topics.find((t) => t.id === session.topic_id);
  const color = subjectColor(subject?.color ?? 0);
  const label = `${topic?.name ?? "Topic"} (${subject?.name ?? "Subject"})`;

  return (
    <li
      className={cn("rounded-md p-2.5", session.is_done && "opacity-60")}
      style={{
        borderLeft: `3px solid ${color}`,
        backgroundColor: `color-mix(in oklab, ${color} 13%, var(--card))`,
      }}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
        <Checkbox
          className="mt-0.5"
          checked={session.is_done}
          aria-label={`Mark ${label} as studied`}
          onCheckedChange={(checked) => void actions.toggleSession(session.id, checked === true)}
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{subject?.name}</p>
          <p className={cn("text-sm font-medium break-words", session.is_done && "line-through")}>
            {topic?.name}
          </p>
          <div className="mt-1 flex items-center justify-between gap-1.5 text-xs text-muted-foreground">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              {formatHours(Number(session.hours))}
              {part && <span>{part}</span>}
              {topic?.is_priority && (
                <span className="inline-flex items-center gap-0.5 text-highlight-foreground">
                  <Star className="size-3 fill-highlight text-highlight" /> Important
                </span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Remove ${label} from this day`}
              className="shrink-0 rounded p-0.5 hover:text-foreground"
              onClick={() => void actions.deleteSession(session.id)}
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
