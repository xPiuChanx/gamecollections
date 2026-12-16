CREATE TABLE public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL,
  platform text NOT NULL,
  genre text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'playing', 'finished', 'dropped')),
  format text NOT NULL DEFAULT 'digital' CHECK (format IN ('digital', 'retail')),
  service text,
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT games_service_only_digital CHECK (format = 'digital' OR service IS NULL)
);

CREATE INDEX games_user_id_created_at_idx ON public.games (user_id, created_at DESC, id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.games TO authenticated;
GRANT ALL ON public.games TO service_role;

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own games" ON public.games FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));
CREATE POLICY "Users add own games" ON public.games FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users edit own games" ON public.games FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users delete own games" ON public.games FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));