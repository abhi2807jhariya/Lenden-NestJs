import { IsEmail, IsNotEmpty, IsOptional, IsString, Length, ValidateIf } from 'class-validator';

export class VerifyOtpDto {
  @ValidateIf((dto) => !dto.email)
  @IsString()
  phoneNumber?: string;

  @ValidateIf((dto) => !dto.phoneNumber)
  @IsEmail()
  email?: string;

  @IsNotEmpty()
  @IsString()
  @Length(4, 6)
  otp: string;

  @IsOptional()
  @IsString()
  fullName?: string;
}
