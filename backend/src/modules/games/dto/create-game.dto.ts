import { IsISO8601, IsInt, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class CreateGameDto {
  @IsUUID()
  venueId!: string;

  @IsString()
  @MaxLength(50)
  sport!: string;

  @IsString()
  @MaxLength(120)
  title!: string;

  @IsISO8601()
  startAt!: string;

  @IsISO8601()
  endAt!: string;

  @IsString()
  @MaxLength(40)
  level!: string;

  @IsInt()
  @Min(0)
  pricePerSeat!: number;

  @IsInt()
  @Min(2)
  seatsTotal!: number;
}
