import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateTransactionDto) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: dto.contactId, userId },
    });
    if (!contact) throw new NotFoundException('Contact not found');

    const txDate = dto.date ? new Date(dto.date) : new Date();
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;

    return this.prisma.transaction.create({
      data: {
        userId,
        contactId: dto.contactId,
        type: dto.type,
        amount: dto.amount,
        note: dto.note,
        date: txDate,
        dueDate,
      },
      include: {
        contact: true,
      },
    });
  }

  async remove(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');

    await this.prisma.transaction.delete({ where: { id: transaction.id } });
    return { success: true };
  }

  async findByContact(userId: string, contactId: string) {
    return this.prisma.transaction.findMany({
      where: { userId, contactId },
      orderBy: { date: 'desc' },
      include: {
        contact: {
          select: { fullName: true, phoneNumber: true },
        },
      },
    });
  }

  async findAllActivity(userId: string, filter?: 'all' | 'given' | 'received', month?: string) {
    let whereCondition: any = { userId };

    if (filter === 'given') {
      whereCondition.type = 'I_GAVE';
    } else if (filter === 'received') {
      whereCondition.type = 'I_TOOK';
    }

    if (month) {
      // Filter by month string e.g. "2026-11" or date boundaries
      const start = new Date(`${month}-01`);
      if (!isNaN(start.getTime())) {
        const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59);
        whereCondition.date = { gte: start, lte: end };
      }
    }

    const records = await this.prisma.transaction.findMany({
      where: whereCondition,
      orderBy: { date: 'desc' },
      include: {
        contact: true,
      },
    });

    return records.map(t => ({
      id: t.id,
      contactId: t.contactId,
      contactName: t.contact.fullName,
      type: t.type,
      title: t.type === 'I_GAVE' ? 'Money given' : 'Repayment received',
      amount: t.amount,
      date: t.date,
      note: t.note,
      dueDate: t.dueDate,
      direction: t.type === 'I_GAVE' ? 'GIVEN' : 'RECEIVED',
    }));
  }
}
