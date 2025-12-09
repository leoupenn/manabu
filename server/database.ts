import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Use absolute path to ensure database persists across directory changes
const dbPath = path.resolve(process.cwd(), 'data', 'manabu.db');
const dbDir = path.dirname(dbPath);

// Log database path for debugging
console.log('[Database] Database path:', dbPath);
console.log('[Database] Database directory:', dbDir);

// Ensure data directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
  console.log('[Database] Created database directory:', dbDir);
}

// Check if database file exists
if (fs.existsSync(dbPath)) {
  const stats = fs.statSync(dbPath);
  console.log('[Database] Database file exists, size:', stats.size, 'bytes');
} else {
  console.log('[Database] Database file does not exist yet, will be created on first use');
}

const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Initialize database schema
export function initializeDatabase() {
  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT,
      preferences TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  // Add preferences column if it doesn't exist (for existing databases)
  try {
    db.exec(`ALTER TABLE users ADD COLUMN preferences TEXT`);
  } catch (e: any) {
    // Column already exists, ignore
    if (!e.message.includes('duplicate column name')) {
      console.warn('Error adding preferences column:', e.message);
    }
  }

  // History folders table (for organizing sessions)
  db.exec(`
    CREATE TABLE IF NOT EXISTS history_folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      parent_folder_id INTEGER,
      name TEXT NOT NULL,
      icon_image_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_folder_id) REFERENCES history_folders(id) ON DELETE CASCADE
    )
  `);

  // History sessions table (each problem/session)
  db.exec(`
    CREATE TABLE IF NOT EXISTS history_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      folder_id INTEGER,
      domain TEXT,
      title TEXT,
      question TEXT,
      initial_problem TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (folder_id) REFERENCES history_folders(id) ON DELETE SET NULL
    )
  `);
  
  // Add initial_problem column if it doesn't exist (for existing databases)
  try {
    db.exec(`ALTER TABLE history_sessions ADD COLUMN initial_problem TEXT`);
  } catch (e: any) {
    // Column already exists, ignore
    if (!e.message.includes('duplicate column name')) {
      console.warn('Error adding initial_problem column:', e.message);
    }
  }

  // Add folder_id column if it doesn't exist (for existing databases)
  try {
    db.exec(`ALTER TABLE history_sessions ADD COLUMN folder_id INTEGER REFERENCES history_folders(id) ON DELETE SET NULL`);
  } catch (e: any) {
    // Column already exists, ignore
    if (!e.message.includes('duplicate column name')) {
      console.warn('Error adding folder_id column:', e.message);
    }
  }
  
  // Add domain column if it doesn't exist (for existing databases)
  try {
    db.exec(`ALTER TABLE history_sessions ADD COLUMN domain TEXT`);
  } catch (e: any) {
    // Column already exists, ignore
    if (!e.message.includes('duplicate column name')) {
      console.warn('Error adding domain column:', e.message);
    }
  }

  // History pages table (individual pages within a session)
  db.exec(`
    CREATE TABLE IF NOT EXISTS history_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      page_index INTEGER NOT NULL,
      explanation TEXT NOT NULL,
      latex TEXT,
      step INTEGER,
      rough_js_data TEXT,
      drawing_cues TEXT,
      question TEXT,
      audio_duration REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES history_sessions(id) ON DELETE CASCADE,
      UNIQUE(session_id, page_index)
    )
  `);

  // Waitlist table
  db.exec(`
    CREATE TABLE IF NOT EXISTS waitlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create indexes for better query performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_history_folders_user_id ON history_folders(user_id);
    CREATE INDEX IF NOT EXISTS idx_history_folders_parent_id ON history_folders(parent_folder_id);
    CREATE INDEX IF NOT EXISTS idx_history_sessions_user_id ON history_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_history_sessions_folder_id ON history_sessions(folder_id);
    CREATE INDEX IF NOT EXISTS idx_history_sessions_created_at ON history_sessions(created_at);
    CREATE INDEX IF NOT EXISTS idx_history_pages_session_id ON history_pages(session_id);
    CREATE INDEX IF NOT EXISTS idx_waitlist_email ON waitlist(email);
  `);

  console.log('Database initialized successfully');
}

// User operations
export const userDb = {
  create: (email: string, passwordHash: string, name?: string) => {
    const stmt = db.prepare(`
      INSERT INTO users (email, password_hash, name)
      VALUES (?, ?, ?)
    `);
    const result = stmt.run(email, passwordHash, name || null);
    return result.lastInsertRowid;
  },

  findByEmail: (email: string) => {
    // Use case-insensitive email lookup
    const stmt = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)');
    const user = stmt.get(email) as any;
    if (user) {
      console.log('[Database] User found by email:', email, 'ID:', user.id);
    } else {
      console.log('[Database] User not found for email:', email);
      // Log all users for debugging (without passwords)
      const allUsersStmt = db.prepare('SELECT id, email, name FROM users');
      const allUsers = allUsersStmt.all() as Array<{ id: number; email: string; name?: string }>;
      console.log('[Database] Total users in database:', allUsers.length);
      if (allUsers.length > 0) {
        console.log('[Database] Available user emails:', allUsers.map(u => u.email));
      }
    }
    return user;
  },

  findById: (id: number) => {
    const stmt = db.prepare('SELECT id, email, name, preferences, created_at FROM users WHERE id = ?');
    return stmt.get(id) as any;
  },

  updatePreferences: (userId: number, preferences: any) => {
    const stmt = db.prepare('UPDATE users SET preferences = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    stmt.run(JSON.stringify(preferences), userId);
  },

  getPreferences: (userId: number) => {
    const user = userDb.findById(userId);
    if (!user || !user.preferences) {
      return { audioEnabled: true }; // Default to enabled
    }
    try {
      return JSON.parse(user.preferences);
    } catch {
      return { audioEnabled: true };
    }
  }
};

// Folder operations
export const folderDb = {
  create: (userId: number, name: string, parentFolderId?: number, iconImageUrl?: string) => {
    const stmt = db.prepare(`
      INSERT INTO history_folders (user_id, parent_folder_id, name, icon_image_url)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(userId, parentFolderId || null, name, iconImageUrl || null);
    return result.lastInsertRowid;
  },

  update: (folderId: number, userId: number, updates: { name?: string; iconImageUrl?: string; parentFolderId?: number }) => {
    const updatesList: string[] = [];
    const values: any[] = [];
    
    if (updates.name !== undefined) {
      updatesList.push('name = ?');
      values.push(updates.name);
    }
    if (updates.iconImageUrl !== undefined) {
      updatesList.push('icon_image_url = ?');
      values.push(updates.iconImageUrl);
    }
    if (updates.parentFolderId !== undefined) {
      updatesList.push('parent_folder_id = ?');
      values.push(updates.parentFolderId || null);
    }
    
    if (updatesList.length === 0) return false;
    
    updatesList.push('updated_at = CURRENT_TIMESTAMP');
    values.push(folderId, userId);
    
    const stmt = db.prepare(`
      UPDATE history_folders 
      SET ${updatesList.join(', ')}
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.run(...values);
    return result.changes > 0;
  },

  get: (folderId: number, userId: number) => {
    const stmt = db.prepare(`
      SELECT * FROM history_folders 
      WHERE id = ? AND user_id = ?
    `);
    const folder = stmt.get(folderId, userId) as any;
    if (!folder) return null;
    
    return {
      id: folder.id,
      userId: folder.user_id,
      parentFolderId: folder.parent_folder_id,
      name: folder.name,
      iconImageUrl: folder.icon_image_url,
      createdAt: folder.created_at,
      updatedAt: folder.updated_at
    };
  },

  list: (userId: number, parentFolderId?: number) => {
    const stmt = db.prepare(`
      SELECT * FROM history_folders 
      WHERE user_id = ? AND (parent_folder_id = ? OR (? IS NULL AND parent_folder_id IS NULL))
      ORDER BY name ASC
    `);
    const folders = stmt.all(userId, parentFolderId || null, parentFolderId || null) as any[];
    return folders.map(folder => ({
      id: folder.id,
      userId: folder.user_id,
      parentFolderId: folder.parent_folder_id,
      name: folder.name,
      iconImageUrl: folder.icon_image_url,
      createdAt: folder.created_at,
      updatedAt: folder.updated_at
    }));
  },

  delete: (folderId: number, userId: number) => {
    // First, move all sessions in this folder to the parent folder (or root)
    const parentFolder = folderDb.get(folderId, userId);
    const parentId = parentFolder?.parentFolderId || null;
    
    const updateStmt = db.prepare(`
      UPDATE history_sessions 
      SET folder_id = ?
      WHERE folder_id = ? AND user_id = ?
    `);
    updateStmt.run(parentId, folderId, userId);
    
    // Move child folders to parent
    const updateChildFoldersStmt = db.prepare(`
      UPDATE history_folders 
      SET parent_folder_id = ?
      WHERE parent_folder_id = ? AND user_id = ?
    `);
    updateChildFoldersStmt.run(parentId, folderId, userId);
    
    // Delete the folder
    const deleteStmt = db.prepare(`
      DELETE FROM history_folders 
      WHERE id = ? AND user_id = ?
    `);
    const result = deleteStmt.run(folderId, userId);
    return result.changes > 0;
  }
};

// History operations
export const historyDb = {
  createSession: (userId: number, question?: string, title?: string, initialProblem?: string, folderId?: number, domain?: string) => {
    const stmt = db.prepare(`
      INSERT INTO history_sessions (user_id, question, title, initial_problem, folder_id, domain)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      userId, 
      question || null, 
      title || question || 'Untitled Session',
      initialProblem || question || null,
      folderId || null,
      domain || null
    );
    return result.lastInsertRowid;
  },

  moveSession: (sessionId: number, userId: number, folderId?: number) => {
    const stmt = db.prepare(`
      UPDATE history_sessions 
      SET folder_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.run(folderId || null, sessionId, userId);
    return result.changes > 0;
  },

  updateSessionTitle: (sessionId: number, userId: number, title: string) => {
    const stmt = db.prepare(`
      UPDATE history_sessions 
      SET title = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.run(title, sessionId, userId);
    return result.changes > 0;
  },

  savePage: (sessionId: number, pageIndex: number, pageData: {
    explanation: string;
    latex?: string | string[];
    step?: number;
    roughJSData?: any;
    drawingCues?: any;
    question?: string;
    audioDuration?: number;
  }) => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO history_pages 
        (session_id, page_index, explanation, latex, step, rough_js_data, drawing_cues, question, audio_duration)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      sessionId,
      pageIndex,
      pageData.explanation,
      pageData.latex ? JSON.stringify(pageData.latex) : null,
      pageData.step || null,
      pageData.roughJSData ? JSON.stringify(pageData.roughJSData) : null,
      pageData.drawingCues ? JSON.stringify(pageData.drawingCues) : null,
      pageData.question || null,
      pageData.audioDuration || null
    );
  },

  getSession: (sessionId: number, userId: number) => {
    const sessionStmt = db.prepare(`
      SELECT * FROM history_sessions 
      WHERE id = ? AND user_id = ?
    `);
    const session = sessionStmt.get(sessionId, userId) as any;
    
    if (!session) return null;

    const pagesStmt = db.prepare(`
      SELECT * FROM history_pages 
      WHERE session_id = ? 
      ORDER BY page_index ASC
    `);
    const pages = pagesStmt.all(sessionId) as any[];

    return {
      ...session,
      initialProblem: session.initial_problem || session.question,
      pages: pages.map(page => ({
        id: `page-${page.id}`,
        explanation: page.explanation,
        latex: page.latex ? JSON.parse(page.latex) : undefined,
        step: page.step,
        roughJSData: page.rough_js_data ? JSON.parse(page.rough_js_data) : undefined,
        drawingCues: page.drawing_cues ? JSON.parse(page.drawing_cues) : undefined,
        question: page.question,
        audioDuration: page.audio_duration,
        timestamp: new Date(page.created_at).getTime()
      }))
    };
  },

  listSessions: (userId: number, limit: number = 50, offset: number = 0, folderId?: number, domain?: string) => {
    let query = `
      SELECT 
        id,
        title,
        question,
        initial_problem,
        folder_id,
        domain,
        created_at,
        updated_at,
        (SELECT COUNT(*) FROM history_pages WHERE session_id = history_sessions.id) as page_count
      FROM history_sessions 
      WHERE user_id = ? AND (folder_id = ? OR (? IS NULL AND folder_id IS NULL))
    `;
    const params: any[] = [userId, folderId || null, folderId || null];
    
    if (domain) {
      query += ` AND domain = ?`;
      params.push(domain);
    }
    
    query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    
    const stmt = db.prepare(query);
    const sessions = stmt.all(...params) as any[];
    // Map initial_problem for backward compatibility
    return sessions.map(session => ({
      ...session,
      folderId: session.folder_id,
      initialProblem: session.initial_problem || session.question
    }));
  },

  deleteSession: (sessionId: number, userId: number) => {
    const stmt = db.prepare(`
      DELETE FROM history_sessions 
      WHERE id = ? AND user_id = ?
    `);
    return stmt.run(sessionId, userId);
  }
};

// Waitlist operations
export const waitlistDb = {
  add: (email: string) => {
    try {
      const stmt = db.prepare('INSERT INTO waitlist (email) VALUES (?)');
      const result = stmt.run(email.toLowerCase().trim());
      return { success: true, id: result.lastInsertRowid };
    } catch (e: any) {
      if (e.message.includes('UNIQUE constraint failed')) {
        return { success: false, error: 'Email already on waitlist' };
      }
      throw e;
    }
  },

  getAll: () => {
    const stmt = db.prepare('SELECT * FROM waitlist ORDER BY created_at DESC');
    return stmt.all() as Array<{ id: number; email: string; created_at: string }>;
  },

  count: () => {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM waitlist');
    const result = stmt.get() as { count: number };
    return result.count;
  }
};

// Initialize database on import
initializeDatabase();

export default db;

