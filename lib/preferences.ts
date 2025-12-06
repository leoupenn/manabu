'use client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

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
    const response = await fetch(`${API_BASE_URL}/api/user/preferences`, {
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
    const response = await fetch(`${API_BASE_URL}/api/user/preferences`, {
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

