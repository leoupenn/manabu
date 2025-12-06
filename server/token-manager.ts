/**
 * Token Manager for Mobile Upload Sessions
 * Manages temporary tokens that link mobile uploads to WebSocket sessions
 */

interface UploadToken {
  token: string;
  sessionId: string; // WebSocket session ID
  createdAt: number; // Timestamp in milliseconds
  expiresAt: number; // Expiration timestamp
  used: boolean; // Whether token has been used (single-use)
}

// In-memory token store (for single server instance)
// For production with multiple servers, use Redis or similar
const tokenStore = new Map<string, UploadToken>();

// Token expiration time: 15 minutes (increased from 5 to allow more time for scanning and uploading)
const TOKEN_EXPIRATION_MS = 15 * 60 * 1000;

// Cleanup interval: check for expired tokens every minute
setInterval(() => {
  const now = Date.now();
  let cleaned = 0;
  for (const [token, tokenData] of tokenStore.entries()) {
    if (now > tokenData.expiresAt || tokenData.used) {
      tokenStore.delete(token);
      cleaned++;
    }
  }
  if (cleaned > 0) {
    console.log(`[Token Manager] Cleaned up ${cleaned} expired/used tokens`);
  }
}, 60 * 1000); // Every minute

/**
 * Generate a secure random token
 */
function generateToken(): string {
  const crypto = require('crypto');
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Create a new upload token for a WebSocket session
 * @param sessionId - WebSocket session ID
 * @returns Token string
 */
export function createUploadToken(sessionId: string): string {
  const token = generateToken();
  const now = Date.now();
  
  const tokenData: UploadToken = {
    token,
    sessionId,
    createdAt: now,
    expiresAt: now + TOKEN_EXPIRATION_MS,
    used: false
  };
  
  tokenStore.set(token, tokenData);
  
  console.log(`[Token Manager] Created token for session ${sessionId}, expires in 15 minutes`);
  console.log(`[Token Manager] Active tokens: ${tokenStore.size}`);
  
  return token;
}

/**
 * Validate a token without consuming it (for checking before upload)
 * @param token - Token to validate
 * @returns Session ID if token is valid, null otherwise
 */
export function validateToken(token: string): string | null {
  const tokenData = tokenStore.get(token);
  
  if (!tokenData) {
    console.log(`[Token Manager] Token not found: ${token.substring(0, 8)}...`);
    return null;
  }
  
  // Check if token is expired
  if (Date.now() > tokenData.expiresAt) {
    console.log(`[Token Manager] Token expired: ${token.substring(0, 8)}...`);
    tokenStore.delete(token);
    return null;
  }
  
  // Check if token has already been used (single-use)
  if (tokenData.used) {
    console.log(`[Token Manager] Token already used: ${token.substring(0, 8)}...`);
    return null;
  }
  
  return tokenData.sessionId;
}

/**
 * Validate and consume a token
 * @param token - Token to validate and consume
 * @returns Session ID if token is valid, null otherwise
 */
export function validateAndConsumeToken(token: string): string | null {
  const sessionId = validateToken(token);
  
  if (!sessionId) {
    return null;
  }
  
  // Mark token as used (single-use) - only after validation passes
  const tokenData = tokenStore.get(token);
  if (tokenData) {
    tokenData.used = true;
    console.log(`[Token Manager] Token consumed for session ${sessionId}`);
  }
  
  return sessionId;
}

/**
 * Revoke all tokens for a session (when session disconnects)
 * @param sessionId - WebSocket session ID
 */
export function revokeTokensForSession(sessionId: string): void {
  let revoked = 0;
  for (const [token, tokenData] of tokenStore.entries()) {
    if (tokenData.sessionId === sessionId) {
      tokenStore.delete(token);
      revoked++;
    }
  }
  
  if (revoked > 0) {
    console.log(`[Token Manager] Revoked ${revoked} token(s) for session ${sessionId}`);
  }
}

/**
 * Get token information (for debugging)
 */
export function getTokenInfo(token: string): UploadToken | null {
  return tokenStore.get(token) || null;
}

/**
 * Get all active tokens count (for debugging)
 */
export function getActiveTokenCount(): number {
  return tokenStore.size;
}

