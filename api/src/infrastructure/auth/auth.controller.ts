import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsString, Matches } from 'class-validator';
import { PrismaService } from '../persistence/prisma.service';

class DevLoginDto {
  @IsString()
  @Matches(/^T-\d{3,4}$/, { message: 'traderId must look like T-001' })
  traderId!: string;
}

/**
 * DEV-ONLY login. In production this would be replaced by SSO/OIDC and a
 * proper password/MFA flow. The critical security property we keep even here:
 * the `brokerId` baked into the JWT is looked up server-side from the DB.
 * We never accept a brokerId from the client. See SECURITY.md §1.
 */
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('dev-login')
  @HttpCode(HttpStatus.OK)
  async devLogin(@Body() dto: DevLoginDto) {
    const trader = await this.prisma.trader.findUnique({
      where: { id: dto.traderId },
      select: { id: true, brokerId: true, firstName: true, lastName: true },
    });
    if (!trader) {
      // Uniform 404; do not enumerate.
      throw new NotFoundException('Trader not found');
    }
    const token = await this.jwt.signAsync({
      sub: trader.id,
      brokerId: trader.brokerId,
    });
    // Do NOT log PII (names/email) — only IDs.
    this.logger.log(`dev-login traderId=${trader.id} brokerId=${trader.brokerId}`);
    return {
      access_token: token,
      trader: {
        id: trader.id,
        brokerId: trader.brokerId,
        displayName: `${trader.firstName} ${trader.lastName[0]}.`,
      },
    };
  }
}
