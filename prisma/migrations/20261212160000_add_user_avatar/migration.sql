-- User avatar / foto profil pengguna
-- Path file disimpan relatif terhadap folder storage/ (avatars/<userId>.<ext>);
-- mime type disimpan agar file dapat disajikan dengan benar.
-- Idempotent: aman pada database yang kolomnya sudah ada.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarPath" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarMimeType" TEXT;
