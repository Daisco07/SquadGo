import { IsEmail, IsOptional, IsIn, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { RegistrationProfileDto } from '../auth/auth.dto.js';

export class RequestEmailCodeDto {
  @IsOptional()
  @IsIn(['login', 'register'])
  flow?: 'login' | 'register';

  @IsEmail()
  @MaxLength(160)
  email!: string;
}

export class VerifyEmailCodeDto extends RequestEmailCodeDto {
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

/** One-time email registration token plus the same profile contract as SMS. */
export class CompleteEmailRegistrationDto extends RegistrationProfileDto {
  @IsUUID('4')
  registrationToken!: string;
}
