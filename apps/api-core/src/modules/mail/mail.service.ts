import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MailSettings } from './entities/mail-settings.entity';
import { MailTemplate } from './entities/mail-template.entity';

const DEFAULT_TEMPLATES = [
  {
    key: 'booking',
    name: 'Booking confirmation',
    subject: 'Your stay at Blueberry Hills',
    body: 'Hello {{guestName}},\n\nYour stay is confirmed from {{checkIn}} to {{checkOut}}.\n\nBlueberry Hills',
  },
  {
    key: 'invoice',
    name: 'Invoice',
    subject: 'Invoice for your stay at Blueberry Hills',
    body: 'Hello {{guestName}},\n\nYour invoice for confirmation {{confirmationNumber}} is ready at the desk.\n\nBlueberry Hills',
  },
];

@Injectable()
export class MailService {
  constructor(
    @InjectRepository(MailSettings) private readonly settings: Repository<MailSettings>,
    @InjectRepository(MailTemplate) private readonly templates: Repository<MailTemplate>,
    private readonly config: ConfigService,
  ) {}

  async desk(propertyId: string) {
    const settings = await this.ensureSettings(propertyId);
    const templates = await this.ensureTemplates(propertyId);
    const missing = this.missingSender();
    return {
      replyTo: settings.replyTo,
      templates,
      senderReady: missing.length === 0,
      missing,
    };
  }

  async saveReplyTo(propertyId: string, replyTo: string) {
    const settings = await this.ensureSettings(propertyId);
    settings.replyTo = this.email(replyTo, 'Reply address');
    await this.settings.save(settings);
    return this.desk(propertyId);
  }

  async saveTemplate(propertyId: string, key: string, subject: string, body: string) {
    await this.ensureTemplates(propertyId);
    const template = await this.templates.findOne({ where: { propertyId, key } });
    if (!template) throw new BadRequestException('That outgoing mail template was not found');
    const nextSubject = subject.trim();
    const nextBody = body.trim();
    if (nextSubject.length < 2 || nextSubject.length > 160) throw new BadRequestException('Subject is required');
    if (nextBody.length < 2 || nextBody.length > 8000) throw new BadRequestException('Message is required');
    template.subject = nextSubject;
    template.body = nextBody;
    await this.templates.save(template);
    return this.desk(propertyId);
  }

  async sendCustom(propertyId: string, input: { to: string; subject: string; body: string }) {
    const missing = this.missingSender();
    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        message: `Mail sending is not configured. Missing ${missing.join(' and ')}.`,
        errors: missing,
      });
    }
    const to = this.email(input.to, 'Recipient');
    const subject = (input.subject ?? '').trim();
    const body = (input.body ?? '').trim();
    if (subject.length < 2 || subject.length > 160) throw new BadRequestException('Subject is required');
    if (body.length < 2 || body.length > 8000) throw new BadRequestException('Message is required');
    const settings = await this.ensureSettings(propertyId);
    const from = this.config.get<string>('RESEND_FROM_ADDRESS')?.trim() ?? '';
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim() ?? '';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: body,
        reply_to: settings.replyTo || undefined,
      }),
    });
    if (!response.ok) {
      throw new UnprocessableEntityException('The mail sender refused this message');
    }
    return { sent: true };
  }

  missingSender() {
    const missing: string[] = [];
    if (!this.config.get<string>('RESEND_API_KEY')?.trim()) missing.push('RESEND_API_KEY');
    if (!this.config.get<string>('RESEND_FROM_ADDRESS')?.trim()) missing.push('RESEND_FROM_ADDRESS');
    return missing;
  }

  private async ensureSettings(propertyId: string) {
    const existing = await this.settings.findOne({ where: { propertyId } });
    if (existing) return existing;
    return this.settings.save(this.settings.create({ propertyId, replyTo: '' }));
  }

  private async ensureTemplates(propertyId: string) {
    const existing = await this.templates.find({ where: { propertyId }, order: { name: 'ASC' } });
    if (existing.length > 0) return existing;
    await this.templates.save(DEFAULT_TEMPLATES.map((template) => this.templates.create({ ...template, propertyId })));
    return this.templates.find({ where: { propertyId }, order: { name: 'ASC' } });
  }

  private email(value: string, label: string) {
    const email = (value ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException(`${label} must be an email address`);
    }
    return email;
  }
}
