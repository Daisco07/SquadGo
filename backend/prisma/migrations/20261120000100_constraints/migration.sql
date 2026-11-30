-- Ограничения целостности из раздела 5 модели данных (неделя 8), которые Prisma не описывает в schema.prisma.

-- Game: min_players от 1 до seats_total (FR-14); места и цена положительные.
ALTER TABLE "Game"
  ADD CONSTRAINT "Game_min_players_check" CHECK ("min_players" >= 1 AND "min_players" <= "seats_total"),
  ADD CONSTRAINT "Game_seats_total_check" CHECK ("seats_total" >= 2),
  ADD CONSTRAINT "Game_price_check" CHECK ("price_per_seat" > 0);

-- Game.venue_slot_id: на одни часы — только одна неотменённая игра (FR-21).
-- Отменённая игра не мешает снова выбрать эти часы.
CREATE UNIQUE INDEX "Game_active_slot_unique" ON "Game" ("venue_slot_id") WHERE "status" <> 'CANCELLED';

-- VenueSlot: конец позже начала, цена положительная.
ALTER TABLE "VenueSlot"
  ADD CONSTRAINT "VenueSlot_time_check" CHECK ("end_time" > "start_time"),
  ADD CONSTRAINT "VenueSlot_price_check" CHECK ("price_per_hour" > 0);

-- VenueSlot: часы одной площадки не пересекаются (кроме снятых), FR-21.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "VenueSlot"
  ADD CONSTRAINT "VenueSlot_no_overlap" EXCLUDE USING gist (
    "venue_id" WITH =,
    tsrange("start_time", "end_time", '[)') WITH &&
  ) WHERE ("status" <> 'WITHDRAWN');

-- Rating: оценка 1–5, нельзя оценить себя (FR-11, FR-26). Уникальность пары в игре — в schema.prisma.
ALTER TABLE "Rating"
  ADD CONSTRAINT "Rating_score_check" CHECK ("score" BETWEEN 1 AND 5),
  ADD CONSTRAINT "Rating_not_self_check" CHECK ("rater_id" <> "rated_id");

-- Complaint: заполнена ровно одна цель жалобы (FR-27).
ALTER TABLE "Complaint"
  ADD CONSTRAINT "Complaint_single_target_check" CHECK (
    num_nonnulls("target_user_id", "target_message_id", "target_game_id") = 1
  );

-- PaymentOperation: ровно одно из booking_id и payout_id; сумма неотрицательная.
ALTER TABLE "PaymentOperation"
  ADD CONSTRAINT "PaymentOperation_single_owner_check" CHECK (num_nonnulls("booking_id", "payout_id") = 1),
  ADD CONSTRAINT "PaymentOperation_amount_check" CHECK ("amount" >= 0);

-- PaymentOperation: журнал только дополняется — UPDATE и DELETE запрещены (NFR-10).
CREATE FUNCTION payment_operation_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'PaymentOperation is append-only (NFR-10)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "PaymentOperation_no_update_delete"
  BEFORE UPDATE OR DELETE ON "PaymentOperation"
  FOR EACH ROW EXECUTE FUNCTION payment_operation_append_only();

-- User: хотя бы один способ входа — телефон или email.
ALTER TABLE "User"
  ADD CONSTRAINT "User_login_check" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL),
  ADD CONSTRAINT "User_language_check" CHECK ("language" IN ('ru', 'kk'));

-- Booking: сумма места положительная.
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_amount_check" CHECK ("amount" > 0);
