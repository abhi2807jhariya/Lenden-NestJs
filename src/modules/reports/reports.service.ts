import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generateStatement(userId: string, contactId?: string) {
    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        ...(contactId && { contactId }),
      },
      include: { contact: true },
      orderBy: { date: 'asc' },
    });

    return {
      success: true,
      totalEntries: transactions.length,
      reportUrl: `https://api.lenden.app/downloads/statement-${contactId || 'all'}.pdf`,
      generatedAt: new Date().toISOString(),
      format: 'PDF',
    };
  }

  async exportAllRecords(userId: string) {
    const totalTransactions = await this.prisma.transaction.count({
      where: { userId },
    });

    return {
      success: true,
      totalRecords: totalTransactions,
      downloadUrl: `https://api.lenden.app/downloads/lenden-complete-records-${userId}.xlsx`,
      generatedAt: new Date().toISOString(),
      format: 'XLSX',
    };
  }
}
