-- ==============================================================================
-- Migration: 20261211000010_memory_gallery_encyclopedia.sql
-- Description: Memory Gallery, pet encyclopedia sections, RLS, storage and seed.
--              Albums are created with 50 pages up front by the app; page numbers are
--              unique only among active (not soft-deleted) pages.
-- Idempotent: safe to run repeatedly in a Supabase SQL Editor.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. REUSE THE EXISTING BREEDS CATALOG FOR THE ENCYCLOPEDIA
-- ------------------------------------------------------------------------------
ALTER TABLE public.breeds
    DROP CONSTRAINT IF EXISTS breeds_species_check;

ALTER TABLE public.breeds
    ADD COLUMN IF NOT EXISTS scientific_name TEXT;

CREATE TABLE IF NOT EXISTS public.encyclopedia_species (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]{2,30}$'),
    label_vi TEXT NOT NULL CHECK (char_length(btrim(label_vi)) BETWEEN 1 AND 50),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

DROP TRIGGER IF EXISTS set_encyclopedia_species_updated_at ON public.encyclopedia_species;
CREATE TRIGGER set_encyclopedia_species_updated_at
    BEFORE UPDATE ON public.encyclopedia_species
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.breeds
    ALTER COLUMN name_en SET NOT NULL,
    ALTER COLUMN name_vi SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_name_en_length'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_name_en_length
            CHECK (char_length(btrim(name_en)) BETWEEN 1 AND 120);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_name_vi_length'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_name_vi_length
            CHECK (char_length(btrim(name_vi)) BETWEEN 1 AND 120);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_description_length'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_description_length
            CHECK (description IS NULL OR char_length(description) <= 500);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_scientific_name_length'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_scientific_name_length
            CHECK (scientific_name IS NULL OR char_length(scientific_name) <= 160);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_common_health_issues_type'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_common_health_issues_type
            CHECK (jsonb_typeof(common_health_issues) = 'array');
    END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_breeds_species_name_vi
    ON public.breeds(species, lower(btrim(name_vi)))
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_breeds_encyclopedia_updated
    ON public.breeds(updated_at DESC)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.breed_encyclopedia_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    breed_id UUID NOT NULL REFERENCES public.breeds(id) ON DELETE CASCADE,
    section_key TEXT NOT NULL CHECK (
        section_key IN (
            'basic_info',
            'appearance',
            'temperament',
            'nutrition',
            'care',
            'health',
            'habitat'
        )
    ),
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    content TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 5000),
    image_path TEXT,
    sort_order INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (breed_id, section_key)
);

CREATE INDEX IF NOT EXISTS idx_breed_encyclopedia_sections_breed
    ON public.breed_encyclopedia_sections(breed_id, sort_order)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_breed_encyclopedia_sections_updated
    ON public.breed_encyclopedia_sections(updated_at DESC)
    WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS set_breed_encyclopedia_sections_updated_at
    ON public.breed_encyclopedia_sections;
CREATE TRIGGER set_breed_encyclopedia_sections_updated_at
    BEFORE UPDATE ON public.breed_encyclopedia_sections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 2. MEMORY GALLERY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.memory_albums (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
    cover_image_path TEXT,
    page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count BETWEEN 1 AND 50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.memory_album_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    album_id UUID NOT NULL REFERENCES public.memory_albums(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL CHECK (page_number BETWEEN 1 AND 50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

-- Older runs of this migration created UNIQUE (album_id, page_number), which also counted
-- soft-deleted pages and made renumbering fail. Drop any such constraint and keep
-- uniqueness only among active pages.
DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.memory_album_pages'::regclass
          AND contype = 'u'
    LOOP
        EXECUTE format('ALTER TABLE public.memory_album_pages DROP CONSTRAINT %I', c.conname);
    END LOOP;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_memory_album_pages_active_number
    ON public.memory_album_pages(album_id, page_number)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.memory_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    album_id UUID NOT NULL REFERENCES public.memory_albums(id) ON DELETE CASCADE,
    page_id UUID NOT NULL REFERENCES public.memory_album_pages(id) ON DELETE CASCADE,
    image_path TEXT NOT NULL,
    title TEXT CHECK (title IS NULL OR char_length(btrim(title)) <= 120),
    note TEXT CHECK (note IS NULL OR char_length(note) <= 1000),
    saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 3),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

-- Supabase does not automatically grant table privileges to authenticated for
-- tables created by migrations. Grant only the operations required by the app.
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE
    public.memory_albums,
    public.memory_album_pages,
    public.memory_photos
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE
    public.breeds,
    public.encyclopedia_species,
    public.breed_encyclopedia_sections
TO authenticated;

CREATE UNIQUE INDEX IF NOT EXISTS uq_memory_photos_active_position
    ON public.memory_photos(page_id, position)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_memory_albums_owner
    ON public.memory_albums(owner_id, updated_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_memory_album_pages_album
    ON public.memory_album_pages(album_id, page_number)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_memory_photos_page
    ON public.memory_photos(page_id, position)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_memory_photos_album
    ON public.memory_photos(album_id, saved_at DESC)
    WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.enforce_memory_album_page_limit()
RETURNS TRIGGER AS $$
BEGIN
    IF (
        SELECT COUNT(*)
        FROM public.memory_album_pages
        WHERE album_id = NEW.album_id
          AND deleted_at IS NULL
    ) >= 50 THEN
        RAISE EXCEPTION 'Một album chỉ được có tối đa 50 trang giấy.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.sync_memory_album_page_count()
RETURNS TRIGGER AS $$
DECLARE
    target_album_id UUID;
    current_page INTEGER;
BEGIN
    target_album_id := COALESCE(NEW.album_id, OLD.album_id);

    IF TG_OP = 'UPDATE'
       AND OLD.deleted_at IS NULL
       AND NEW.deleted_at IS NOT NULL THEN
        UPDATE public.memory_photos
        SET deleted_at = now(),
            updated_at = now()
        WHERE page_id = NEW.id
          AND deleted_at IS NULL;

        FOR current_page IN
            SELECT page_number
            FROM public.memory_album_pages
            WHERE album_id = target_album_id
              AND deleted_at IS NULL
              AND page_number > OLD.page_number
            ORDER BY page_number ASC
        LOOP
            UPDATE public.memory_album_pages
            SET page_number = current_page - 1
            WHERE album_id = target_album_id
              AND page_number = current_page
              AND deleted_at IS NULL;
        END LOOP;
    END IF;

    UPDATE public.memory_albums
    SET page_count = GREATEST(
        1,
        (
            SELECT COUNT(*)
            FROM public.memory_album_pages
            WHERE album_id = target_album_id
              AND deleted_at IS NULL
        )
    )
    WHERE id = target_album_id;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.prevent_memory_album_last_page_delete()
RETURNS TRIGGER AS $$
BEGIN
    IF (
        SELECT page_count
        FROM public.memory_albums
        WHERE id = OLD.album_id
          AND deleted_at IS NULL
    ) <= 1 THEN
        RAISE EXCEPTION 'Album phải có ít nhất 1 trang giấy.';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_memory_album_page_limit ON public.memory_album_pages;
CREATE TRIGGER enforce_memory_album_page_limit
    BEFORE INSERT ON public.memory_album_pages
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_memory_album_page_limit();

DROP TRIGGER IF EXISTS sync_memory_album_page_count ON public.memory_album_pages;
CREATE TRIGGER sync_memory_album_page_count
    AFTER INSERT OR UPDATE OF deleted_at OR DELETE ON public.memory_album_pages
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_memory_album_page_count();

DROP TRIGGER IF EXISTS prevent_memory_album_last_page_delete ON public.memory_album_pages;
CREATE TRIGGER prevent_memory_album_last_page_delete
    BEFORE UPDATE OF deleted_at OR DELETE ON public.memory_album_pages
    FOR EACH ROW
    WHEN (OLD.deleted_at IS NULL)
    EXECUTE FUNCTION public.prevent_memory_album_last_page_delete();

DROP TRIGGER IF EXISTS set_memory_albums_updated_at ON public.memory_albums;
CREATE TRIGGER set_memory_albums_updated_at
    BEFORE UPDATE ON public.memory_albums
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS set_memory_album_pages_updated_at ON public.memory_album_pages;
CREATE TRIGGER set_memory_album_pages_updated_at
    BEFORE UPDATE ON public.memory_album_pages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS set_memory_photos_updated_at ON public.memory_photos;
CREATE TRIGGER set_memory_photos_updated_at
    BEFORE UPDATE ON public.memory_photos
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION public.enforce_memory_page_capacity()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.deleted_at IS NULL AND (
        SELECT COUNT(*)
        FROM public.memory_photos
        WHERE page_id = NEW.page_id
          AND deleted_at IS NULL
          AND id <> NEW.id
    ) >= 4 THEN
        RAISE EXCEPTION 'Một trang giấy chỉ được chứa tối đa 4 ảnh.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.memory_album_pages page
        JOIN public.memory_albums album ON album.id = page.album_id
        WHERE page.id = NEW.page_id
          AND page.album_id = NEW.album_id
          AND page.deleted_at IS NULL
          AND album.deleted_at IS NULL
          AND album.owner_id = NEW.owner_id
    ) THEN
        RAISE EXCEPTION 'Trang ảnh không thuộc album hoặc chủ sở hữu đã chọn.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_memory_page_capacity ON public.memory_photos;
CREATE TRIGGER enforce_memory_page_capacity
    BEFORE INSERT OR UPDATE OF page_id, album_id, owner_id, deleted_at
    ON public.memory_photos
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_memory_page_capacity();

CREATE OR REPLACE FUNCTION public.is_memory_album_owner(album_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.memory_albums
        WHERE id = album_uuid
          AND owner_id = auth.uid()
          AND deleted_at IS NULL
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.delete_memory_album(album_uuid UUID)
RETURNS VOID AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.memory_albums
        WHERE id = album_uuid
          AND owner_id = auth.uid()
          AND deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Không tìm thấy album hoặc bạn không có quyền xóa.';
    END IF;

    UPDATE public.memory_photos
    SET deleted_at = now()
    WHERE album_id = album_uuid
      AND deleted_at IS NULL;

    UPDATE public.memory_album_pages
    SET deleted_at = now()
    WHERE album_id = album_uuid
      AND deleted_at IS NULL;

    UPDATE public.memory_albums
    SET deleted_at = now()
    WHERE id = album_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.delete_memory_album(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_memory_album_owner(UUID) TO authenticated;

INSERT INTO public.memory_album_pages (album_id, page_number)
SELECT album.id, 1
FROM public.memory_albums album
WHERE album.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1
      FROM public.memory_album_pages page
      WHERE page.album_id = album.id
        AND page.deleted_at IS NULL
  );

UPDATE public.memory_albums album
SET page_count = GREATEST(
    1,
    (
        SELECT COUNT(*)
        FROM public.memory_album_pages page
        WHERE page.album_id = album.id
          AND page.deleted_at IS NULL
    )
);

-- ------------------------------------------------------------------------------
-- 3. ROW-LEVEL SECURITY
-- ------------------------------------------------------------------------------
ALTER TABLE public.breed_encyclopedia_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encyclopedia_species ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_album_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "encyclopedia_sections_select_authenticated"
    ON public.breed_encyclopedia_sections;
CREATE POLICY "encyclopedia_sections_select_authenticated"
    ON public.breed_encyclopedia_sections
    FOR SELECT
    TO authenticated
    USING (deleted_at IS NULL OR public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_sections_insert_admin"
    ON public.breed_encyclopedia_sections;
CREATE POLICY "encyclopedia_sections_insert_admin"
    ON public.breed_encyclopedia_sections
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_sections_update_admin"
    ON public.breed_encyclopedia_sections;
CREATE POLICY "encyclopedia_sections_update_admin"
    ON public.breed_encyclopedia_sections
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_sections_delete_admin"
    ON public.breed_encyclopedia_sections;
CREATE POLICY "encyclopedia_sections_delete_admin"
    ON public.breed_encyclopedia_sections
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_species_select_authenticated"
    ON public.encyclopedia_species;
CREATE POLICY "encyclopedia_species_select_authenticated"
    ON public.encyclopedia_species
    FOR SELECT
    TO authenticated
    USING (deleted_at IS NULL OR public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_species_insert_admin"
    ON public.encyclopedia_species;
CREATE POLICY "encyclopedia_species_insert_admin"
    ON public.encyclopedia_species
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_species_update_admin"
    ON public.encyclopedia_species;
CREATE POLICY "encyclopedia_species_update_admin"
    ON public.encyclopedia_species
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_species_delete_admin"
    ON public.encyclopedia_species;
CREATE POLICY "encyclopedia_species_delete_admin"
    ON public.encyclopedia_species
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "memory_albums_select_owner" ON public.memory_albums;
CREATE POLICY "memory_albums_select_owner"
    ON public.memory_albums
    FOR SELECT
    TO authenticated
    USING (owner_id = auth.uid() AND deleted_at IS NULL);

DROP POLICY IF EXISTS "memory_albums_insert_owner" ON public.memory_albums;
CREATE POLICY "memory_albums_insert_owner"
    ON public.memory_albums
    FOR INSERT
    TO authenticated
    WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "memory_albums_update_owner" ON public.memory_albums;
CREATE POLICY "memory_albums_update_owner"
    ON public.memory_albums
    FOR UPDATE
    TO authenticated
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "memory_albums_delete_owner" ON public.memory_albums;
CREATE POLICY "memory_albums_delete_owner"
    ON public.memory_albums
    FOR DELETE
    TO authenticated
    USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "memory_pages_select_owner" ON public.memory_album_pages;
CREATE POLICY "memory_pages_select_owner"
    ON public.memory_album_pages
    FOR SELECT
    TO authenticated
    USING (
        deleted_at IS NULL
        AND public.is_memory_album_owner(album_id)
    );

DROP POLICY IF EXISTS "memory_pages_insert_owner" ON public.memory_album_pages;
CREATE POLICY "memory_pages_insert_owner"
    ON public.memory_album_pages
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_memory_album_owner(album_id));

DROP POLICY IF EXISTS "memory_pages_update_owner" ON public.memory_album_pages;
CREATE POLICY "memory_pages_update_owner"
    ON public.memory_album_pages
    FOR UPDATE
    TO authenticated
    USING (public.is_memory_album_owner(album_id))
    WITH CHECK (public.is_memory_album_owner(album_id));

DROP POLICY IF EXISTS "memory_pages_delete_owner" ON public.memory_album_pages;
CREATE POLICY "memory_pages_delete_owner"
    ON public.memory_album_pages
    FOR DELETE
    TO authenticated
    USING (public.is_memory_album_owner(album_id));

DROP POLICY IF EXISTS "memory_photos_select_owner" ON public.memory_photos;
CREATE POLICY "memory_photos_select_owner"
    ON public.memory_photos
    FOR SELECT
    TO authenticated
    USING (
        owner_id = auth.uid()
        AND deleted_at IS NULL
        AND public.is_memory_album_owner(album_id)
    );

DROP POLICY IF EXISTS "memory_photos_insert_owner" ON public.memory_photos;
CREATE POLICY "memory_photos_insert_owner"
    ON public.memory_photos
    FOR INSERT
    TO authenticated
    WITH CHECK (
        owner_id = auth.uid()
        AND public.is_memory_album_owner(album_id)
    );

DROP POLICY IF EXISTS "memory_photos_update_owner" ON public.memory_photos;
CREATE POLICY "memory_photos_update_owner"
    ON public.memory_photos
    FOR UPDATE
    TO authenticated
    USING (owner_id = auth.uid() AND public.is_memory_album_owner(album_id))
    WITH CHECK (owner_id = auth.uid() AND public.is_memory_album_owner(album_id));

DROP POLICY IF EXISTS "memory_photos_delete_owner" ON public.memory_photos;
CREATE POLICY "memory_photos_delete_owner"
    ON public.memory_photos
    FOR DELETE
    TO authenticated
    USING (owner_id = auth.uid() AND public.is_memory_album_owner(album_id));

-- ------------------------------------------------------------------------------
-- 4. STORAGE
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'memory-gallery',
        'memory-gallery',
        false,
        10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'encyclopedia-images',
        'encyclopedia-images',
        false,
        10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "memory_gallery_owner_select" ON storage.objects;
CREATE POLICY "memory_gallery_owner_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'memory-gallery'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "memory_gallery_owner_insert" ON storage.objects;
CREATE POLICY "memory_gallery_owner_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'memory-gallery'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "memory_gallery_owner_update" ON storage.objects;
CREATE POLICY "memory_gallery_owner_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'memory-gallery'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'memory-gallery'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "memory_gallery_owner_delete" ON storage.objects;
CREATE POLICY "memory_gallery_owner_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'memory-gallery'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "encyclopedia_images_authenticated_select" ON storage.objects;
CREATE POLICY "encyclopedia_images_authenticated_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (bucket_id = 'encyclopedia-images');

DROP POLICY IF EXISTS "encyclopedia_images_admin_insert" ON storage.objects;
CREATE POLICY "encyclopedia_images_admin_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'encyclopedia-images' AND public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_images_admin_update" ON storage.objects;
CREATE POLICY "encyclopedia_images_admin_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (bucket_id = 'encyclopedia-images' AND public.is_admin())
    WITH CHECK (bucket_id = 'encyclopedia-images' AND public.is_admin());

DROP POLICY IF EXISTS "encyclopedia_images_admin_delete" ON storage.objects;
CREATE POLICY "encyclopedia_images_admin_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (bucket_id = 'encyclopedia-images' AND public.is_admin());

-- ------------------------------------------------------------------------------
-- 5. SEED A SMALL ENCYCLOPEDIA SAMPLE SET
-- ------------------------------------------------------------------------------
INSERT INTO public.encyclopedia_species (code, label_vi, sort_order)
VALUES
    ('dog', 'Chó', 1),
    ('cat', 'Mèo', 2),
    ('bird', 'Chim', 3),
    ('other', 'Khác', 4)
ON CONFLICT (code) DO UPDATE SET
    label_vi = EXCLUDED.label_vi,
    sort_order = EXCLUDED.sort_order,
    deleted_at = NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'breeds_species_fk'
          AND conrelid = 'public.breeds'::regclass
    ) THEN
        ALTER TABLE public.breeds
            ADD CONSTRAINT breeds_species_fk
            FOREIGN KEY (species)
            REFERENCES public.encyclopedia_species(code)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END
$$;

INSERT INTO public.breeds (
    species,
    name_en,
    name_vi,
    scientific_name,
    size_category,
    typical_weight_min_kg,
    typical_weight_max_kg,
    description,
    common_health_issues,
    image_url
)
SELECT
    seed.species,
    seed.name_en,
    seed.name_vi,
    seed.scientific_name,
    seed.size_category,
    seed.typical_weight_min_kg,
    seed.typical_weight_max_kg,
    seed.description,
    seed.common_health_issues::jsonb,
    NULL
FROM (
    VALUES
        ('dog'::text, 'Golden Retriever', 'Golden Retriever', 'Canis lupus familiaris', 'large'::text, 25.00, 34.00, 'Giống chó thân thiện, thông minh và trung thành.', '["Dysplasia khớp hông", "Bệnh tim", "Ung thư"]'::text),
        ('dog'::text, 'Poodle', 'Poodle', 'Canis lupus familiaris', 'small'::text, 4.00, 9.00, 'Thông minh, nhanh nhẹn và dễ huấn luyện.', '["Bệnh thần kinh", "Bệnh mắt", "Nhiễm trùng tai"]'::text),
        ('cat'::text, 'Persian', 'Mèo Ba Tư', 'Felis catus', 'medium'::text, 3.00, 5.50, 'Dịu dàng, điềm tĩnh và có bộ lông dài bồng bềnh.', '["Bệnh đường hô hấp", "Suy thận", "Viêm mắt"]'::text),
        ('cat'::text, 'British Shorthair', 'Mèo Anh lông ngắn', 'Felis catus', 'medium'::text, 4.00, 7.00, 'Điềm tĩnh, trung thành và thích một môi trường ổn định.', '["Thừa cân", "Bệnh tim", "Viêm nha chu"]'::text)
) AS seed(
    species,
    name_en,
    name_vi,
    scientific_name,
    size_category,
    typical_weight_min_kg,
    typical_weight_max_kg,
    description,
    common_health_issues
)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.breeds existing
    WHERE existing.species = seed.species
      AND lower(btrim(existing.name_vi)) = lower(btrim(seed.name_vi))
);

WITH seed_sections (breed_name, section_key, title, content, sort_order) AS (
    VALUES
        ('Golden Retriever', 'basic_info', 'Thông tin cơ bản', 'Nguồn gốc: Scotland. Tên giống: Golden Retriever. Đặc điểm nhận dạng: bộ lông vàng dày, đôi mắt nâu hiền hòa và dáng vóc cân đối.', 1),
        ('Golden Retriever', 'appearance', 'Ngoại hình', 'Cân nặng thường từ 25–34 kg, thân hình săn chắc, lông kép dày óng và có khả năng chống thấm nước.', 2),
        ('Golden Retriever', 'temperament', 'Tính cách', 'Thân thiện, kiên nhẫn với trẻ nhỏ, hòa đồng với vật nuôi khác và rất thích tương tác cùng gia đình.', 3),
        ('Golden Retriever', 'nutrition', 'Dinh dưỡng', 'Chọn thức ăn giàu protein chất lượng cao, bổ sung Omega-3 và Glucosamine; chia 2 bữa mỗi ngày và kiểm soát khẩu phần.', 4),
        ('Golden Retriever', 'care', 'Chăm sóc', 'Chải lông 3–4 lần/tuần, vệ sinh tai định kỳ, cắt móng và vận động ít nhất 45–60 phút mỗi ngày.', 5),
        ('Golden Retriever', 'health', 'Sức khỏe', 'Theo dõi dysplasia khớp hông, bệnh tim và ung thư; khám thú y định kỳ và duy trì kiểm soát cân nặng.', 6),
        ('Golden Retriever', 'habitat', 'Môi trường sống', 'Phù hợp nhà có sân hoặc căn hộ rộng nếu được vận động đầy đủ; cần không gian thoáng và tránh nóng bức kéo dài.', 7),
        ('Poodle', 'basic_info', 'Thông tin cơ bản', 'Nguồn gốc: châu Âu. Tên giống: Poodle. Đặc điểm nhận dạng: lông xoăn dày, dáng thanh thoát và trí thông minh cao.', 1),
        ('Poodle', 'appearance', 'Ngoại hình', 'Có nhiều kích thước từ toy đến standard; cân nặng tùy size, bộ lông xoăn ít rụng và cần chăm sóc thường xuyên.', 2),
        ('Poodle', 'temperament', 'Tính cách', 'Nhanh nhẹn, cảnh giác, dễ huấn luyện và gắn bó với chủ; cần kích thích trí tuệ hàng ngày.', 3),
        ('Poodle', 'nutrition', 'Dinh dưỡng', 'Dùng thức ăn phù hợp kích thước và độ tuổi, chia khẩu phần hợp lý để tránh thừa cân.', 4),
        ('Poodle', 'care', 'Chăm sóc', 'Chải lông hằng ngày, cắt tỉa định kỳ, vệ sinh tai và chăm sóc răng.', 5),
        ('Poodle', 'health', 'Sức khỏe', 'Theo dõi bệnh mắt, bệnh thần kinh và nhiễm trùng tai; khám sức khỏe định kỳ.', 6),
        ('Poodle', 'habitat', 'Môi trường sống', 'Phù hợp nhiều loại không gian nếu có vận động và kích thích tinh thần; tránh nhiệt độ cực đoan.', 7),
        ('Mèo Ba Tư', 'basic_info', 'Thông tin cơ bản', 'Nguồn gốc: Ba Tư. Tên giống: Mèo Ba Tư. Đặc điểm nhận dạng: mặt tròn, mũi ngắn và bộ lông dài bồng bềnh.', 1),
        ('Mèo Ba Tư', 'appearance', 'Ngoại hình', 'Kích thước trung bình, thân chắc, lông dài dày và nhiều màu; mắt tròn lớn.', 2),
        ('Mèo Ba Tư', 'temperament', 'Tính cách', 'Dịu dàng, điềm tĩnh, ít hiếu động và thích môi trường yên tĩnh.', 3),
        ('Mèo Ba Tư', 'nutrition', 'Dinh dưỡng', 'Chọn thức ăn phù hợp tuổi, kiểm soát cân nặng và luôn cung cấp nước sạch.', 4),
        ('Mèo Ba Tư', 'care', 'Chăm sóc', 'Chải lông mỗi ngày, vệ sinh mắt tai, cắt móng và chăm sóc răng.', 5),
        ('Mèo Ba Tư', 'health', 'Sức khỏe', 'Theo dõi bệnh đường hô hấp, suy thận và vấn đề mắt; khám thú y định kỳ.', 6),
        ('Mèo Ba Tư', 'habitat', 'Môi trường sống', 'Phù hợp nhà trong nhà, môi trường sạch và ít ồn; cần khu vực nghỉ ngơi thoải mái.', 7),
        ('Mèo Anh lông ngắn', 'basic_info', 'Thông tin cơ bản', 'Nguồn gốc: Anh. Tên giống: Mèo Anh lông ngắn. Đặc điểm nhận dạng: đầu tròn, cơ thể chắc khỏe và lông ngắn dày.', 1),
        ('Mèo Anh lông ngắn', 'appearance', 'Ngoại hình', 'Kích thước trung bình, thân chắc, lông ngắn dày và nhiều màu.', 2),
        ('Mèo Anh lông ngắn', 'temperament', 'Tính cách', 'Điềm tĩnh, trung thành, ít gây rối và thích thói quen ổn định.', 3),
        ('Mèo Anh lông ngắn', 'nutrition', 'Dinh dưỡng', 'Thức ăn giàu protein với khẩu phần phù hợp; kiểm soát calo để tránh thừa cân.', 4),
        ('Mèo Anh lông ngắn', 'care', 'Chăm sóc', 'Chải lông 1–2 lần/tuần, vệ sinh răng, tai và móng; cung cấp đồ leo trèo.', 5),
        ('Mèo Anh lông ngắn', 'health', 'Sức khỏe', 'Theo dõi bệnh tim, thừa cân và viêm nha chu; tiêm phòng và khám định kỳ.', 6),
        ('Mèo Anh lông ngắn', 'habitat', 'Môi trường sống', 'Phù hợp nhà trong nhà, cần không gian nghỉ, khu vực chơi và môi trường ổn định.', 7)
)
INSERT INTO public.breed_encyclopedia_sections (
    breed_id,
    section_key,
    title,
    content,
    sort_order
)
SELECT
    breed.id,
    seed.section_key,
    seed.title,
    seed.content,
    seed.sort_order
FROM seed_sections seed
JOIN public.breeds breed
    ON lower(btrim(breed.name_vi)) = lower(btrim(seed.breed_name))
ON CONFLICT (breed_id, section_key) DO UPDATE SET
    title = EXCLUDED.title,
    content = EXCLUDED.content,
    sort_order = EXCLUDED.sort_order,
    deleted_at = NULL;