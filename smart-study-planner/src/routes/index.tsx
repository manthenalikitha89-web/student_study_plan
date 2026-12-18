import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BookOpen, CalendarClock, Clock3 } from "lucide-react";

import { DetailsPanel } from "@/components/planner/DetailsPanel";
import { Timetable, type TimetableView } from "@/components/planner/Timetable";
import { usePlannerActions, usePlannerData } from "@/hooks/use-planner";
import { AccountControls, SignInButtons } from "@/integrations/auth/auth-controls";
import { lovable } from "@/integrations/lovable-client";
import { localToday } from "@/lib/planner";

type Search = {
  view?: TimetableView;
  date?: string;
  error?: string;
  error_description?: string;
};

const TITLE = "Smart Study Planner — your personal exam timetable";
const DESCRIPTION =
  "Enter your subjects, topics, exam dates and free hours, and get a day-by-day study timetable that puts urgent and important topics first.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const result: Search = {};
    const view = search["view"];
    const date = search["date"];
    const error = search["error"];
    const description = search["error_description"];
    if (view === "day" || view === "week") result.view = view;
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) result.date = date;
    if (typeof error === "string") result.error = error;
    if (typeof description === "string") result.error_description = description;
    return result;
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data: session } = lovable.auth.useSession();
  const search = Route.useSearch();
  const user = session?.user;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/70">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="font-display text-lg font-semibold">Smart Study Planner</p>
          <AccountControls locale="en" />
        </div>
      </header>
      {search.error && (
        <div
          role="alert"
          className="mx-auto mt-4 max-w-2xl rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm"
        >
          <p className="font-medium">Sign-in didn't complete.</p>
          {search.error_description && <p className="mt-1">{search.error_description}</p>}
          <p className="mt-1 text-muted-foreground">Please try signing in again.</p>
        </div>
      )}
      {user ? <Planner userId={user.id} name={user.name ?? undefined} /> : <Welcome />}
    </div>
  );
}

function Welcome() {
  const steps = [
    { icon: BookOpen, title: "List your subjects", text: "Add topics and how long each needs." },
    { icon: CalendarClock, title: "Add exam dates", text: "Closer exams get planned first." },
    { icon: Clock3, title: "Set your free hours", text: "Per weekday, so plans stay realistic." },
  ];
  return (
    <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-semibold tracking-wide text-primary uppercase">For exam season</p>
      <h1 className="mt-3 max-w-3xl font-display text-4xl leading-tight font-semibold sm:text-6xl">
        Know exactly what to study today.
      </h1>
      <p className="mt-5 max-w-xl text-lg text-muted-foreground">
        Tell the planner your subjects, exam dates and free hours. It builds a day-by-day timetable
        that puts urgent and important topics first.
      </p>
      <SignInButtons
        locale="en"
        callbackURL="/"
        errorCallbackURL="/"
        className="mt-8 flex flex-wrap items-center gap-3"
      />
      <ol className="mt-16 grid gap-4 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="rounded-xl border bg-card p-5 shadow-paper">
            <step.icon className="size-6 text-primary" />
            <h2 className="mt-3 font-display text-lg font-semibold">
              {index + 1}. {step.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </main>
  );
}

function Planner({ userId, name }: { userId: string; name: string | undefined }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const actions = usePlannerActions();
  const query = usePlannerData(userId);
  // The student's local date is only known in the browser.
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(localToday()), []);

  if (query.isError) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="font-medium">Your planner didn't load.</p>
        <button
          type="button"
          className="mt-3 text-sm font-medium text-primary underline"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </main>
    );
  }
  if (!today || !query.data) {
    return <p className="px-6 py-16 text-center text-sm text-muted-foreground">Loading your planner…</p>;
  }

  return (
    <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">
        {name ? `Hi ${name.split(" ")[0]}, here's your study plan` : "Your study plan"}
      </h1>
      <p className="mt-1 text-muted-foreground">
        Fill in your details on the left, then generate your timetable.
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <DetailsPanel data={query.data} actions={actions} today={today} userId={userId} />
        <Timetable
          data={query.data}
          actions={actions}
          today={today}
          view={search.view ?? "week"}
          date={search.date ?? today}
          onChange={(next) =>
            void navigate({
              to: ".",
              search: (prev) => ({ ...prev, view: next.view, date: next.date }),
              replace: true,
              resetScroll: false,
            })
          }
        />
      </div>
    </main>
  );
}
