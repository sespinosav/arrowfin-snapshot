import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { FillEventPublisher } from '../../application/ports/repositories';
import { FillDomain } from '../../domain/snapshot/snapshot.model';

/**
 * Tenant-scoped Socket.IO gateway.
 *
 * Auth model:
 *   - Client connects with `auth: { token: <jwt> }`.
 *   - Gateway verifies signature + expiry.
 *   - Server-derived (brokerId, traderId) becomes the only identity used for
 *     room membership. Clients NEVER name a room they want to join.
 *
 * Room key: `tenant:<brokerId>:trader:<traderId>`
 *   - A trader on a different broker, even if they guess your traderId,
 *     cannot land in the same room because the prefix changes.
 *
 * See SECURITY.md §1, §2.
 */
@WebSocketGateway({
  cors: {
    origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3001').split(','),
    credentials: true,
  },
  // path defaults to /socket.io
})
export class SnapshotGateway
  implements OnGatewayConnection, OnGatewayDisconnect, FillEventPublisher
{
  private readonly logger = new Logger(SnapshotGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth as any)?.token ??
        // Fallback: query string for tools that can't set handshake auth.
        (client.handshake.query?.token as string | undefined);
      if (!token) throw new Error('no token');

      const payload = await this.jwt.verifyAsync<{ sub: string; brokerId: string }>(token);
      const traderId = payload.sub;
      const brokerId = payload.brokerId;

      client.data.traderId = traderId;
      client.data.brokerId = brokerId;
      const room = roomKey(brokerId, traderId);
      await client.join(room);

      this.logger.log(`ws connect sid=${client.id} traderId=${traderId} brokerId=${brokerId}`);
      client.emit('hello', { ok: true, room });
    } catch (e) {
      this.logger.warn(`ws reject sid=${client.id}: ${(e as Error).message}`);
      client.emit('auth_error', { message: 'unauthenticated' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`ws disconnect sid=${client.id}`);
  }

  publishFill(brokerId: string, traderId: string, fill: FillDomain): void {
    if (!this.server) return;
    // Emit ONLY to the owning trader's room. No broadcast, no namespace-wide emit.
    this.server.to(roomKey(brokerId, traderId)).emit('fill', {
      id: fill.id,
      accountId: fill.accountId,
      instrumentSymbol: fill.instrumentSymbol,
      side: fill.side,
      quantity: fill.quantity,
      price: fill.price,
      filledAt: fill.filledAt,
    });
  }
}

function roomKey(brokerId: string, traderId: string) {
  return `tenant:${brokerId}:trader:${traderId}`;
}
