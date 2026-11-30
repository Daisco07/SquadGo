import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

/** Фильтры ленты (FR-04): вид спорта, дата, город, район, цена. */
export class ListGamesDto {
  @IsOptional() @Type(() => Number) @IsInt() sportId?: number;
  /** Город на русском, как в справочнике (cityRu). */
  @IsOptional() @IsString() @MaxLength(50) city?: string;
  @IsOptional() @Type(() => Number) @IsInt() districtId?: number;
  /** Дата по времени площадки, YYYY-MM-DD. */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) priceMin?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) priceMax?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
}

/** Создание игры (FR-03, FR-14, FR-17, FR-18, FR-21). Площадка и время — через опубликованный VenueSlot. */
export class CreateGameDto {
  @IsInt() venueSlotId: number;
  @IsInt() sportId: number;
  @IsInt() @Min(2) @Max(100) seatsTotal: number;
  /** Минимальный состав; по умолчанию равен общему числу мест (FR-14). */
  @IsOptional() @IsInt() @Min(1) minPlayers?: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(1_000_000) pricePerSeat: number;
}

class AttendanceItem {
  @IsInt() playerId: number;
  @IsBoolean() attended: boolean;
}

export class AttendanceDto {
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => AttendanceItem) items: AttendanceItem[];
}

export class RateDto {
  @IsInt() ratedId: number;
  @IsInt() @Min(1) @Max(5) score: number;
}

export class MessageDto {
  @IsString() @MinLength(1) @MaxLength(1000) text: string;
}
