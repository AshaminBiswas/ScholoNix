-- Idempotent migration for persisting user Terms & Conditions acceptance on login
ALTER TABLE "public"."users"
  ADD COLUMN IF NOT EXISTS "terms_accepted_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "terms_accepted_version" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "terms_accepted_ip" VARCHAR(64);
