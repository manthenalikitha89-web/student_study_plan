import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { buildPlan } from "@/lib/planner";

export type Subject = Tables<"subjects">;
export type Topic = Tables<"topics">;
export type Session = Tables<"study_sessions">;
export type PlannerData = {
  weekdayHours: number[];
  subjects: Subject[];
  topics: Topic[];
  sessions: Session[];
};

export const DEFAULT_HOURS = [2, 2, 2, 2, 2, 4, 4];
const SUBJECT_COLORS = 6;

export function usePlannerData(userId: string | undefined) {
  return useQuery({
    queryKey: ["planner", userId],
    enabled: !!userId,
    queryFn: async (): Promise<PlannerData> => {
      const [settings, subjects, topics, sessions] = await Promise.all([
        supabase.from("study_settings").select("weekday_hours").maybeSingle(),
        supabase.from("subjects").select("*").order("created_at").order("id"),
        supabase.from("topics").select("*").order("created_at").order("id"),
        supabase
          .from("study_sessions")
          .select("*")
          .order("study_date")
          .order("position")
          .order("id")
          .limit(1000),
      ]);
      const error = settings.error ?? subjects.error ?? topics.error ?? sessions.error;
      if (error) throw new Error(error.message);
      const hours = settings.data?.weekday_hours;
      return {
        weekdayHours: hours && hours.length === 7 ? hours.map(Number) : DEFAULT_HOURS,
        subjects: subjects.data ?? [],
        topics: topics.data ?? [],
        sessions: sessions.data ?? [],
      };
    },
  });
}

/** Hours a topic still needs: its estimate minus the study sessions already ticked off. */
export function remainingHours(topic: Topic, sessions: Session[]): number {
  if (topic.is_done) return 0;
  const studied = sessions
    .filter((s) => s.topic_id === topic.id && s.is_done)
    .reduce((sum, s) => sum + Number(s.hours), 0);
  return Math.max(0, Number(topic.estimated_hours) - studied);
}

type Result = PromiseLike<{ error: { message: string } | null }>;

export function usePlannerActions() {
  const queryClient = useQueryClient();

  const run = async (op: () => Result, success?: string): Promise<boolean> => {
    const { error } = await op();
    if (error) {
      console.error(error.message);
      toast.error("That didn't save. Please try again.");
    } else if (success) toast.success(success);
    await queryClient.invalidateQueries({ queryKey: ["planner"] });
    return !error;
  };

  return {
    addSubject: (input: { name: string; examDate: string; importance: number; count: number }) =>
      run(() =>
        supabase.from("subjects").insert({
          name: input.name,
          exam_date: input.examDate,
          importance: input.importance,
          color: input.count % SUBJECT_COLORS,
        }),
      ),
    deleteSubject: (id: string) => run(() => supabase.from("subjects").delete().eq("id", id)),
    addTopic: (input: {
      subjectId: string;
      name: string;
      hours: number;
      isPriority: boolean;
      difficulty: number;
    }) =>
      run(() =>
        supabase.from("topics").insert({
          subject_id: input.subjectId,
          name: input.name,
          estimated_hours: input.hours,
          is_priority: input.isPriority,
          difficulty: input.difficulty,
        }),
      ),
    updateTopic: (id: string, patch: { is_priority?: boolean; is_done?: boolean }) =>
      run(() => supabase.from("topics").update(patch).eq("id", id)),
    deleteTopic: (id: string) => run(() => supabase.from("topics").delete().eq("id", id)),
    saveHours: (userId: string, weekdayHours: number[]) =>
      run(() =>
        supabase
          .from("study_settings")
          .upsert(
            { user_id: userId, weekday_hours: weekdayHours, updated_at: new Date().toISOString() },
            { onConflict: "user_id" },
          ),
      ),
    toggleSession: (id: string, isDone: boolean) =>
      run(() => supabase.from("study_sessions").update({ is_done: isDone }).eq("id", id)),
    deleteSession: (id: string) =>
      run(() => supabase.from("study_sessions").delete().eq("id", id)),
    /** Replaces every session not yet ticked off with a fresh plan from today. */
    generate: async (data: PlannerData, today: string): Promise<boolean> => {
      const plan = buildPlan({
        today,
        weekdayHours: data.weekdayHours,
        usedToday: data.sessions
          .filter((s) => s.is_done && s.study_date === today)
          .reduce((sum, s) => sum + Number(s.hours), 0),
        subjects: data.subjects.map((s) => ({
          id: s.id,
          examDate: s.exam_date,
          importance: s.importance,
        })),
        topics: data.topics.map((t) => ({
          id: t.id,
          subjectId: t.subject_id,
          remainingHours: remainingHours(t, data.sessions),
          isPriority: t.is_priority,
          difficulty: t.difficulty,
        })),
      });
      const cleared = await supabase.from("study_sessions").delete().eq("is_done", false);
      if (cleared.error) return run(() => Promise.resolve(cleared));
      if (plan.sessions.length === 0) {
        await queryClient.invalidateQueries({ queryKey: ["planner"] });
        toast.message("Nothing to plan yet — add pending topics with an upcoming exam.");
        return false;
      }
      return run(
        () =>
          supabase.from("study_sessions").insert(
            plan.sessions.map((s) => ({
              subject_id: s.subjectId,
              topic_id: s.topicId,
              study_date: s.date,
              hours: s.hours,
              position: s.position,
            })),
          ),
        "Your timetable is ready.",
      );
    },
  };
}

export type PlannerActions = ReturnType<typeof usePlannerActions>;
