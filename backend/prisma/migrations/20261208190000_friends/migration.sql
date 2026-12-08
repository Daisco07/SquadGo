-- FRIENDS-01A: additive, non-destructive friendship foundation.

CREATE TYPE "friendship_status" AS ENUM (
    'PENDING',
    'ACCEPTED'
);

CREATE TABLE "Friendship" (
    "friendship_id" SERIAL NOT NULL,
    "low_user_id" INTEGER NOT NULL,
    "high_user_id" INTEGER NOT NULL,
    "requester_id" INTEGER NOT NULL,
    "status" "friendship_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Friendship_pkey"
        PRIMARY KEY ("friendship_id"),

    CONSTRAINT "Friendship_canonical_check"
        CHECK ("low_user_id" < "high_user_id"),

    CONSTRAINT "Friendship_requester_check"
        CHECK ("requester_id" IN ("low_user_id", "high_user_id"))
);

CREATE UNIQUE INDEX "Friendship_low_user_id_high_user_id_key"
    ON "Friendship" ("low_user_id", "high_user_id");

CREATE INDEX "Friendship_high_user_id_status_idx"
    ON "Friendship" ("high_user_id", "status");

CREATE INDEX "Friendship_requester_id_status_idx"
    ON "Friendship" ("requester_id", "status");

ALTER TABLE "Friendship"
    ADD CONSTRAINT "Friendship_low_user_id_fkey"
    FOREIGN KEY ("low_user_id")
    REFERENCES "User"("user_id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;

ALTER TABLE "Friendship"
    ADD CONSTRAINT "Friendship_high_user_id_fkey"
    FOREIGN KEY ("high_user_id")
    REFERENCES "User"("user_id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;

ALTER TABLE "Friendship"
    ADD CONSTRAINT "Friendship_requester_id_fkey"
    FOREIGN KEY ("requester_id")
    REFERENCES "User"("user_id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;

-- Prevent duplicate invitations for the same game.
CREATE UNIQUE INDEX "Notification_friend_game_invite_once"
    ON "Notification" ("user_id", "game_id")
    WHERE "type" = 'friend_game_invite';