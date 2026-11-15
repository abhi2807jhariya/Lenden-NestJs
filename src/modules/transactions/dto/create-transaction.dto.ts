import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { EntryType } from '@prisma/client';

export class CreateTransactionDto {
  @IsNotEmpty()
  @IsString()
  contactId: string;

  @IsNotEmpty()
  @IsEnum(EntryType)
  type: EntryType;

  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  dueDate?: string;
}
