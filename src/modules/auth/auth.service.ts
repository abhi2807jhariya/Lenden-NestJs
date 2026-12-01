import { Injectable, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomInt, scrypt as nodeScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { PrismaService } from '../../database/prisma.service';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ChangePhoneDto } from './dto/change-phone.dto';
import { LoginDto } from './dto/login.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

const scrypt = promisify(nodeScrypt);

@Injectable()
export class AuthService {
  private otpStore = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private async hashPassword(password: string) {
    const salt = randomBytes(16).toString('hex');
    const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
    return `${salt}:${derivedKey.toString('hex')}`;
  }

  private async passwordMatches(password: string, storedHash: string) {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) return false;
    const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
    const storedKey = Buffer.from(key, 'hex');
    return storedKey.length === derivedKey.length && timingSafeEqual(storedKey, derivedKey);
  }

  private createSession(user: { id: string; phoneNumber: string | null; email: string | null; fullName: string }) {
    return this.jwtService.sign({
      sub: user.id,
      phoneNumber: user.phoneNumber,
      email: user.email,
      name: user.fullName,
    });
  }

  private publicUser(user: Record<string, unknown>) {
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
  }

  async sendOtp(dto: SendOtpDto) {
    const email = dto.email?.trim().toLowerCase();
    if (!email) throw new BadRequestException('Email is required');
    const otp = String(randomInt(1000, 10000));
    const identifier = email;
    this.otpStore.set(identifier, otp);

    const brevoApiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    if (!brevoApiKey || !senderEmail) {
      throw new BadRequestException('Email service is not configured');
    }

    let response: Response;
    try {
      response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'api-key': brevoApiKey,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            sender: {
              email: senderEmail,
              name: process.env.BREVO_SENDER_NAME || 'Lenden',
            },
            to: [{ email }],
            subject: 'Your Lenden verification code',
            htmlContent: `<p>Your Lenden verification code is <strong>${otp}</strong>.</p><p>This code expires in 5 minutes. Do not share it with anyone.</p>`,
          }),
      });
    } catch (error) {
      console.error('Brevo connection error:', error);
      if (process.env.NODE_ENV !== 'production') {
        return { success: true, message: `Development OTP generated for ${identifier}`, expiresInSeconds: 300, devOtpHint: otp };
      }
      throw new BadRequestException('Unable to reach email service');
    }
    if (!response.ok) {
      const errorBody = await response.text();
      console.error('Brevo email error:', response.status, errorBody);
      if (process.env.NODE_ENV !== 'production') {
        return { success: true, message: `Development OTP generated for ${identifier}`, expiresInSeconds: 300, devOtpHint: otp };
      }
      throw new BadRequestException('Unable to send verification email');
    }

    return {
      success: true,
      message: `OTP sent successfully to ${identifier}`,
      expiresInSeconds: 300,
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const identifier = dto.email?.trim().toLowerCase();
    if (!identifier) throw new BadRequestException('Email is required');
    const savedOtp = this.otpStore.get(identifier);

    if (!savedOtp || dto.otp !== savedOtp) {
      throw new BadRequestException('Invalid OTP entered');
    }

    this.otpStore.delete(identifier);

    // Upsert user in Database via Prisma
    let user = dto.email
      ? await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } })
      : await this.prisma.user.findUnique({ where: { phoneNumber: dto.phoneNumber } });

    if (!user) {
      const phoneOwner = dto.phoneNumber
        ? await this.prisma.user.findUnique({ where: { phoneNumber: dto.phoneNumber } })
        : null;
      if (phoneOwner) throw new BadRequestException('This mobile number is already registered');

      user = await this.prisma.user.create({
        data: {
          phoneNumber: dto.phoneNumber,
          email: dto.email?.trim().toLowerCase(),
          fullName: dto.fullName || '',
          language: 'English',
          appLockEnabled: true,
        },
      });
    } else if (dto.fullName && user.fullName !== dto.fullName) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { fullName: dto.fullName },
      });
    }

    const token = this.createSession(user);

    return {
      message: "You're all set!",
      accessToken: token,
      user: this.publicUser(user as unknown as Record<string, unknown>),
    };
  }

  async setPassword(userId: string, dto: SetPasswordDto) {
    const passwordHash = await this.hashPassword(dto.password);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    return { success: true, message: 'Password created successfully' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const identifier = dto.email.trim().toLowerCase();
    const savedOtp = this.otpStore.get(identifier);
    if (!savedOtp || dto.otp !== savedOtp) throw new BadRequestException('Invalid or expired OTP');

    const user = await this.prisma.user.findUnique({ where: { email: identifier } });
    if (!user) throw new BadRequestException('No account found with this email');

    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await this.hashPassword(dto.password) } });
    this.otpStore.delete(identifier);
    return { success: true, message: 'Password reset successfully' };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
    if (!user || !user.passwordHash || !(await this.passwordMatches(dto.password, user.passwordHash))) {
      throw new BadRequestException('Invalid email or password');
    }

    return {
      message: 'Logged in successfully',
      accessToken: this.createSession(user),
      user: this.publicUser(user as unknown as Record<string, unknown>),
    };
  }

  async changePhoneNumber(userId: string, dto: ChangePhoneDto) {
    const existing = await this.prisma.user.findUnique({
      where: { phoneNumber: dto.newNumber },
    });
    if (existing) {
      throw new BadRequestException('Mobile number already registered to another account');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { phoneNumber: dto.newNumber },
    });

    return {
      success: true,
      message: 'Mobile number updated successfully',
      user: updated,
    };
  }
}
