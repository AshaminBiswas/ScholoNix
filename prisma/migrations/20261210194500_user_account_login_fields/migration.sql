-- Idempotent migration for Student & Parent Account Management login fields on users
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "login_id" VARCHAR(60);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "must_change_password" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_status" VARCHAR(20) NOT NULL DEFAULT 'UPDATED';
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "temp_password_expires_at" TIMESTAMPTZ(6);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX IF NOT EXISTS "users_login_id_key" ON "users"("login_id");
CREATE INDEX IF NOT EXISTS "users_login_id_idx" ON "users"("login_id");
