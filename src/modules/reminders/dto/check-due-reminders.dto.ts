import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class CheckDueRemindersDto {
  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'localDate must be YYYY-MM-DD' })
  localDate: string;

  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'localTime must be HH:mm' })
  localTime: string;
}
