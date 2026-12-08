-- ONBOARDING-02: additive profile fields.
-- Existing users and authentication records are preserved.

ALTER TABLE "User"
    ADD COLUMN "surname" VARCHAR(80),
    ADD COLUMN "city" VARCHAR(80),
    ADD COLUMN "district" VARCHAR(100),
    ADD COLUMN "sports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "level" VARCHAR(40),
    ADD COLUMN "bio" VARCHAR(300),
    ADD COLUMN "profile_completed_at" TIMESTAMP(3);