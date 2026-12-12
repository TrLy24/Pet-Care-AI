CREATE TABLE public.pet_public_profiles (
  pet_id UUID PRIMARY KEY REFERENCES public.pets(id) ON DELETE CASCADE,
  public_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  public_name TEXT,
  public_species TEXT CHECK (public_species IS NULL OR public_species IN ('dog', 'cat')),
  public_breed TEXT,
  public_photo_url TEXT,
  public_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pet_public_profiles_has_public_data CHECK (
    NOT is_enabled OR num_nonnulls(public_name, public_species, public_breed, public_photo_url, public_message) > 0
  )
);

CREATE TRIGGER set_pet_public_profiles_updated_at
  BEFORE UPDATE ON public.pet_public_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.pet_public_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pet_public_profiles FROM anon, authenticated;
GRANT SELECT (
  public_token, is_enabled, public_name, public_species, public_breed, public_photo_url, public_message
) ON public.pet_public_profiles TO anon, authenticated;

CREATE POLICY pet_public_profiles_lookup ON public.pet_public_profiles
  FOR SELECT USING (is_enabled);

CREATE TABLE public.pet_found_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  found_location TEXT NOT NULL CHECK (char_length(found_location) BETWEEN 1 AND 160),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1200),
  contact_info TEXT CHECK (contact_info IS NULL OR char_length(contact_info) <= 180),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pet_found_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pet_found_reports FROM anon, authenticated;
GRANT SELECT ON public.pet_found_reports TO authenticated;

CREATE POLICY pet_found_reports_owner_select ON public.pet_found_reports
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE pets.id = pet_found_reports.pet_id
        AND pets.owner_id = auth.uid()
        AND pets.deleted_at IS NULL
    )
  );

CREATE OR REPLACE FUNCTION public.get_pet_public_profile(p_pet_id UUID)
RETURNS TABLE (
  public_token UUID,
  is_enabled BOOLEAN,
  public_name TEXT,
  public_species TEXT,
  public_breed TEXT,
  public_photo_url TEXT,
  public_message TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT profile.public_token, profile.is_enabled, profile.public_name, profile.public_species,
         profile.public_breed, profile.public_photo_url, profile.public_message
  FROM public.pet_public_profiles AS profile
  JOIN public.pets AS pet ON pet.id = profile.pet_id
  WHERE profile.pet_id = p_pet_id
    AND pet.owner_id = auth.uid()
    AND pet.deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.save_pet_public_profile(
  p_pet_id UUID,
  p_public_name TEXT,
  p_public_species TEXT,
  p_public_breed TEXT,
  p_public_photo_url TEXT,
  p_public_message TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  saved_token UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.pets
    WHERE id = p_pet_id AND owner_id = auth.uid() AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Pet not found or access denied' USING ERRCODE = '42501';
  END IF;

  IF num_nonnulls(p_public_name, p_public_species, p_public_breed, p_public_photo_url, p_public_message) = 0 THEN
    RAISE EXCEPTION 'At least one public pet detail must be selected';
  END IF;

  INSERT INTO public.pet_public_profiles (
    pet_id, public_name, public_species, public_breed, public_photo_url, public_message
  ) VALUES (
    p_pet_id, p_public_name, p_public_species, p_public_breed, p_public_photo_url, p_public_message
  )
  ON CONFLICT (pet_id) DO UPDATE SET
    is_enabled = true,
    public_name = EXCLUDED.public_name,
    public_species = EXCLUDED.public_species,
    public_breed = EXCLUDED.public_breed,
    public_photo_url = EXCLUDED.public_photo_url,
    public_message = EXCLUDED.public_message
  RETURNING public_token INTO saved_token;

  RETURN saved_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.disable_pet_public_profile(p_pet_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.pet_public_profiles AS profile
  USING public.pets AS pet
  WHERE profile.pet_id = p_pet_id
    AND pet.id = profile.pet_id
    AND pet.owner_id = auth.uid()
    AND pet.deleted_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_pet_found_report(
  p_public_token UUID,
  p_found_location TEXT,
  p_message TEXT,
  p_contact_info TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  report_id UUID;
BEGIN
  IF char_length(btrim(p_found_location)) NOT BETWEEN 1 AND 160
     OR char_length(btrim(p_message)) NOT BETWEEN 1 AND 1200
     OR char_length(COALESCE(p_contact_info, '')) > 180 THEN
    RAISE EXCEPTION 'Invalid report details';
  END IF;

  INSERT INTO public.pet_found_reports (pet_id, found_location, message, contact_info)
  SELECT profile.pet_id, btrim(p_found_location), btrim(p_message), NULLIF(btrim(p_contact_info), '')
  FROM public.pet_public_profiles AS profile
  JOIN public.pets AS pet ON pet.id = profile.pet_id
  WHERE profile.public_token = p_public_token
    AND profile.is_enabled
    AND pet.deleted_at IS NULL
  RETURNING id INTO report_id;

  IF report_id IS NULL THEN
    RAISE EXCEPTION 'Pet identity is unavailable';
  END IF;

  RETURN report_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_pet_public_profile(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_pet_public_profile(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.disable_pet_public_profile(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_pet_found_report(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_pet_public_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_pet_public_profile(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.disable_pet_public_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_pet_found_report(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE TABLE public.user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('suggestion', 'bug', 'review')),
  rating SMALLINT CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 3000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX user_feedback_status_created_idx ON public.user_feedback(status, created_at DESC);
CREATE INDEX user_feedback_user_created_idx ON public.user_feedback(user_id, created_at DESC);

CREATE TRIGGER set_user_feedback_updated_at
  BEFORE UPDATE ON public.user_feedback
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.user_feedback TO authenticated;

CREATE POLICY user_feedback_select_own_or_admin ON public.user_feedback
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY user_feedback_insert_own ON public.user_feedback
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.admin_set_feedback_status(p_feedback_id UUID, p_status TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('new', 'in_progress', 'resolved') THEN
    RAISE EXCEPTION 'Invalid feedback status';
  END IF;

  UPDATE public.user_feedback SET status = p_status WHERE id = p_feedback_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Feedback not found';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_feedback_status(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_feedback_status(UUID, TEXT) TO authenticated;
