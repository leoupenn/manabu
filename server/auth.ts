import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { userDb } from './database';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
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
      JWT_SECRET,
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
      return { success: false, error: 'Email and password are required' };
    }

    // Find user
    const user = userDb.findByEmail(email);
    if (!user) {
      return { success: false, error: 'Invalid email or password' };
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return { success: false, error: 'Invalid email or password' };
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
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
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: number; email: string };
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
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: number; email: string };
    const user = userDb.findById(decoded.userId);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name
    };
  } catch (error) {
    return null;
  }
}

// Middleware to extract user from request
export function getAuthUser(req: any): User | null {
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

  const token = authHeader.substring(7);
  console.log('[Auth] Token extracted, length:', token.length);
  const user = getUserFromToken(token);
  if (!user) {
    console.log('[Auth] Failed to get user from token - token may be invalid or expired');
  } else {
    console.log('[Auth] User authenticated:', user.email);
  }
  return user;
}

