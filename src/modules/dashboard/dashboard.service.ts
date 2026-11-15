import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getHomeSummary(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    // Fetch all user transactions to compute net balances
    const transactions = await this.prisma.transaction.findMany({
      where: { userId },
      include: { contact: true },
    });

    let totalToReceive = 0;
    let totalToPay = 0;

    // Aggregate balances per contact
    const contactMap = new Map<string, { name: string; initials: string; balance: number }>();

    for (const t of transactions) {
      const existing = contactMap.get(t.contactId) || {
        name: t.contact.fullName,
        initials: t.contact.initials,
        balance: 0,
      };

      if (t.type === 'I_GAVE') {
        existing.balance += t.amount;
      } else {
        existing.balance -= t.amount;
      }
      contactMap.set(t.contactId, existing);
    }

    const recentPeople = [];
    for (const [id, c] of contactMap.entries()) {
      if (c.balance > 0) {
        totalToReceive += c.balance;
        recentPeople.push({ id, name: c.name, initials: c.initials, amount: c.balance, type: 'to receive' });
      } else if (c.balance < 0) {
        totalToPay += Math.abs(c.balance);
        recentPeople.push({ id, name: c.name, initials: c.initials, amount: Math.abs(c.balance), type: 'to pay' });
      }
    }

    const netBalance = totalToReceive - totalToPay;

    // Check reminders due today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const dueReminders = await this.prisma.transaction.findMany({
      where: {
        userId,
        dueDate: { gte: startOfDay, lte: endOfDay },
      },
      include: { contact: true },
    });

    const pendingReminders = dueReminders.map(r => ({
      contactName: r.contact.fullName,
      amount: r.amount,
      dueText: `1 reminder due today`,
    }));

    return {
      userName: user ? user.fullName.split(' ')[0] : 'Abhishek',
      avatarInitials: user
        ? user.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
        : 'AJ',
      netBalance,
      totalToReceive,
      totalToPay,
      currency: 'INR',
      currencySymbol: '₹',
      pendingReminders,
      recentPeople: recentPeople.slice(0, 5),
    };
  }
}
