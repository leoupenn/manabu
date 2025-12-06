import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { userDb } from './database';

// Warn if JWT_SECRET is not set - this will cause tokens to become invalid on server restart
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'your-secret-key-change-in-production') {
  console.error('⚠️  WARNING: JWT_SECRET is not set or using default value!');
  console.error('⚠️  This will cause all authentication tokens to become invalid if the server restarts.');
  console.error('⚠️  Please set JWT_SECRET in your .env file (or Vercel environment variables) with a strong random string.');
  console.error('⚠️  Example: JWT_SECRET=your-super-secret-random-string-here');
  console.error('⚠️  For production, set this in Vercel: Settings > Environment Variables');
}

// Use a default only for development, but warn about it
// IMPORTANT: This must be consistent - tokens are signed and verified with the same SECRET
const SECRET = JWT_SECRET || 'your-secret-key-change-in-production-TEMP-DEV-ONLY';
const JWT_EXPIRES_IN = '7d';

export interface User {
  id: number;
  email: string;
  name?: string;
}

export interface AuthResult {
  success: boolean;
  user?: User;
  token?: string;
  error?: string;
}

// Register a new user
export async function registerUser(
  email: string,
  password: string,
  name?: string
): Promise<AuthResult> {
  try {
    // Validate input
    if (!email || !password) {
      return { success: false, error: 'Email and password are required' };
    }

    if (password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters' };
    }

    // Check if user already exists
    const existingUser = userDb.findByEmail(email);
    if (existingUser) {
      return { success: false, error: 'User with this email already exists' };
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const userId = userDb.create(email, passwordHash, name);
    const user = userDb.findById(userId as number);

    if (!user) {
      return { success: false, error: 'Failed to create user' };
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      },
      token
    };
  } catch (error) {
    console.error('Registration error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Registration failed'
    };
  }
}

// Login user
export async function loginUser(
  email: string,
  password: string
): Promise<AuthResult> {
  try {
    // Validate input
    if (!email || !password) {
      console.log('[Auth] Login attempt with missing email or password');
      return { success: false, error: 'Email and password are required' };
    }

    console.log('[Auth] Login attempt for email:', email);
    
    // Find user
    const user = userDb.findByEmail(email);
    if (!user) {
      console.log('[Auth] User not found for email:', email);
      return { success: false, error: 'Invalid email or password' };
    }

    console.log('[Auth] User found, ID:', user.id);
    console.log('[Auth] Verifying password...');
    
    // Verify password
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      console.log('[Auth] Password verification failed for user:', email);
      return { success: false, error: 'Invalid email or password' };
    }

    console.log('[Auth] Password verified successfully');

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      },
      token
    };
  } catch (error) {
    console.error('Login error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Login failed'
    };
  }
}

// Verify JWT token
export function verifyToken(token: string): { valid: boolean; userId?: number; email?: string } {
  try {
    const decoded = jwt.verify(token, SECRET) as { userId: number; email: string };
    return {
      valid: true,
      userId: decoded.userId,
      email: decoded.email
    };
  } catch (error) {
    return { valid: false };
  }
}

// Get user from token
export function getUserFromToken(token: string): User | null {
  try {
    if (!token || token.trim().length === 0) {
      console.log('[Auth] Empty token provided');
      return null;
    }
    
    console.log('[Auth] Verifying token, length:', token.length);
    // Use SECRET (which includes fallback) instead of JWT_SECRET directly
    // This ensures consistency with token signing
    const decoded = jwt.verify(token, SECRET) as { userId: number; email: string };
    console.log('[Auth] Token decoded successfully, userId:', decoded.userId);
    
    const user = userDb.findById(decoded.userId);
    if (!user) {
      console.log('[Auth] User not found in database for userId:', decoded.userId);
      return null;
    }
    
    console.log('[Auth] User found:', user.email);
    return {
      id: user.id,
      email: user.email,
      name: user.name
    };
  } catch (error) {
    console.error('[Auth] Error verifying token:', error);
    if (error instanceof jwt.JsonWebTokenError) {
      console.log('[Auth] JWT error:', error.message);
    } else if (error instanceof jwt.TokenExpiredError) {
      console.log('[Auth] Token expired');
    } else if (error instanceof jwt.NotBeforeError) {
      console.log('[Auth] Token not active yet');
    }
    return null;
  }
}

// Middleware to extract user from request
export function getAuthUser(req: any): User | null {
  try {
    // Check both lowercase and original case for authorization header
    const authHeader = req.headers.authorization || req.headers.Authorization;
    
    if (!authHeader) {
      console.log('[Auth] No authorization header found. Available headers:', Object.keys(req.headers));
      return null;
    }
    
    if (!authHeader.startsWith('Bearer ')) {
      console.log('[Auth] Authorization header does not start with "Bearer ":', authHeader.substring(0, 20));
      return null;
    }

    const token = authHeader.substring(7).trim();
    if (!token || token.length === 0) {
      console.log('[Auth] Empty token after Bearer prefix');
      return null;
    }
    
    console.log('[Auth] Token extracted, length:', token.length);
    const user = getUserFromToken(token);
    if (!user) {
      console.log('[Auth] Failed to get user from token - token may be invalid or expired');
    } else {
      console.log('[Auth] User authenticated:', user.email);
    }
    return user;
  } catch (error) {
    console.error('[Auth] Error in getAuthUser:', error);
    return null;
  }
}

