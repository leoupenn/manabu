import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { setupWebSocket, processImageUpload } from './websocket';
import { registerUser, loginUser, getAuthUser } from './auth';
import { historyDb, folderDb, userDb, waitlistDb, initializeDatabase } from './database';
import { generateSessionName } from '../services/sessionNameGenerator';
import { validateToken, validateAndConsumeToken, getTokenInfo } from './token-manager';
import { practiceProblemGenerator } from '../services/practiceProblemGenerator';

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
  if (req.path.includes('/upload') || req.path.includes('/api/upload')) {
    console.log(`[Server] ===== INCOMING REQUEST =====`);
    console.log(`[Server] ${req.method} ${req.path} from ${req.headers.origin || 'no origin'}`);
    console.log(`[Server] Full URL: ${req.url}`);
    console.log(`[Server] Timestamp: ${new Date().toISOString()}`);
  }
  next();
});

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Top-level request logger for ALL requests (for debugging)
app.use((req, res, next) => {
  // Only log upload-related requests to avoid spam
  if (req.path.includes('/upload') || req.path.includes('/api/upload')) {
    console.log('[Server] ===== INCOMING REQUEST =====');
    console.log('[Server] Method:', req.method);
    console.log('[Server] Path:', req.path);
    console.log('[Server] URL:', req.url);
    console.log('[Server] Original URL:', req.originalUrl);
    console.log('[Server] Timestamp:', new Date().toISOString());
  }
  next();
});

// Middleware to log all requests to upload endpoints
app.use('/api/upload', (req, res, next) => {
  console.log('[Upload Middleware] ===== REQUEST INTERCEPTED =====');
  console.log('[Upload Middleware] Method:', req.method);
  console.log('[Upload Middleware] URL:', req.url);
  console.log('[Upload Middleware] Path:', req.path);
  console.log('[Upload Middleware] Original URL:', req.originalUrl);
  console.log('[Upload Middleware] Timestamp:', new Date().toISOString());
  console.log('[Upload Middleware] Headers:', {
    'content-type': req.headers['content-type'],
    'content-length': req.headers['content-length'],
    'user-agent': req.headers['user-agent'],
    'origin': req.headers.origin,
    'referer': req.headers.referer
  });
  console.log('[Upload Middleware] Body keys:', Object.keys(req.body || {}));
  console.log('[Upload Middleware] Query:', req.query);
  console.log('[Upload Middleware] Params:', req.params);
  console.log('[Upload Middleware] IP:', req.ip || req.connection?.remoteAddress);
  next();
});

// Configure multer for image uploads
const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    console.log('[Multer] File filter called');
    console.log('[Multer] File:', {
      fieldname: file.fieldname,
      originalname: file.originalname,
      encoding: file.encoding,
      mimetype: file.mimetype
    });
    if (file.mimetype.startsWith('image/')) {
      console.log('[Multer] File accepted');
      cb(null, true);
    } else {
      console.error('[Multer] File rejected - not an image:', file.mimetype);
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Error handler for multer errors
app.use((error: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (error instanceof multer.MulterError) {
    console.error('[Multer Error] Multer error:', error.code, error.message);
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 10MB.' });
    }
    return res.status(400).json({ error: `Upload error: ${error.message}` });
  } else if (error) {
    console.error('[Upload Error] Other error:', error.message);
    return res.status(400).json({ error: error.message || 'Upload failed' });
  }
  next();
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
    
    // Get generateDiagram flag from form data
    const generateDiagram = req.body.generateDiagram === 'true' || req.body.generateDiagram === true;
    console.log('[Upload API] Generate diagram flag:', generateDiagram);
    
    console.log('[Upload API] File uploaded successfully:', fileUrl);
    console.log('[Upload API] Session ID from query:', sessionId);
    
    // If sessionId is provided, send image to that WebSocket session
    if (sessionId) {
      const io = (global as any).ioInstance;
      
      if (!io) {
        console.error('[Upload API] WebSocket server not available, cannot route to session');
        return res.status(503).json({ 
          error: 'WebSocket server not available. Please ensure the server is running.',
          code: 'WS_NOT_AVAILABLE'
        });
      }
      
      console.log('[Upload API] Sending image to WebSocket session:', sessionId);
      // Emit to the specific socket by ID
      const socket = io.sockets.sockets.get(sessionId);
      
      if (socket && socket.connected) {
        console.log('[Upload API] Socket found and connected, processing image upload');
        // Process the image upload directly
        processImageUpload(sessionId, {
          url: fileUrl,
          filename: req.file.filename
        }, socket, generateDiagram).catch((error) => {
          console.error('[Upload API] Error processing image upload:', error);
        });
        console.log('[Upload API] Image processing started successfully');
        
        res.json({
          success: true,
          fileUrl,
          filePath,
          filename: req.file.filename,
          sessionId: sessionId,
          message: 'Image uploaded and sent to your computer session'
        });
        return;
      } else {
        console.warn('[Upload API] Socket not found or disconnected for sessionId:', sessionId);
        const allSocketIds = Array.from(io.sockets.sockets.keys());
        console.log('[Upload API] Available socket IDs:', allSocketIds);
        console.log('[Upload API] Total connected sockets:', allSocketIds.length);
        console.log('[Upload API] SessionId type:', typeof sessionId);
        console.log('[Upload API] SessionId value:', sessionId);
        
        // Try to find a matching socket (case-insensitive or partial match)
        let foundSocket = false;
        for (const [socketId, testSocket] of io.sockets.sockets) {
          if ((socketId === sessionId || socketId.toLowerCase() === sessionId.toLowerCase()) && testSocket.connected) {
            console.log('[Upload API] Found socket with case-insensitive match:', socketId);
            // Process the image upload directly
            processImageUpload(socketId, {
              url: fileUrl,
              filename: req.file.filename
            }, testSocket, generateDiagram).catch((error) => {
              console.error('[Upload API] Error processing image upload:', error);
            });
            console.log('[Upload API] Image processing started for matched socket');
            foundSocket = true;
            
            res.json({
              success: true,
              fileUrl,
              filePath,
              filename: req.file.filename,
              sessionId: socketId,
              message: 'Image uploaded and sent to your computer session'
            });
            return;
          }
        }
        
        // Socket not found - but this might be a direct upload from the same device
        // In that case, we'll return success and let the frontend handle it via sessionStorage
        if (!foundSocket) {
          console.warn('[Upload API] No connected socket found for sessionId:', sessionId);
          console.log('[Upload API] This might be a direct upload from the same device - returning success for sessionStorage fallback');
          
          // Return success so frontend can store in sessionStorage and redirect to explain page
          // The explain page will pick it up from sessionStorage
          return res.json({
            success: true,
            fileUrl,
            filePath,
            filename: req.file.filename,
            sessionId: null, // Return null to indicate it wasn't sent via WebSocket
            message: 'Image uploaded. If the explain page is open, it will pick up the image automatically.'
          });
        }
      }
    }
    
    // No sessionId provided - this is a direct upload from computer
    // Store in sessionStorage for explain page to pick up
    res.json({
      success: true,
      fileUrl,
      filePath,
      filename: req.file.filename,
      sessionId: null
    });
  } catch (error) {
    console.error('[Upload API] Upload error:', error);
    res.status(500).json({ error: 'Failed to upload image', details: error instanceof Error ? error.message : 'Unknown error' });
  }
});

// Diagnostic endpoint to test if server is reachable
app.get('/api/upload/test', (req, res) => {
  console.log('[Upload Test] Test endpoint hit');
  res.json({ 
    success: true, 
    message: 'Upload server is reachable',
    timestamp: new Date().toISOString(),
    serverPort: process.env.PORT || 3001
  });
});

// Token-based image upload endpoint (for mobile uploads via QR code)
// Add a pre-multer handler to log route matching
app.post('/api/upload/token/:token', (req, res, next) => {
  console.log('[Upload Token Route] ===== ROUTE MATCHED =====');
  console.log('[Upload Token Route] Route handler called BEFORE multer');
  console.log('[Upload Token Route] Method:', req.method);
  console.log('[Upload Token Route] Path:', req.path);
  console.log('[Upload Token Route] Params:', req.params);
  console.log('[Upload Token Route] Token param:', req.params.token);
  console.log('[Upload Token Route] Headers:', {
    'content-type': req.headers['content-type'],
    'content-length': req.headers['content-length']
  });
  next();
}, upload.single('image'), async (req, res) => {
  console.log('[Upload Token API] ===== TOKEN UPLOAD REQUEST RECEIVED =====');
  console.log('[Upload Token API] Timestamp:', new Date().toISOString());
  console.log('[Upload Token API] Request method:', req.method);
  console.log('[Upload Token API] Request URL:', req.url);
  console.log('[Upload Token API] Request path:', req.path);
  console.log('[Upload Token API] Request params:', req.params);
  console.log('[Upload Token API] Request headers:', {
    'content-type': req.headers['content-type'],
    'content-length': req.headers['content-length'],
    'user-agent': req.headers['user-agent'],
    'origin': req.headers.origin,
    'referer': req.headers.referer
  });
  
  try {
    const token = typeof req.params.token === 'string' ? req.params.token : req.params.token?.[0];
    console.log('[Upload Token API] Token extracted:', token ? `${token.substring(0, 8)}...` : 'missing');
    console.log('[Upload Token API] Token length:', token?.length || 0);
    
    if (!token) {
      return res.status(400).json({ error: 'Token is required' });
    }
    
    // Validate token first (don't consume yet - we'll consume after successful upload)
    const sessionId = validateToken(token);
    
    if (!sessionId) {
      const tokenInfo = getTokenInfo(token);
      if (tokenInfo) {
        if (Date.now() > tokenInfo.expiresAt) {
          console.error('[Upload Token API] Token expired');
          return res.status(401).json({ 
            error: 'Upload link has expired. Please scan the QR code again.',
            code: 'INVALID_TOKEN'
          });
        }
        if (tokenInfo.used) {
          console.error('[Upload Token API] Token already used');
          return res.status(401).json({ 
            error: 'This upload link has already been used. Please scan the QR code again.',
            code: 'INVALID_TOKEN'
          });
        }
      }
      console.error('[Upload Token API] Invalid token');
      return res.status(401).json({ 
        error: 'Invalid or expired upload link. Please scan the QR code again.',
        code: 'INVALID_TOKEN'
      });
    }
    
    console.log('[Upload Token API] Token validated, sessionId:', sessionId);
    console.log('[Upload Token API] SessionId type:', typeof sessionId);
    console.log('[Upload Token API] SessionId length:', sessionId.length);
    
    console.log('[Upload Token API] Checking for file in request...');
    console.log('[Upload Token API] req.file:', req.file ? {
      fieldname: req.file.fieldname,
      originalname: req.file.originalname,
      encoding: req.file.encoding,
      mimetype: req.file.mimetype,
      size: req.file.size,
      filename: req.file.filename
    } : 'null');
    console.log('[Upload Token API] req.files:', req.files);
    console.log('[Upload Token API] req.body:', Object.keys(req.body || {}));
    
    if (!req.file) {
      console.error('[Upload Token API] ===== NO FILE IN REQUEST =====');
      console.error('[Upload Token API] This usually means multer failed to parse the form data');
      return res.status(400).json({ error: 'No image file provided' });
    }

    const filePath = req.file.path;
    const fileUrl = `/uploads/${req.file.filename}`;
    
    console.log('[Upload Token API] ===== FILE RECEIVED =====');
    console.log('[Upload Token API] File path:', filePath);
    console.log('[Upload Token API] File URL:', fileUrl);
    console.log('[Upload Token API] File size:', req.file.size, 'bytes');
    console.log('[Upload Token API] File type:', req.file.mimetype);
    
    // Consume the token now that we've validated it and received the file
    // This ensures single-use semantics: once an upload attempt is made with a valid token and file,
    // the token is consumed regardless of whether the socket connection succeeds or fails
    validateAndConsumeToken(token);
    console.log('[Upload Token API] Token consumed (upload attempt made with valid token and file)');
    
    // Get WebSocket server instance
    const io = (global as any).ioInstance;
    
    if (!io) {
      console.error('[Upload Token API] WebSocket server not available');
      // Token already consumed above, so user will need to scan QR code again
      return res.status(500).json({ 
        error: 'Server error: WebSocket not available. Please scan the QR code again.',
        code: 'WS_NOT_AVAILABLE'
      });
    }
    
    // Send image to the WebSocket session
    console.log('[Upload Token API] Looking for socket with sessionId:', sessionId);
    console.log('[Upload Token API] Total sockets available:', io.sockets.sockets.size);
    
    let socket = io.sockets.sockets.get(sessionId);
    
    if (socket) {
      console.log('[Upload Token API] Found socket with exact match, connected:', socket.connected);
    } else {
      console.log('[Upload Token API] Exact socket match not found, trying case-insensitive match...');
      // If exact match not found, try case-insensitive match
      for (const [socketId, testSocket] of io.sockets.sockets) {
        console.log('[Upload Token API] Checking socket:', socketId, 'connected:', testSocket.connected);
        if ((socketId === sessionId || socketId.toLowerCase() === sessionId.toLowerCase()) && testSocket.connected) {
          console.log('[Upload Token API] Found socket with case-insensitive match:', socketId);
          socket = testSocket;
          break;
        }
      }
    }
    
    if (socket && socket.connected) {
      // Verify the socket ID matches the sessionId from the token
      if (socket.id !== sessionId && socket.id.toLowerCase() !== sessionId.toLowerCase()) {
        console.error('[Upload Token API] CRITICAL: Socket ID mismatch!');
        console.error('[Upload Token API] Expected sessionId from token:', sessionId);
        console.error('[Upload Token API] Actual socket.id:', socket.id);
        // Token already consumed above, so user will need to scan QR code again
        return res.status(500).json({ 
          error: 'Socket mismatch error. Please scan the QR code again.',
          code: 'SOCKET_MISMATCH'
        });
      }
      
      console.log('[Upload Token API] Verified socket match - sessionId:', sessionId, 'socket.id:', socket.id);
      console.log('[Upload Token API] Sending image to WebSocket session:', socket.id);
      console.log('[Upload Token API] Image URL:', fileUrl);
      console.log('[Upload Token API] Filename:', req.file.filename);
      
      // Process the image upload directly (this will analyze the image and emit the explanation)
      // The explanation will be sent back to THIS specific socket (the computer)
      console.log('[Upload Token API] ===== PROCESSING IMAGE UPLOAD =====');
      console.log('[Upload Token API] Socket ID:', socket.id);
      console.log('[Upload Token API] Socket connected:', socket.connected);
      console.log('[Upload Token API] Image URL:', fileUrl);
      console.log('[Upload Token API] Filename:', req.file.filename);
      
      // Get generateDiagram flag from form data
      const generateDiagram = req.body.generateDiagram === 'true' || req.body.generateDiagram === true;
      console.log('[Upload Token API] Generate diagram flag:', generateDiagram);
      
      // Process the image asynchronously - don't wait for it to complete
      // The explanation will be sent via WebSocket when ready
      processImageUpload(sessionId, {
        url: fileUrl,
        filename: req.file.filename
      }, socket, generateDiagram).catch((error) => {
        console.error('[Upload Token API] Error processing image upload:', error);
        // Error was already sent to the client via socket.emit('error', ...) in processImageUpload
      });
      
      console.log('[Upload Token API] Image processing started successfully');
      console.log('[Upload Token API] Explanation will be sent via WebSocket when ready');
      
      // Token was already consumed above after file validation
      // This ensures single-use semantics even if socket operations fail
      
      res.json({
        success: true,
        fileUrl,
        filename: req.file.filename,
        message: 'Image uploaded and sent to your computer session'
      });
    } else {
      console.warn('[Upload Token API] Socket not found or disconnected for sessionId:', sessionId);
      const allSocketIds = Array.from(io.sockets.sockets.keys());
      console.log('[Upload Token API] Available sockets:', allSocketIds);
      console.log('[Upload Token API] Total connected sockets:', allSocketIds.length);
      console.log('[Upload Token API] SessionId from token:', sessionId);
      console.log('[Upload Token API] SessionId type:', typeof sessionId);
      
      // Check if any sockets are connected at all
      const connectedSockets = Array.from(io.sockets.sockets.values()).filter((s: any) => s.connected);
      console.log('[Upload Token API] Connected sockets count:', connectedSockets.length);
      
      // Session disconnected - return error but token was already consumed (single-use)
      return res.status(410).json({ 
        error: 'Computer session is no longer connected. Please refresh your computer and scan the QR code again.',
        code: 'SESSION_DISCONNECTED',
        hint: 'Make sure the explain page is open on your computer and the WebSocket connection is active.'
      });
    }
  } catch (error) {
    console.error('[Upload Token API] Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to upload image', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    });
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
  console.log('[Auth API] ===== LOGIN REQUEST =====');
  console.log('[Auth API] Request origin:', req.headers.origin);
  console.log('[Auth API] Request method:', req.method);
  console.log('[Auth API] Email provided:', req.body?.email ? req.body.email.substring(0, 10) + '...' : 'missing');
  console.log('[Auth API] Password provided:', req.body?.password ? 'yes (length: ' + req.body.password.length + ')' : 'missing');
  
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      console.log('[Auth API] Missing email or password');
      return res.status(400).json({
        success: false,
        error: 'Email and password are required'
      });
    }
    
    console.log('[Auth API] Calling loginUser...');
    const result = await loginUser(email, password);
    console.log('[Auth API] Login result:', { success: result.success, hasUser: !!result.user, hasToken: !!result.token, error: result.error });
    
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
      try {
        // Generate name from question/problem (explanation not available yet at session creation)
        sessionTitle = await generateSessionName(question || initialProblem, undefined, domain);
        console.log('[History API] Generated session name:', sessionTitle);
      } catch (error) {
        console.error('[History API] Error generating session name:', error);
        const nameSource = initialProblem || question || 'Untitled Session';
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

// Update session title endpoint (for improving title after explanation is available)
app.put('/api/history/session/:sessionId/title', async (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const sessionId = parseInt(req.params.sessionId);
    const { question, explanation, domain } = req.body;

    // Get session to verify ownership
    const session = historyDb.getSession(sessionId, user.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    // Generate improved title using explanation content
    try {
      const improvedTitle = await generateSessionName(
        question || session.question,
        explanation,
        domain || session.domain
      );
      
      // Update the title in database
      const updated = historyDb.updateSessionTitle(sessionId, user.id, improvedTitle);
      if (updated) {
        console.log('[History API] Session title updated:', improvedTitle);
        res.json({ success: true, title: improvedTitle });
      } else {
        res.status(500).json({ success: false, error: 'Failed to update title' });
      }
    } catch (error) {
      console.error('[History API] Error updating session title:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to update title',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  } catch (error) {
    console.error('[History API] Update title error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update session title'
    });
  }
});

app.post('/api/history/session/:sessionId/generate-practice-problems', async (req, res) => {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const sessionId = parseInt(req.params.sessionId);
    const { count } = req.body;

    // Validate count
    const problemCount = Math.min(Math.max(parseInt(count) || 3, 1), 10); // Between 1 and 10

    // Get session to verify ownership and extract problem data
    const session = historyDb.getSession(sessionId, user.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    // Extract problem and solution from session
    if (!session.pages || session.pages.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Session has no pages. Cannot generate practice problems without a solved problem.' 
      });
    }

    // Extract problem and solution from first page
    const firstPage = session.pages[0];
    const originalProblem = session.question || session.initialProblem || firstPage.explanation?.substring(0, 200) || 'Math problem';
    const solution = firstPage.explanation || 'Solution explanation';

    console.log('[Practice Problems API] Generating', problemCount, 'problems for session', sessionId);
    console.log('[Practice Problems API] Original problem:', originalProblem.substring(0, 100));

    try {
      const problems = await practiceProblemGenerator.generateSimilarProblems(
        originalProblem,
        solution,
        session.domain,
        problemCount
      );

      console.log('[Practice Problems API] Generated problems:', problems.map(p => ({
        hasDiagram: !!p.roughJSData,
        shapes: p.roughJSData?.shapes?.length || 0,
        topic: p.topic,
        difficulty: p.difficulty
      })));

      res.json({ 
        success: true, 
        problems 
      });
    } catch (error) {
      console.error('[Practice Problems API] Error generating problems:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to generate practice problems',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  } catch (error) {
    console.error('[Practice Problems API] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate practice problems'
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

// Landing page endpoints
app.post('/api/landing/check-password', (req, res) => {
  const { password } = req.body;
  const correctPassword = process.env.LANDING_PASSWORD || 'default-password-change-me';
  
  // Log for debugging (don't log actual password values in production)
  console.log('[Landing Password] Check requested');
  console.log('[Landing Password] LANDING_PASSWORD env var is set:', !!process.env.LANDING_PASSWORD);
  console.log('[Landing Password] Password lengths match:', password?.length === correctPassword.length);
  console.log('[Landing Password] Password match:', password === correctPassword);
  
  if (password === correctPassword) {
    console.log('[Landing Password] Authentication successful');
    res.json({ success: true });
  } else {
    console.log('[Landing Password] Authentication failed');
    res.status(401).json({ success: false, error: 'Incorrect password' });
  }
});

app.post('/api/landing/waitlist', (req, res) => {
  try {
    const { email } = req.body;
    
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ 
        success: false, 
        error: 'Please provide a valid email address' 
      });
    }

    const result = waitlistDb.add(email);
    
    if (result.success) {
      console.log('[Waitlist] New signup:', email);
      res.json({ success: true, message: 'Successfully added to waitlist' });
    } else {
      res.status(400).json({ 
        success: false, 
        error: result.error || 'Failed to add to waitlist' 
      });
    }
  } catch (error) {
    console.error('[Waitlist] Error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to add to waitlist. Please try again.' 
    });
  }
});

app.get('/api/landing/waitlist', (req, res) => {
  try {
    const entries = waitlistDb.getAll();
    const count = waitlistDb.count();
    
    res.json({ 
      success: true, 
      entries,
      count
    });
  } catch (error) {
    console.error('[Waitlist] Error fetching waitlist:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch waitlist. Please try again.' 
    });
  }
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

