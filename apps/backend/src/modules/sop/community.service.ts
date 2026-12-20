import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CommunityMemberDto,
  CommunityModeDto,
  CommunityTopicDto,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';

/** The Kitchen SOP draft's "Unheard Voices" topics, added when the owner first opens the circle. */
export const STARTER_COMMUNITY_TOPICS: {
  key: string;
  title: string;
  titleHi: string;
}[] = [
  {
    key: 'topic-platform',
    title:
      'What’s one platform policy change that genuinely hurt your business this year — and what did you do about it?',
    titleHi:
      'इस साल किसी प्लेटफॉर्म नीति बदलाव ने आपके बिज़नेस को असल में नुकसान पहुंचाया — आपने क्या किया?',
  },
  {
    key: 'topic-vendor',
    title:
      'Which vendor relationship has saved you the most money or stress — and how did you find them?',
    titleHi:
      'किस वेंडर रिश्ते ने आपको सबसे ज़्यादा पैसा या तनाव बचाया — आपको वो कैसे मिले?',
  },
  {
    key: 'topic-staffing',
    title:
      'What’s the one staffing fix you wish someone had told you when you started?',
    titleHi:
      'स्टाफिंग की वह एक तरकीब जो काश किसी ने शुरुआत में आपको बताई होती?',
  },
  {
    key: 'topic-microkitchen',
    title:
      'Have you tried a micro-kitchen or second location? What actually happened, beyond the pitch-deck version?',
    titleHi:
      'क्या आपने माइक्रो-किचन या दूसरी लोकेशन आज़माई? असल में क्या हुआ, सिर्फ प्लान से आगे?',
  },
  {
    key: 'topic-packaging',
    title:
      'What packaging change actually reduced complaints or damage — not just looked good on paper?',
    titleHi:
      'किस पैकेजिंग बदलाव ने असल में शिकायतें या नुकसान कम किया — सिर्फ कागज़ पर अच्छा नहीं लगा?',
  },
  {
    key: 'topic-onequestion',
    title:
      'If you could ask one question to every other founder in this room, what would it be?',
    titleHi:
      'अगर आप इस कमरे के हर दूसरे फाउंडर से एक सवाल पूछ सकते, तो वो क्या होता?',
  },
];

/**
 * Community — the owner's private "black book" of founders, chefs and experts
 * they personally know, plus topics to think through. Nothing here is shared
 * with other restaurants: it is a curated list, not a network.
 */
@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  async get(restaurantId: string) {
    const [restaurant, members, topics] = await Promise.all([
      this.prisma.restaurant.findUnique({
        where: { id: restaurantId },
        select: { communityMode: true },
      }),
      this.prisma.communityMember.findMany({
        where: { restaurantId },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.communityTopic.findMany({
        where: { restaurantId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    return { mode: restaurant?.communityMode ?? null, members, topics };
  }

  async setMode(restaurantId: string, dto: CommunityModeDto) {
    const before = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { communityMode: true },
    });
    await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: { communityMode: dto.mode },
    });
    // First time in the circle: start with the draft's topics (only if none exist,
    // so topics the owner deleted never come back).
    if (dto.mode === 'COMMUNITY' && before?.communityMode !== 'COMMUNITY') {
      const have = await this.prisma.communityTopic.count({
        where: { restaurantId },
      });
      if (!have) {
        await this.prisma.communityTopic.createMany({
          data: STARTER_COMMUNITY_TOPICS.map((t, i) => ({
            restaurantId,
            title: t.title,
            titleHi: t.titleHi,
            sortOrder: i,
            starterKey: t.key,
          })),
        });
      }
    }
    return this.get(restaurantId);
  }

  // ---------------------------------------------------------------- Members

  private memberData(dto: CommunityMemberDto) {
    return {
      name: dto.name,
      nameHi: dto.nameHi || null,
      type: dto.type,
      business: dto.business || null,
      city: dto.city || null,
      phone: dto.phone || null,
      website: dto.website || null,
      status: dto.status,
      notes: dto.notes || null,
      photoUrl: dto.photoUrl || null,
    };
  }

  createMember(restaurantId: string, dto: CommunityMemberDto) {
    return this.prisma.communityMember.create({
      data: { restaurantId, ...this.memberData(dto) },
    });
  }

  async updateMember(
    restaurantId: string,
    id: string,
    dto: CommunityMemberDto,
  ) {
    const { count } = await this.prisma.communityMember.updateMany({
      where: { id, restaurantId },
      data: this.memberData(dto),
    });
    if (!count) throw new NotFoundException('Member not found');
    return { ok: true };
  }

  async deleteMember(restaurantId: string, id: string) {
    const { count } = await this.prisma.communityMember.deleteMany({
      where: { id, restaurantId },
    });
    if (!count) throw new NotFoundException('Member not found');
    return { ok: true };
  }

  // ----------------------------------------------------------------- Topics

  async createTopic(restaurantId: string, dto: CommunityTopicDto) {
    const last = await this.prisma.communityTopic.aggregate({
      where: { restaurantId },
      _max: { sortOrder: true },
    });
    return this.prisma.communityTopic.create({
      data: {
        restaurantId,
        title: dto.title,
        titleHi: dto.titleHi || null,
        notes: dto.notes || null,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
  }

  async updateTopic(restaurantId: string, id: string, dto: CommunityTopicDto) {
    const { count } = await this.prisma.communityTopic.updateMany({
      where: { id, restaurantId },
      data: {
        title: dto.title,
        titleHi: dto.titleHi || null,
        notes: dto.notes || null,
      },
    });
    if (!count) throw new NotFoundException('Topic not found');
    return { ok: true };
  }

  async deleteTopic(restaurantId: string, id: string) {
    const { count } = await this.prisma.communityTopic.deleteMany({
      where: { id, restaurantId },
    });
    if (!count) throw new NotFoundException('Topic not found');
    return { ok: true };
  }
}
