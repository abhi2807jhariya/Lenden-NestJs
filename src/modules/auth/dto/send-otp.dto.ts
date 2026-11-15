import { IsEmail, IsOptional, IsString, ValidateIf } from 'class-validator';

export class SendOtpDto {
  @ValidateIf((dto) => !dto.email)
  @IsString()
  phoneNumber?: string;

  @ValidateIf((dto) => !dto.phoneNumber)
  @IsEmail()
  email?: string;
}
