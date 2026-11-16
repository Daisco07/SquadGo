import { IsISO8601, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class UpdateGameDto {
  @IsOptional()
  @IsUUID()
  venueId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sport?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsISO8601()
  startAt?: string;

  @IsOptional()
  @IsISO8601()
  endAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  level?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerSeat?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  seatsTotal?: number;
}
