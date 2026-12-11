import { Response } from 'express';

export interface SseNotificationEvent {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  params: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
  createdAt: string;
}

interface ClientSubscription {
  id: string;
  tenantId: string;
  userId: string;
  res: Response;
  heartbeatTimer: NodeJS.Timeout;
}

/**
 * Tenant- and user-scoped SSE notification hub.
 * Guarantees zero cross-tenant or cross-user event leakage,
 * 25s heartbeats, and Last-Event-ID replay buffer.
 */
export class NotificationHub {
  private readonly clients = new Set<ClientSubscription>();
  private readonly replayBuffer = new Map<string, SseNotificationEvent[]>(); // key: tenantId:userId

  subscribe(
    tenantId: string,
    userId: string,
    res: Response,
    lastEventId?: string,
  ): () => void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const key = `${tenantId}:${userId}`;
    if (lastEventId) {
      const history = this.replayBuffer.get(key) ?? [];
      const idx = history.findIndex((e) => e.id === lastEventId);
      const missed = idx >= 0 ? history.slice(idx + 1) : [];
      for (const evt of missed) {
        this.writeEvent(res, evt);
      }
    }

    const heartbeatTimer = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 25000);
    heartbeatTimer.unref?.();

    const sub: ClientSubscription = {
      id: `${Date.now()}-${Math.random()}`,
      tenantId,
      userId,
      res,
      heartbeatTimer,
    };
    this.clients.add(sub);

    return () => {
      clearInterval(sub.heartbeatTimer);
      this.clients.delete(sub);
    };
  }

  publish(event: SseNotificationEvent): void {
    const key = `${event.tenantId}:${event.userId}`;
    const list = this.replayBuffer.get(key) ?? [];
    list.push(event);
    if (list.length > 50) list.shift();
    this.replayBuffer.set(key, list);

    for (const client of this.clients) {
      if (client.tenantId === event.tenantId && client.userId === event.userId) {
        this.writeEvent(client.res, event);
      }
    }
  }

  private writeEvent(res: Response, event: SseNotificationEvent): void {
    res.write(`id: ${event.id}\n`);
    res.write(`event: notification\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  closeAll(): void {
    for (const c of this.clients) {
      clearInterval(c.heartbeatTimer);
    }
    this.clients.clear();
  }
}
