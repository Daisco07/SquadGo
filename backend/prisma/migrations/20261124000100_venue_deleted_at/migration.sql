-- Удаление площадки арендодателем: площадка уходит в архив, история игр и выплат сохраняется.
ALTER TABLE "Venue" ADD COLUMN "deleted_at" TIMESTAMP(3);
