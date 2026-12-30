import { Body, Controller, Get, HttpCode, HttpException, Post, Req, Request, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { clearSessionCookie } from '../../common/security/session-cookie';
import { clearRefreshCookie } from '../../common/security/refresh-cookie';
import { RefreshTokenService } from './refresh-token.service';
import type { Request as ExpressRequest } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ForgotPasswordDto, LoginWithOtpDto, ResetPasswordDto, TwoFactorCodeDto, TwoFactorDisableDto } from './dto/auth-security.dto';
import { ChangeEmailDto, GoogleAuthDto, RegisterDto, ResendVerificationDto, VerifyEmailCodeDto, VerifyEmailDto } from './dto/register.dto';
import type { AuthedRequest } from '../../common/authed-request';
import { registerLimit, registerWindowMs } from './register-limit';

const actor = (req: AuthedRequest): number => req.user.actorId ?? req.user.userId;
const ipOf = (req: AuthedRequest): string => (req.ip || '').toString();
/** Liste de champs fermée : tout champ inconnu (role, modules, subscriptionEnd…) fait échouer la requête. */
const STRICT = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

@ApiTags('Authentification')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly refreshTokens: RefreshTokenService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Connexion (code à 6 chiffres requis si la double authentification est activée)' })
  async login(@Body() body: LoginWithOtpDto, @Req() req: AuthedRequest) {
    return this.authService.login(body.email, body.password, body.otp, (req.ip || '').toString());
  }

  @Post('register')
  @HttpCode(201)
  // 20 par 10 minutes et par adresse IP par défaut ; réglable (AUTH_REGISTER_LIMIT, AUTH_REGISTER_WINDOW_SECONDS, voir register-limit.ts).
  @Throttle({ default: { limit: registerLimit, ttl: registerWindowMs } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Crée une société et son propriétaire : le compte gratuit est ouvert, un code de vérification part par email' })
  register(@Body() body: RegisterDto, @Req() req: AuthedRequest) {
    return this.authService.register(body, ipOf(req));
  }

  @Post('google')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Connexion ou inscription avec Google (jeton d’identité vérifié côté serveur)' })
  google(@Body() body: GoogleAuthDto, @Req() req: AuthedRequest) {
    return this.authService.google(body, ipOf(req));
  }

  @Post('verify-email')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Confirme l’adresse email avec un ancien lien de confirmation (les nouveaux comptes reçoivent un code)' })
  verifyEmail(@Body() body: VerifyEmailDto) {
    return this.authService.verifyEmail(body.email, body.token);
  }

  @Post('verify-email-code')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Confirme l’adresse email avec le code à 6 chiffres reçu par email (5 essais par code)' })
  verifyEmailCode(@Request() req: AuthedRequest, @Body() body: VerifyEmailCodeDto) {
    return this.authService.verifyEmailCode(actor(req), body.code);
  }

  @Post('resend-verification')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Envoie un nouveau code de vérification (un envoi par minute)' })
  resendVerification(@Request() req: AuthedRequest, @Body() body: ResendVerificationDto) {
    return this.authService.resendVerification(actor(req), body?.language);
  }

  @Post('change-email')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @UsePipes(STRICT)
  @ApiOperation({ summary: 'Corrige l’adresse email (mot de passe exigé) : un code part vers la nouvelle adresse, l’ancienne est prévenue' })
  changeEmail(@Request() req: AuthedRequest, @Body() body: ChangeEmailDto) {
    return this.authService.changeEmail(actor(req), body.email, body.password, body.language, ipOf(req));
  }

  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envoie un lien de réinitialisation par email (réponse identique que le compte existe ou non)' })
  forgot(@Body() body: ForgotPasswordDto) {
    return this.authService.forgotPassword(body.email, body.language);
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Choisit un nouveau mot de passe avec le lien reçu par email' })
  reset(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.email, body.token, body.newPassword);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil de la personne connectée et ses droits' })
  me(@Request() req: AuthedRequest) {
    return this.authService.me(actor(req));
  }

  /** Ferme la session de CE navigateur : efface le cookie HttpOnly (que JavaScript ne peut pas supprimer lui-même). Ouvert à tous : sans cookie, ne fait rien. */
  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Déconnexion de ce navigateur (efface le cookie de session)' })
  async logout(@Req() req: AuthedRequest) {
    await this.refreshTokens.revokeFromRequest(req);
    clearSessionCookie(req.res);
    clearRefreshCookie(req.res);
    return { success: true };
  }

  /**
   * Renouvelle la session avec le cookie de rafraîchissement (AUTH_REFRESH=true) : le jeton est remplacé par un neuf (rotation),
   * un nouveau jeton d'accès est posé dans son cookie. Un jeton déjà utilisé qui revient = vol probable : famille révoquée (401).
   * 409 REFRESH_IN_PROGRESS : un autre onglet vient de le faire à l'instant — réessayer avec le cookie à jour.
   */
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Renouvelle la session (cookie de rafraîchissement à usage unique)' })
  async refresh(@Req() req: ExpressRequest) {
    const out = (await this.refreshTokens.rotate(req, req.res!)) as { ok: boolean; status: number; code: string };
    if (!out.ok) throw new HttpException({ statusCode: out.status, error: out.status === 409 ? 'Conflict' : 'Unauthorized', code: out.code, message: out.status === 409 ? 'Renouvellement déjà en cours.' : 'Session expirée, reconnectez-vous.' }, out.status);
    return { success: true };
  }

  @Post('logout-all')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Déconnecte toutes les sessions ouvertes de cette personne' })
  logoutAll(@Request() req: AuthedRequest) {
    return this.authService.logoutEverywhere(actor(req));
  }

  @Post('2fa/setup')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @ApiOperation({ summary: 'Démarre la double authentification : clé secrète et QR code à scanner' })
  setup2fa(@Request() req: AuthedRequest) {
    return this.authService.twoFactorSetup(actor(req));
  }

  @Post('2fa/enable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  enable2fa(@Request() req: AuthedRequest, @Body() body: TwoFactorCodeDto) {
    return this.authService.twoFactorEnable(actor(req), body.code);
  }

  @Post('2fa/disable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  disable2fa(@Request() req: AuthedRequest, @Body() body: TwoFactorDisableDto) {
    return this.authService.twoFactorDisable(actor(req), body.password, body.code);
  }
}
