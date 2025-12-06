'use client';

// Get API URL - use environment variable, or construct from current origin, or fallback to localhost
function getApiBaseUrl(): string {
  // In Next.js, NEXT_PUBLIC_* env vars are embedded at build time
  // Check multiple sources for the environment variable
  const envApiUrl = 
    process.env.NEXT_PUBLIC_API_URL || 
    (typeof window !== 'undefined' && (window as any).__NEXT_DATA__?.env?.NEXT_PUBLIC_API_URL) ||
    (typeof window !== 'undefined' && (window as any).__ENV__?.NEXT_PUBLIC_API_URL);
  
  console.log('[API URL Debug]', {
    'process.env.NEXT_PUBLIC_API_URL': process.env.NEXT_PUBLIC_API_URL || 'NOT SET',
    'window.__NEXT_DATA__.env': typeof window !== 'undefined' ? (window as any).__NEXT_DATA__?.env : 'N/A',
    'window location': typeof window !== 'undefined' ? window.location.origin : 'N/A',
    'final envApiUrl': envApiUrl || 'NOT FOUND'
  });
  
  if (envApiUrl && envApiUrl.trim()) {
    // Ensure it doesn't have a trailing slash
    const cleanUrl = envApiUrl.trim().replace(/\/$/, '');
    console.log('[API URL] Using NEXT_PUBLIC_API_URL:', cleanUrl);
    return cleanUrl;
  }
  
  // In browser, try to construct from current origin
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    
    // If on localhost, use localhost:3001
    if (origin.includes('localhost')) {
      console.log('[API URL] Localhost detected, using http://localhost:3001');
      return 'http://localhost:3001';
    }
    
    // For production, we need the backend URL
    // Since NEXT_PUBLIC_API_URL is not set, we'll try to construct it
    // This is a fallback - the env var should be set properly
    console.error('[API URL] WARNING: NEXT_PUBLIC_API_URL is not set!');
    console.error('[API URL] This will cause 405 errors because requests will go to Vercel instead of your backend.');
    console.error('[API URL] Please set NEXT_PUBLIC_API_URL in Vercel environment variables and redeploy.');
    console.error('[API URL] Current origin:', origin);
    
    // Show alert to user
    if (typeof window !== 'undefined') {
      alert('Configuration Error: Backend API URL is not configured. Please contact support. Check browser console for details.');
    }
    
    // Return origin as fallback (will cause 405, but at least we can see the error)
    return origin;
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
    const fullUrl = `${apiUrl}/api/auth/register`;
    console.log('[Auth Client] Attempting registration for:', email);
    console.log('[Auth Client] Full API URL:', fullUrl);
    console.log('[Auth Client] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'server');
    console.log('[Auth Client] Request will go to:', fullUrl);
    
    console.log('[Auth Client] Making fetch request to:', fullUrl);
    console.log('[Auth Client] Request method: POST');
    console.log('[Auth Client] Request headers:', { 'Content-Type': 'application/json' });
    
    const response = await fetch(fullUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password, name }),
      credentials: 'include', // Include cookies for CORS
    }).catch((fetchError) => {
      // Network error (CORS, connection refused, etc.)
      console.error('[Auth Client] Fetch error:', fetchError);
      console.error('[Auth Client] Error details:', {
        message: fetchError.message,
        name: fetchError.name,
        type: fetchError.constructor.name,
        cause: (fetchError as any).cause
      });
      
      // More specific error message
      let errorMessage = `Network error: ${fetchError.message}`;
      if (fetchError.message.includes('Failed to fetch') || fetchError.message.includes('NetworkError')) {
        errorMessage = `Cannot connect to backend server at ${apiUrl}. Please check:
1. Is the backend server running on Render?
2. Is CORS configured to allow requests from ${typeof window !== 'undefined' ? window.location.origin : 'your domain'}?
3. Check Render logs for any errors`;
      }
      
      throw new Error(errorMessage);
    });
    
    console.log('[Auth Client] Response received:', {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
      url: response.url,
      headers: Object.fromEntries(response.headers.entries())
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
  // Validate inputs before making request
  if (!email || !password) {
    return {
      success: false,
      error: 'Email and password are required'
    };
  }

  try {
    const apiUrl = getApiBaseUrl();
    const fullUrl = `${apiUrl}/api/auth/login`;
    console.log('[Auth Client] Attempting login for:', email);
    console.log('[Auth Client] Full API URL:', fullUrl);
    console.log('[Auth Client] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'server');
    console.log('[Auth Client] Request will go to:', fullUrl);
    
    const response = await fetch(fullUrl, {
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
      let errorData: any = {};
      try {
        const errorText = await response.text();
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText || response.statusText };
        }
        console.error('[Auth Client] Login failed:', response.status, errorData);
      } catch (e) {
        console.error('[Auth Client] Login failed:', response.status);
        errorData = { error: response.statusText || 'Login failed' };
      }
      
      // Return the error from the server if available, otherwise generic message
      return {
        success: false,
        error: errorData.error || `Login failed: ${response.status} ${response.statusText}`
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

// Debounce mechanism to prevent multiple simultaneous auth checks
let authCheckInProgress = false;
let lastAuthCheckPromise: Promise<User | null> | null = null;

export async function getCurrentUser(): Promise<User | null> {
  // If there's already an auth check in progress, return that promise
  if (authCheckInProgress && lastAuthCheckPromise) {
    console.log('[Auth Client] Auth check already in progress, reusing promise');
    return lastAuthCheckPromise;
  }
  
  authCheckInProgress = true;
  lastAuthCheckPromise = performAuthCheck();
  
  try {
    const result = await lastAuthCheckPromise;
    return result;
  } finally {
    authCheckInProgress = false;
    // Clear the promise after a short delay to allow reuse
    setTimeout(() => {
      if (!authCheckInProgress) {
        lastAuthCheckPromise = null;
      }
    }, 1000);
  }
}

async function performAuthCheck(): Promise<User | null> {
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
        
        // Only log as "Login failed" if it's actually a login endpoint
        // This is an auth check, not a login attempt
        if (!response.url.includes('/api/auth/me')) {
          console.error('[Auth Client] Unexpected error during auth check');
        }
      } catch (e) {
        console.error('[Auth Client] Auth check failed:', response.status, response.statusText);
      }
      // If token is invalid, remove it
      if (response.status === 401) {
        console.log('[Auth Client] 401 Unauthorized - token is invalid or expired');
        removeAuthToken();
        console.log('[Auth Client] Invalid token removed from localStorage');
        // Dispatch event to notify other components
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('auth-logout'));
        }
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
    // On network errors, don't remove token - might be temporary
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

