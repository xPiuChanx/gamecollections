CREATE TABLE public.collection_shares (
 user_id uuid PRIMARY KEY DEFAULT auth.uid(),
 token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{64}$'),
 enabled boolean NOT NULL DEFAULT true
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collection_shares TO authenticated;
GRANT ALL ON public.collection_shares TO service_role;
ALTER TABLE public.collection_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their sharing settings" ON public.collection_shares FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Owners create their sharing settings" ON public.collection_shares FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Owners update their sharing settings" ON public.collection_shares FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Owners delete their sharing settings" ON public.collection_shares FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.read_shared_collection(p_token text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 1000)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE owner_id uuid; result jsonb; total bigint;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
  RETURN jsonb_build_object('available', false, 'total', 0, 'items', '[]'::jsonb);
 END IF;
 SELECT s.user_id INTO owner_id FROM public.collection_shares s WHERE s.token = p_token AND s.enabled;
 IF owner_id IS NULL THEN
  RETURN jsonb_build_object('available', false, 'total', 0, 'items', '[]'::jsonb);
 END IF;
 SELECT count(*) INTO total FROM public.games g WHERE g.user_id = owner_id;
 SELECT coalesce(jsonb_agg(to_jsonb(page)), '[]'::jsonb) INTO result FROM (
  SELECT g.id, g.title, g.platform, g.status, g.format, g.service, g.tags, g.cover_url, g.created_at
  FROM public.games g WHERE g.user_id = owner_id
  ORDER BY g.created_at DESC, g.id
  LIMIT least(greatest(coalesce(p_limit, 1000), 1), 1000)
  OFFSET greatest(coalesce(p_offset, 0), 0)
 ) page;
 RETURN jsonb_build_object('available', true, 'total', total, 'items', result);
END;
$$;
REVOKE ALL ON FUNCTION public.read_shared_collection(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_shared_collection(text, integer, integer) TO anon, authenticated;
COMMENT ON FUNCTION public.read_shared_collection(text, integer, integer) IS 'Read-only capability endpoint: validates an active unguessable sharing token before returning only collection display fields. Does not grant direct anonymous table access or any writes.';