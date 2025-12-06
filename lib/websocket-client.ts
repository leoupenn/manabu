import { io, Socket } from 'socket.io-client';

export class WebSocketClient {
  private socket: Socket | null = null;
  private url: string;
  private listeners: Map<string, ((...args: unknown[]) => void)[]> = new Map();

  constructor(url?: string) {
    // Use WebSocket URL from env or construct from current origin
    const wsUrl = url || process.env.NEXT_PUBLIC_WS_URL;
    if (wsUrl) {
      // Convert http:// to ws:// or https:// to wss://
      this.url = wsUrl.replace(/^http/, 'ws');
    } else {
      // Default to localhost
      this.url = typeof window !== 'undefined' 
        ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname}:3001`
        : 'ws://localhost:3001';
    }
  }

  connect(): void {
    if (this.socket?.connected) {
      return;
    }

    // Socket.IO uses HTTP/HTTPS URLs, not ws://
    const httpUrl = this.url.replace(/^ws/, 'http');
    
    // Get auth token for WebSocket connection
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    
    this.socket = io(httpUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      auth: token ? { token } : {}
    });

    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.emit('listening-state', { isListening: false });
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server');
    });

    this.socket.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  on(event: string, callback: (...args: unknown[]) => void): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(callback);

    if (this.socket) {
      // Socket.IO's event system accepts any callback signature
      this.socket.on(event, callback as (...args: unknown[]) => void);
    }
  }

  off(event: string, callback?: (...args: unknown[]) => void): void {
    if (this.socket) {
      if (callback) {
        this.socket.off(event, callback as (...args: unknown[]) => void);
      } else {
        this.socket.off(event);
      }
    }

    if (callback && this.listeners.has(event)) {
      const callbacks = this.listeners.get(event)!;
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  emit(event: string, data?: unknown): void {
    if (this.socket?.connected) {
      this.socket.emit(event, data);
    } else {
      console.warn('Socket not connected, cannot emit:', event);
    }
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }
}

