import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  Max,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentTrader,
} from '../auth/current-trader.decorator';
import { TraderPrincipal } from '../auth/jwt-auth.guard';
import { SnapshotService } from '../../application/snapshot/snapshot.service';

class CreateDevFillDto {
  @IsString() accountId!: string;
  @IsString() instrumentSymbol!: string;
  @IsIn(['BUY', 'SELL']) side!: 'BUY' | 'SELL';
  @IsInt() @IsPositive() @Max(1000) quantity!: number;
  @IsNumber() @IsPositive() price!: number;
}

@Controller('dev/fills')
@UseGuards(JwtAuthGuard)
export class DevFillsController {
  constructor(private readonly snapshot: SnapshotService) {}

  /**
   * Test-harness endpoint. Persists a fill *for the authenticated trader's own
   * account* (ownership verified inside the service) and pushes the event onto
   * the trader's WS room. Cross-account writes are blocked with a uniform 403.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@CurrentTrader() me: TraderPrincipal, @Body() body: CreateDevFillDto) {
    return this.snapshot.recordDevFill(me.brokerId, me.traderId, body);
  }
}
