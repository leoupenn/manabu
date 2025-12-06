'use client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface User {
  id: number;
  email: string;
  name?: string;
}

export interface AuthResponse {
  success: boolean;
  user?: User;
  token?: string;
  error?: string;
}

// Store token in localStorage
export function setAuthToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('auth_token', token);
    // Dispatch custom event to notify other components
    window.dispatchEvent(new Event('auth-login'));
    console.log('[Auth] Token set, dispatched auth-login event');
  }
}

export function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('auth_token');
  }
  return null;
}

export function removeAuthToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('auth_token');
  }
}

// API calls
export async function register(email: string, password: string, name?: string): Promise<AuthResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password, name }),
    });

    const data = await response.json();
    
    if (data.success && data.token) {
      setAuthToken(data.token);
    }
    
    return data;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Registration failed'
    };
  }
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();
    
    if (data.success && data.token) {
      setAuthToken(data.token);
    }
    
    return data;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Login failed'
    };
  }
}

export async function getCurrentUser(): Promise<User | null> {
  try {
    const token = getAuthToken();
    if (!token) {
      console.log('[Auth Client] No token found in localStorage');
      return null;
    }

    console.log('[Auth Client] Token found, length:', token.length);
    const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      console.error('[Auth Client] Auth check failed:', response.status, response.statusText);
      // If token is invalid, remove it
      if (response.status === 401) {
        removeAuthToken();
        console.log('[Auth Client] Invalid token removed from localStorage');
      }
      return null;
    }

    const data = await response.json();
    if (data.success && data.user) {
      console.log('[Auth Client] User authenticated:', data.user.email);
      return data.user;
    }
    return null;
  } catch (error) {
    console.error('[Auth Client] Error checking auth:', error);
    return null;
  }
}

export function logout() {
  removeAuthToken();
  // Dispatch custom event to notify other components
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth-logout'));
    console.log('[Auth] Logout, dispatched auth-logout event');
  }
}

