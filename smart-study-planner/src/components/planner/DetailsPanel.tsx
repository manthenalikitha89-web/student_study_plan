import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Plus, Star, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PlannerActions, PlannerData, Subject, Topic } from "@/hooks/use-planner";
import { diffDays } from "@/lib/planner";
import { cn } from "@/lib/utils";

import { WEEKDAYS, formatDate, formatHours, subjectColor } from "./format";

const IMPORTANCE = [
  { value: 1, label: "Low" },
  { value: 2, label: "Medium" },
  { value: 3, label: "High" },
];

const DIFFICULTY = [
  { value: 1, label: "Easy" },
  { value: 2, label: "Medium" },
  { value: 3, label: "Hard" },
];

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

type Props = { data: PlannerData; actions: PlannerActions; today: string; userId: string };

export function DetailsPanel({ data, actions, today, userId }: Props) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-5 shadow-paper">
        <h2 className="font-display text-xl font-semibold">1. Subjects, topics &amp; exams</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Add each subject with its exam date, then list what you need to cover.
        </p>
        <SubjectForm actions={actions} count={data.subjects.length} today={today} />
        <ul className="mt-5 space-y-4">
          {data.subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              topics={data.topics.filter((t) => t.subject_id === subject.id)}
              actions={actions}
              today={today}
            />
          ))}
        </ul>
        {data.subjects.length === 0 && (
          <p className="mt-5 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            No subjects yet. Add your first one above.
          </p>
        )}
      </section>
      <HoursCard hours={data.weekdayHours} actions={actions} userId={userId} />
    </div>
  );
}

function SubjectForm({
  actions,
  count,
  today,
}: {
  actions: PlannerActions;
  count: number;
  today: string;
}) {
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [importance, setImportance] = useState(2);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !examDate) return;
    setBusy(true);
    const ok = await actions.addSubject({ name: name.trim(), examDate, importance, count });
    setBusy(false);
    if (ok) {
      setName("");
      setExamDate("");
      setImportance(2);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label htmlFor="subject-name">Subject</Label>
        <Input
          id="subject-name"
          className="mt-1 bg-card"
          placeholder="e.g. Physics"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div>
        <Label htmlFor="subject-exam">Exam date</Label>
        <Input
          id="subject-exam"
          type="date"
          className="mt-1 bg-card"
          min={today}
          value={examDate}
          onChange={(e) => setExamDate(e.target.value)}
          required
        />
      </div>
      <div>
        <Label htmlFor="subject-importance">Importance</Label>
        <select
          id="subject-importance"
          className={cn(selectClass, "mt-1")}
          value={importance}
          onChange={(e) => setImportance(Number(e.target.value))}
        >
          {IMPORTANCE.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={busy} className="sm:col-span-2">
        <Plus /> Add subject
      </Button>
    </form>
  );
}

function SubjectCard({
  subject,
  topics,
  actions,
  today,
}: {
  subject: Subject;
  topics: Topic[];
  actions: PlannerActions;
  today: string;
}) {
  const daysLeft = diffDays(today, subject.exam_date);
  const importance = IMPORTANCE.find((i) => i.value === subject.importance)?.label ?? "Medium";

  return (
    <li
      className="rounded-lg border bg-background p-4"
      style={{ borderLeft: `4px solid ${subjectColor(subject.color)}` }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{subject.name}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" />
              Exam {formatDate(subject.exam_date)}
            </span>
            <span>
              {daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : "Exam passed"}
            </span>
            <span>{importance} importance</span>
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete ${subject.name}`}
          onClick={() => void actions.deleteSubject(subject.id)}
        >
          <Trash2 />
        </Button>
      </div>

      <ul className="mt-3 space-y-1.5">
        {topics.map((topic) => (
          <li
            key={topic.id}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm"
          >
            <Checkbox
              checked={topic.is_done}
              aria-label={`Mark ${topic.name} as finished`}
              onCheckedChange={(checked) =>
                void actions.updateTopic(topic.id, { is_done: checked === true })
              }
            />
            <span className={cn("truncate", topic.is_done && "text-muted-foreground line-through")}>
              {topic.name}
              <span className="ml-2 text-xs text-muted-foreground">
                {formatHours(Number(topic.estimated_hours))} ·{" "}
                {DIFFICULTY.find((d) => d.value === topic.difficulty)?.label ?? "Medium"}
              </span>
            </span>
            <span className="flex shrink-0 items-center">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-pressed={topic.is_priority}
                aria-label={`Mark ${topic.name} as important`}
                onClick={() => void actions.updateTopic(topic.id, { is_priority: !topic.is_priority })}
              >
                <Star
                  className={cn(
                    topic.is_priority ? "fill-highlight text-highlight" : "text-muted-foreground",
                  )}
                />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                aria-label={`Delete ${topic.name}`}
                onClick={() => void actions.deleteTopic(topic.id)}
              >
                <Trash2 />
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <TopicForm subject={subject} actions={actions} />
    </li>
  );
}

function TopicForm({ subject, actions }: { subject: Subject; actions: PlannerActions }) {
  const [name, setName] = useState("");
  const [hours, setHours] = useState("2");
  const [isPriority, setIsPriority] = useState(false);
  const [difficulty, setDifficulty] = useState(2);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number(hours);
    if (!name.trim() || !(parsed > 0)) return;
    setBusy(true);
    const ok = await actions.addTopic({
      subjectId: subject.id,
      name: name.trim(),
      hours: Math.min(parsed, 200),
      isPriority,
      difficulty,
    });
    setBusy(false);
    if (ok) {
      setName("");
      setIsPriority(false);
      setDifficulty(2);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 border-t pt-3">
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
        <Input
          aria-label={`New topic for ${subject.name}`}
          className="bg-card"
          placeholder="Add a topic"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Input
          aria-label={`Hours needed for the new ${subject.name} topic`}
          className="bg-card"
          type="number"
          min={0.5}
          max={200}
          step={0.5}
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          required
        />
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
        <Label htmlFor={`difficulty-${subject.id}`} className="text-sm text-muted-foreground">
          Difficulty
        </Label>
        <select
          id={`difficulty-${subject.id}`}
          aria-label={`Difficulty of the new ${subject.name} topic`}
          className={selectClass}
          value={difficulty}
          onChange={(e) => setDifficulty(Number(e.target.value))}
        >
          {DIFFICULTY.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={isPriority} onCheckedChange={(c) => setIsPriority(c === true)} />
          Important topic
        </label>
        <Button type="submit" size="sm" variant="secondary" disabled={busy}>
          <Plus /> Add topic
        </Button>
      </div>
    </form>
  );
}

function HoursCard({
  hours,
  actions,
  userId,
}: {
  hours: number[];
  actions: PlannerActions;
  userId: string;
}) {
  const [draft, setDraft] = useState(hours.map(String));
  const saved = hours.join(",");
  useEffect(() => setDraft(saved.split(",")), [saved]);

  const parsed = draft.map((value) => Math.min(16, Math.max(0, Number(value) || 0)));
  const dirty = parsed.join(",") !== saved;
  const total = parsed.reduce((sum, h) => sum + h, 0);

  return (
    <section className="rounded-xl border bg-card p-5 shadow-paper">
      <h2 className="font-display text-xl font-semibold">2. Available study hours</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        How many hours can you study each day? {formatHours(total)} a week.
      </p>
      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {WEEKDAYS.map((day, index) => (
          <div key={day}>
            <Label htmlFor={`hours-${day}`} className="text-xs text-muted-foreground">
              {day}
            </Label>
            <Input
              id={`hours-${day}`}
              className="mt-1 bg-card px-2 text-center"
              type="number"
              min={0}
              max={16}
              step={0.5}
              value={draft[index] ?? "0"}
              onChange={(e) =>
                setDraft((current) => current.map((v, i) => (i === index ? e.target.value : v)))
              }
            />
          </div>
        ))}
      </div>
      <Button
        className="mt-4 w-full"
        variant="secondary"
        disabled={!dirty}
        onClick={() => void actions.saveHours(userId, parsed)}
      >
        {dirty ? "Save study hours" : "Study hours saved"}
      </Button>
    </section>
  );
}
