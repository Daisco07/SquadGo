import { ArrayMaxSize, ArrayUnique, Equals, IsArray, IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class SmsRequestDto {
  /** Номер Казахстана в любом формате: +7 701 123-45-67, 87011234567. */
  @IsString()
  @Matches(/^[\d\s()+-]{10,20}$/, { message: 'Неверный формат номера' })
  phone: string;
}

export class SmsVerifyDto extends SmsRequestDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Код из SMS — 6 цифр' })
  code: string;
}

/** Данные, которые выбирает новый пользователь при первой регистрации (FR-02, NFR-06, NFR-11). */
export class RegistrationProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name: string;

  @IsOptional() @IsString() @MaxLength(80)
  surname?: string;

  @IsOptional() @IsString() @MaxLength(80)
  city?: string;

  @IsOptional() @IsString() @MaxLength(100)
  district?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(10) @ArrayUnique()
  @IsString({ each: true }) @MaxLength(40, { each: true })
  sports?: string[];

  @IsOptional() @IsIn(['BEGINNER', 'AMATEUR', 'ADVANCED', 'PRO'])
  level?: string;

  @IsOptional() @IsString() @MaxLength(300)
  bio?: string;

  @IsIn(['PLAYER', 'LANDLORD'], { message: 'Роль: игрок или арендодатель' })
  role: 'PLAYER' | 'LANDLORD';

  @IsIn(['ru', 'kk'])
  language: 'ru' | 'kk';

  @Equals(true, { message: 'Нужно согласие на обработку персональных данных' })
  consent: boolean;
}

export class CompleteSmsRegistrationDto extends RegistrationProfileDto {
  @IsString()
  @Length(36, 36)
  registrationToken: string;
}

export class EmailRegisterDto extends RegistrationProfileDto {
  @IsEmail({}, { message: 'Неверный email' })
  @MaxLength(100)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Пароль — минимум 8 символов' })
  @MaxLength(72)
  password: string;
}

export class EmailLoginDto {
  @IsEmail({}, { message: 'Неверный email' })
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class RefreshDto {
  @IsString()
  @Length(36, 36)
  refreshToken: string;
}
