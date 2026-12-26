export const COOKIE_SESSION_MARKER = '__http_only_cookie__';

export type WsConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface WsIncomingEvent {
  type:
    | 'connection:ready'
    | 'pong'
    | 'chat:start'
    | 'chat:delta'
    | 'chat:complete'
    | 'chat:error'
    | 'agent:status'
    | 'task:progress'
    | 'system:notification';
  timestamp: string;
  conversationId?: string;
  requestId?: string;
  payload: Record<string, unknown>;
}

type EventListener = (event: WsIncomingEvent) => void;
type StateListener = (state: WsConnectionState) => void;

class KestrelWebSocketClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private state: WsConnectionState = 'disconnected';
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private manuallyClosed = false;
  private eventListeners = new Set<EventListener>();
  private stateListeners = new Set<StateListener>();
  private subscribedConversationId: string | null = null;

  public getState(): WsConnectionState {
    return this.state;
  }

  public onEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  public onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private setState(next: WsConnectionState): void {
    if (this.state === next) return;
    this.state = next;
    for (const cb of this.stateListeners) {
      cb(next);
    }
  }

  public connect(token: string | null): void {
    if (!token) {
      this.disconnect();
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) &&
      this.token === token
    ) {
      return;
    }
    this.token = token;
    this.manuallyClosed = false;
    this.openSocket();
  }

  public subscribeConversation(conversationId: string | null): void {
    if (this.subscribedConversationId && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({ type: 'unsubscribe', conversationId: this.subscribedConversationId }),
      );
    }
    this.subscribedConversationId = conversationId;
    if (conversationId && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'subscribe', conversationId }));
    }
  }

  public disconnect(): void {
    this.manuallyClosed = true;
    this.token = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setState('disconnected');
  }

  private openSocket(): void {
    if (typeof window === 'undefined' || !this.token) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    this.setState(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (!this.token) {
          socket.close();
          return;
        }
        // Rely on HttpOnly vesper_session cookie during upgrade unless an offline/memory token is active
        if (this.token !== COOKIE_SESSION_MARKER) {
          socket.send(JSON.stringify({ type: 'auth', token: this.token }));
        }
      };

      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as WsIncomingEvent;
          if (parsed.type === 'connection:ready') {
            this.reconnectAttempts = 0;
            this.setState('connected');
            if (this.subscribedConversationId) {
              socket.send(
                JSON.stringify({ type: 'subscribe', conversationId: this.subscribedConversationId }),
              );
            }
            this.startHeartbeat();
          }
          for (const listener of this.eventListeners) {
            listener(parsed);
          }
        } catch {
          // ignore malformed frame
        }
      };

      socket.onclose = () => {
        this.stopHeartbeat();
        this.ws = null;
        if (this.manuallyClosed || !this.token) {
          this.setState('disconnected');
          return;
        }
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // Handled by onclose
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.manuallyClosed || !this.token) return;
    const delayMs = Math.min(15_000, 1000 * 2 ** Math.min(this.reconnectAttempts, 4));
    this.reconnectAttempts += 1;
    this.setState('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delayMs);
  }
}

export const wsClient = new KestrelWebSocketClient();
