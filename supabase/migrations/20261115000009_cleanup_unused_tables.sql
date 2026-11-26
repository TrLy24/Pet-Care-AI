-- ==============================================================================
-- Migration: 20261115000009_cleanup_unused_tables.sql
-- Description: Dọn dẹp các bảng trống không sử dụng (nutrition_plans, admin_audit_logs,
--              health_logs, breed_predictions) và cập nhật lại hàm delete_pet đảm bảo an toàn.
-- ==============================================================================

-- 1. CẬP NHẬT LẠI HÀM DELETE_PET (Loại bỏ tham chiếu tới các bảng đã bỏ)
CREATE OR REPLACE FUNCTION public.delete_pet(pet_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    -- Xóa mềm các bản ghi con còn hoạt động
    UPDATE public.vaccinations SET deleted_at = now() WHERE pet_id = pet_uuid;
    UPDATE public.reminders SET deleted_at = now() WHERE pet_id = pet_uuid;
    UPDATE public.weight_logs SET deleted_at = now() WHERE pet_id = pet_uuid;

    -- Xóa mềm bản ghi pet
    UPDATE public.pets
    SET deleted_at = now()
    WHERE id = pet_uuid;

    -- Xóa cứng (Hard delete - Cascade)
    DELETE FROM public.pets WHERE id = pet_uuid;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Cấp quyền thực thi hàm delete_pet
GRANT EXECUTE ON FUNCTION public.delete_pet(UUID) TO authenticated, anon, service_role;

-- 2. XÓA CÁC BẢNG TRỐNG HOÀN TOÀN KHÔNG SỬ DỤNG
DROP TABLE IF EXISTS public.nutrition_plans CASCADE;
DROP TABLE IF EXISTS public.admin_audit_logs CASCADE;
DROP TABLE IF EXISTS public.health_logs CASCADE;
DROP TABLE IF EXISTS public.breed_predictions CASCADE;
