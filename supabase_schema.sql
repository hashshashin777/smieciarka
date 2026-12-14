-- ========================================================
-- 🚛 ŚMIECIARKA - Schemat Bazy Danych Supabase (Hardened & Idempotent)
-- ========================================================

-- 1. Tabela ogłoszeń
CREATE TABLE IF NOT EXISTS public.items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('wystawka', 'oddam')),
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  photos TEXT[] DEFAULT '{}',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  address TEXT,
  is_exact BOOLEAN DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'taken', 'expired')),
  still_there_votes INTEGER DEFAULT 0,
  taken_votes INTEGER DEFAULT 0,
  author_name TEXT,
  contact_info TEXT,
  expires_at TIMESTAMPTZ DEFAULT (NOW() + interval '6 hours'),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bezpieczna migracja kolumn na istniejącej bazie
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ DEFAULT (NOW() + interval '6 hours');
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS items_status_created_idx ON public.items (status, created_at DESC);
CREATE INDEX IF NOT EXISTS items_expires_idx ON public.items (expires_at);

-- 2. Tablica ogłoszeń sąsiedzkich
CREATE TABLE IF NOT EXISTS public.board_posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT 'szukam' CHECK (tag IN ('szukam', 'oddam', 'pomoc', 'info', 'inne')),
  author_name TEXT NOT NULL,
  location_area TEXT,
  contact_info TEXT,
  likes_count INTEGER DEFAULT 0,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.board_posts
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS board_posts_created_idx ON public.board_posts (created_at DESC);

-- 3. Głosy na status ogłoszenia (deduplikacja per voter_key)
CREATE TABLE IF NOT EXISTS public.item_votes (
  item_id TEXT NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  vote_type TEXT NOT NULL CHECK (vote_type IN ('still_there', 'taken')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (item_id, voter_key)
);

-- 4. Polubienia tablicy
CREATE TABLE IF NOT EXISTS public.board_likes (
  post_id TEXT NOT NULL REFERENCES public.board_posts(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (post_id, voter_key)
);

-- 5. Wiadomości czatu dla ogłoszeń
CREATE TABLE IF NOT EXISTS public.item_messages (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_provider TEXT NOT NULL DEFAULT 'email',
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS item_messages_item_idx ON public.item_messages (item_id, created_at ASC);

-- 6. Atomowe funkcje RPC (eliminują race-conditions przy głosowaniu i polubieniach)
CREATE OR REPLACE FUNCTION public.vote_item_status(
  p_item_id TEXT,
  p_vote_type TEXT,
  p_voter_key TEXT
)
RETURNS TABLE (
  still_there_votes INTEGER,
  taken_votes INTEGER,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_still INTEGER;
  v_taken INTEGER;
  v_status TEXT;
BEGIN
  IF p_vote_type NOT IN ('still_there', 'taken') THEN
    RAISE EXCEPTION 'Invalid vote_type: %', p_vote_type;
  END IF;

  INSERT INTO public.item_votes (item_id, voter_key, vote_type)
  VALUES (p_item_id, p_voter_key, p_vote_type)
  ON CONFLICT (item_id, voter_key) DO UPDATE
    SET vote_type = EXCLUDED.vote_type,
        created_at = NOW();

  SELECT
    COALESCE(SUM(CASE WHEN vote_type = 'still_there' THEN 1 ELSE 0 END), 0)::INTEGER,
    COALESCE(SUM(CASE WHEN vote_type = 'taken' THEN 1 ELSE 0 END), 0)::INTEGER
  INTO v_still, v_taken
  FROM public.item_votes
  WHERE item_id = p_item_id;

  v_status := CASE WHEN v_taken >= 2 THEN 'taken' ELSE 'active' END;

  UPDATE public.items
  SET still_there_votes = v_still,
      taken_votes = v_taken,
      status = v_status
  WHERE id = p_item_id;

  RETURN QUERY SELECT v_still, v_taken, v_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_board_like(
  p_post_id TEXT,
  p_voter_key TEXT
)
RETURNS TABLE (
  liked BOOLEAN,
  likes_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_exists BOOLEAN;
  v_count INTEGER;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.board_likes
    WHERE post_id = p_post_id AND voter_key = p_voter_key
  ) INTO v_exists;

  IF v_exists THEN
    DELETE FROM public.board_likes
    WHERE post_id = p_post_id AND voter_key = p_voter_key;
  ELSE
    INSERT INTO public.board_likes (post_id, voter_key)
    VALUES (p_post_id, p_voter_key);
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_count
  FROM public.board_likes
  WHERE post_id = p_post_id;

  UPDATE public.board_posts
  SET likes_count = v_count
  WHERE id = p_post_id;

  RETURN QUERY SELECT (NOT v_exists), v_count;
END;
$$;

-- 7. Row Level Security (RLS)
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.board_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.board_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Publiczne odczytywanie ogłoszeń" ON public.items;
DROP POLICY IF EXISTS "Publiczne dodawanie ogłoszeń" ON public.items;
DROP POLICY IF EXISTS "Publiczna aktualizacja głosów i statusu" ON public.items;
DROP POLICY IF EXISTS "Public read items" ON public.items;
DROP POLICY IF EXISTS "Public insert items" ON public.items;
DROP POLICY IF EXISTS "Public update items" ON public.items;
DROP POLICY IF EXISTS "Owner or Admin UPDATE items" ON public.items;
DROP POLICY IF EXISTS "Owner or Admin DELETE items" ON public.items;

CREATE POLICY "Publiczne odczytywanie ogłoszeń"
  ON public.items FOR SELECT
  USING (
    status IN ('active', 'taken')
    OR auth.uid() = user_id
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "Publiczne dodawanie ogłoszeń"
  ON public.items FOR INSERT
  WITH CHECK (
    char_length(trim(title)) BETWEEN 2 AND 160
    AND (auth.uid() IS NOT DISTINCT FROM user_id)
  );

CREATE POLICY "Owner or Admin UPDATE items"
  ON public.items FOR UPDATE
  USING (
    auth.uid() = user_id
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "Owner or Admin DELETE items"
  ON public.items FOR DELETE
  USING (
    auth.uid() = user_id
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS "Publiczne odczytywanie tablicy" ON public.board_posts;
DROP POLICY IF EXISTS "Publiczne dodawanie wpisów na tablicy" ON public.board_posts;
DROP POLICY IF EXISTS "Publiczne polubienia na tablicy" ON public.board_posts;
DROP POLICY IF EXISTS "Public read board_posts" ON public.board_posts;
DROP POLICY IF EXISTS "Public insert board_posts" ON public.board_posts;
DROP POLICY IF EXISTS "Public update board_posts" ON public.board_posts;
DROP POLICY IF EXISTS "Owner or Admin UPDATE board_posts" ON public.board_posts;
DROP POLICY IF EXISTS "Owner or Admin DELETE board_posts" ON public.board_posts;

CREATE POLICY "Publiczne odczytywanie tablicy"
  ON public.board_posts FOR SELECT
  USING (true);

CREATE POLICY "Publiczne dodawanie wpisów na tablicy"
  ON public.board_posts FOR INSERT
  WITH CHECK (
    char_length(trim(title)) BETWEEN 2 AND 160
    AND (auth.uid() IS NOT DISTINCT FROM user_id)
  );

CREATE POLICY "Owner or Admin UPDATE board_posts"
  ON public.board_posts FOR UPDATE
  USING (
    auth.uid() = user_id
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "Owner or Admin DELETE board_posts"
  ON public.board_posts FOR DELETE
  USING (
    auth.uid() = user_id
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS "Public SELECT item_votes" ON public.item_votes;
DROP POLICY IF EXISTS "Public SELECT board_likes" ON public.board_likes;

-- 8. Realtime & Storage
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.items;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.board_posts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.item_messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('items-photos', 'items-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public READ items-photos" ON storage.objects;
CREATE POLICY "Public READ items-photos"
  ON storage.objects FOR SELECT USING (bucket_id = 'items-photos');

DROP POLICY IF EXISTS "Public UPLOAD items-photos" ON storage.objects;
CREATE POLICY "Public UPLOAD items-photos"
  ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'items-photos');

-- Prerequisites for moderation and listing metrics.
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Administrators read their own membership" ON public.admin_users;
CREATE POLICY "Administrators read their own membership"
  ON public.admin_users FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE OR REPLACE FUNCTION public.set_item_status_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS items_status_updated_at ON public.items;
CREATE TRIGGER items_status_updated_at
  BEFORE UPDATE OF status ON public.items
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.set_item_status_updated_at();

-- ========================================================
-- 🚛 ŚMIECIARKA - Migracja: Tokeny edycji/usuwania dla gości
-- Data: 2026-11-24
-- ========================================================

-- 1. Dodanie kolumny na hash tokenu autoryzacyjnego
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS edit_token_hash TEXT;

CREATE INDEX IF NOT EXISTS items_edit_token_hash_idx
  ON public.items (edit_token_hash)
  WHERE edit_token_hash IS NOT NULL;

-- 2. Funkcja bezpiecznego usuwania ogłoszenia przez gościa (posiadacza tokenu)
CREATE OR REPLACE FUNCTION public.delete_guest_item(
  p_item_id TEXT,
  p_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_stored_hash TEXT;
  v_computed_hash TEXT;
BEGIN
  IF p_item_id IS NULL OR p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN FALSE;
  END IF;

  SELECT edit_token_hash INTO v_stored_hash
  FROM public.items
  WHERE id = p_item_id AND user_id IS NULL;

  IF v_stored_hash IS NULL THEN
    RETURN FALSE;
  END IF;

  v_computed_hash := encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');

  IF v_stored_hash = v_computed_hash THEN
    DELETE FROM public.items WHERE id = p_item_id AND user_id IS NULL;
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- 3. Funkcja archiwizacji (oznaczenia jako odebrane) przez gościa
CREATE OR REPLACE FUNCTION public.archive_guest_item(
  p_item_id TEXT,
  p_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_stored_hash TEXT;
  v_computed_hash TEXT;
BEGIN
  IF p_item_id IS NULL OR p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN FALSE;
  END IF;

  SELECT edit_token_hash INTO v_stored_hash
  FROM public.items
  WHERE id = p_item_id AND user_id IS NULL;

  IF v_stored_hash IS NULL THEN
    RETURN FALSE;
  END IF;

  v_computed_hash := encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');

  IF v_stored_hash = v_computed_hash THEN
    UPDATE public.items
    SET status = 'taken'
    WHERE id = p_item_id AND user_id IS NULL;
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- 4. Funkcja weryfikacji tokenu gościa
CREATE OR REPLACE FUNCTION public.verify_guest_item_token(
  p_item_id TEXT,
  p_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_stored_hash TEXT;
  v_computed_hash TEXT;
BEGIN
  IF p_item_id IS NULL OR p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN FALSE;
  END IF;

  SELECT edit_token_hash INTO v_stored_hash
  FROM public.items
  WHERE id = p_item_id AND user_id IS NULL;

  IF v_stored_hash IS NULL THEN
    RETURN FALSE;
  END IF;

  v_computed_hash := encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');

  RETURN (v_stored_hash = v_computed_hash);
END;
$$;

-- Retain compatibility with clients that submit a raw token if hashing fails.
CREATE OR REPLACE FUNCTION public.normalize_guest_edit_token_hash()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.edit_token_hash IS NOT NULL AND NEW.edit_token_hash !~ '^[0-9a-f]{64}$' THEN
    NEW.edit_token_hash := encode(sha256(convert_to(trim(NEW.edit_token_hash), 'UTF8')), 'hex');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS items_normalize_guest_edit_token_hash ON public.items;
CREATE TRIGGER items_normalize_guest_edit_token_hash
  BEFORE INSERT OR UPDATE OF edit_token_hash ON public.items
  FOR EACH ROW EXECUTE FUNCTION public.normalize_guest_edit_token_hash();

-- ========================================================
-- 🚛 ŚMIECIARKA - Migracja: Prawdziwy system zgłaszania naruszeń
-- Data: 2026-11-24
-- ========================================================

-- 1. Tabela zgłoszeń naruszeń ogłoszeń
CREATE TABLE IF NOT EXISTS public.item_reports (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  reporter_key TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 2 AND 500),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'action_taken')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS item_reports_item_idx ON public.item_reports (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS item_reports_status_idx ON public.item_reports (status, created_at DESC);

ALTER TABLE public.item_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Publiczne zgłaszanie naruszeń" ON public.item_reports;
CREATE POLICY "Publiczne zgłaszanie naruszeń"
  ON public.item_reports FOR INSERT
  WITH CHECK (
    char_length(trim(reason)) BETWEEN 2 AND 500
  );

DROP POLICY IF EXISTS "Tylko admin odczytuje zgłoszenia" ON public.item_reports;
CREATE POLICY "Tylko admin odczytuje zgłoszenia"
  ON public.item_reports FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Tylko admin aktualizuje zgłoszenia" ON public.item_reports;
CREATE POLICY "Tylko admin aktualizuje zgłoszenia"
  ON public.item_reports FOR UPDATE TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

-- Funkcja pomocnicza RPC do pobierania podsumowania zgłoszeń dla moderacji
CREATE OR REPLACE FUNCTION public.get_reported_items_summary()
RETURNS TABLE (
  item_id TEXT,
  reports_count BIGINT,
  latest_reason TEXT,
  latest_report_date TIMESTAMPTZ
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    r.item_id,
    COUNT(r.id) AS reports_count,
    (ARRAY_AGG(r.reason ORDER BY r.created_at DESC))[1] AS latest_reason,
    MAX(r.created_at) AS latest_report_date
  FROM public.item_reports r
  WHERE r.status = 'pending'
  GROUP BY r.item_id
  ORDER BY reports_count DESC, latest_report_date DESC;
$$;

-- ========================================================
-- 🚛 ŚMIECIARKA - Migracja: Rozbudowa Panelu Administratora
-- Data: 2026-11-24
-- Zadania: ADM-01 do ADM-10
-- ========================================================

-- 1. Dziennik działań administracyjnych i audytu (ADM-04)
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'moderator', 'system')),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('item', 'board_post', 'user', 'banner', 'setting', 'report', 'bulk')),
  target_id TEXT NOT NULL,
  reason TEXT,
  details JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON public.admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_target_idx ON public.admin_audit_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS admin_audit_log_actor_idx ON public.admin_audit_log (actor_role, actor_id);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tylko admin i moderator widzą dziennik audytu" ON public.admin_audit_log;
CREATE POLICY "Tylko admin i moderator widzą dziennik audytu"
  ON public.admin_audit_log FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Zapis audytu przez uprawnione role" ON public.admin_audit_log;
CREATE POLICY "Zapis audytu przez uprawnione role"
  ON public.admin_audit_log FOR INSERT TO authenticated
  WITH CHECK (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

-- 2. Tabela ustrukturyzowanych blokad użytkowników (ADM-05)
CREATE TABLE IF NOT EXISTS public.admin_blocks (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('user_id', 'author_name', 'fingerprint')),
  target_value TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'items', 'board')),
  expires_at TIMESTAMPTZ,
  blocked_by_name TEXT NOT NULL,
  blocked_by_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_by_name TEXT
);

CREATE INDEX IF NOT EXISTS admin_blocks_target_idx ON public.admin_blocks (target_type, target_value);
CREATE INDEX IF NOT EXISTS admin_blocks_active_idx ON public.admin_blocks (revoked_at, expires_at);

ALTER TABLE public.admin_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tylko admin i moderator zarządzają blokadami" ON public.admin_blocks;
CREATE POLICY "Tylko admin i moderator zarządzają blokadami"
  ON public.admin_blocks FOR ALL TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

-- 3. Zgłoszenia wpisów na Tablicy (ADM-02)
CREATE TABLE IF NOT EXISTS public.board_reports (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES public.board_posts(id) ON DELETE CASCADE,
  reporter_key TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 2 AND 500),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'action_taken')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS board_reports_post_idx ON public.board_reports (post_id, created_at DESC);
CREATE INDEX IF NOT EXISTS board_reports_status_idx ON public.board_reports (status, created_at DESC);

ALTER TABLE public.board_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Publiczne zgłaszanie wpisów tablicy" ON public.board_reports;
CREATE POLICY "Publiczne zgłaszanie wpisów tablicy"
  ON public.board_reports FOR INSERT
  WITH CHECK (char_length(trim(reason)) BETWEEN 2 AND 500);

DROP POLICY IF EXISTS "Admin i moderator widzą zgłoszenia tablicy" ON public.board_reports;
CREATE POLICY "Admin i moderator widzą zgłoszenia tablicy"
  ON public.board_reports FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

-- 4. Funkcja RPC pobierająca sprawy moderacyjne (ogłoszenia + tablica) (ADM-02)
CREATE OR REPLACE FUNCTION public.get_moderation_cases()
RETURNS TABLE (
  case_id TEXT,
  target_type TEXT,
  target_id TEXT,
  reports_count BIGINT,
  latest_reason TEXT,
  latest_report_date TIMESTAMPTZ,
  reasons_list TEXT[],
  case_status TEXT
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    'item_case_' || r.item_id AS case_id,
    'item' AS target_type,
    r.item_id AS target_id,
    COUNT(r.id) AS reports_count,
    (ARRAY_AGG(r.reason ORDER BY r.created_at DESC))[1] AS latest_reason,
    MAX(r.created_at) AS latest_report_date,
    ARRAY_AGG(DISTINCT r.reason) AS reasons_list,
    CASE
      WHEN bool_and(r.status = 'dismissed') THEN 'dismissed'
      WHEN bool_and(r.status = 'action_taken') THEN 'action_taken'
      WHEN bool_or(r.status = 'pending') THEN 'pending'
      ELSE 'reviewed'
    END AS case_status
  FROM public.item_reports r
  GROUP BY r.item_id
  UNION ALL
  SELECT
    'board_case_' || b.post_id AS case_id,
    'board_post' AS target_type,
    b.post_id AS target_id,
    COUNT(b.id) AS reports_count,
    (ARRAY_AGG(b.reason ORDER BY b.created_at DESC))[1] AS latest_reason,
    MAX(b.created_at) AS latest_report_date,
    ARRAY_AGG(DISTINCT b.reason) AS reasons_list,
    CASE
      WHEN bool_and(b.status = 'dismissed') THEN 'dismissed'
      WHEN bool_and(b.status = 'action_taken') THEN 'action_taken'
      WHEN bool_or(b.status = 'pending') THEN 'pending'
      ELSE 'reviewed'
    END AS case_status
  FROM public.board_reports b
  GROUP BY b.post_id
  ORDER BY latest_report_date DESC;
$$;

-- 5. Funkcja RPC do pobierania globalnych metryk analitycznych (ADM-07, ADM-08, ADM-10)
CREATE OR REPLACE FUNCTION public.get_admin_global_metrics(
  start_date TIMESTAMPTZ DEFAULT (NOW() - INTERVAL '30 days'),
  end_date TIMESTAMPTZ DEFAULT NOW(),
  filter_city TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_result JSONB;
  v_total_items BIGINT;
  v_active_items BIGINT;
  v_wystawka_active BIGINT;
  v_oddam_active BIGINT;
  v_oddam_given_count BIGINT;
  v_oddam_cohort_total BIGINT;
  v_oddam_cohort_given_14d BIGINT;
  v_oddam_median_time_hours NUMERIC;
  v_wystawka_unconfirmed BIGINT;
  v_wystawka_total BIGINT;
  v_open_cases BIGINT;
  v_oldest_open_case_age_hours NUMERIC;
  v_resolved_cases BIGINT;
  v_substantive_resolved_cases BIGINT;
  v_global_rescued_count BIGINT;
  v_global_co2_kg NUMERIC;
BEGIN
  IF current_user NOT IN ('postgres', 'service_role')
    AND NOT COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator'), FALSE)
    AND NOT EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  THEN
    RAISE insufficient_privilege USING MESSAGE = 'Moderation access required';
  END IF;

  -- Aktywne oferty w serwisie
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE type = 'wystawka'),
    COUNT(*) FILTER (WHERE type = 'oddam')
  INTO v_active_items, v_wystawka_active, v_oddam_active
  FROM public.items
  WHERE status = 'active'
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- Całkowita liczba w wybranym oknie
  SELECT COUNT(*) INTO v_total_items
  FROM public.items
  WHERE created_at BETWEEN start_date AND end_date
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- Metryki Oddam:
  -- 1) Liczba oddanych według autora w oknie
  SELECT COUNT(*) INTO v_oddam_given_count
  FROM public.items
  WHERE type = 'oddam'
    AND status IN ('taken', 'archived')
    AND created_at BETWEEN start_date AND end_date
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- 2) Kohorta 14-dniowa: oferty oddam utworzone co najmniej 14 dni temu (pełne okno obserwacji)
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status IN ('taken', 'archived'))
  INTO v_oddam_cohort_total, v_oddam_cohort_given_14d
  FROM public.items
  WHERE type = 'oddam'
    AND created_at <= (NOW() - INTERVAL '14 days')
    AND created_at >= (start_date - INTERVAL '14 days')
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- 3) Mediana czasu do oznaczenia jako oddane
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (updated_at - created_at)) / 3600.0)
  INTO v_oddam_median_time_hours
  FROM public.items
  WHERE type = 'oddam'
    AND status IN ('taken', 'archived')
    AND created_at BETWEEN start_date AND end_date
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- Metryki Wystawek:
  -- Wystawki bez żadnego późniejszego potwierdzenia (still_there_votes <= 1)
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE still_there_votes <= 1)
  INTO v_wystawka_total, v_wystawka_unconfirmed
  FROM public.items
  WHERE type = 'wystawka'
    AND created_at BETWEEN start_date AND end_date
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  -- Moderacja: Otwarte sprawy i wiek najstarszej
  SELECT
    COUNT(*),
    COALESCE(MAX(EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600.0), 0)
  INTO v_open_cases, v_oldest_open_case_age_hours
  FROM public.item_reports
  WHERE status = 'pending';

  -- Rozstrzygnięte sprawy i odsetek zasadnych
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'action_taken')
  INTO v_resolved_cases, v_substantive_resolved_cases
  FROM public.item_reports
  WHERE status IN ('action_taken', 'dismissed');

  -- Metodologia CO2 i globalna liczba uratowanych rzeczy (ADM-10):
  -- Wagi kategorii wg KOBiZE / WRAP: meble: 25 kg, agd/elektronika: 35 kg, ubrania/dla_dzieci/ksiazki: 5 kg, inne: 10 kg
  SELECT
    COUNT(*),
    COALESCE(SUM(
      CASE
        WHEN category IN ('meble') THEN 25.0
        WHEN category IN ('elektronika', 'agd') THEN 35.0
        WHEN category IN ('ubrania', 'dla_dzieci', 'ksiazki') THEN 5.0
        WHEN category IN ('rosliny') THEN 2.0
        ELSE 10.0
      END
    ), 0)
  INTO v_global_rescued_count, v_global_co2_kg
  FROM public.items
  WHERE status IN ('taken', 'archived')
    AND (filter_city IS NULL OR address ILIKE '%' || filter_city || '%');

  v_result := jsonb_build_object(
    'activeItems', v_active_items,
    'wystawkaActive', v_wystawka_active,
    'oddamActive', v_oddam_active,
    'totalItemsPeriod', v_total_items,
    'oddamGivenCount', v_oddam_given_count,
    'oddamCohortTotal14d', v_oddam_cohort_total,
    'oddamCohortGiven14d', v_oddam_cohort_given_14d,
    'oddamCohortRatePct', CASE WHEN v_oddam_cohort_total > 0 THEN ROUND((v_oddam_cohort_given_14d::numeric / v_oddam_cohort_total) * 100, 1) ELSE NULL END,
    'oddamMedianHours', ROUND(COALESCE(v_oddam_median_time_hours, 0), 1),
    'wystawkaTotal', v_wystawka_total,
    'wystawkaUnconfirmed', v_wystawka_unconfirmed,
    'wystawkaUnconfirmedRatePct', CASE WHEN v_wystawka_total > 0 THEN ROUND((v_wystawka_unconfirmed::numeric / v_wystawka_total) * 100, 1) ELSE NULL END,
    'openCasesCount', v_open_cases,
    'oldestOpenCaseAgeHours', ROUND(v_oldest_open_case_age_hours, 1),
    'resolvedCasesCount', v_resolved_cases,
    'substantiveResolvedCasesCount', v_substantive_resolved_cases,
    'substantiveRatePct', CASE WHEN v_resolved_cases > 0 THEN ROUND((v_substantive_resolved_cases::numeric / v_resolved_cases) * 100, 1) ELSE NULL END,
    'globalRescuedCount', v_global_rescued_count,
    'globalCo2Kg', ROUND(v_global_co2_kg, 1),
    'co2Methodology', 'Szacunek oparty na kategoriach uratowanych rzeczy (meble: 25kg, agd/elektronika: 35kg, ubrania/książki: 5kg, inne: 10kg)'
  );

  RETURN v_result;
END;
$$;

DROP POLICY IF EXISTS "Admin i moderator aktualizują zgłoszenia tablicy" ON public.board_reports;
CREATE POLICY "Admin i moderator aktualizują zgłoszenia tablicy"
  ON public.board_reports FOR UPDATE TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'moderator')
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

-- Expose only the aggregate, never account records.
create or replace function public.get_registered_account_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from auth.users
  where is_anonymous is not true and deleted_at is null;
$$;

-- Expose only the table operations needed by the API. RLS still filters rows.
REVOKE ALL ON TABLE public.items, public.board_posts, public.item_votes, public.board_likes,
  public.item_messages, public.item_reports, public.board_reports, public.admin_users,
  public.admin_audit_log, public.admin_blocks
  FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT ON TABLE public.items, public.board_posts TO anon, authenticated;
GRANT UPDATE, DELETE ON TABLE public.items, public.board_posts TO authenticated;
GRANT INSERT ON TABLE public.item_reports, public.board_reports TO anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.item_reports, public.board_reports TO authenticated;
GRANT SELECT, INSERT ON TABLE public.admin_audit_log TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_blocks TO authenticated;
GRANT SELECT ON TABLE public.admin_users TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vote_item_status(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vote_item_status(TEXT, TEXT, TEXT) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.toggle_board_like(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_board_like(TEXT, TEXT) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_guest_item(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_guest_item(TEXT, TEXT) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.archive_guest_item(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_guest_item(TEXT, TEXT) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.verify_guest_item_token(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_guest_item_token(TEXT, TEXT) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_reported_items_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_reported_items_summary() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_moderation_cases() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_moderation_cases() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_global_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_global_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_registered_account_count() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_registered_account_count() TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_item_status_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.normalize_guest_edit_token_hash() FROM PUBLIC, anon, authenticated;

-- Private conversations between a listing owner and one registered requester.
CREATE TABLE IF NOT EXISTS public.item_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id TEXT NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_title TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (owner_id <> requester_id),
  UNIQUE (item_id, owner_id, requester_id)
);

CREATE INDEX IF NOT EXISTS item_conversations_owner_idx
  ON public.item_conversations (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS item_conversations_requester_idx
  ON public.item_conversations (requester_id, created_at DESC);

ALTER TABLE public.item_messages
  ADD COLUMN IF NOT EXISTS conversation_id UUID REFERENCES public.item_conversations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS item_messages_conversation_idx
  ON public.item_messages (conversation_id, created_at DESC, id DESC);
ALTER TABLE public.item_messages REPLICA IDENTITY DEFAULT;

ALTER TABLE public.item_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.item_conversations, public.item_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.item_conversations, public.item_messages TO authenticated;
GRANT INSERT (item_id, owner_id, requester_id, item_title, owner_name, requester_name)
  ON TABLE public.item_conversations TO authenticated;
GRANT INSERT (id, item_id, user_id, sender_id, sender_name, sender_provider, text, conversation_id, recipient_id)
  ON TABLE public.item_messages TO authenticated;

DROP POLICY IF EXISTS "Participants read their conversations" ON public.item_conversations;
CREATE POLICY "Participants read their conversations"
  ON public.item_conversations FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND (SELECT auth.uid()) IN (owner_id, requester_id)
  );

DROP POLICY IF EXISTS "Requester starts a conversation with the owner" ON public.item_conversations;
CREATE POLICY "Requester starts a conversation with the owner"
  ON public.item_conversations FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND requester_id = (SELECT auth.uid())
    AND requester_name = COALESCE(
      NULLIF(LEFT(BTRIM((SELECT auth.jwt()) -> 'user_metadata' ->> 'full_name'), 80), ''),
      NULLIF(LEFT(BTRIM((SELECT auth.jwt()) -> 'user_metadata' ->> 'name'), 80), ''),
      'Sąsiad'
    )
    AND EXISTS (
      SELECT 1 FROM public.items AS listing
      WHERE listing.id = item_id
        AND listing.user_id = owner_id
        AND listing.status IN ('active', 'taken')
        AND listing.title = item_title
        AND COALESCE(NULLIF(BTRIM(listing.author_name), ''), 'Autor ogłoszenia') = owner_name
    )
  );

-- Legacy messages have no verified recipient and stay inaccessible to app roles.
DROP POLICY IF EXISTS "Public SELECT item_messages" ON public.item_messages;
DROP POLICY IF EXISTS "Public INSERT item_messages" ON public.item_messages;
DROP POLICY IF EXISTS "Participants read private messages" ON public.item_messages;
CREATE POLICY "Participants read private messages"
  ON public.item_messages FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND conversation_id IS NOT NULL
    AND (SELECT auth.uid()) IN (user_id, recipient_id)
    AND EXISTS (
      SELECT 1 FROM public.item_conversations AS conversation
      WHERE conversation.id = conversation_id
        AND (SELECT auth.uid()) IN (conversation.owner_id, conversation.requester_id)
    )
  );

DROP POLICY IF EXISTS "Participants send to the other participant" ON public.item_messages;
CREATE POLICY "Participants send to the other participant"
  ON public.item_messages FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND user_id = (SELECT auth.uid())
    AND sender_id = user_id::TEXT
    AND char_length(BTRIM(text)) BETWEEN 1 AND 1000
    AND EXISTS (
      SELECT 1 FROM public.item_conversations AS conversation
      WHERE conversation.id = conversation_id
        AND conversation.item_id = item_messages.item_id
        AND (
          (user_id = conversation.owner_id AND recipient_id = conversation.requester_id
            AND sender_name = conversation.owner_name)
          OR
          (user_id = conversation.requester_id AND recipient_id = conversation.owner_id
            AND sender_name = conversation.requester_name)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.send_private_item_message(
  p_message_id TEXT,
  p_text TEXT,
  p_item_id TEXT DEFAULT NULL,
  p_conversation_id UUID DEFAULT NULL
)
RETURNS public.item_messages
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $private_chat$
DECLARE
  account_id UUID := auth.uid();
  conversation public.item_conversations%ROWTYPE;
  message public.item_messages%ROWTYPE;
  listing public.items%ROWTYPE;
  display_name TEXT;
  provider TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'provider', 'email');
BEGIN
  IF account_id IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') <> 'false' THEN
    RAISE insufficient_privilege USING MESSAGE = 'Account required';
  END IF;
  IF p_message_id IS NULL OR char_length(p_message_id) NOT BETWEEN 1 AND 80
    OR p_text IS NULL OR char_length(BTRIM(p_text)) NOT BETWEEN 1 AND 1000
    OR (p_item_id IS NULL) = (p_conversation_id IS NULL) THEN
    RAISE invalid_parameter_value USING MESSAGE = 'Invalid message or conversation';
  END IF;
  IF provider NOT IN ('email', 'google', 'facebook', 'apple') THEN
    provider := 'email';
  END IF;

  IF p_conversation_id IS NOT NULL THEN
    SELECT c.* INTO conversation FROM public.item_conversations AS c
      WHERE c.id = p_conversation_id;
  ELSE
    SELECT i.* INTO listing FROM public.items AS i
      WHERE i.id = p_item_id AND i.status IN ('active', 'taken');
    IF listing.user_id IS NULL OR listing.user_id = account_id THEN
      RAISE insufficient_privilege USING MESSAGE = 'Private chat unavailable for this listing';
    END IF;
    display_name := COALESCE(
      NULLIF(LEFT(BTRIM(auth.jwt() -> 'user_metadata' ->> 'full_name'), 80), ''),
      NULLIF(LEFT(BTRIM(auth.jwt() -> 'user_metadata' ->> 'name'), 80), ''),
      'Sąsiad'
    );
    INSERT INTO public.item_conversations (item_id, owner_id, requester_id, item_title, owner_name, requester_name)
      VALUES (listing.id, listing.user_id, account_id, listing.title,
        COALESCE(NULLIF(BTRIM(listing.author_name), ''), 'Autor ogłoszenia'), display_name)
      ON CONFLICT (item_id, owner_id, requester_id) DO NOTHING;
    SELECT c.* INTO conversation FROM public.item_conversations AS c
      WHERE c.item_id = listing.id AND c.owner_id = listing.user_id AND c.requester_id = account_id;
  END IF;
  IF conversation.id IS NULL OR account_id NOT IN (conversation.owner_id, conversation.requester_id) THEN
    RAISE insufficient_privilege USING MESSAGE = 'Conversation unavailable';
  END IF;

  INSERT INTO public.item_messages (
    id, item_id, conversation_id, user_id, recipient_id, sender_id, sender_name, sender_provider, text
  ) VALUES (
    p_message_id, conversation.item_id, conversation.id, account_id,
    CASE WHEN account_id = conversation.owner_id THEN conversation.requester_id ELSE conversation.owner_id END,
    account_id::TEXT,
    CASE WHEN account_id = conversation.owner_id THEN conversation.owner_name ELSE conversation.requester_name END,
    provider, BTRIM(p_text)
  ) ON CONFLICT (id) DO NOTHING;

  SELECT m.* INTO message FROM public.item_messages AS m
    WHERE m.id = p_message_id AND m.conversation_id = conversation.id
      AND m.user_id = account_id AND m.text = BTRIM(p_text);
  IF message.id IS NULL THEN
    RAISE unique_violation USING MESSAGE = 'Message identifier already in use';
  END IF;
  RETURN message;
END;
$private_chat$;

REVOKE EXECUTE ON FUNCTION public.send_private_item_message(TEXT, TEXT, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_private_item_message(TEXT, TEXT, TEXT, UUID)
  TO authenticated;
