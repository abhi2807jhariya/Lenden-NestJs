import { Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { PushService } from '../notifications/push.service';
import { CreateReminderDto } from './dto/create-reminder.dto';
import { UpdateReminderDto } from './dto/update-reminder.dto';

function formatReminderSchedule(dueDate: string, dueTime?: string | null) {
  const dateLabel = new Date(`${dueDate}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return dueTime ? `${dateLabel} at ${dueTime}` : dateLabel;
}

function getLocalDateTimeFromOffset(offsetMinutes: number) {
  const shifted = new Date(Date.now() + offsetMinutes * 60_000);
  const localDate = shifted.toISOString().slice(0, 10);
  const localTime = shifted.toISOString().slice(11, 16);
  return { localDate, localTime };
}

@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersService.name);
  private dueTimer: NodeJS.Timeout | null = null;
  private processingDue = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
  ) {}

  onModuleInit() {
    this.dueTimer = setInterval(() => {
      void this.processDueRemindersForAllUsers();
    }, 60_000);
  }

  onModuleDestroy() {
    if (this.dueTimer) {
      clearInterval(this.dueTimer);
      this.dueTimer = null;
    }
  }

  findAll(userId: string) {
    return this.prisma.reminder.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, dto: CreateReminderDto) {
    const cleanTitle = dto.title.trim();
    const amountText = dto.amount ? ` ₹${dto.amount.toLocaleString('en-IN')}` : '';
    const schedule = formatReminderSchedule(dto.dueDate, dto.dueTime);

    const result = await this.prisma.$transaction(async (tx) => {
      const reminder = await tx.reminder.create({
        data: {
          userId,
          title: cleanTitle,
          amount: dto.amount ?? null,
          dueDate: dto.dueDate,
          dueTime: dto.dueTime || null,
          note: dto.note?.trim() || null,
          timezoneOffsetMinutes: dto.timezoneOffsetMinutes ?? 330,
        },
      });

      const notification = await tx.notification.create({
        data: {
          userId,
          reminderId: reminder.id,
          title: 'Reminder added',
          message: `${cleanTitle}${amountText} · ${schedule}`,
        },
      });

      return { reminder, notification };
    });

    void this.pushService.sendToUser(userId, result.notification.title, result.notification.message, {
      route: '/notifications',
      reminderId: result.reminder.id,
      notificationId: result.notification.id,
    });

    return result;
  }

  async update(userId: string, id: string, dto: UpdateReminderDto) {
    const existing = await this.prisma.reminder.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Reminder not found');

    return this.prisma.reminder.update({
      where: { id },
      data: {
        ...(dto.completed !== undefined ? { completed: dto.completed } : {}),
        ...(dto.notifiedDue !== undefined ? { notifiedDue: dto.notifiedDue } : {}),
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.reminder.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Reminder not found');

    await this.prisma.reminder.delete({ where: { id } });
    return { success: true };
  }

  async checkDue(userId: string, localDate: string, localTime: string) {
    const pending = await this.prisma.reminder.findMany({
      where: { userId, completed: false, notifiedDue: false },
    });

    const dueItems = pending.filter((item) => {
      if (item.dueDate < localDate) return true;
      if (item.dueDate > localDate) return false;
      const targetTime = item.dueTime || '09:00';
      return targetTime <= localTime;
    });

    if (!dueItems.length) return [];

    const createdNotifications = await this.prisma.$transaction(async (tx) => {
      const notifications = [];
      for (const item of dueItems) {
        await tx.reminder.update({
          where: { id: item.id },
          data: { notifiedDue: true },
        });
        const amountText = item.amount ? ` ₹${item.amount.toLocaleString('en-IN')}` : '';
        const schedule = formatReminderSchedule(item.dueDate, item.dueTime);
        const notification = await tx.notification.create({
          data: {
            userId,
            reminderId: item.id,
            title: 'Reminder due',
            message: `${item.title}${amountText} · ${schedule}`,
          },
        });
        notifications.push(notification);
      }
      return notifications;
    });

    for (const notification of createdNotifications) {
      void this.pushService.sendToUser(userId, notification.title, notification.message, {
        route: '/notifications',
        reminderId: notification.reminderId || '',
        notificationId: notification.id,
      });
    }

    return createdNotifications;
  }

  async processDueRemindersForAllUsers() {
    if (this.processingDue) return;
    this.processingDue = true;
    try {
      const pending = await this.prisma.reminder.findMany({
        where: { completed: false, notifiedDue: false },
      });

      for (const item of pending) {
        const { localDate, localTime } = getLocalDateTimeFromOffset(item.timezoneOffsetMinutes);
        const isDue =
          item.dueDate < localDate ||
          (item.dueDate === localDate && (item.dueTime || '09:00') <= localTime);

        if (!isDue) continue;

        const notification = await this.prisma.$transaction(async (tx) => {
          const updated = await tx.reminder.updateMany({
            where: { id: item.id, notifiedDue: false },
            data: { notifiedDue: true },
          });
          if (updated.count === 0) return null;

          const amountText = item.amount ? ` ₹${item.amount.toLocaleString('en-IN')}` : '';
          const schedule = formatReminderSchedule(item.dueDate, item.dueTime);
          return tx.notification.create({
            data: {
              userId: item.userId,
              reminderId: item.id,
              title: 'Reminder due',
              message: `${item.title}${amountText} · ${schedule}`,
            },
          });
        });

        if (notification) {
          await this.pushService.sendToUser(item.userId, notification.title, notification.message, {
            route: '/notifications',
            reminderId: item.id,
            notificationId: notification.id,
          });
        }
      }
    } catch (error) {
      this.logger.error('Failed to process scheduled due reminders', error instanceof Error ? error.stack : String(error));
    } finally {
      this.processingDue = false;
    }
  }
}
