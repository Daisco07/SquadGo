-- Запрещает пересечение по времени активных игр на одной площадке.
-- Закрывает гонку между проверкой assertVenueAvailable и записью игры.
-- Prisma не умеет описывать EXCLUDE-ограничения в schema.prisma, поэтому оно живёт только в миграции.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Game"
  ADD CONSTRAINT "Game_venue_no_overlap"
  EXCLUDE USING gist (
    "venueId" WITH =,
    tsrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("status" <> 'CANCELLED');
