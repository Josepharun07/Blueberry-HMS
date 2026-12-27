import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { siteContentSchema } from '../../common/validation/schemas';
import { Property } from '../property/entities/property.entity';
import { SiteContent } from './entities/site-content.entity';
import { cleanSiteText, DEFAULT_SITE_CONTENT, type SitePageContent } from './site-content';

@Injectable()
export class SiteService {
  constructor(
    @InjectRepository(SiteContent) private readonly pages: Repository<SiteContent>,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
  ) {}

  async readForStaff(propertyId: string) {
    const row = await this.ensure(propertyId);
    return {
      draft: this.asContent(row.draft),
      published: row.published ? this.asContent(row.published) : null,
      publishedAt: row.publishedAt,
    };
  }

  async saveDraft(propertyId: string, actorId: string, input: unknown) {
    const content = this.parse(input);
    const row = await this.ensure(propertyId);
    row.draft = content as unknown as Record<string, unknown>;
    row.updatedBy = actorId;
    await this.pages.save(row);
    return this.readForStaff(propertyId);
  }

  async publish(propertyId: string, actorId: string) {
    const row = await this.ensure(propertyId);
    row.published = this.asContent(row.draft) as unknown as Record<string, unknown>;
    row.publishedAt = new Date();
    row.updatedBy = actorId;
    await this.pages.save(row);
    return this.readForStaff(propertyId);
  }

  async readPublished() {
    const property = await this.properties.findOne({
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });
    if (!property) {
      return { ...DEFAULT_SITE_CONTENT, propertyName: 'Blueberry Hills', city: 'Munnar' };
    }
    const row = await this.pages.findOne({ where: { propertyId: property.id } });
    const content = row?.published ? this.asContent(row.published) : DEFAULT_SITE_CONTENT;
    return {
      ...content,
      propertyName: property.name,
      city: property.city || 'Munnar',
      publishedAt: row?.publishedAt ?? null,
    };
  }

  private async ensure(propertyId: string) {
    const existing = await this.pages.findOne({ where: { propertyId } });
    if (existing) return existing;
    return this.pages.save(
      this.pages.create({
        propertyId,
        draft: DEFAULT_SITE_CONTENT as unknown as Record<string, unknown>,
        published: null,
        publishedAt: null,
        updatedBy: null,
      }),
    );
  }

  private parse(input: unknown): SitePageContent {
    const parsed = siteContentSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException('The guest page could not be saved');
    }
    return this.asContent(parsed.data);
  }

  private asContent(value: unknown): SitePageContent {
    const parsed = siteContentSchema.safeParse(value);
    const source = parsed.success ? parsed.data : DEFAULT_SITE_CONTENT;
    return {
      heroTitle: cleanSiteText(source.heroTitle),
      heroBody: cleanSiteText(source.heroBody),
      heroImageUrl: cleanSiteText(source.heroImageUrl),
      aboutTitle: cleanSiteText(source.aboutTitle),
      aboutBody: cleanSiteText(source.aboutBody),
      contactEmail: cleanSiteText(source.contactEmail),
      contactPhone: cleanSiteText(source.contactPhone),
      roomsIntro: cleanSiteText(source.roomsIntro),
      highlights: source.highlights.map((item) => ({
        title: cleanSiteText(item.title),
        body: cleanSiteText(item.body),
      })),
    };
  }
}
