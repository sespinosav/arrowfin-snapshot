import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { TraderPrincipal } from './jwt-auth.guard';

export const CurrentTrader = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): TraderPrincipal => {
    const req = ctx.switchToHttp().getRequest();
    return req.user;
  },
);
