-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('PLAYER', 'LANDLORD', 'ADMIN');

-- CreateEnum
CREATE TYPE "game_status" AS ENUM ('OPEN', 'FULL', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('HELD', 'PAID', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "slot_status" AS ENUM ('PUBLISHED', 'BLOCKED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "payment_operation_type" AS ENUM ('HOLD', 'CAPTURE', 'VOID', 'REFUND', 'PAYOUT');

-- CreateEnum
CREATE TYPE "payment_operation_status" AS ENUM ('SUCCESS', 'ERROR');

-- CreateEnum
CREATE TYPE "payout_status" AS ENUM ('PENDING', 'PAID', 'ERROR');

-- CreateEnum
CREATE TYPE "complaint_status" AS ENUM ('NEW', 'RESOLVED');

-- CreateTable
CREATE TABLE "User" (
    "user_id" SERIAL NOT NULL,
    "phone" VARCHAR(15),
    "email" VARCHAR(100),
    "password_hash" VARCHAR(255),
    "name" VARCHAR(50) NOT NULL,
    "photo_url" VARCHAR(255),
    "role" "user_role" NOT NULL DEFAULT 'PLAYER',
    "language" CHAR(2) NOT NULL DEFAULT 'ru',
    "payout_token" VARCHAR(100),
    "no_show_count" INTEGER NOT NULL DEFAULT 0,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "consent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "PaymentCard" (
    "card_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "card_token" VARCHAR(100) NOT NULL,
    "card_last4" CHAR(4) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentCard_pkey" PRIMARY KEY ("card_id")
);

-- CreateTable
CREATE TABLE "District" (
    "district_id" SERIAL NOT NULL,
    "name_ru" VARCHAR(50) NOT NULL,
    "name_kk" VARCHAR(50) NOT NULL,

    CONSTRAINT "District_pkey" PRIMARY KEY ("district_id")
);

-- CreateTable
CREATE TABLE "Sport" (
    "sport_id" SERIAL NOT NULL,
    "name_ru" VARCHAR(50) NOT NULL,
    "name_kk" VARCHAR(50) NOT NULL,

    CONSTRAINT "Sport_pkey" PRIMARY KEY ("sport_id")
);

-- CreateTable
CREATE TABLE "Venue" (
    "venue_id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "district_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "address" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Venue_pkey" PRIMARY KEY ("venue_id")
);

-- CreateTable
CREATE TABLE "VenueSlot" (
    "slot_id" SERIAL NOT NULL,
    "venue_id" INTEGER NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "price_per_hour" DECIMAL(10,2) NOT NULL,
    "status" "slot_status" NOT NULL DEFAULT 'PUBLISHED',

    CONSTRAINT "VenueSlot_pkey" PRIMARY KEY ("slot_id")
);

-- CreateTable
CREATE TABLE "Game" (
    "game_id" SERIAL NOT NULL,
    "organizer_id" INTEGER NOT NULL,
    "venue_slot_id" INTEGER NOT NULL,
    "sport_id" INTEGER NOT NULL,
    "seats_total" INTEGER NOT NULL,
    "min_players" INTEGER NOT NULL,
    "price_per_seat" DECIMAL(10,2) NOT NULL,
    "status" "game_status" NOT NULL DEFAULT 'OPEN',
    "cancel_reason" VARCHAR(30),
    "cancelled_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("game_id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "booking_id" SERIAL NOT NULL,
    "game_id" INTEGER NOT NULL,
    "player_id" INTEGER NOT NULL,
    "card_id" INTEGER,
    "status" "booking_status" NOT NULL DEFAULT 'HELD',
    "amount" DECIMAL(10,2) NOT NULL,
    "hold_ref" VARCHAR(100),
    "cancel_reason" VARCHAR(20),
    "attended" BOOLEAN,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("booking_id")
);

-- CreateTable
CREATE TABLE "PaymentOperation" (
    "operation_id" SERIAL NOT NULL,
    "booking_id" INTEGER,
    "payout_id" INTEGER,
    "type" "payment_operation_type" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "payment_operation_status" NOT NULL,
    "gateway_response" TEXT,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentOperation_pkey" PRIMARY KEY ("operation_id")
);

-- CreateTable
CREATE TABLE "Payout" (
    "payout_id" SERIAL NOT NULL,
    "game_id" INTEGER NOT NULL,
    "landlord_id" INTEGER NOT NULL,
    "gross_amount" DECIMAL(10,2) NOT NULL,
    "commission_amount" DECIMAL(10,2) NOT NULL,
    "payout_amount" DECIMAL(10,2) NOT NULL,
    "status" "payout_status" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMP(3),

    CONSTRAINT "Payout_pkey" PRIMARY KEY ("payout_id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "message_id" SERIAL NOT NULL,
    "game_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "Rating" (
    "rating_id" SERIAL NOT NULL,
    "game_id" INTEGER NOT NULL,
    "rater_id" INTEGER NOT NULL,
    "rated_id" INTEGER NOT NULL,
    "score" SMALLINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rating_pkey" PRIMARY KEY ("rating_id")
);

-- CreateTable
CREATE TABLE "Complaint" (
    "complaint_id" SERIAL NOT NULL,
    "author_id" INTEGER NOT NULL,
    "target_user_id" INTEGER,
    "target_message_id" INTEGER,
    "target_game_id" INTEGER,
    "reason" TEXT NOT NULL,
    "status" "complaint_status" NOT NULL DEFAULT 'NEW',
    "resolved_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("complaint_id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "notification_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "game_id" INTEGER,
    "type" VARCHAR(30) NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("notification_id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "setting_key" VARCHAR(50) NOT NULL,
    "setting_value" VARCHAR(100) NOT NULL,
    "description" VARCHAR(200),

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("setting_key")
);

-- CreateTable
CREATE TABLE "DeviceToken" (
    "device_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "push_token" VARCHAR(255) NOT NULL,
    "platform" VARCHAR(10) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceToken_pkey" PRIMARY KEY ("device_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "PaymentCard_user_id_idx" ON "PaymentCard"("user_id");

-- CreateIndex
CREATE INDEX "Venue_district_id_idx" ON "Venue"("district_id");

-- CreateIndex
CREATE INDEX "Venue_owner_id_idx" ON "Venue"("owner_id");

-- CreateIndex
CREATE INDEX "VenueSlot_start_time_idx" ON "VenueSlot"("start_time");

-- CreateIndex
CREATE INDEX "VenueSlot_venue_id_start_time_idx" ON "VenueSlot"("venue_id", "start_time");

-- CreateIndex
CREATE INDEX "Game_status_sport_id_idx" ON "Game"("status", "sport_id");

-- CreateIndex
CREATE INDEX "Game_venue_slot_id_idx" ON "Game"("venue_slot_id");

-- CreateIndex
CREATE INDEX "Booking_game_id_idx" ON "Booking"("game_id");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_game_id_player_id_key" ON "Booking"("game_id", "player_id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentOperation_idempotency_key_key" ON "PaymentOperation"("idempotency_key");

-- CreateIndex
CREATE INDEX "PaymentOperation_booking_id_idx" ON "PaymentOperation"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "Payout_game_id_key" ON "Payout"("game_id");

-- CreateIndex
CREATE INDEX "ChatMessage_game_id_sent_at_idx" ON "ChatMessage"("game_id", "sent_at");

-- CreateIndex
CREATE INDEX "Rating_rated_id_idx" ON "Rating"("rated_id");

-- CreateIndex
CREATE UNIQUE INDEX "Rating_game_id_rater_id_rated_id_key" ON "Rating"("game_id", "rater_id", "rated_id");

-- CreateIndex
CREATE INDEX "Complaint_status_created_at_idx" ON "Complaint"("status", "created_at");

-- CreateIndex
CREATE INDEX "Notification_user_id_sent_at_idx" ON "Notification"("user_id", "sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceToken_push_token_key" ON "DeviceToken"("push_token");

-- CreateIndex
CREATE INDEX "DeviceToken_user_id_idx" ON "DeviceToken"("user_id");

-- AddForeignKey
ALTER TABLE "PaymentCard" ADD CONSTRAINT "PaymentCard_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Venue" ADD CONSTRAINT "Venue_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Venue" ADD CONSTRAINT "Venue_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "District"("district_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VenueSlot" ADD CONSTRAINT "VenueSlot_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "Venue"("venue_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_cancelled_by_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_venue_slot_id_fkey" FOREIGN KEY ("venue_slot_id") REFERENCES "VenueSlot"("slot_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_sport_id_fkey" FOREIGN KEY ("sport_id") REFERENCES "Sport"("sport_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "Game"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "PaymentCard"("card_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentOperation" ADD CONSTRAINT "PaymentOperation_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "Booking"("booking_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentOperation" ADD CONSTRAINT "PaymentOperation_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "Payout"("payout_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "Game"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_landlord_id_fkey" FOREIGN KEY ("landlord_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "Game"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "Game"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_rater_id_fkey" FOREIGN KEY ("rater_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_rated_id_fkey" FOREIGN KEY ("rated_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_target_message_id_fkey" FOREIGN KEY ("target_message_id") REFERENCES "ChatMessage"("message_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_target_game_id_fkey" FOREIGN KEY ("target_game_id") REFERENCES "Game"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "Game"("game_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

