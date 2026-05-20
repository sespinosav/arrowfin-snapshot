import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTrader } from '../auth/current-trader.decorator';
import { TraderPrincipal } from '../auth/jwt-auth.guard';
import { SnapshotService } from '../../application/snapshot/snapshot.service';

@Controller('snapshot')
@UseGuards(JwtAuthGuard)
export class SnapshotController {
  constructor(private readonly snapshot: SnapshotService) {}

  /**
   * Returns the snapshot for the authenticated trader. Note there is no
   * `:traderId` path parameter — the trader is always derived from the JWT.
   * This eliminates IDOR by construction (see SECURITY.md §4).
   */
  @Get('me')
  getMine(@CurrentTrader() me: TraderPrincipal) {
    return this.snapshot.getTraderSnapshot(me.brokerId, me.traderId);
  }
}
