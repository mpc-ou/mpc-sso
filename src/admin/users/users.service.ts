import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type User } from '@prisma/client';
import { bilingual } from '../../common/errors';
import { EventsService } from '../../events/events.service';
import { hashPassword } from '../../lib/password';
import { stripPassword } from '../../lib/user-claims';
import { PrismaService } from '../../prisma/prisma.service';
import { UserQueryDto } from './dto/user-query.dto';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UpdateUserDto } from './dto/update-user.dto';

const toSafeUser = stripPassword;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  private buildWhere(query: UserQueryDto): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {};

    if (query.webRole) {
      where.webRole = query.webRole;
    }

    if (query.status === 'active') {
      where.isDisabled = false;
    } else if (query.status === 'disabled') {
      where.isDisabled = true;
    }

    if (query.search) {
      const s = query.search.trim();
      where.OR = [
        { username: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { mssv: { contains: s, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  /** All ids matching the current filter, ignoring pagination — powers "select all N filtered users" in the UI */
  async listIds(query: UserQueryDto): Promise<string[]> {
    const where = this.buildWhere(query);
    const users = await this.prisma.user.findMany({
      where,
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  /** Full personnel dump (profile + club roles + departments), no password. Ignores pagination. */
  async exportAll(query: UserQueryDto) {
    const users = await this.prisma.user.findMany({
      where: this.buildWhere(query),
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      include: {
        clubRoles: {
          include: { department: true },
          orderBy: { startAt: 'desc' },
        },
      },
    });
    return {
      exportedAt: new Date().toISOString(),
      total: users.length,
      users: users.map((u) => toSafeUser(u)),
    };
  }

  async list(query: UserQueryDto) {
    const where = this.buildWhere(query);

    let orderBy:
      | Prisma.UserOrderByWithRelationInput
      | Prisma.UserOrderByWithRelationInput[] = { createdAt: 'desc' };
    if (query.sortBy) {
      if (query.sortBy === 'name') {
        orderBy = [
          { lastName: query.sortOrder || 'asc' },
          { firstName: query.sortOrder || 'asc' },
        ];
      } else {
        orderBy = { [query.sortBy]: query.sortOrder || 'asc' };
      }
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((u) => toSafeUser(u)),
      total,
      page: query.page ?? 1,
      limit: query.take,
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        clubRoles: {
          include: { department: true },
          orderBy: { startAt: 'desc' },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return toSafeUser(user);
  }

  async create(dto: CreateUserDto, actorId?: string, ip?: string) {
    const existingUsername = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });
    if (existingUsername) {
      throw new ConflictException('Username already registered');
    }

    if (dto.email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existingEmail) {
        throw new ConflictException('Email already registered');
      }
    }

    const passwordHash = dto.password ? await hashPassword(dto.password) : null;

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        password: passwordHash,
        webRole: dto.webRole,
        isDisabled: dto.isDisabled ?? false,
        firstName: dto.firstName,
        middleName: dto.middleName,
        lastName: dto.lastName,
        dob: dto.dob,
        address: dto.address,
        className: dto.className,
        mssv: dto.mssv,
        faculty: dto.faculty,
        phone: dto.phone,
        avatar: dto.avatar,
        bio: dto.bio,
      },
    });

    await this.events.record({
      event: 'member.changed',
      actorId,
      targetId: user.id,
      extra: { action: 'created' },
      ip,
    });

    return toSafeUser(user);
  }

  async update(id: string, dto: UpdateUserDto, actorId?: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    if (dto.email && dto.email !== user.email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existingEmail)
        throw new ConflictException('Email already registered');
    }

    let updated: User;
    try {
      updated = await this.prisma.user.update({
        where: { id },
        data: {
          email: dto.email,
          webRole: dto.webRole,
          isDisabled: dto.isDisabled,
          isProfileLocked: dto.isProfileLocked,
          password: dto.password ? await hashPassword(dto.password) : undefined,
          firstName: dto.firstName,
          middleName: dto.middleName,
          lastName: dto.lastName,
          dob: dto.dob,
          address: dto.address,
          className: dto.className,
          mssv: dto.mssv,
          faculty: dto.faculty,
          phone: dto.phone,
          avatar: dto.avatar,
          bio: dto.bio,
          discordId: dto.discordId,
          discordUsername: dto.discordUsername,
          discordLinkedAt:
            dto.discordId !== undefined
              ? dto.discordId
                ? new Date()
                : null
              : undefined,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        (err.meta?.target as string[] | undefined)?.includes('discordId')
      ) {
        throw new ConflictException(bilingual('discord_already_linked'));
      }
      throw err;
    }

    const changedFields = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key);

    await this.events.record({
      event: 'member.changed',
      actorId,
      targetId: id,
      changedFields,
      extra: { action: 'updated' },
      ip,
    });

    return toSafeUser(updated);
  }

  async delete(id: string, actorId?: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    await this.events.record({
      event: 'member.changed',
      actorId,
      targetId: id,
      targetLabel: user.username,
      extra: { action: 'deleted' },
      ip,
    });

    await this.prisma.user.delete({ where: { id } });

    return { id, deleted: true };
  }

  /** Locks or unlocks self-service profile editing for every user in the system */
  async bulkSetProfileLocked(
    isProfileLocked: boolean,
    actorId?: string,
    ip?: string,
  ) {
    const result = await this.prisma.user.updateMany({
      data: { isProfileLocked },
    });

    await this.events.record({
      event: 'member.changed',
      actorId,
      extra: {
        action: isProfileLocked ? 'locked-all' : 'unlocked-all',
        count: result.count,
      },
      ip,
    });

    return { count: result.count };
  }

  /** One aggregated event for the whole batch — not one per user (a bulk action is one action, not N) */
  async bulkDelete(ids: string[], actorId?: string, ip?: string) {
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, username: true },
    });

    await this.prisma.user.deleteMany({
      where: { id: { in: ids } },
    });

    await this.events.record({
      event: 'member.changed',
      actorId,
      extra: {
        action: 'deleted',
        count: users.length,
        usernames: users.map((u) => u.username).slice(0, 20),
      },
      ip,
    });

    return { count: ids.length };
  }

  async bulkSetProfileLockedForIds(
    ids: string[],
    isProfileLocked: boolean,
    actorId?: string,
    ip?: string,
  ) {
    const result = await this.prisma.user.updateMany({
      where: { id: { in: ids } },
      data: { isProfileLocked },
    });

    await this.events.record({
      event: 'member.changed',
      actorId,
      extra: {
        action: isProfileLocked ? 'locked' : 'unlocked',
        count: result.count,
      },
      ip,
    });

    return { count: result.count };
  }
}
