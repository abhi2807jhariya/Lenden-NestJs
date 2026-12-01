import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateReminderDto {
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsBoolean()
  notifiedDue?: boolean;
}
