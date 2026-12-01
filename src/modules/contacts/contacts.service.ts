import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string, filter?: 'all' | 'to_receive' | 'to_pay', search?: string) {
    const contacts = await this.prisma.contact.findMany({
      where: {
        userId,
        ...(search && {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { phoneNumber: { contains: search } },
          ],
        }),
      },
      include: {
        transactions: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const calculatedContacts = contacts.map(c => {
      let balance = 0;
      for (const t of c.transactions) {
        if (t.type === 'I_GAVE') balance += t.amount;
        else if (t.type === 'I_TOOK') balance -= t.amount;
      }

      const balanceType = balance > 0 ? 'TO_RECEIVE' : balance < 0 ? 'TO_PAY' : 'SETTLED';

      return {
        id: c.id,
        fullName: c.fullName,
        phoneNumber: c.phoneNumber,
        initials: c.initials,
        avatarUrl: c.avatarUrl,
        note: c.note,
        balanceType,
        balanceAmount: Math.abs(balance),
        createdAt: c.createdAt,
      };
    });

    if (filter === 'to_receive') {
      return calculatedContacts.filter(c => c.balanceType === 'TO_RECEIVE');
    }
    if (filter === 'to_pay') {
      return calculatedContacts.filter(c => c.balanceType === 'TO_PAY');
    }

    return calculatedContacts;
  }

  async findOne(userId: string, id: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id, userId },
      include: {
        transactions: {
          orderBy: { date: 'desc' },
        },
      },
    });

    if (!contact) throw new NotFoundException('Contact not found');

    let balance = 0;
    for (const t of contact.transactions) {
      if (t.type === 'I_GAVE') balance += t.amount;
      else if (t.type === 'I_TOOK') balance -= t.amount;
    }

    return {
      ...contact,
      balanceType: balance > 0 ? 'TO_RECEIVE' : balance < 0 ? 'TO_PAY' : 'SETTLED',
      balanceAmount: Math.abs(balance),
    };
  }

  async create(userId: string, dto: CreateContactDto) {
    const initials = dto.fullName
      .trim()
      .split(' ')
      .map(n => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    return this.prisma.contact.create({
      data: {
        userId,
        fullName: dto.fullName,
        phoneNumber: dto.phoneNumber,
        avatarUrl: dto.avatarUrl,
        note: dto.note,
        initials,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateContactDto) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Contact not found');

    const initials = dto.fullName.trim().split(' ').map((name) => name[0]).join('').substring(0, 2).toUpperCase();
    return this.prisma.contact.update({
      where: { id },
      data: { fullName: dto.fullName.trim(), phoneNumber: dto.phoneNumber, avatarUrl: dto.avatarUrl, note: dto.note?.trim() || null, initials },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Contact not found');
    await this.prisma.contact.delete({ where: { id } });
    return { success: true, message: 'Person deleted successfully' };
  }
}
