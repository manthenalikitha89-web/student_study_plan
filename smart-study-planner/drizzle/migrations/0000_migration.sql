CREATE TABLE public.study_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  weekday_hours numeric[] NOT NULL DEFAULT '{2,2,2,2,2,4,4}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  exam_date date NOT NULL,
  importance smallint NOT NULL DEFAULT 2,
  color smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subjects_user_id_idx ON public.subjects (user_id, created_at);

CREATE TABLE public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  name text NOT NULL,
  estimated_hours numeric(5,1) NOT NULL DEFAULT 2,
  is_priority boolean NOT NULL DEFAULT false,
  is_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX topics_user_id_idx ON public.topics (user_id, created_at);
CREATE INDEX topics_subject_id_idx ON public.topics (subject_id);

CREATE TABLE public.study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  study_date date NOT NULL,
  hours numeric(4,1) NOT NULL,
  position smallint NOT NULL DEFAULT 0,
  is_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_sessions_user_date_idx ON public.study_sessions (user_id, study_date);
CREATE INDEX study_sessions_subject_id_idx ON public.study_sessions (subject_id);
CREATE INDEX study_sessions_topic_id_idx ON public.study_sessions (topic_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_settings, public.subjects, public.topics, public.study_sessions TO authenticated;
GRANT ALL ON public.study_settings, public.subjects, public.topics, public.study_sessions TO service_role;

ALTER TABLE public.study_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students manage own settings" ON public.study_settings
  FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students manage own subjects" ON public.subjects
  FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students manage own topics" ON public.topics
  FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students manage own sessions" ON public.study_sessions
  FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));