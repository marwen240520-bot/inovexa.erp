import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, Request,
  UseGuards, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { TypeOrmModule, InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { User } from '../users/entities/user.entity';
import { PermissionsService, TEAM_ROLES, PERMISSIONS } from '../auth/permissions.service';
import { assertStrongPassword } from '../auth/auth.service';
import { MailService } from '../../common/mail/mail.service';
import { TeamInvitation } from './team-invitation.entity';
import { TeamInvitationsService, cleanPermissions } from './team-invitations.service';
import type { AuthedRequest } from '../../common/authed-request';

import { StrictFields } from '../../common/validation';
@StrictFields()
class MemberDto {
  @IsEmail() email: string;
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsIn(TEAM_ROLES as unknown as string[]) role: string;
  @IsOptional() @IsString() @MaxLength(128) password?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) extraPermissions?: string[];
}

@StrictFields()
class MemberPatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsIn(TEAM_ROLES as unknown as string[]) role?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) extraPermissions?: string[];
}

/** Invitation par email : la personne invitée crée elle-même son compte en ouvrant le lien (voir TeamInvitationsService). */
@StrictFields()
class InvitationDto {
  @IsEmail({}, { message: 'Email invalide.' }) @MaxLength(190) email: string;
  @IsString() @MaxLength(80) name: string;
  @IsIn(TEAM_ROLES as unknown as string[], { message: 'Rôle invalide : choisissez un rôle d’équipe.' }) role: string;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) extraPermissions?: string[];
}

/** Acceptation d'une invitation, sans session : le lien reçu par email + le mot de passe choisi par la personne invitée. */
@StrictFields()
class AcceptInvitationDto {
  @IsString() @Length(16, 200) token: string;
  @IsString() @MaxLength(128) password: string;
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(10) language?: string;
}

const safe = (u: User) => ({
  id: u.id, email: u.email, name: u.name, role: u.role, phone: u.phone, isActive: u.isActive,
  twoFactorEnabled: u.twoFactorEnabled, extraPermissions: u.extraPermissions || [], lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
});

/**
 * Équipe : le PROPRIÉTAIRE du compte invite des collaborateurs qui travaillent sur les mêmes données avec des droits limités.
 * Réservé au propriétaire (la ressource « team » n'est accordée à aucun rôle d'équipe).
 * Inovexa ERP est gratuit : le nombre de collaborateurs n'est pas limité.
 *
 * Deux façons d'ajouter quelqu'un :
 *  - INVITATION par email (/team/invitations) : la personne reçoit un lien à usage unique, valable 7 jours, et choisit
 *    elle-même son mot de passe (/auth/invitation) — aucun mot de passe ne circule ;
 *  - création directe (/team/members) avec un mot de passe provisoire, envoyé par email ou affiché une seule fois.
 */
@ApiTags('Équipe')
@ApiBearerAuth()
@Controller('team')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class TeamController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly permissions: PermissionsService,
    private readonly mail: MailService,
    private readonly invites: TeamInvitationsService,
  ) {}

  private assertOwner(req: AuthedRequest) {
    if (req.user.isTeamMember) throw new BadRequestException('Seul le propriétaire du compte gère l’équipe.');
  }

  /** Personne réellement connectée (le propriétaire ici : assertOwner l'a vérifié). */
  private actor(req: AuthedRequest): number {
    return req.user.actorId ?? req.user.userId;
  }

  private async member(ownerId: number, id: number) {
    const u = await this.users.findOne({ where: { id, ownerId } });
    if (!u) throw new NotFoundException('Membre introuvable');
    return u;
  }

  @Get('roles') @ApiOperation({ summary: 'Rôles disponibles et droits de chacun' })
  roles() {
    return {
      roles: TEAM_ROLES.map((r) => ({ role: r, permissions: this.permissions.getRolePermissions(r) })),
      resources: PERMISSIONS.RESOURCES,
      actions: PERMISSIONS.ACTIONS,
      note: 'Chaque rôle peut être ajusté par membre avec extraPermissions (ex. "documents:pay" pour ajouter, "-documents:delete" pour retirer). L’équipe et l’espace des transporteurs restent réservés au propriétaire.',
    };
  }

  @Get('members') @ApiOperation({ summary: 'Membres de l’équipe' })
  async list(@Request() req: AuthedRequest) {
    this.assertOwner(req);
    const rows = await this.users.find({ where: { ownerId: req.user.userId }, order: { createdAt: 'ASC' } });
    return rows.map(safe);
  }

  @Post('members') @ApiOperation({ summary: 'Ajoute un collaborateur (mot de passe provisoire généré si absent)' })
  async create(@Request() req: AuthedRequest, @Body() dto: MemberDto) {
    this.assertOwner(req);
    const email = dto.email.trim().toLowerCase();
    if (await this.users.createQueryBuilder('u').where('LOWER(u.email) = :e', { e: email }).getOne()) throw new ConflictException('Cet email est déjà utilisé.');
    const generated = !dto.password;
    const password = dto.password || `${randomBytes(6).toString('base64url')}-${Math.floor(10 + Math.random() * 90)}`;
    assertStrongPassword(password);
    const extraPermissions = cleanPermissions(dto.extraPermissions) || null;
    // Inovexa ERP est gratuit : le nombre de collaborateurs n'est pas limité.
    const owner = await this.users.findOne({ where: { id: req.user.userId } });
    const user = await this.users.save(this.users.create({
      email, name: dto.name.trim(), phone: dto.phone || null, role: dto.role, isActive: true, ownerId: req.user.userId,
      companyName: owner?.companyName || null, password: await bcrypt.hash(password, 10), extraPermissions,
    } as any) as unknown as User);

    const emailed = await this.mail.trySend({
      to: email,
      subject: `Invitation à rejoindre ${owner?.companyName || 'Inovexa ERP'}`,
      text: `Bonjour ${user.name},\n\nVous avez été invité(e) sur Inovexa ERP (${owner?.companyName || ''}) avec le rôle « ${user.role} ».\nIdentifiant : ${email}\nMot de passe provisoire : ${password}\n\nChangez-le dès votre première connexion.`,
    });
    return { ...safe(user), temporaryPassword: generated || !emailed ? password : undefined, invitationEmailed: emailed };
  }

  @Patch('members/:id')
  async update(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: MemberPatchDto) {
    this.assertOwner(req);
    const u = await this.member(req.user.userId, id);
    if (dto.name !== undefined) u.name = dto.name.trim();
    if (dto.role !== undefined) u.role = dto.role;
    if (dto.isActive !== undefined) {
      // Réactiver un membre ne demande aucune place : l'équipe est illimitée.
      u.isActive = dto.isActive;
      if (!dto.isActive) u.tokenVersion = (u.tokenVersion ?? 0) + 1; // coupe ses sessions immédiatement
    }
    if (dto.extraPermissions !== undefined) u.extraPermissions = cleanPermissions(dto.extraPermissions) || null;
    return safe(await this.users.save(u));
  }

  @Post('members/:id/reset-password') @ApiOperation({ summary: 'Génère un nouveau mot de passe provisoire (affiché une seule fois)' })
  async resetPassword(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    const u = await this.member(req.user.userId, id);
    const password = `${randomBytes(6).toString('base64url')}-${Math.floor(10 + Math.random() * 90)}`;
    u.password = await bcrypt.hash(password, 10);
    u.tokenVersion = (u.tokenVersion ?? 0) + 1;
    await this.users.save(u);
    return { id: u.id, temporaryPassword: password };
  }

  @Post('members/:id/reset-2fa') @ApiOperation({ summary: 'Désactive la double authentification d’un membre qui a perdu son téléphone' })
  async reset2fa(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    const u = await this.member(req.user.userId, id);
    u.twoFactorEnabled = false;
    u.twoFactorSecret = null;
    await this.users.save(u);
    return { id: u.id, twoFactorEnabled: false };
  }

  @Delete('members/:id') @ApiOperation({ summary: 'Retire un membre (compte désactivé, historique conservé)' })
  async remove(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    const u = await this.member(req.user.userId, id);
    u.isActive = false;
    u.tokenVersion = (u.tokenVersion ?? 0) + 1;
    await this.users.save(u);
    return { success: true };
  }

  // ───────────── Invitations par email ─────────────

  @Get('invitations') @ApiOperation({ summary: 'Invitations envoyées : en attente, acceptées, expirées ou annulées (jamais le lien)' })
  invitations(@Request() req: AuthedRequest) {
    this.assertOwner(req);
    return this.invites.list(req.user.userId);
  }

  @Post('invitations') @ApiOperation({ summary: 'Invite une personne par email : lien à usage unique, valable 7 jours' })
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  invite(@Request() req: AuthedRequest, @Body() dto: InvitationDto) {
    this.assertOwner(req);
    return this.invites.create(req.user.userId, this.actor(req), dto, (req.ip || '').toString());
  }

  @Post('invitations/:id/resend') @ApiOperation({ summary: 'Renvoie l’invitation avec un NOUVEAU lien (l’ancien cesse de fonctionner)' })
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  resend(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    return this.invites.resend(req.user.userId, this.actor(req), id, (req.ip || '').toString());
  }

  @Delete('invitations/:id') @ApiOperation({ summary: 'Annule une invitation en attente : son lien ne fonctionne plus' })
  revoke(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    return this.invites.revoke(req.user.userId, this.actor(req), id, (req.ip || '').toString());
  }
}

/**
 * Page « Rejoindre l'équipe » (lien reçu par email), SANS session : voir l'invitation, puis créer son compte.
 * Les limites de débit comptent par adresse IP (route ouverte de /auth, voir UserThrottlerGuard).
 */
@ApiTags('Équipe')
@Controller('auth/invitation')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class InvitationAcceptController {
  constructor(private readonly invites: TeamInvitationsService) {}

  @Get() @ApiOperation({ summary: 'Société, adresse, nom et rôle d’une invitation encore valable (404 INVITATION_INVALID sinon)' })
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  preview(@Query('token') token?: string) {
    return this.invites.preview(String(token ?? '').slice(0, 200));
  }

  @Post('accept') @ApiOperation({ summary: 'Crée le compte du membre (adresse de l’invitation, vérifiée) et ouvre sa session' })
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  accept(@Request() req: AuthedRequest, @Body() dto: AcceptInvitationDto) {
    return this.invites.accept(dto, (req.ip || '').toString());
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([User, TeamInvitation])],
  controllers: [TeamController, InvitationAcceptController],
  providers: [TeamInvitationsService],
  exports: [TeamInvitationsService],
})
export class TeamModule {}
