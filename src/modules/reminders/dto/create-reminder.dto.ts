import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreateReminderDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(80)
  title: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  amount?: number;

  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'dueTime must be HH:mm' })
  dueTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  note?: string;

  @IsOptional()
  @IsInt()
  @Min(-720)
  @Max(840)
  timezoneOffsetMinutes?: number;
}
