import { IsNotEmpty, IsString } from 'class-validator';

export class ChangePhoneDto {
  @IsNotEmpty()
  @IsString()
  previousNumber: string;

  @IsNotEmpty()
  @IsString()
  newNumber: string;
}
