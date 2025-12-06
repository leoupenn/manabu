import { io, Socket } from 'socket.io-client';

// Get WebSocket URL - derive from API URL or use env var
function getWebSocketUrl(): string {
  // First, try NEXT_PUBLIC_WS_URL directly
  const envWsUrl = 
    process.env.NEXT_PUBLIC_WS_URL || 
    (typeof window !== 'undefined' && (window as any).__NEXT_DATA__?.env?.NEXT_PUBLIC_WS_URL) ||
    (typeof window !== 'undefined' && (window as any).__ENV__?.NEXT_PUBLIC_WS_URL);
  
  if (envWsUrl && envWsUrl.trim()) {
    const cleanUrl = envWsUrl.trim().replace(/\/$/, '');
    console.log('[WebSocket URL] Using NEXT_PUBLIC_WS_URL:', cleanUrl);
    return cleanUrl;
  }
  
  // If WS URL not set, derive from API URL
  const envApiUrl = 
    process.env.NEXT_PUBLIC_API_URL || 
    (typeof window !== 'undefined' && (window as any).__NEXT_DATA__?.env?.NEXT_PUBLIC_API_URL) ||
    (typeof window !== 'undefined' && (window as any).__ENV__?.NEXT_PUBLIC_API_URL);
  
  if (envApiUrl && envApiUrl.trim()) {
    // Convert http:// to ws:// or https:// to wss://
    const wsUrl = envApiUrl.trim().replace(/\/$/, '').replace(/^http/, 'ws');
    console.log('[WebSocket URL] Derived from NEXT_PUBLIC_API_URL:', wsUrl);
    return wsUrl;
  }
  
  // Fallback to localhost for development
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (origin.includes('localhost')) {
      console.log('[WebSocket URL] Localhost detected, using ws://localhost:3001');
      return 'ws://localhost:3001';
    }
    
    // Production fallback - should not happen if env vars are set
    console.error('[WebSocket URL] WARNING: NEXT_PUBLIC_WS_URL and NEXT_PUBLIC_API_URL are not set!');
    console.error('[WebSocket URL] This will cause WebSocket connection failures.');
    console.error('[WebSocket URL] Please set NEXT_PUBLIC_WS_URL or NEXT_PUBLIC_API_URL in Vercel environment variables and redeploy.');
    
    // Don't use custom domain as fallback - that's wrong
    // Return empty string to force error
    return '';
  }
  
  return 'ws://localhost:3001';
}

export class WebSocketClient {
  private socket: Socket | null = null;
  private url: string;
  private listeners: Map<string, ((...args: unknown[]) => void)[]> = new Map();

  constructor(url?: string) {
    // Use provided URL, or get from environment/config
    this.url = url || getWebSocketUrl();
    
    if (!this.url) {
      console.error('[WebSocket Client] No WebSocket URL available. Connection will fail.');
    }
  }

  connect(): void {
    if (this.socket?.connected) {
      return;
    }

    if (!this.url) {
      console.error('[WebSocket Client] Cannot connect: No WebSocket URL configured. Please set NEXT_PUBLIC_WS_URL or NEXT_PUBLIC_API_URL in Vercel environment variables and redeploy.');
      return;
    }

    // Socket.IO uses HTTP/HTTPS URLs, not ws:// or wss://
    // Convert ws:// to http:// and wss:// to https://
    const httpUrl = this.url.replace(/^wss?/, (match) => match === 'wss' ? 'https' : 'http');
    
    console.log('[WebSocket Client] Connecting to:', httpUrl);
    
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

