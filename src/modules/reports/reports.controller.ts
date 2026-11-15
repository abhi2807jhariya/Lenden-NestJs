import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('statement')
  getStatement(@CurrentUser('id') userId: string, @Query('contactId') contactId?: string) {
    return this.reportsService.generateStatement(userId, contactId);
  }

  @Get('export-records')
  exportRecords(@CurrentUser('id') userId: string) {
    return this.reportsService.exportAllRecords(userId);
  }
}
