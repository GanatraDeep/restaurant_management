import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  communityMemberSchema,
  communityModeSchema,
  communityTopicSchema,
  type SessionUser,
} from '@nodedr-restaurant/types';
import type { ZodType } from 'zod';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CommunityService } from './community.service';

function parse<T>(schema: ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new BadRequestException(
      `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`,
    );
  }
  return r.data;
}

/** The owner's private Community: only the restaurant's owner can see or change it. */
function owner(u: SessionUser) {
  if (u.roleName !== 'OWNER') {
    throw new ForbiddenException('Community is for the owner only');
  }
  return u.restaurantId;
}

@ApiTags('sop')
@Controller('v1/sop/community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Auth()
  @Get()
  get(@CurrentUser() u: SessionUser) {
    return this.community.get(owner(u));
  }

  @Auth()
  @Put('mode')
  setMode(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.community.setMode(owner(u), parse(communityModeSchema, body));
  }

  @Auth()
  @Post('members')
  createMember(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.community.createMember(
      owner(u),
      parse(communityMemberSchema, body),
    );
  }

  @Auth()
  @Patch('members/:id')
  updateMember(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.community.updateMember(
      owner(u),
      id,
      parse(communityMemberSchema, body),
    );
  }

  @Auth()
  @Delete('members/:id')
  deleteMember(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.community.deleteMember(owner(u), id);
  }

  @Auth()
  @Post('topics')
  createTopic(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.community.createTopic(
      owner(u),
      parse(communityTopicSchema, body),
    );
  }

  @Auth()
  @Patch('topics/:id')
  updateTopic(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.community.updateTopic(
      owner(u),
      id,
      parse(communityTopicSchema, body),
    );
  }

  @Auth()
  @Delete('topics/:id')
  deleteTopic(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.community.deleteTopic(owner(u), id);
  }
}
