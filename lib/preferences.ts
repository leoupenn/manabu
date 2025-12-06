'use client';

// Get API URL - use environment variable, or construct from current origin, or fallback to localhost
function getApiBaseUrl(): string {
  // First, try environment variable
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  
  // In browser, try to construct from current origin
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    
    // If on localhost, use localhost:3001
    if (origin.includes('localhost')) {
      return 'http://localhost:3001';
    }
    
    // For production, you might need to set NEXT_PUBLIC_API_URL in Vercel
    console.warn('[Preferences] NEXT_PUBLIC_API_URL not set. Please configure it in Vercel environment variables.');
    return origin; // Fallback to same origin
  }
  
  // Server-side fallback
  return 'http://localhost:3001';
}

// API_BASE_URL is now computed dynamically via getApiBaseUrl() function

export interface UserPreferences {
  audioEnabled?: boolean;
}

function getAuthHeaders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function getUserPreferences(): Promise<UserPreferences> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/user/preferences`, {
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      return { audioEnabled: true }; // Default to enabled
    }

    const data = await response.json();
    return data.success ? data.preferences : { audioEnabled: true };
  } catch (error) {
    console.error('Failed to get preferences:', error);
    return { audioEnabled: true }; // Default to enabled
  }
}

export async function updateUserPreferences(preferences: UserPreferences): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/user/preferences`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ preferences }),
    });

    if (!response.ok) {
      return false;
    }

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Failed to update preferences:', error);
    return false;
  }
}

