-- Город района: районы есть в нескольких городах Казахстана. Существующие районы относятся к Алматы.
ALTER TABLE "District" ADD COLUMN "city_ru" VARCHAR(50) NOT NULL DEFAULT 'Алматы',
ADD COLUMN "city_kk" VARCHAR(50) NOT NULL DEFAULT 'Алматы';

ALTER TABLE "District" ALTER COLUMN "city_ru" DROP DEFAULT,
ALTER COLUMN "city_kk" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "District_city_ru_name_ru_key" ON "District"("city_ru", "name_ru");
