import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface TraderPrincipal {
  traderId: string;
  brokerId: string;
}

/**
 * Validates the Bearer JWT and attaches a TraderPrincipal to the request.
 * Importantly, we read `brokerId` from the verified JWT — never from the
 * request body, query, or headers. This is the cornerstone of tenant isolation
 * (see SECURITY.md §1, §2).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const auth = req.headers['authorization'] ?? '';
    const [scheme, token] = String(auth).split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Missing bearer token');
    }
    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        brokerId: string;
      }>(token);
      req.user = { traderId: payload.sub, brokerId: payload.brokerId };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
