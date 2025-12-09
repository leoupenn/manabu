'use client';

import { RoughJSOutput } from '@/services/claudeService';
import { DrawingCue } from '@/components/AnimatedDrawing';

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
    console.warn('[History] NEXT_PUBLIC_API_URL not set. Please configure it in Vercel environment variables.');
    return origin; // Fallback to same origin
  }
  
  // Server-side fallback
  return 'http://localhost:3001';
}

// Export the function so it can be called dynamically
export { getApiBaseUrl };

export interface HistoryPage {
  id: string;
  explanation: string;
  latex?: string | string[];
  step?: number;
  roughJSData?: RoughJSOutput;
  drawingCues?: DrawingCue[];
  question?: string;
  audioDuration?: number;
  timestamp: number;
}

export interface HistorySession {
  id: number;
  title?: string;
  question?: string;
  initialProblem?: string;
  folderId?: number;
  domain?: string;
  created_at: string;
  updated_at: string;
  page_count?: number;
  pages?: HistoryPage[];
}

export interface HistoryFolder {
  id: number;
  userId: number;
  parentFolderId?: number;
  name: string;
  iconImageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PracticeProblem {
  problem: string;
  difficulty?: string;
  topic?: string;
  roughJSData?: RoughJSOutput;
}

function getAuthHeaders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    console.log('[History Client] Auth token present, length:', token.length);
  } else {
    console.warn('[History Client] No auth token found in localStorage');
  }
  return headers;
}

export async function updateHistorySessionTitle(sessionId: number, question?: string, explanation?: string, domain?: string): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/session/${sessionId}/title`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ question, explanation, domain }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[History Client] Failed to update session title:', response.status, errorText);
      return false;
    }

    const data = await response.json();
    console.log('[History Client] Session title updated:', data);
    return data.success === true;
  } catch (error) {
    console.error('[History Client] Error updating session title:', error);
    return false;
  }
}

export async function createHistorySession(question?: string, title?: string, initialProblem?: string, folderId?: number, domain?: string): Promise<number | null> {
  try {
    const apiUrl = getApiBaseUrl();
    console.log('[History Client] Creating session, API URL:', apiUrl);
    const response = await fetch(`${apiUrl}/api/history/session`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ question, title, initialProblem, folderId, domain }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[History Client] Failed to create session:', response.status, errorText);
      return null;
    }

    const data = await response.json();
    console.log('[History Client] Session creation response:', data);
    if (data.success && data.sessionId) {
      console.log('[History Client] Session created successfully:', data.sessionId);
      return data.sessionId;
    } else {
      console.error('[History Client] Session creation failed:', data.error || 'Unknown error');
      return null;
    }
  } catch (error) {
    console.error('[History Client] Error creating history session:', error);
    return null;
  }
}

export async function saveHistoryPage(
  sessionId: number,
  pageIndex: number,
  pageData: {
    explanation: string;
    latex?: string | string[];
    step?: number;
    roughJSData?: RoughJSOutput;
    drawingCues?: DrawingCue[];
    question?: string;
    audioDuration?: number;
  }
): Promise<boolean> {
  try {
    console.log('[History Client] Saving page:', { sessionId, pageIndex, hasExplanation: !!pageData.explanation });
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/page`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ sessionId, pageIndex, pageData }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[History Client] Failed to save page:', response.status, errorText);
      return false;
    }

    const data = await response.json();
    console.log('[History Client] Save page response:', data);
    if (data.success) {
      console.log('[History Client] Page saved successfully');
      return true;
    } else {
      console.error('[History Client] Page save failed:', data.error || 'Unknown error');
      return false;
    }
  } catch (error) {
    console.error('[History Client] Error saving history page:', error);
    return false;
  }
}

export async function getHistorySession(sessionId: number): Promise<HistorySession | null> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/session/${sessionId}`, {
      headers: getAuthHeaders(),
    });

    const data = await response.json();
    return data.success ? data.session : null;
  } catch (error) {
    console.error('Failed to get history session:', error);
    return null;
  }
}

export async function listHistorySessions(limit: number = 50, offset: number = 0, folderId?: number, domain?: string): Promise<HistorySession[]> {
  try {
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: offset.toString(),
    });
    if (folderId !== undefined) {
      params.append('folderId', folderId.toString());
    }
    if (domain) {
      params.append('domain', domain);
    }
    
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/sessions?${params.toString()}`, {
      headers: getAuthHeaders(),
    });

    const data = await response.json();
    return data.success ? data.sessions : [];
  } catch (error) {
    console.error('Failed to list history sessions:', error);
    return [];
  }
}

export async function deleteHistorySession(sessionId: number): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/session/${sessionId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Failed to delete history session:', error);
    return false;
  }
}

export async function moveHistorySession(sessionId: number, folderId?: number): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/session/${sessionId}/move`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ folderId }),
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Failed to move history session:', error);
    return false;
  }
}

// Folder operations
export async function createHistoryFolder(name: string, parentFolderId?: number, iconImageUrl?: string): Promise<number | null> {
  try {
    console.log('[History Client] Creating folder:', { name, parentFolderId, iconImageUrl });
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/folder`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, parentFolderId, iconImageUrl }),
    });

    if (!response.ok) {
      let errorText = '';
      try {
        errorText = await response.text();
      } catch (e) {
        errorText = 'Could not read error response';
      }
      console.error('[History Client] Failed to create folder:', response.status, errorText);
      return null;
    }

    let data;
    try {
      data = await response.json();
    } catch (e) {
      console.error('[History Client] Failed to parse JSON response:', e);
      return null;
    }
    
    console.log('[History Client] Folder creation response:', data);
    return data.success ? data.folderId : null;
  } catch (error) {
    console.error('[History Client] Exception in createHistoryFolder:', error);
    return null;
  }
}

export async function listHistoryFolders(parentFolderId?: number): Promise<HistoryFolder[]> {
  try {
    const params = new URLSearchParams();
    if (parentFolderId !== undefined && parentFolderId !== null) {
      params.append('parentFolderId', parentFolderId.toString());
    }
    
    const apiUrl = getApiBaseUrl();
    const url = `${apiUrl}/api/history/folders${params.toString() ? '?' + params.toString() : ''}`;
    const response = await fetch(url, {
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[History Client] Failed to list folders:', response.status, errorText);
      return [];
    }

    const data = await response.json();
    return data.success ? data.folders : [];
  } catch (error) {
    console.error('Failed to list folders:', error);
    return [];
  }
}

export async function getHistoryFolder(folderId: number): Promise<HistoryFolder | null> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/folder/${folderId}`, {
      headers: getAuthHeaders(),
    });

    const data = await response.json();
    return data.success ? data.folder : null;
  } catch (error) {
    console.error('Failed to get folder:', error);
    return null;
  }
}

export async function updateHistoryFolder(
  folderId: number,
  updates: { name?: string; iconImageUrl?: string; parentFolderId?: number }
): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/folder/${folderId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(updates),
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Failed to update folder:', error);
    return false;
  }
}

export async function deleteHistoryFolder(folderId: number): Promise<boolean> {
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/api/history/folder/${folderId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Failed to delete folder:', error);
    return false;
  }
}

export async function generatePracticeProblems(
  sessionId: number,
  count: number = 3
): Promise<PracticeProblem[]> {
  try {
    const apiUrl = getApiBaseUrl();
    console.log('[History Client] Generating practice problems for session', sessionId, 'count:', count);
    
    const response = await fetch(`${apiUrl}/api/history/session/${sessionId}/generate-practice-problems`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ count }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[History Client] Failed to generate practice problems:', response.status, errorText);
      throw new Error(`Failed to generate practice problems: ${errorText}`);
    }

    const data = await response.json();
    if (data.success && data.problems) {
      console.log('[History Client] Generated', data.problems.length, 'practice problems');
      return data.problems;
    } else {
      throw new Error(data.error || 'Failed to generate practice problems');
    }
  } catch (error) {
    console.error('[History Client] Error generating practice problems:', error);
    throw error;
  }
}

