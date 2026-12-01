import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { cert, getApps, initializeApp, type Credential, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import * as fs from 'fs';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private enabled = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (getApps().length > 0) {
      this.enabled = true;
      return;
    }

    const credential = this.loadCredential();
    if (!credential) {
      this.logger.warn(
        'Firebase credentials not configured (set FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_SERVICE_ACCOUNT_PATH, or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY). FCM push notifications are disabled until configured.',
      );
      return;
    }

    try {
      initializeApp({ credential });
      this.enabled = true;
      this.logger.log('Firebase Admin SDK initialized for FCM push notifications.');
    } catch (error) {
      this.logger.error('Failed to initialize Firebase Admin SDK', error instanceof Error ? error.stack : String(error));
    }
  }

  private loadCredential(): Credential | null {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as ServiceAccount;
        return cert(parsed);
      } catch (error) {
        this.logger.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON', error instanceof Error ? error.message : String(error));
      }
    }

    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
    if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8')) as ServiceAccount;
        return cert(parsed);
      } catch (error) {
        this.logger.error('Failed to read FIREBASE_SERVICE_ACCOUNT_PATH', error instanceof Error ? error.message : String(error));
      }
    }

    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
    if (projectId && clientEmail && privateKey) {
      return cert({ projectId, clientEmail, privateKey });
    }

    return null;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async sendToUser(
    userId: string,
    title: string,
    body: string,
    data: Record<string, string> = {},
  ): Promise<{ sent: number; failed: number }> {
    if (!this.enabled) return { sent: 0, failed: 0 };

    const devices = await this.prisma.deviceToken.findMany({
      where: { userId },
      select: { id: true, token: true },
    });

    if (devices.length === 0) return { sent: 0, failed: 0 };

    const tokens = devices.map((device) => device.token);

    try {
      const response = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title, body },
        data: { route: '/notifications', ...data },
        android: {
          priority: 'high',
          notification: {
            channelId: 'lenden_reminders',
            sound: 'default',
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
            },
          },
        },
      });

      const invalidTokens: string[] = [];
      response.responses.forEach((result, index) => {
        if (!result.success) {
          const code = result.error?.code;
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token'
          ) {
            invalidTokens.push(tokens[index]);
          }
        }
      });

      if (invalidTokens.length > 0) {
        await this.prisma.deviceToken.deleteMany({
          where: { token: { in: invalidTokens } },
        });
      }

      return { sent: response.successCount, failed: response.failureCount };
    } catch (error) {
      this.logger.error('Failed to send FCM push notification', error instanceof Error ? error.stack : String(error));
      return { sent: 0, failed: tokens.length };
    }
  }
}
