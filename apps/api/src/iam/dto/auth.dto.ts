/**
 * Veyora IAM DTOs (Phase 3)
 * Validated by the global ValidationPipe (whitelist + transform).
 */

import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Matches,
  IsBooleanString,
} from 'class-validator';
import { PASSWORD_POLICY } from '../services/password.service';

/** Consistent password rule message reused by every password field. */
const PASSWORD_MESSAGE =
  'Password must be at least 10 characters and include an uppercase letter, a lowercase letter and a digit.';

export class RegisterDto {
  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(PASSWORD_POLICY.minLength, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Z]/, { message: PASSWORD_MESSAGE })
  @Matches(/[a-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  @MaxLength(PASSWORD_POLICY.maxLength)
  password!: string;

  @IsString()
  @MinLength(1, { message: 'First name is required.' })
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1, { message: 'Last name is required.' })
  @MaxLength(100)
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phoneNumber?: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(1, { message: 'Password is required.' })
  @MaxLength(PASSWORD_POLICY.maxLength)
  password!: string;
}

export class MfaChallengeDto {
  @IsString()
  @MinLength(10)
  challengeToken!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'A 6-digit authentication code is required.' })
  code!: string;
}

export class MfaVerifyDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'A 6-digit authentication code is required.' })
  code!: string;
}

export class VerifyEmailDto {
  @IsString()
  @MinLength(10, { message: 'A verification token is required.' })
  @MaxLength(200)
  token!: string;
}

export class ResendVerificationDto {
  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(255)
  email!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(10, { message: 'A reset token is required.' })
  @MaxLength(200)
  token!: string;

  @IsString()
  @MinLength(PASSWORD_POLICY.minLength, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Z]/, { message: PASSWORD_MESSAGE })
  @Matches(/[a-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  @MaxLength(PASSWORD_POLICY.maxLength)
  newPassword!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Current password is required.' })
  @MaxLength(PASSWORD_POLICY.maxLength)
  currentPassword!: string;

  @IsString()
  @MinLength(PASSWORD_POLICY.minLength, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Z]/, { message: PASSWORD_MESSAGE })
  @Matches(/[a-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  @MaxLength(PASSWORD_POLICY.maxLength)
  newPassword!: string;
}

export class RevokeSessionDto {
  @IsBooleanString()
  confirm!: boolean;
}
