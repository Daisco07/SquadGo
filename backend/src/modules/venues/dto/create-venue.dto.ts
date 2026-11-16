import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateVenueDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsString()
  @MaxLength(80)
  city!: string;

  @IsString()
  @MaxLength(100)
  district!: string;

  @IsString()
  @MaxLength(180)
  address!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerHour?: number;
}
