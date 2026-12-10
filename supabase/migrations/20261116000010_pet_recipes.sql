-- ==============================================================================
-- Migration: 20261116000010_pet_recipes.sql
-- Description: Pet Cooking Recipes (Công thức nấu ăn cho thú cưng)
--              Includes pet_recipes table, trigger, partial unique slug index,
--              Row-Level Security (RLS) policies, grants, and curated seed recipes.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PET RECIPES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pet_recipes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT,
    species TEXT NOT NULL CHECK (species IN ('all', 'dog', 'cat')),
    life_stage TEXT NOT NULL CHECK (life_stage IN ('all', 'puppy_kitten', 'adult', 'senior')),
    prep_time_minutes INTEGER NOT NULL DEFAULT 15,
    servings_base_weight_kg NUMERIC NOT NULL DEFAULT 5.0,
    calories_per_serving NUMERIC NOT NULL DEFAULT 200,
    ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
    steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    nutrition_notes TEXT,
    toxic_warnings TEXT,
    cover_image_url TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'hidden')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

-- ------------------------------------------------------------------------------
-- 2. UPDATED_AT TRIGGER
-- ------------------------------------------------------------------------------
DROP TRIGGER IF EXISTS set_pet_recipes_updated_at ON public.pet_recipes;
CREATE TRIGGER set_pet_recipes_updated_at
    BEFORE UPDATE ON public.pet_recipes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 3. INDEXES
-- ------------------------------------------------------------------------------
-- Partial Unique Index: allows reusing slugs of soft-deleted recipes
CREATE UNIQUE INDEX IF NOT EXISTS idx_pet_recipes_slug_active
    ON public.pet_recipes(slug)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pet_recipes_status_species
    ON public.pet_recipes(status, species, life_stage)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pet_recipes_updated_at
    ON public.pet_recipes(updated_at DESC);

-- ------------------------------------------------------------------------------
-- 4. ROW-LEVEL SECURITY (RLS) POLICIES & GRANTS
-- ------------------------------------------------------------------------------
ALTER TABLE public.pet_recipes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pet_recipes_select" ON public.pet_recipes;
CREATE POLICY "pet_recipes_select" ON public.pet_recipes
    FOR SELECT
    USING (
        (status = 'published' AND deleted_at IS NULL)
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "pet_recipes_insert_admin" ON public.pet_recipes;
CREATE POLICY "pet_recipes_insert_admin" ON public.pet_recipes
    FOR INSERT
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "pet_recipes_update_admin" ON public.pet_recipes;
CREATE POLICY "pet_recipes_update_admin" ON public.pet_recipes
    FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "pet_recipes_delete_admin" ON public.pet_recipes;
CREATE POLICY "pet_recipes_delete_admin" ON public.pet_recipes
    FOR DELETE
    USING (public.is_admin());

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.pet_recipes TO postgres, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. SEED CURATED VETERINARY RECIPES (Chó & Mèo)
-- ------------------------------------------------------------------------------
INSERT INTO public.pet_recipes (
    id,
    title,
    slug,
    description,
    species,
    life_stage,
    prep_time_minutes,
    servings_base_weight_kg,
    calories_per_serving,
    ingredients,
    steps,
    nutrition_notes,
    toxic_warnings,
    cover_image_url,
    status
) VALUES
(
    'e1111111-1111-1111-1111-111111111111',
    'Pate Ức Gà Bí Đỏ Mềm Mịn',
    'pate-uc-ga-bi-do-mem-min',
    'Món pate tự làm giàu đạm nạc, dễ tiêu hóa và giàu beta-carotene giúp sáng mắt, mượt lông cho cả chó và mèo.',
    'all',
    'all',
    25,
    5.0,
    220,
    '[
      {"name": "Ức gà phi lê bỏ da", "amount": 120, "unit": "g", "isOptional": false},
      {"name": "Bí đỏ gọt vỏ bỏ hạt", "amount": 50, "unit": "g", "isOptional": false},
      {"name": "Gan gà tươi", "amount": 15, "unit": "g", "isOptional": true},
      {"name": "Nước dùng xương không muối", "amount": 60, "unit": "ml", "isOptional": false},
      {"name": "Dầu cá hồi", "amount": 2, "unit": "ml", "isOptional": true}
    ]'::jsonb,
    '[
      {"order": 1, "instruction": "Rửa sạch ức gà và gan gà, thái miếng nhỏ vừa ăn."},
      {"order": 2, "instruction": "Bí đỏ cắt hạt lựu, hấp cách thủy cùng ức gà và gan gà trong 15 phút cho đến khi chín mềm."},
      {"order": 3, "instruction": "Cho hỗn hợp đã hấp vào máy xay cùng nước dùng xương không muối, xay nhuyễn thành dạng pate mịn."},
      {"order": 4, "instruction": "Để nguội xuống dưới 38°C rồi trộn thêm dầu cá hồi trước khi cho thú cưng thưởng thức."}
    ]'::jsonb,
    'Cung cấp tỷ lệ đạm động vật cao (~26g protein/khẩu phần), ít chất béo, phù hợp cho thú cưng đang hồi phục hoặc kén ăn.',
    'Tuyệt đối không nêm muối, hành, tỏi, hạt nêm hoặc bơ thực vật. Không dùng hạt bí đỏ chưa bóc vỏ.',
    'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=800&q=80',
    'published'
),
(
    'e2222222-2222-2222-2222-222222222222',
    'Súp Cá Hồi Dinh Dưỡng Cấp Nước',
    'sup-ca-hoi-dinh-duong-cap-nuoc',
    'Súp ấm giàu Omega-3 (EPA/DHA) và Taurine tự nhiên, đặc biệt tốt cho mèo lười uống nước và bảo vệ tim mạch, da lông.',
    'cat',
    'adult',
    20,
    4.0,
    180,
    '[
      {"name": "Phi lê cá hồi tươi bỏ xương", "amount": 90, "unit": "g", "isOptional": false},
      {"name": "Bí xanh (bí ngòi) băm nhỏ", "amount": 25, "unit": "g", "isOptional": false},
      {"name": "Lòng đỏ trứng gà", "amount": 15, "unit": "g", "isOptional": true},
      {"name": "Nước lọc ấm", "amount": 100, "unit": "ml", "isOptional": false}
    ]'::jsonb,
    '[
      {"order": 1, "instruction": "Kiểm tra kỹ và rút sạch toàn bộ xương dăm trên miếng phi lê cá hồi."},
      {"order": 2, "instruction": "Đun sôi nước lọc, hạ lửa nhỏ và luộc chín cá hồi cùng bí xanh băm nhỏ trong 8–10 phút."},
      {"order": 3, "instruction": "Dằm nhỏ thịt cá hồi trong nước súp, khuấy đều lòng đỏ trứng (nếu dùng) cho đến khi chín hoàn toàn."},
      {"order": 4, "instruction": "Để nguội ấm tay trước khi phục vụ để giữ trọn hương thơm kích thích mèo ăn."}
    ]'::jsonb,
    'Giàu axit béo Omega-3 giúp giảm rụng lông, giảm búi lông và hỗ trợ cấp ẩm đường tiết niệu cho mèo.',
    'Phải nấu chín kỹ cá hồi và trứng để tránh vi khuẩn Salmonella và men Thiaminase phá hủy vitamin B1. Lọc sạch 100% xương cá.',
    'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=800&q=80',
    'published'
),
(
    'e3333333-3333-3333-3333-333333333333',
    'Cơm Trộn Bò Nạc Rau Củ Năng Lượng',
    'com-tron-bo-nac-rau-cu-nang-luong',
    'Bữa chính cân bằng đạm, tinh bột chậm và chất xơ cho chó trưởng thành năng động.',
    'dog',
    'adult',
    30,
    10.0,
    380,
    '[
      {"name": "Thịt bò thăn nạc băm", "amount": 150, "unit": "g", "isOptional": false},
      {"name": "Cơm gạo lứt nấu mềm", "amount": 80, "unit": "g", "isOptional": false},
      {"name": "Cà rốt thái hạt lựu nhỏ", "amount": 40, "unit": "g", "isOptional": false},
      {"name": "Đậu Hà Lan hấp chín", "amount": 25, "unit": "g", "isOptional": true},
      {"name": "Dầu ô liu nguyên chất", "amount": 5, "unit": "ml", "isOptional": false}
    ]'::jsonb,
    '[
      {"order": 1, "instruction": "Luộc hoặc hấp chín mềm cà rốt và đậu Hà Lan."},
      {"order": 2, "instruction": "Áp chảo thịt bò nạc với 1 chút nước lọc (không dầu mỡ chiên rán) đến khi chín tới."},
      {"order": 3, "instruction": "Trộn đều cơm gạo lứt nấu mềm, thịt bò và rau củ đã chín."},
      {"order": 4, "instruction": "Rưới dầu ô liu lên trên, đảo đều và để nguội trước khi cho cún ăn."}
    ]'::jsonb,
    'Cung cấp sắt, kẽm, vitamin B12 từ thịt bò cùng chất xơ hòa tan giúp hệ tiêu hóa ổn định và phân khuôn đẹp.',
    'Không dùng thịt bò ướp gia vị, không thêm hành tây, tỏi tây, hẹ hay nho khô vào cơm trộn.',
    'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=800&q=80',
    'published'
),
(
    'e4444444-4444-4444-4444-444444444444',
    'Gà Viên Hấp Khoai Lang Cho Chó Mèo Nhỏ',
    'ga-vien-hap-khoai-lang-cho-cho-meo-nho',
    'Thức ăn dặm mềm xốp, giàu năng lượng và dễ nhai nuốt cho chó con, mèo con từ 2–12 tháng tuổi.',
    'all',
    'puppy_kitten',
    25,
    2.5,
    190,
    '[
      {"name": "Thịt ức gà xay nhuyễn", "amount": 80, "unit": "g", "isOptional": false},
      {"name": "Khoai lang vàng hấp nghiền", "amount": 35, "unit": "g", "isOptional": false},
      {"name": "Lòng đỏ trứng cút", "amount": 15, "unit": "g", "isOptional": false},
      {"name": "Sữa dê dành riêng cho thú cưng", "amount": 20, "unit": "ml", "isOptional": true}
    ]'::jsonb,
    '[
      {"order": 1, "instruction": "Hấp chín khoai lang vàng rồi nghiền thật mịn."},
      {"order": 2, "instruction": "Trộn thịt ức gà xay, khoai lang nghiền và lòng đỏ trứng cút thành hỗn hợp dẻo."},
      {"order": 3, "instruction": "Vo thành từng viên nhỏ cỡ đầu ngón tay để bé dễ nhai."},
      {"order": 4, "instruction": "Hấp cách thủy 12–15 phút cho chín kỹ hoàn toàn, để nguội rồi rưới thêm sữa dê ấm nếu cần."}
    ]'::jsonb,
    'Giàu đạm dễ hấp thu và Lecithin từ lòng đỏ trứng hỗ trợ phát triển trí não và hệ miễn dịch non nớt.',
    'Tuyệt đối không dùng sữa bò tươi của người (gây tiêu chảy do không dung nạp Lactose). Đảm bảo thịt gà chín 100%.',
    'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=800&q=80',
    'published'
),
(
    'e5555555-5555-5555-5555-555555555555',
    'Cháo Yến Mạch Thịt Heo Nạc Cho Thú Cưng Cao Tuổi',
    'chao-yen-mach-thit-heo-nac-cao-tuoi',
    'Món ăn thanh đạm, ít phốt pho và mềm mượt giúp bảo vệ thận, răng nướu và khớp cho chó mèo lớn tuổi.',
    'all',
    'senior',
    25,
    6.0,
    210,
    '[
      {"name": "Thịt thăn heo nạc băm mịn", "amount": 90, "unit": "g", "isOptional": false},
      {"name": "Yến mạch cán dẹt", "amount": 35, "unit": "g", "isOptional": false},
      {"name": "Cải bó xôi (rau bina) băm nhuyễn", "amount": 20, "unit": "g", "isOptional": true},
      {"name": "Nước lọc", "amount": 160, "unit": "ml", "isOptional": false}
    ]'::jsonb,
    '[
      {"order": 1, "instruction": "Ngâm yến mạch với nước lọc trong 5 phút rồi đun lửa nhỏ đến khi nở mềm thành cháo."},
      {"order": 2, "instruction": "Cho thịt thăn heo nạc băm mịn vào khuấy đều, nấu thêm 7–8 phút cho thịt chín kỹ."},
      {"order": 3, "instruction": "Thêm cải bó xôi băm nhuyễn vào đảo đều 2 phút rồi tắt bếp."},
      {"order": 4, "instruction": "Để nguội ấm trước khi cho thú cưng cao tuổi ăn."}
    ]'::jsonb,
    'Yến mạch cung cấp chất xơ hòa tan hỗ trợ nhu động ruột ở thú cưng lớn tuổi ít vận động, hạn chế táo bón.',
    'Không dùng yến mạch ăn liền có đường hoặc hương liệu. Rửa sạch và luộc sơ cải bó xôi nếu thú cưng có tiền sử sỏi thận Oxalat.',
    'https://images.unsplash.com/photo-1537151625747-768eb6cf92b2?auto=format&fit=crop&w=800&q=80',
    'published'
)
ON CONFLICT (id) DO NOTHING;