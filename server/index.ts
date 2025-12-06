import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { setupWebSocket } from './websocket';
import { registerUser, loginUser, getAuthUser } from './auth';
import { historyDb, folderDb, userDb, initializeDatabase } from './database';
import { generateSessionName } from '../services/sessionNameGenerator';

// Ensure database is initialized
initializeDatabase();

const app = express();
const httpServer = createServer(app);
// CORS configuration - allow multiple origins for production
const allowedOrigins = [
  process.env.NEXT_PUBLIC_ORIGIN,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  'http://localhost:3000',
  'http://localhost:3001',
].filter(Boolean) as string[];

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) {
      console.log('[CORS] Request with no origin, allowing');
      callback(null, true);
      return;
    }
    
    console.log('[CORS] Checking origin:', origin);
    console.log('[CORS] Allowed origins:', allowedOrigins);
    
    // Check if origin is in allowed list
    if (allowedOrigins.some(allowed => {
      const allowedDomain = allowed.replace(/^https?:\/\//, '');
      const originDomain = origin.replace(/^https?:\/\//, '');
      const matches = origin.includes(allowedDomain) || originDomain.includes(allowedDomain);
      if (matches) {
        console.log('[CORS] Origin matches allowed origin:', allowed);
      }
      return matches;
    })) {
      callback(null, true);
      return;
    }
    
    // For production, allow any vercel.app domain, dialoguetech.app, or dialogueapp.tech
    if (origin.includes('vercel.app') || 
        origin.includes('localhost') || 
        origin.includes('dialoguetech.app') || 
        origin.includes('dialogueapp.tech')) {
      console.log('[CORS] Allowing vercel/localhost/dialoguetech/dialogueapp domain:', origin);
      callback(null, true);
      return;
    }
    
    console.warn('[CORS] Blocked origin:', origin);
    callback(new Error(`Not allowed by CORS: ${origin}`));
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Authorization'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
};

const io = new Server(httpServer, {
  cors: corsOptions
});

// Store io globally so upload endpoint can access it
(global as any).ioInstance = io;

app.use(cors(corsOptions));
app.use(express.json());

// Log all incoming requests for debugging
app.use((req, res, next) => {
  console.log(`[Server] ${req.method} ${req.path} from ${req.headers.origin || 'no origin'}`);
  next();
});

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for image uploads
const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Image upload endpoint
app.post('/api/upload', upload.single('image'), async (req, res) => {
  try {
    console.log('[Upload API] Upload request received');
    console.log('[Upload API] File:', req.file);
    console.log('[Upload API] Body:', req.body);
    console.log('[Upload API] Query params:', req.query);
    
    if (!req.file) {
      console.error('[Upload API] No file in request');
      return res.status(400).json({ error: 'No image file provided' });
    }

    const filePath = req.file.path;
    const fileUrl = `/uploads/${req.file.filename}`;
    
    // Get sessionId from query parameter (for QR code uploads from phone)
    const sessionId = req.query.sessionId as string | undefined;
    
    console.log('[Upload API] File uploaded successfully:', fileUrl);
    console.log('[Upload API] Session ID from query:', sessionId);
    
    // If sessionId is provided, send image to that WebSocket session
    if (sessionId) {
      const io = (global as any).ioInstance;
      
      if (io) {
        console.log('[Upload API] Sending image to WebSocket session:', sessionId);
        // Emit to the specific socket by ID
        const socket = io.sockets.sockets.get(sessionId);
        if (socket) {
          console.log('[Upload API] Socket found, emitting image-upload event');
          socket.emit('image-upload', {
            url: fileUrl,
            filename: req.file.filename
          });
          console.log('[Upload API] Image sent to WebSocket session');
        } else {
          console.warn('[Upload API] Socket not found for sessionId:', sessionId);
          const allSocketIds = Array.from(io.sockets.sockets.keys());
          console.log('[Upload API] Available socket IDs:', allSocketIds);
          console.log('[Upload API] Total connected sockets:', allSocketIds.length);
          console.log('[Upload API] SessionId type:', typeof sessionId);
          console.log('[Upload API] SessionId value:', sessionId);
          
          // Try to find a matching socket (case-insensitive or partial match)
          for (const [socketId, socket] of io.sockets.sockets) {
            if (socketId === sessionId || socketId.toLowerCase() === sessionId.toLowerCase()) {
              console.log('[Upload API] Found socket with case-insensitive match:', socketId);
              socket.emit('image-upload', {
                url: fileUrl,
                filename: req.file.filename
              });
              console.log('[Upload API] Image sent to matched socket');
              break;
            }
          }
        }
      } else {
        console.warn('[Upload API] WebSocket server not available, cannot route to session');
      }
    }
    
    res.json({
      success: true,
      fileUrl,
      filePath,
      filename: req.file.filename,
      sessionId: sessionId || null
    });
  } catch (error) {
    console.error('[Upload API] Upload error:', error);
    res.status(500).json({ error: 'Failed to upload image', details: error instanceof Error ? error.message : 'Unknown error' });
  }
});

// Serve uploaded files
app.use('/uploads', express.static(uploadsDir));

// Authentication endpoints
app.post('/api/auth/register', async (req, res) => {
  console.log('[Server] POST /api/auth/register received');
  console.log('[Server] Request origin:', req.headers.origin);
  console.log('[Server] Request method:', req.method);
  console.log('[Server] Request body:', { email: req.body?.email, hasPassword: !!req.body?.password, name: req.body?.name });
  
  try {
    const { email, password, name } = req.body;
    
    if (!email || !password) {
      console.log('[Server] Missing email or password');
      return res.status(400).json({
        success: false,
        error: 'Email and password are required'
      });
    }
    
    const result = await registerUser(email, password, name);
    
    if (result.success) {
      res.json({
        success: true,
        user: result.user,
        token: result.token
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: 'Registration failed'
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  console.log('[Server] POST /api/auth/login received');
  console.log('[Server] Request origin:', req.headers.origin);
  console.log('[Server] Request method:', req.method);
  console.log('[Server] Request body:', { email: req.body?.email, hasPassword: !!req.body?.password });
  
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      console.log('[Server] Missing email or password');
      return res.status(400).json({
        success: false,
        error: 'Email and password are required'
      });
    }
    
    const result = await loginUser(email, password);
    
    if (result.success) {
      res.json({
        success: true,
        user: result.user,
        token: result.token
      });
    } else {
      res.status(401).json({
        success: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed'
    });
  }
});

app.get('/api/auth/me', (req, res) => {
  try {
    console.log('[Auth API] /api/auth/me called');
    console.log('[Auth API] Headers:', {
      authorization: req.headers.authorization ? 'present' : 'missing',
      'content-type': req.headers['content-type']
    });
    
    const user = getAuthUser(req);
    if (user) {
      console.log('[Auth API] User authenticated:', user.email);
      try {
        // Get user preferences
        const preferences = userDb.getPreferences(user.id);
        res.json({ success: true, user, preferences });
      } catch (prefError) {
        console.error('[Auth API] Error getting preferences:', prefError);
        // Still return user even if preferences fail
        res.json({ success: true, user, preferences: { audioEnabled: true } });
      }
    } else {
      console.log('[Auth API] Authentication failed - no user returned');
      res.status(401).json({ success: false, error: 'Not authenticated' });
    }
  } catch (error) {
    console.error('[Auth API] Error in /api/auth/me:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// User preferences endpoints
app.get('/api/user/preferences', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const preferences = userDb.getPreferences(user.id);
    res.json({ success: true, preferences });
  } catch (error) {
    console.error('Get preferences error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get preferences'
    });
  }
});

app.put('/api/user/preferences', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const { preferences } = req.body;
    if (!preferences || typeof preferences !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid preferences' });
    }

    userDb.updatePreferences(user.id, preferences);
    res.json({ success: true, preferences });
  } catch (error) {
    console.error('Update preferences error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update preferences'
    });
  }
});

// History endpoints
app.post('/api/history/session', async (req, res) => {
  try {
    console.log('[History API] Session creation request received');
    console.log('[History API] Request headers:', {
      authorization: req.headers.authorization ? 'present' : 'missing',
      'content-type': req.headers['content-type']
    });
    
    const user = getAuthUser(req);
    if (!user) {
      console.error('[History API] Not authenticated for session creation');
      console.error('[History API] Authorization header:', req.headers.authorization ? 'present' : 'missing');
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const { question, title, initialProblem, folderId, domain } = req.body;
    console.log('[History API] Creating session:', { userId: user.id, question, title, hasInitialProblem: !!initialProblem, folderId, domain });
    
    if (!user.id) {
      console.error('[History API] Invalid user ID:', user);
      return res.status(400).json({ success: false, error: 'Invalid user ID' });
    }
    
    // Verify folder belongs to user if provided
    if (folderId) {
      const folder = folderDb.get(folderId, user.id);
      if (!folder) {
        return res.status(404).json({ success: false, error: 'Folder not found' });
      }
    }
    
    // Generate session name if not provided
    let sessionTitle = title;
    if (!sessionTitle) {
      const nameSource = initialProblem || question || 'Untitled Session';
      try {
        sessionTitle = await generateSessionName(nameSource);
        console.log('[History API] Generated session name:', sessionTitle);
      } catch (error) {
        console.error('[History API] Error generating session name:', error);
        sessionTitle = nameSource.length > 60 ? nameSource.substring(0, 57) + '...' : nameSource;
      }
    }
    
    const sessionId = historyDb.createSession(user.id, question || initialProblem, sessionTitle, initialProblem, folderId, domain);
    console.log('[History API] Session created:', sessionId);
    
    if (!sessionId) {
      console.error('[History API] Failed to create session - no ID returned');
      return res.status(500).json({ success: false, error: 'Failed to create session - no ID returned' });
    }
    
    res.json({
      success: true,
      sessionId
    });
  } catch (error) {
    console.error('[History API] Create session error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create session',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

app.post('/api/history/page', (req, res) => {
  try {
    console.log('[History API] Page save request received');
    console.log('[History API] Request headers:', {
      authorization: req.headers.authorization ? 'present' : 'missing',
      'content-type': req.headers['content-type']
    });
    
    const user = getAuthUser(req);
    if (!user) {
      console.error('[History API] Not authenticated for page save');
      console.error('[History API] Authorization header:', req.headers.authorization ? 'present' : 'missing');
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const { sessionId, pageIndex, pageData } = req.body;
    console.log('[History API] Saving page:', { sessionId, pageIndex, hasExplanation: !!pageData?.explanation });
    
    if (!sessionId || pageIndex === undefined || !pageData) {
      console.error('[History API] Missing required fields:', { sessionId, pageIndex, pageData: !!pageData });
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }
    
    // Verify session belongs to user
    const session = historyDb.getSession(sessionId, user.id);
    if (!session) {
      console.error('[History API] Session not found or access denied:', { sessionId, userId: user.id });
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    historyDb.savePage(sessionId, pageIndex, pageData);
    console.log('[History API] Page saved successfully:', { sessionId, pageIndex });
    
    res.json({ success: true });
  } catch (error) {
    console.error('[History API] Save page error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to save page',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

app.get('/api/history/session/:sessionId', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const sessionId = parseInt(req.params.sessionId);
    const session = historyDb.getSession(sessionId, user.id);
    
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    res.json({ success: true, session });
  } catch (error) {
    console.error('Get session error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get session'
    });
  }
});

app.get('/api/history/sessions', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;
    const folderId = req.query.folderId ? parseInt(req.query.folderId as string) : undefined;
    const domain = req.query.domain as string | undefined;
    
    const sessions = historyDb.listSessions(user.id, limit, offset, folderId, domain);
    
    res.json({ success: true, sessions });
  } catch (error) {
    console.error('List sessions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to list sessions'
    });
  }
});

// Folder endpoints
app.post('/api/history/folder', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const { name, parentFolderId, iconImageUrl } = req.body;
    
    console.log('[History API] Create folder request:', { userId: user.id, name, parentFolderId, hasIcon: !!iconImageUrl });
    
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Folder name is required' });
    }

    // Verify parent folder belongs to user if provided
    if (parentFolderId !== undefined && parentFolderId !== null) {
      const parentFolder = folderDb.get(parentFolderId, user.id);
      if (!parentFolder) {
        console.error('[History API] Parent folder not found:', parentFolderId);
        return res.status(404).json({ success: false, error: 'Parent folder not found' });
      }
    }

    const folderId = folderDb.create(user.id, name.trim(), parentFolderId, iconImageUrl);
    console.log('[History API] Folder created with ID:', folderId);
    
    if (!folderId) {
      return res.status(500).json({ success: false, error: 'Failed to create folder - no ID returned' });
    }
    
    res.json({ success: true, folderId });
  } catch (error) {
    console.error('Create folder error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create folder',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

app.get('/api/history/folders', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    let parentFolderId: number | undefined = undefined;
    if (req.query.parentFolderId && req.query.parentFolderId !== 'undefined' && req.query.parentFolderId !== 'null') {
      const parsed = parseInt(req.query.parentFolderId as string);
      if (!isNaN(parsed)) {
        parentFolderId = parsed;
      }
    }
    
    console.log('[History API] Listing folders:', { userId: user.id, parentFolderId });
    const folders = folderDb.list(user.id, parentFolderId);
    console.log('[History API] Found folders:', folders.length);
    
    res.json({ success: true, folders });
  } catch (error) {
    console.error('List folders error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to list folders'
    });
  }
});

app.get('/api/history/folder/:folderId', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const folderId = parseInt(req.params.folderId);
    const folder = folderDb.get(folderId, user.id);
    
    if (!folder) {
      return res.status(404).json({ success: false, error: 'Folder not found' });
    }

    res.json({ success: true, folder });
  } catch (error) {
    console.error('Get folder error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get folder'
    });
  }
});

app.put('/api/history/folder/:folderId', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const folderId = parseInt(req.params.folderId);
    const { name, iconImageUrl, parentFolderId } = req.body;

    // Verify folder exists and belongs to user
    const folder = folderDb.get(folderId, user.id);
    if (!folder) {
      return res.status(404).json({ success: false, error: 'Folder not found' });
    }

    // Verify parent folder if changing
    if (parentFolderId !== undefined && parentFolderId !== null) {
      if (parentFolderId === folderId) {
        return res.status(400).json({ success: false, error: 'Folder cannot be its own parent' });
      }
      const parentFolder = folderDb.get(parentFolderId, user.id);
      if (!parentFolder) {
        return res.status(404).json({ success: false, error: 'Parent folder not found' });
      }
    }

    const success = folderDb.update(folderId, user.id, { name, iconImageUrl, parentFolderId });
    
    if (!success) {
      return res.status(400).json({ success: false, error: 'No updates provided' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Update folder error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update folder'
    });
  }
});

app.delete('/api/history/folder/:folderId', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const folderId = parseInt(req.params.folderId);
    const success = folderDb.delete(folderId, user.id);
    
    if (!success) {
      return res.status(404).json({ success: false, error: 'Folder not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Delete folder error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete folder'
    });
  }
});

app.post('/api/history/session/:sessionId/move', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const sessionId = parseInt(req.params.sessionId);
    const { folderId } = req.body;

    // Verify session belongs to user
    const session = historyDb.getSession(sessionId, user.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    // Verify folder belongs to user if provided
    if (folderId !== undefined && folderId !== null) {
      const folder = folderDb.get(folderId, user.id);
      if (!folder) {
        return res.status(404).json({ success: false, error: 'Folder not found' });
      }
    }

    const success = historyDb.moveSession(sessionId, user.id, folderId);
    
    if (!success) {
      return res.status(400).json({ success: false, error: 'Failed to move session' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Move session error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to move session'
    });
  }
});

app.delete('/api/history/session/:sessionId', (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const sessionId = parseInt(req.params.sessionId);
    const result = historyDb.deleteSession(sessionId, user.id);
    
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Delete session error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete session'
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  console.log('Health check requested');
  res.json({ 
    status: 'ok',
    server: 'Express',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({ 
    message: 'AI Supertutor Backend Server',
    status: 'running',
    endpoints: {
      health: '/api/health',
      upload: '/api/upload'
    }
  });
});

// Setup WebSocket
setupWebSocket(io);

const PORT = parseInt(process.env.PORT || '3001', 10);
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`CORS configured for origins:`, allowedOrigins);
  console.log(`Environment:`, {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_ORIGIN: process.env.NEXT_PUBLIC_ORIGIN,
    VERCEL_URL: process.env.VERCEL_URL
  });
});

