import { Controller, Get, Post, Delete, Body, Query, Param, UseGuards } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('transactions')
@UseGuards(JwtAuthGuard)
export class TransactionsController {
  constructor(private readonly txService: TransactionsService) {}

  @Post('add-entry')
  createEntry(@CurrentUser('id') userId: string, @Body() dto: CreateTransactionDto) {
    return this.txService.create(userId, dto);
  }

  @Delete(':id')
  deleteEntry(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.txService.remove(userId, id);
  }

  @Get('by-contact/:contactId')
  getByContact(@CurrentUser('id') userId: string, @Param('contactId') contactId: string) {
    return this.txService.findByContact(userId, contactId);
  }

  @Get('activity')
  getActivity(
    @CurrentUser('id') userId: string,
    @Query('filter') filter?: 'all' | 'given' | 'received',
    @Query('month') month?: string,
  ) {
    return this.txService.findAllActivity(userId, filter, month);
  }
}
