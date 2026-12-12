# 🐾 PawCare AI — Database Entity-Relationship (ER) Diagram & Data Dictionary

Tài liệu thiết kế cơ sở dữ liệu Supabase (PostgreSQL 15+) phục vụ PawCare AI. Toàn bộ lược đồ đã được tối ưu hóa, loại bỏ các bảng rác/trống không sử dụng.

---

## 1. Sơ đồ Thực thể Mối quan hệ (Mermaid ER Diagram)

```mermaid
erDiagram
    PROFILES ||--o{ PETS : "owns"
    PROFILES ||--o{ REMINDERS : "manages"
    PROFILES ||--o{ CHAT_CONVERSATIONS : "starts"
    PROFILES ||--o{ ARTICLES : "authors"
    PROFILES ||--o{ MEMORY_ALBUMS : "owns"

    BREEDS ||--o{ PETS : "categorizes"
    BREEDS ||--o{ BREED_ENCYCLOPEDIA_SECTIONS : "documents"
    ENCYCLOPEDIA_SPECIES ||--o{ BREEDS : "classifies"

    PETS ||--o{ WEIGHT_LOGS : "tracks"
    PETS ||--o{ VACCINATIONS : "administers"
    PETS ||--o{ REMINDERS : "schedules"
    PETS ||--o{ CHAT_CONVERSATIONS : "consults"

    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : "contains"
    MEMORY_ALBUMS ||--o{ MEMORY_ALBUM_PAGES : "contains"
    MEMORY_ALBUM_PAGES ||--o{ MEMORY_PHOTOS : "holds"
    MEMORY_ALBUMS ||--o{ MEMORY_PHOTOS : "indexes"

    BLOG_CATEGORIES ||--o{ ARTICLES : "classifies"
    PRODUCT_CATEGORIES ||--o{ AFFILIATE_PRODUCTS : "groups"

    ARTICLES ||--o{ ARTICLE_PRODUCTS : "recommends"
    AFFILIATE_PRODUCTS ||--o{ ARTICLE_PRODUCTS : "linked_in"

    PROFILES {
        uuid id PK "auth.users.id"
        text full_name
        text phone
        text avatar_url
        text role "owner | admin"
        text preferred_theme "system | light | dark"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    BREEDS {
        uuid id PK
        text species "dog | cat | other"
        text name_en
        text name_vi
        text size_category
        numeric typical_weight_min_kg
        numeric typical_weight_max_kg
        text description
        jsonb common_health_issues
        text image_url
        text scientific_name
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    BREED_ENCYCLOPEDIA_SECTIONS {
        uuid id PK
        uuid breed_id FK
        text section_key "basic_info | appearance | temperament | nutrition | care | health | habitat"
        text title
        text content
        text image_path
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    ENCYCLOPEDIA_SPECIES {
        uuid id PK
        text code UK
        text label_vi
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    MEMORY_ALBUMS {
        uuid id PK
        uuid owner_id FK
        text title
        text cover_image_path
        integer page_count "1..50"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    MEMORY_ALBUM_PAGES {
        uuid id PK
        uuid album_id FK
        integer page_number
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    MEMORY_PHOTOS {
        uuid id PK
        uuid owner_id FK
        uuid album_id FK
        uuid page_id FK
        text image_path
        text title
        text note
        timestamptz saved_at
        integer position "0..3"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    PETS {
        uuid id PK
        uuid owner_id FK
        text name
        text species "dog | cat | other"
        uuid breed_id FK
        text breed_name_custom
        text sex "male | female | unknown"
        boolean is_neutered
        date birth_date
        numeric current_weight_kg
        text activity_level "low | moderate | high"
        text photo_url
        text notes
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    WEIGHT_LOGS {
        uuid id PK
        uuid pet_id FK
        numeric weight_kg
        timestamptz measured_at
        text note
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    VACCINATIONS {
        uuid id PK
        uuid pet_id FK
        text type "vaccine | deworming | flea_tick"
        text name
        timestamptz administered_at
        timestamptz next_due_at
        text vet_clinic
        text note
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    REMINDERS {
        uuid id PK
        uuid pet_id FK
        uuid owner_id FK
        text kind "feeding | water | medication | exercise | grooming | hygiene | custom"
        text title
        timestamptz remind_at
        text repeat_rule "none | daily | monthly | quarterly | yearly"
        boolean is_done
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    CHAT_CONVERSATIONS {
        uuid id PK
        uuid user_id FK
        uuid pet_id FK
        text title
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    CHAT_MESSAGES {
        uuid id PK
        uuid conversation_id FK
        text role "user | assistant"
        text content
        timestamptz created_at
    }

    BLOG_CATEGORIES {
        uuid id PK
        text name
        text slug
        text icon
        text description
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    ARTICLES {
        uuid id PK
        uuid author_id FK
        uuid category_id FK
        text title
        text slug
        text cover_image_url
        text excerpt
        text content
        text target_species "all | dog | cat"
        text status "draft | published | hidden"
        integer views_count
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    PRODUCT_CATEGORIES {
        uuid id PK
        text name
        text slug
        text icon
        text description
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    AFFILIATE_PRODUCTS {
        uuid id PK
        uuid category_id FK
        text name
        text slug
        text brand
        numeric original_price
        numeric sale_price
        text affiliate_url
        text image_url
        text pet_type "all | dog | cat"
        text status "active | inactive | out_of_stock"
        numeric rating
        integer review_count
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    ARTICLE_PRODUCTS {
        uuid article_id PK, FK
        uuid product_id PK, FK
        integer sort_order
        timestamptz created_at
    }
```

---

## 2. Từ điển Dữ liệu (Data Dictionary)

### 2.1. Phân hệ Quản lý Người dùng & Thú cưng
- **`profiles`**: Bảng người dùng mở rộng từ `auth.users`, chứa vai trò (`owner`, `admin`), họ tên, số điện thoại, avatar.
- **`breeds`**: Danh mục giống loài chuẩn hóa (30+ giống ban đầu) hỗ trợ tra cứu và tính toán đặc tính.
- **`pets`**: Hồ sơ thú cưng trọng tâm của ứng dụng (loài, giống, ngày sinh, cân nặng, triệt sản, mức vận động).

### 2.2. Phân hệ Theo dõi Y tế & Chăm sóc
- **`weight_logs`**: Lịch sử cân nặng theo dòng thời gian phục vụ phân tích biểu đồ thể trạng.
- **`vaccinations`**: Sổ theo dõi tiêm phòng, tẩy giun, nhỏ gáy ngừa ve rận (có trường cảnh báo `next_due_at`).
- **`reminders`**: Lịch nhắc việc sinh hoạt hàng ngày (cho ăn, dọn khay cát, uống nước, chải lông).

### 2.4. Phân hệ Phòng trưng bày & Sổ nghiên cứu
- **`memory_albums`**: Album theo chủ đề của từng chủ nuôi.
- **`memory_album_pages`**: Trang giấy trong album; mỗi album có nhiều trang, mỗi trang có tối đa 4 ảnh.
- **`memory_photos`**: Ảnh kỷ niệm, metadata và vị trí `0..3` trong lưới 2×2.
- **`breed_encyclopedia_sections`**: 7 chương nội dung của từng giống, tái sử dụng bảng `breeds` làm danh mục giống/loài.

### 2.3. Phân hệ Bác sĩ Thú y Trí tuệ Nhân tạo (Gemini AI)
- **`chat_conversations`**: Các phiên hội thoại tư vấn y khoa giữa chủ nuôi và trợ lý AI.
- **`chat_messages`**: Toàn bộ lịch sử tin nhắn hỏi đáp trong từng phiên.

### 2.4. Phân hệ Nội dung & Thương mại (CMS & Affiliate Shop)
- **`blog_categories`** & **`articles`**: Hệ thống bài viết hướng dẫn chăm sóc, cẩm nang dinh dưỡng thú y.
- **`product_categories`** & **`affiliate_products`**: Gian hàng sản phẩm dinh dưỡng, phụ kiện chính hãng.
- **`article_products`**: Bảng liên kết trung gian gắn sản phẩm liên quan vào bài viết cẩm nang.

---

## 3. Các Bảng Đã Được Dọn Dẹp / Loại Bỏ

Các bảng sau trong bản thiết kế ban đầu đã được gỡ bỏ khỏi hệ thống nhằm tối ưu hóa hiệu năng và tránh rác dữ liệu:
1. `nutrition_plans`: Đã chuyển sang tính toán trực tiếp thời gian thực (realtime) qua engine nghiệp vụ `NutritionCalculator.ts` chuẩn WSAVA.
2. `admin_audit_logs`: Quản trị viên được phân quyền và kiểm soát trực tiếp qua Row Level Security (RLS) và security definer triggers.
3. `health_logs`: Dữ liệu y khoa đã được chuẩn hóa thống nhất vào sổ `vaccinations` và hội thoại `chat_messages`.
4. `breed_predictions`: Kết quả AI được xử lý On-Device/Server và lưu trực tiếp vào hồ sơ thú cưng, không lưu bản ghi quét thô.
