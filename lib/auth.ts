'use client';

// Get API URL - use environment variable, or construct from current origin, or fallback to localhost
function getApiBaseUrl(): string {
  // First, try environment variable (this is set at build time in Next.js)
  const envApiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envApiUrl) {
    console.log('[API URL] Using NEXT_PUBLIC_API_URL from environment:', envApiUrl);
    return envApiUrl;
  }
  
  // In browser, try to construct from current origin
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    
    // If on localhost, use localhost:3001
    if (origin.includes('localhost')) {
      console.log('[API URL] Localhost detected, using http://localhost:3001');
      return 'http://localhost:3001';
    }
    
    // For production, NEXT_PUBLIC_API_URL MUST be set in Vercel
    // If not set, this is a configuration error
    const errorMsg = '[API URL] ERROR: NEXT_PUBLIC_API_URL is not set! Please configure it in Vercel environment variables. Current origin: ' + origin;
    console.error(errorMsg);
    alert('Configuration Error: API URL not set. Please contact support.');
    
    // Don't fallback to same origin - this will cause 405 errors
    // Instead, throw an error so it's clear what's wrong
    throw new Error('NEXT_PUBLIC_API_URL environment variable is not configured. Please set it in Vercel project settings.');
  }
  
  // Server-side fallback
  return 'http://localhost:3001';
}

// Export the function so it can be called dynamically
export { getApiBaseUrl };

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
    const apiUrl = getApiBaseUrl();
    console.log('[Auth Client] Attempting registration for:', email);
    console.log('[Auth Client] Using API URL:', apiUrl);
    console.log('[Auth Client] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'server');
    console.log('[Auth Client] NEXT_PUBLIC_API_URL env var:', process.env.NEXT_PUBLIC_API_URL || 'NOT SET');
    
    const response = await fetch(`${apiUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password, name }),
      credentials: 'include', // Include cookies for CORS
    }).catch((fetchError) => {
      // Network error (CORS, connection refused, etc.)
      console.error('[Auth Client] Fetch error:', fetchError);
      throw new Error(`Network error: ${fetchError.message}. Check if backend is running and CORS is configured correctly. API URL: ${apiUrl}`);
    });

    console.log('[Auth Client] Registration response status:', response.status);
    
    if (!response.ok) {
      let errorText = '';
      try {
        errorText = await response.text();
        console.error('[Auth Client] Registration failed:', response.status, errorText);
      } catch (e) {
        console.error('[Auth Client] Registration failed:', response.status);
      }
      return {
        success: false,
        error: `Registration failed: ${response.status} ${errorText || response.statusText}`
      };
    }

    const data = await response.json();
    console.log('[Auth Client] Registration response data:', { success: data.success, hasToken: !!data.token, hasUser: !!data.user });
    
    if (data.success && data.token) {
      console.log('[Auth Client] Setting auth token');
      setAuthToken(data.token);
      // Verify token was set
      const storedToken = getAuthToken();
      if (storedToken) {
        console.log('[Auth Client] Token successfully stored, length:', storedToken.length);
      } else {
        console.error('[Auth Client] Token was not stored in localStorage!');
      }
    } else {
      console.error('[Auth Client] Registration response missing token or success flag');
    }
    
    return data;
  } catch (error) {
    console.error('[Auth Client] Registration exception:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Registration failed'
    };
  }
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  try {
    const apiUrl = getApiBaseUrl();
    console.log('[Auth Client] Attempting login for:', email);
    console.log('[Auth Client] Using API URL:', apiUrl);
    console.log('[Auth Client] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'server');
    console.log('[Auth Client] NEXT_PUBLIC_API_URL env var:', process.env.NEXT_PUBLIC_API_URL || 'NOT SET');
    
    const response = await fetch(`${apiUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
      credentials: 'include', // Include cookies for CORS
    }).catch((fetchError) => {
      // Network error (CORS, connection refused, etc.)
      console.error('[Auth Client] Fetch error:', fetchError);
      throw new Error(`Network error: ${fetchError.message}. Check if backend is running and CORS is configured correctly. API URL: ${apiUrl}`);
    });

    console.log('[Auth Client] Login response status:', response.status);
    console.log('[Auth Client] Response headers:', Object.fromEntries(response.headers.entries()));
    
    if (!response.ok) {
      let errorText = '';
      try {
        errorText = await response.text();
        console.error('[Auth Client] Login failed:', response.status, errorText);
      } catch (e) {
        console.error('[Auth Client] Login failed:', response.status);
      }
      return {
        success: false,
        error: `Login failed: ${response.status} ${errorText || response.statusText}`
      };
    }

    const data = await response.json();
    console.log('[Auth Client] Login response data:', { success: data.success, hasToken: !!data.token, hasUser: !!data.user });
    
    if (data.success && data.token) {
      console.log('[Auth Client] Setting auth token');
      setAuthToken(data.token);
      // Verify token was set
      const storedToken = getAuthToken();
      if (storedToken) {
        console.log('[Auth Client] Token successfully stored, length:', storedToken.length);
      } else {
        console.error('[Auth Client] Token was not stored in localStorage!');
      }
    } else {
      console.error('[Auth Client] Login response missing token or success flag');
    }
    
    return data;
  } catch (error) {
    console.error('[Auth Client] Login exception:', error);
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

    const apiUrl = getApiBaseUrl();
    console.log('[Auth Client] Token found, length:', token.length);
    console.log('[Auth Client] Making request to:', `${apiUrl}/api/auth/me`);
    console.log('[Auth Client] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'server');
    
    const response = await fetch(`${apiUrl}/api/auth/me`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      credentials: 'include', // Include cookies for CORS
    }).catch((fetchError) => {
      // Network error (CORS, connection refused, etc.)
      console.error('[Auth Client] Fetch error:', fetchError);
      throw fetchError;
    });

    console.log('[Auth Client] Response status:', response.status);
    
    if (!response.ok) {
      let errorText = '';
      try {
        errorText = await response.text();
        console.error('[Auth Client] Auth check failed:', response.status, response.statusText, errorText);
      } catch (e) {
        console.error('[Auth Client] Auth check failed:', response.status, response.statusText);
      }
      // If token is invalid, remove it
      if (response.status === 401) {
        removeAuthToken();
        console.log('[Auth Client] Invalid token removed from localStorage');
      }
      return null;
    }

    const data = await response.json();
    console.log('[Auth Client] Response data:', data);
    if (data.success && data.user) {
      console.log('[Auth Client] User authenticated:', data.user.email);
      return data.user;
    }
    console.log('[Auth Client] Response missing user or success flag');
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

