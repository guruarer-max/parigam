import 'dotenv/config';
import "reflect-metadata";
import { DataSource, Repository, In, IsNull, Not } from "typeorm";
import { AddUserDescriptionField1739304000000 } from "./migration/1739304000000-AddUserDescriptionField";
import { User } from "./entities/User";
import { Tribe } from "./entities/Tribe";
import { TribeMember } from "./entities/TribeMember";
import { Expense } from "./entities/Expense";
import { TribeMedia } from "./entities/TribeMedia";
import { Trip } from "./entities/Trip";
import { FriendRequest } from "./entities/FriendRequest";
import { Friend } from "./entities/Friend";
import { Message } from "./entities/Message";
import express from 'express';
import session from 'express-session';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { uploadFileToS3, deleteFileFromS3, getDecompressedFile } from './services/s3Service';
import { generateOTP, sendEmailOTP, validateOTP, generateResetToken, sendPasswordResetEmail } from './services/emailService';

const DATE_DDMMYYYY_REGEX = /^\d{2}-\d{2}-\d{4}$/;
const DATE_YYYYMMDD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseDateInput(dateStr: string): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();

  let day: number;
  let month: number;
  let year: number;

  if (DATE_DDMMYYYY_REGEX.test(trimmed)) {
    const parts = trimmed.split('-').map(Number);
    [day, month, year] = parts;
  } else if (DATE_YYYYMMDD_REGEX.test(trimmed)) {
    const parts = trimmed.split('-').map(Number);
    [year, month, day] = parts;
  } else {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function formatDateDDMMYYYY(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return '';
  const date = dateValue instanceof Date ? dateValue : parseDateInput(dateValue);
  if (!date || Number.isNaN(date.getTime())) return '';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function formatDateYYYYMMDD(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return '';
  const date = dateValue instanceof Date ? dateValue : parseDateInput(dateValue);
  if (!date || Number.isNaN(date.getTime())) return '';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
}

function formatDate(dateStr: string): string {
  return formatDateDDMMYYYY(dateStr);
}

function formatDateOfBirth(date: any): string {
  if (!date) return '';
  if (typeof date === 'string') {
    return formatDateDDMMYYYY(date);
  }
  if (date instanceof Date) {
    return formatDateDDMMYYYY(date);
  }
  try {
    return formatDateDDMMYYYY(new Date(date));
  } catch {
    return '';
  }
}

declare module 'express-session' {
  interface SessionData {
    loggedIn: boolean;
    userName: string;
    currentTribeId?: number;
    userId?: number;
    profilePhotoUrl?: string;
  }
}

const app = express();
const port = parseInt(process.env.PORT || '3000', 10);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'secret',
  resave: false,
  saveUninitialized: true
}));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../src/views'));
app.locals.formatDateDDMMYYYY = formatDateDDMMYYYY;
app.locals.formatDateYYYYMMDD = formatDateYYYYMMDD;

// Middleware to pass loggedIn status to all views
app.use((req, res, next) => {
  res.locals.loggedIn = req.session.loggedIn || false;
  res.locals.userName = req.session.userName || null;
  res.locals.userId = req.session.userId || null;
  res.locals.profilePhotoUrl = req.session.profilePhotoUrl || null;
  res.locals.formatDateDDMMYYYY = formatDateDDMMYYYY;
  res.locals.formatDateYYYYMMDD = formatDateYYYYMMDD;
  // Check if Firebase is configured
  res.locals.firebaseEnabled = !!(process.env.FIREBASE_API_KEY && process.env.FIREBASE_AUTH_DOMAIN && process.env.FIREBASE_PROJECT_ID);
  next();
});

// Setup multer for file uploads (stores in memory before local upload)
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req: any, file: any, cb: any) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/quicktime'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images and videos are allowed.'));
    }
  }
});

const messageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req: any, file: any, cb: any) => {
    const allowedMimes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'application/zip',
      'application/x-zip-compressed',
      'application/x-rar-compressed'
    ];
    const allowedExts = [
      '.jpg', '.jpeg', '.png', '.gif', '.webp',
      '.pdf', '.doc', '.docx', '.xls', '.xlsx',
      '.txt', '.zip', '.rar'
    ];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error('Invalid file type.'));
  }
});

// Handle compressed media files - decompress on the fly
app.get('/uploads/:filename', async (req, res) => {
  const filename = req.params.filename;
  const uploadPath = path.join(__dirname, '../uploads');
  const filePath = path.join(uploadPath, filename);
  
  try {
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      // Try without .gz extension as fallback
      if (filename.endsWith('.gz')) {
        const uncompressedPath = filePath.replace(/\.gz$/, '');
        if (fs.existsSync(uncompressedPath)) {
          return res.sendFile(uncompressedPath);
        }
      }
      return res.status(404).send('File not found');
    }
    
    // If file is compressed (ends with .gz), decompress and serve
    if (filename.endsWith('.gz')) {
      const decompressedBuffer = await getDecompressedFile(filename);
      
      // Check if decompression succeeded
      if (decompressedBuffer.length === 0) {
        return res.status(500).send('Error decompressing file');
      }
      
      // Determine mime type based on original file extension
      const originalName = filename.replace('.gz', '');
      const mimeType = getMimeType(originalName);
      
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', decompressedBuffer.length);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Accept-Ranges', 'bytes');
      
      // Handle range requests for video streaming
      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : decompressedBuffer.length - 1;
        
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${decompressedBuffer.length}`);
        res.setHeader('Content-Length', end - start + 1);
        res.send(decompressedBuffer.slice(start, end + 1));
      } else {
        res.send(decompressedBuffer);
      }
    } else {
      // Serve regular files normally
      res.sendFile(filePath);
    }
  } catch (error) {
    console.warn('Error serving file:', error instanceof Error ? error.message : String(error));
    res.status(404).send('File not found');
  }
});

// Serve static files from uploads directory (for non-gz files)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.post('/api/upload-message-file', messageUpload.single('file'), async (req: any, res) => {
  console.log('[UPLOAD] Request received');
  console.log('[UPLOAD] Session logged in:', req.session?.loggedIn);
  
  if (!req.session.loggedIn) {
    console.log('[UPLOAD] Not authenticated');
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }

  try {
    console.log('[UPLOAD] File object:', req.file ? 'Present' : 'Missing');
    
    if (!req.file) {
      console.log('[UPLOAD] No file provided in request');
      return res.status(400).json({ success: false, message: 'No file provided' });
    }

    console.log('[UPLOAD] File details:', {
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      encoding: req.file.encoding
    });

    const uploadDir = path.join(__dirname, '../uploads');
    console.log('[UPLOAD] Upload directory:', uploadDir);
    
    if (!fs.existsSync(uploadDir)) {
      console.log('[UPLOAD] Creating upload directory');
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const safeBase = path.basename(req.file.originalname || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
    const storedName = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeBase}`;
    const filePath = path.join(uploadDir, storedName);

    console.log('[UPLOAD] Saving file to:', filePath);
    await fs.promises.writeFile(filePath, req.file.buffer);
    console.log('[UPLOAD] File saved successfully');

    const response = {
      success: true,
      fileUrl: `/uploads/${storedName}`,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      storedName: storedName
    };
    
    console.log('[UPLOAD] Sending response:', response);
    return res.json(response);
  } catch (error: any) {
    console.error('[UPLOAD] Error occurred:', error.message);
    console.error('[UPLOAD] Stack:', error.stack);
    return res.status(500).json({ success: false, message: error.message || 'Upload error' });
  }
});

app.get('/download/:filename', (req, res) => {
  const filename = req.params.filename;
  const uploadDir = path.join(__dirname, '../uploads');
  const filePath = path.join(uploadDir, filename);
  const resolvedUploadDir = path.resolve(uploadDir);
  const resolvedFilePath = path.resolve(filePath);

  if (!resolvedFilePath.startsWith(resolvedUploadDir)) {
    return res.status(400).send('Invalid file path');
  }

  if (!fs.existsSync(resolvedFilePath)) {
    return res.status(404).send('File not found');
  }

  const downloadName = typeof req.query.name === 'string' ? req.query.name : filename;
  return res.download(resolvedFilePath, downloadName);
});

// Serve static files from views directory (for CSS, etc.)
app.use('/views', express.static(path.join(__dirname, '../src/views')));

// Serve static files from uploads directory (for attachments)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Helper function to determine mime type
function getMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const mimeTypes: { [key: string]: string } = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.avi': 'video/avi'
  };
  return mimeTypes[ext] || 'application/octet-stream';
}


async function initializeDatabase(): Promise<{ userRepo: Repository<User>, tribeRepo: Repository<Tribe>, tribeMemberRepo: Repository<TribeMember>, expenseRepo: Repository<Expense>, tribeMediaRepo: Repository<TribeMedia>, tripRepo: Repository<Trip>, friendRepo: Repository<Friend>, friendRequestRepo: Repository<FriendRequest>, messageRepo: Repository<Message> }> {
  console.log("Initializing database...");
  const dbHost = process.env.DB_HOST?.trim();
  const dbPort = process.env.DB_PORT?.trim();
  const dbUser = process.env.DB_USER?.trim();
  const dbName = process.env.DB_NAME?.trim();
  const dbPassword = process.env.DB_PASSWORD?.trim();
  
  console.log(`DB_HOST raw value: "${dbHost}" (type: ${typeof dbHost}, length: ${dbHost?.length})`);
  console.log(`DB_PORT: ${dbPort}`);
  console.log(`DB_USER: ${dbUser}`);
  console.log(`DB_NAME: ${dbName}`);
  console.log(`DB_PASSWORD: ${dbPassword ? '***REDACTED***' : 'NOT SET'}`);
  console.log(`DB_PASSWORD length: ${dbPassword?.length || 0}`);
  
  // Check if we're using Unix socket (path like /cloudsql/...)
  const isUnixSocket = dbHost?.startsWith('/');
  console.log(`Using Unix socket: ${isUnixSocket}`);
  console.log(`Socket detection - starts with /: ${dbHost?.charAt(0) === '/'}`);
  
  let dataSourceConfig: any = {
    type: "postgres",
    username: dbUser || "postgres",
    password: dbPassword || "password",
    database: dbName || "tribe_tracker",
    synchronize: false,
    logging: false,
    entities: [User, Tribe, TribeMember, Expense, TribeMedia, Trip, FriendRequest, Friend, Message],
    migrations: [AddUserDescriptionField1739304000000],
    migrationsRun: true,
  };
  
  if (isUnixSocket) {
    console.log(`Configuring Unix socket connection to: ${dbHost}`);
    // Use Unix socket path
    dataSourceConfig.host = dbHost;
    // For Unix socket, port is not used but we need to ensure it doesn't default to TCP
    // Delete port if it exists to avoid mixed mode
    delete dataSourceConfig.port;
  } else {
    console.log(`Configuring TCP connection to ${dbHost}:${dbPort}`);
    // Use TCP connection
    dataSourceConfig.host = dbHost || "localhost";
    dataSourceConfig.port = parseInt(dbPort || "5432");
  }
  
  let AppDataSource = new DataSource(dataSourceConfig);

  // Retry logic for database connection
  let retries = 15;
  let lastError: any;
  
  while (retries > 0) {
    try {
      console.log(`Attempting database connection (${16 - retries}/15)...`);
      if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize();
      }
      console.log("PostgreSQL Database connected successfully");
      console.log("TypeORM Entities:", AppDataSource.entityMetadatas.map(em => em.tableName));

      // Ensure migrations have run before querying entities.
      // This prevents runtime failures when the DB schema lags the entity definitions.
      try {
        const migrations = await AppDataSource.runMigrations();
        if (migrations.length > 0) {
          console.log(`Ran ${migrations.length} migration(s)`);
        }
      } catch (migrationError: any) {
        console.warn('Failed to run migrations:', migrationError?.message || migrationError);
        throw migrationError;
      }

      // Defensive schema fix: if the migration was marked as run previously but the column
      // is still missing, add it so the app can start.
      // Note: some deployments use a non-"public" schema via search_path.
      const userTableSchemaRows = await AppDataSource.query(
        `SELECT n.nspname AS schema
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE c.relname = 'user' AND c.relkind = 'r'
         ORDER BY (n.nspname = current_schema()) DESC, (n.nspname = 'public') DESC
         LIMIT 1;`
      );
      const detectedSchema = Array.isArray(userTableSchemaRows) && userTableSchemaRows[0]?.schema;
      const userTableSchema = (typeof detectedSchema === 'string' && /^[a-zA-Z0-9_]+$/.test(detectedSchema))
        ? detectedSchema
        : 'public';

      const descriptionColumn = await AppDataSource.query(
        `SELECT 1 FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'user' AND column_name = 'description' LIMIT 1;`,
        [userTableSchema]
      );
      if (!Array.isArray(descriptionColumn) || descriptionColumn.length === 0) {
        console.warn(`Column "${userTableSchema}"."user"."description" is missing; attempting to add it`);
        await AppDataSource.query(`ALTER TABLE "${userTableSchema}"."user" ADD COLUMN IF NOT EXISTS "description" text;`);
      }
      
      const userRepo = AppDataSource.getRepository(User);
      const tribeRepo = AppDataSource.getRepository(Tribe);
      const tribeMemberRepo = AppDataSource.getRepository(TribeMember);
      const expenseRepo = AppDataSource.getRepository(Expense);
      const tribeMediaRepo = AppDataSource.getRepository(TribeMedia);
      const tripRepo = AppDataSource.getRepository(Trip);
      const friendRepo = AppDataSource.getRepository(Friend);
      const friendRequestRepo = AppDataSource.getRepository(FriendRequest);
      const messageRepo = AppDataSource.getRepository(Message);

      // Check if users exist, if not, create default
      let users = await userRepo.find();
      if (users.length === 0) {
        const defaultUser = new User();
        defaultUser.name = "Admin";
        defaultUser.email = "admin@example.com";
        defaultUser.password = "password";
        await userRepo.save(defaultUser);
        console.log("Default user created: admin@example.com / password");
      }

      return { userRepo, tribeRepo, tribeMemberRepo, expenseRepo, tribeMediaRepo, tripRepo, friendRepo, friendRequestRepo, messageRepo };
    } catch (error: any) {
      lastError = error;
      retries--;

      // If we partially initialized, tear down before retrying.
      // Otherwise subsequent initialize() calls can throw "already established".
      try {
        if (AppDataSource.isInitialized) {
          await AppDataSource.destroy();
        }
      } catch {
        // ignore destroy errors
      }

      // Recreate to ensure a clean state for the next attempt.
      AppDataSource = new DataSource(dataSourceConfig);

      if (retries > 0) {
        console.warn(`Database connection failed. Retrying... (${retries} attempts left)`);
        console.warn(`Error code: ${error.code}`);
        console.warn(`Error message: ${error.message}`);
        console.warn(`Error: ${JSON.stringify(error)}`);
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds before retry
      } else {
        console.error(`All database connection attempts failed. Final error: ${error.message}`);
        console.error(`Full error: ${JSON.stringify(error)}`);
        console.error("Will continue without database");
        
        // Create mock repos that handle all operations gracefully
        const createMockRepo = () => ({
          findOne: async () => null,
          find: async () => [],
          findBy: async () => [],
          save: async (entity: any) => ({ ...entity, id: Math.random() }),
          remove: async () => null,
          delete: async () => ({ affected: 0 }),
          create: (entity: any) => entity,
          update: async () => ({ affected: 0 }),
          createQueryBuilder: () => ({
            select: function() { return this; },
            leftJoin: function() { return this; },
            where: function() { return this; },
            andWhere: function() { return this; },
            orWhere: function() { return this; },
            orderBy: function() { return this; },
            addOrderBy: function() { return this; },
            skip: function() { return this; },
            take: function() { return this; },
            getMany: async () => [],
            getOne: async () => null,
            getManyAndCount: async () => [[], 0],
            getRawMany: async () => [],
            getRawOne: async () => null,
            execute: async () => ({ records: [] })
          })
        });

        return {
          userRepo: createMockRepo() as any,
          tribeRepo: createMockRepo() as any,
          tribeMemberRepo: createMockRepo() as any,
          expenseRepo: createMockRepo() as any,
          tribeMediaRepo: createMockRepo() as any,
          tripRepo: createMockRepo() as any,
          friendRepo: createMockRepo() as any,
          friendRequestRepo: createMockRepo() as any,
          messageRepo: createMockRepo() as any
        };
      }
    }
  }
  
  // Shouldn't reach here, but just in case
  throw lastError;
}

async function main() {
  let userRepo: Repository<User>;
  let tribeRepo: Repository<Tribe>;
  let tribeMemberRepo: Repository<TribeMember>;
  let expenseRepo: Repository<Expense>;
  let tribeMediaRepo: Repository<TribeMedia>;
  let tripRepo: Repository<Trip>;
  let friendRepo: Repository<Friend>;
  let friendRequestRepo: Repository<FriendRequest>;
  let messageRepo: Repository<Message>;
  
  // Create dummy repos initially so server can start immediately
  const createMockRepo = () => ({
    findOne: async () => null,
    find: async () => [],
    findBy: async () => [],
    save: async (entity: any) => ({ ...entity, id: Math.random() }),
    remove: async () => null,
    delete: async () => ({ affected: 0 }),
    create: (entity: any) => entity,
    update: async () => ({ affected: 0 }),
    createQueryBuilder: () => ({
      select: function() { return this; },
      leftJoin: function() { return this; },
      where: function() { return this; },
      andWhere: function() { return this; },
      orWhere: function() { return this; },
      orderBy: function() { return this; },
      addOrderBy: function() { return this; },
      skip: function() { return this; },
      take: function() { return this; },
      getMany: async () => [],
      getOne: async () => null,
      getManyAndCount: async () => [[], 0],
      getRawMany: async () => [],
      getRawOne: async () => null,
      execute: async () => ({ records: [] })
    })
  });

  userRepo = createMockRepo() as any;
  tribeRepo = createMockRepo() as any;
  tribeMemberRepo = createMockRepo() as any;
  expenseRepo = createMockRepo() as any;
  tribeMediaRepo = createMockRepo() as any;
  tripRepo = createMockRepo() as any;
  friendRepo = createMockRepo() as any;
  friendRequestRepo = createMockRepo() as any;
  messageRepo = createMockRepo() as any;

  // Health check endpoint for Cloud Run (ready immediately)
  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy' });
  });

  // Diagnostic endpoint to check server and database time
  app.get('/api/time-diagnostic', (req, res) => {
    try {
      const serverTime = new Date();
      console.log('🔴 TIME DIAGNOSTIC - Server time:', serverTime.toISOString(), serverTime.toString());
      
      res.json({
        server_utc: serverTime.toISOString(),
        server_local: serverTime.toString(),
        server_timestamp: serverTime.getTime(),
        system_info: 'Server time diagnostic for IST timezone verification'
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  });

  app.get('/', (req, res) => {
    if (req.session.loggedIn) {
      res.redirect('/dashboard');
    } else {
      res.render('login', { 
        message: null, 
        firebaseEnabled: res.locals.firebaseEnabled,
        firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
      });
    }
  });

  // Serve user profile photos
  app.get('/api/profile-photo/:userId', async (req, res) => {
    try {
      const userId = parseInt(req.params.userId, 10);
      if (isNaN(userId)) {
        return res.status(400).json({ error: 'Invalid user ID' });
      }

      // Fetch user from database
      const user = await userRepo.findOne({ where: { id: userId } });
      if (!user || !user.profilePhotoUrl) {
        // Return a placeholder/default avatar
        res.setHeader('Content-Type', 'image/svg+xml');
        return res.send(`
          <svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="50" fill="#FF9800"/>
            <text x="50" y="60" font-size="40" font-weight="bold" fill="white" text-anchor="middle">${user?.name?.charAt(0).toUpperCase() || '?'}</text>
          </svg>
        `);
      }

      // Extract filename from URL (handle both direct filenames and full URLs)
      let filename = user.profilePhotoUrl.split('/').pop();
      if (!filename) {
        res.setHeader('Content-Type', 'image/svg+xml');
        return res.send(`
          <svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="50" fill="#FF9800"/>
            <text x="50" y="60" font-size="40" font-weight="bold" fill="white" text-anchor="middle">${user.name?.charAt(0).toUpperCase() || '?'}</text>
          </svg>
        `);
      }

      // Try to get decompressed file from uploads directory
      try {
        const fileBuffer = await getDecompressedFile(filename);
        if (!fileBuffer || fileBuffer.length === 0) {
          throw new Error('Empty file buffer');
        }

        // Determine content type based on filename
        const ext = path.extname(filename.replace('.gz', '')).toLowerCase();
        let contentType = 'application/octet-stream';
        if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
        else if (ext === '.png') contentType = 'image/png';
        else if (ext === '.gif') contentType = 'image/gif';

        res.setHeader('Content-Type', contentType);
        return res.send(fileBuffer);
      } catch (fileError) {
        console.debug('Could not load file, returning default avatar:', filename, fileError instanceof Error ? fileError.message : String(fileError));
        
        // Return default avatar if file can't be loaded
        res.setHeader('Content-Type', 'image/svg+xml');
        return res.send(`
          <svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="50" fill="#FF9800"/>
            <text x="50" y="60" font-size="40" font-weight="bold" fill="white" text-anchor="middle">${user.name?.charAt(0).toUpperCase() || '?'}</text>
          </svg>
        `);
      }
    } catch (error) {
      console.error('Error serving profile photo:', error);
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Alias: /friends renders the friends page
  app.get('/friends', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const userId = req.session.userId;
    
    try {
      // Fetch user's friends with proper relations loaded
      const friendRecords = await friendRepo.find({
        where: [
          { userId1: userId },
          { userId2: userId }
        ],
        relations: ['user1', 'user2']
      });
      
      // Get the friend user objects
      const friendIds = friendRecords.map(f => f.userId1 === userId ? f.userId2 : f.userId1);
      const friends = friendIds.length > 0 ? await userRepo.find({ where: { id: In(friendIds) } }) : [];
      
      // Fetch pending friend requests received by this user
      const pendingRequests = await friendRequestRepo.find({
        where: { receiverId: userId, status: 'pending' },
        relations: ['sender']
      });
      
      // Fetch sent friend requests from this user
      const sentRequestsData = await friendRequestRepo.find({
        where: { senderId: userId, status: 'pending' },
        relations: ['receiver']
      });
      
      // Map sent requests to include receiver info for display
      const sentRequests = sentRequestsData.map(req => ({
        id: req.id,
        receiverId: req.receiverId,
        receiverName: req.receiver.name,
        receiverEmail: req.receiver.email,
        receiverProfilePhoto: req.receiver.profilePhotoUrl,
        receiverCreatedAt: req.receiver.createdAt,
        receiverCity: req.receiver.city,
        receiverState: req.receiver.state
      }));
      
      // Fetch all users except current user and existing friends
      const allUsersData = await userRepo.find();
      
      // Get IDs of users with pending requests (both sent and received)
      const requestsWithUser = await friendRequestRepo.find({
        where: [
          { senderId: userId, status: 'pending' },
          { receiverId: userId, status: 'pending' }
        ]
      });
      
      const usersWithRequests = new Set<number>();
      requestsWithUser.forEach(req => {
        if (req.senderId === userId) usersWithRequests.add(req.receiverId);
        if (req.receiverId === userId) usersWithRequests.add(req.senderId);
      });
      
      // Filter out: current user, existing friends, and users with pending requests
      const allUsers = allUsersData.filter(u => 
        u.id !== userId && 
        !friendIds.includes(u.id) &&
        !usersWithRequests.has(u.id)
      );
      
      const statsUserIds = Array.from(new Set<number>([
        ...friendIds,
        ...sentRequestsData.map(req => req.receiverId),
        ...allUsers.map(u => u.id)
      ]));
      const userStats: Record<number, {
        friendsCount: number;
        tribesCount: number;
        tripsCount: number;
        activeTripsCount: number;
      }> = {};

      statsUserIds.forEach(id => {
        userStats[id] = {
          friendsCount: 0,
          tribesCount: 0,
          tripsCount: 0,
          activeTripsCount: 0
        };
      });

      if (statsUserIds.length > 0) {
        const friendStatsRecords = await friendRepo.find({
          where: [
            { userId1: In(statsUserIds) },
            { userId2: In(statsUserIds) }
          ]
        });

        friendStatsRecords.forEach(record => {
          if (userStats[record.userId1]) userStats[record.userId1].friendsCount += 1;
          if (userStats[record.userId2]) userStats[record.userId2].friendsCount += 1;
        });

        const tribeMemberships = await tribeMemberRepo.find({
          where: { userId: In(statsUserIds) }
        });

        const tribesByUser = new Map<number, number[]>();
        tribeMemberships.forEach(tm => {
          if (!tribesByUser.has(tm.userId)) {
            tribesByUser.set(tm.userId, []);
          }
          tribesByUser.get(tm.userId)?.push(tm.tribeId);

          if (userStats[tm.userId]) userStats[tm.userId].tribesCount += 1;
        });

        const allTribeIds = Array.from(new Set(tribeMemberships.map(tm => tm.tribeId)));
        if (allTribeIds.length > 0) {
          const trips = await tripRepo.find({ where: { tribeId: In(allTribeIds) } });
          const tripsByTribeId = new Map<number, number>();

          trips.forEach(trip => {
            tripsByTribeId.set(trip.tribeId, (tripsByTribeId.get(trip.tribeId) || 0) + 1);
          });

          tribesByUser.forEach((tribeIds, userId) => {
            const tripCount = tribeIds.reduce((total, tribeId) => total + (tripsByTribeId.get(tribeId) || 0), 0);
            if (userStats[userId]) {
              userStats[userId].tripsCount = tripCount;
              userStats[userId].activeTripsCount = tripCount;
            }
          });
        }
      }

      // Render the friends.ejs page with all data
      res.render('friends', { friends, pendingRequests, sentRequests, allUsers, userStats });
    } catch (error) {
      console.error('=== ERROR IN FRIENDS ROUTE ===');
      console.error('Error:', error instanceof Error ? error.message : String(error));
      console.error('Stack:', error instanceof Error ? error.stack : 'No stack');
      res.status(500).render('error', { message: 'Error loading friends page', error });
    }
  });

  // Get friend request count for notification badge
  app.get('/api/friend-requests', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ count: 0 });
      }
      
      const userId = req.session.userId;
      
      // Count pending friend requests received by this user
      const count = await friendRequestRepo.count({
        where: { receiverId: userId, status: 'pending' }
      });
      
      res.json({ count });
    } catch (error) {
      console.error('Error getting friend request count:', error);
      res.status(500).json({ count: 0 });
    }
  });

  // Get user's tribes for Socket.io room joining
  app.get('/api/user/tribes', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ tribeIds: [], tripIds: [] });
      }
      
      const userId = req.session.userId;
      
      // Get tribes where user is a member
      const memberTribes = await tribeMemberRepo.find({
        where: { userId },
        relations: ['tribe']
      });
      const memberTribeIds = memberTribes.map((tm: any) => tm.tribe.id);
      console.log(`[/api/user/tribes] User ${userId} - Member tribes:`, memberTribeIds);
      
      // Get tribes where user is the creator
      const createdTribes = await tribeRepo.find({
        where: { creatorId: userId }
      });
      const createdTribeIds = createdTribes.map((t: any) => t.id);
      console.log(`[/api/user/tribes] User ${userId} - Created tribes:`, createdTribeIds);
      
      // Combine all tribe IDs
      const allTribeIds = [...new Set([...memberTribeIds, ...createdTribeIds])];
      console.log(`[/api/user/tribes] User ${userId} - All tribes combined:`, allTribeIds);
      
      // Get all trips from user's tribes
      let allTripIds: number[] = [];
      if (allTribeIds.length > 0) {
        const tripsInTribes = await tripRepo.find({
          where: { tribeId: In(allTribeIds) }
        });
        allTripIds.push(...tripsInTribes.map((t: any) => t.id));
        console.log(`[/api/user/tribes] User ${userId} - Trips in tribes:`, allTripIds);
      }
      
      // Add trips created by user
      const createdTrips = await tripRepo.find({
        where: { creatorId: userId }
      });
      const createdTripIds = createdTrips.map((t: any) => t.id);
      allTripIds.push(...createdTripIds);
      console.log(`[/api/user/tribes] User ${userId} - Created trips:`, createdTripIds, 'Total trips so far:', allTripIds);
      
      // Add trips where user is a participant
      const allTripsForParticipantCheck = await tripRepo.find({
        where: createdTrips.length > 0 || allTripIds.length > 0 
          ? { 
              id: In(allTripIds.length > 0 ? allTripIds : [0]),
              creatorId: userId
            }
          : {}
      });
      
      // Check participants field for any additional trips
      let participantTripIds: number[] = [];
      if (allTripIds.length < 100) { // Only do full scan if user doesn't have many trips
        const potentialTrips = await tripRepo.find({
          where: { isDeleted: false }
        });
        console.log(`[/api/user/tribes] User ${userId} - Checking participants in ${potentialTrips.length} trips...`);
        
        potentialTrips.forEach(trip => {
          if (!allTripIds.includes(trip.id) && trip.participants) {
            try {
              const participantIds = JSON.parse(trip.participants as string);
              if (Array.isArray(participantIds) && participantIds.includes(userId)) {
                allTripIds.push(trip.id);
                participantTripIds.push(trip.id);
              }
            } catch (e) {
              console.warn(`[/api/user/tribes] Failed to parse participants for trip ${trip.id}:`, e);
            }
          }
        });
        console.log(`[/api/user/tribes] User ${userId} - Trips where user is participant:`, participantTripIds);
      }
      
      const uniqueTripIds = [...new Set(allTripIds)];
      console.log(`[/api/user/tribes] User ${userId} - FINAL RESULT: ${allTribeIds.length} tribes, ${uniqueTripIds.length} trips`);
      
      res.json({ tribeIds: allTribeIds, tripIds: uniqueTripIds });
    } catch (error) {
      console.error('Error getting user tribes and trips:', error);
      res.status(500).json({ tribeIds: [], tripIds: [] });
    }
  });

  // DEBUG endpoint to show detailed tribe/trip information
  app.get('/api/debug/user-tribes-trips', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      
      const userId = req.session.userId;
      const user = await userRepo.findOne({ where: { id: userId } });
      
      // Get member tribes
      const memberTribes = await tribeMemberRepo.find({
        where: { userId },
        relations: ['tribe']
      });
      
      // Get created tribes
      const createdTribes = await tribeRepo.find({
        where: { creatorId: userId }
      });
      
      // Get all unique tribe IDs
      const memberTribeIds = memberTribes.map(tm => tm.tribe.id);
      const createdTribeIds = createdTribes.map(t => t.id);
      const allTribeIds = [...new Set([...memberTribeIds, ...createdTribeIds])];
      
      // Get all tribe data
      const allTribesData = allTribeIds.length > 0
        ? await tribeRepo.find({ where: { id: In(allTribeIds) } })
        : [];
      
      // Get all trips from tribes
      let tribeTrips: any[] = [];
      if (allTribeIds.length > 0) {
        tribeTrips = await tripRepo.find({ where: { tribeId: In(allTribeIds) } });
      }
      
      // Get created trips
      const createdTrips = await tripRepo.find({ where: { creatorId: userId } });
      
      // Get participant trips
      let participantTrips: any[] = [];
      const allTrips = await tripRepo.find({ where: { isDeleted: false } });
      
      allTrips.forEach(trip => {
        if (trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            if (Array.isArray(participantIds) && participantIds.includes(userId)) {
              // Check if not already in tribeTrips or createdTrips
              const inTribeTrips = tribeTrips.some(t => t.id === trip.id);
              const inCreatedTrips = createdTrips.some(t => t.id === trip.id);
              if (!inTribeTrips && !inCreatedTrips) {
                participantTrips.push(trip);
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      });
      
      res.json({
        userId,
        userName: user?.name,
        tribes: {
          memberTribeIds,
          memberTribes: memberTribes.map(tm => ({ id: tm.tribe.id, name: tm.tribe.name })),
          createdTribeIds,
          createdTribes: createdTribes.map(t => ({ id: t.id, name: t.name })),
          allTribeIds,
          allTribesData: allTribesData.map(t => ({ id: t.id, name: t.name, creatorId: t.creatorId }))
        },
        trips: {
          tribeTrips: tribeTrips.map(t => ({ id: t.id, name: t.name, tribeId: t.tribeId, creatorId: t.creatorId })),
          createdTrips: createdTrips.map(t => ({ id: t.id, name: t.name, tribeId: t.tribeId, creatorId: t.creatorId })),
          participantTrips: participantTrips.map(t => ({ id: t.id, name: t.name, tribeId: t.tribeId, creatorId: t.creatorId, participants: t.participants })),
          allTripsCount: allTrips.length
        }
      });
    } catch (error) {
      console.error('Error in debug endpoint:', error);
      res.status(500).json({ error: 'Debug endpoint error', message: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // DEBUG: Check if user is participant in trips from tribes they're not a member of
  app.get('/api/debug/orphaned-trip-participants', async (req, res) => {
    try {
      // For testing, allow if logged in OR use a test userId from query param
      let userId = req.session.userId;
      if (!userId && req.query.userId) {
        userId = parseInt(req.query.userId as string);
      }
      
      if (!userId) {
        return res.status(400).json({ error: 'No userId provided. Log in or pass ?userId=X' });
      }
      
      const user = await userRepo.findOne({ where: { id: userId } });
      console.log(`[DEBUG] Checking orphaned participants for user ${userId}`);
      
      // Get all tribes user is part of (member or creator)
      const memberTribes = await tribeMemberRepo.find({ where: { userId } });
      const memberTribeIds = memberTribes.map(tm => tm.tribeId);
      
      const createdTribes = await tribeRepo.find({ where: { creatorId: userId } });
      const createdTribeIds = createdTribes.map(t => t.id);
      
      const userTribesIds = [...new Set([...memberTribeIds, ...createdTribeIds])];
      
      // Get all trips where user is a participant
      const allTrips = await tripRepo.find({ where: { isDeleted: false } });
      
      const participantTripsInUnrelatedTribes: any[] = [];
      const validParticipantTrips: any[] = [];
      
      allTrips.forEach(trip => {
        if (trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            if (Array.isArray(participantIds) && participantIds.includes(userId)) {
              const tripData = {
                tripId: trip.id,
                tripName: trip.name,
                tribeId: trip.tribeId,
                creatorId: trip.creatorId,
                participants: participantIds
              };
              
              // Check if user is part of this trip's tribe
              if (userTribesIds.includes(trip.tribeId)) {
                validParticipantTrips.push(tripData);
              } else {
                // User is NOT a member of the tribe but IS in trip participants
                participantTripsInUnrelatedTribes.push({
                  ...tripData,
                  issue: `User ${userId} is participant in trip (${trip.id}) but NOT a member of tribe (${trip.tribeId})`
                });
              }
            }
          } catch (e) {
            console.warn(`[DEBUG] Failed to parse participants for trip ${trip.id}:`, e);
          }
        }
      });
      
      console.log(`[DEBUG] User ${userId}: ${validParticipantTrips.length} valid, ${participantTripsInUnrelatedTribes.length} orphaned`);
      
      res.json({
        userId,
        userName: user?.name,
        userTribesIds,
        summary: {
          totalTribesUserIsPartOf: userTribesIds.length,
          totalValidParticipantTrips: validParticipantTrips.length,
          totalOrphanedParticipantTrips: participantTripsInUnrelatedTribes.length
        },
        validParticipantTrips,
        participantTripsInUnrelatedTribes,
        dataIntegrityIssue: participantTripsInUnrelatedTribes.length > 0
      });
    } catch (error) {
      console.error('[DEBUG] Error in orphaned participant check:', error);
      res.status(500).json({ error: 'Debug endpoint error', message: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // DEBUG: Check system-wide data integrity (PUBLIC - for debugging)
  app.get('/api/debug/system-orphaned-participants', async (req, res) => {
    try {
      console.log('[DEBUG] system-orphaned-participants endpoint called');
      
      // Get all trips with participants
      const allTrips = await tripRepo.find({ where: { isDeleted: false } });
      console.log(`[DEBUG] Found ${allTrips.length} trips to check`);
      
      // For each trip, check if participants are actually tribe members
      const dataIntegrityIssues: any[] = [];
      
      for (const trip of allTrips) {
        if (trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            
            if (Array.isArray(participantIds) && participantIds.length > 0) {
              // Get all tribe members
              const tribeMembers = await tribeMemberRepo.find({
                where: { tribeId: trip.tribeId }
              });
              const tribeMemberIds = tribeMembers.map(tm => tm.userId);
              
              // Find orphaned participants
              participantIds.forEach(participantId => {
                const isTribeMember = tribeMemberIds.includes(participantId);
                const isCreator = participantId === trip.creatorId;
                
                if (!isTribeMember && !isCreator) {
                  dataIntegrityIssues.push({
                    tripId: trip.id,
                    tripName: trip.name,
                    tribeId: trip.tribeId,
                    tripCreatorId: trip.creatorId,
                    participantUserId: participantId,
                    isCreator,
                    isTribeMember,
                    issue: `User ${participantId} is in trip(${trip.id}) participants but is NOT a tribe(${trip.tribeId}) member and NOT the trip creator`
                  });
                }
              });
            }
          } catch (e) {
            console.warn(`[DEBUG] Failed to parse participants for trip ${trip.id}:`, e);
          }
        }
      }
      
      console.log(`[DEBUG] Found ${dataIntegrityIssues.length} orphaned participants`);
      
      res.json({
        totalTripsChecked: allTrips.length,
        dataIntegrityIssuesFound: dataIntegrityIssues.length,
        issues: dataIntegrityIssues
      });
    } catch (error) {
      console.error('[DEBUG] Error in system orphaned participant check:', error);
      res.status(500).json({ error: 'Debug endpoint error', message: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // MAINTENANCE: Clean up orphaned trip participants (runs system-wide cleanup)
  app.post('/api/maintenance/cleanup-orphaned-participants', async (req, res) => {
    try {
      console.log('[MAINTENANCE] Starting cleanup of orphaned trip participants...');
      
      // Get all trips
      const allTrips = await tripRepo.find({ where: { isDeleted: false } });
      
      let totalIssues = 0;
      let totalCleaned = 0;
      const cleanupLog: any[] = [];
      
      for (const trip of allTrips) {
        if (!trip.participants) continue;
        
        try {
          const participantIds: number[] = JSON.parse(trip.participants);
          
          if (!Array.isArray(participantIds) || participantIds.length === 0) continue;
          
          // Get all tribe members
          const tribeMembers = await tribeMemberRepo.find({
            where: { tribeId: trip.tribeId }
          });
          const tribeMemberIds = tribeMembers.map(tm => tm.userId);
          
          // Filter: Keep only valid participants (tribe members or trip creator)
          const validParticipants = participantIds.filter(participantId => {
            const isTribeMember = tribeMemberIds.includes(participantId);
            const isCreator = participantId === trip.creatorId;
            return isTribeMember || isCreator;
          });
          
          // If different, update the trip
          if (validParticipants.length !== participantIds.length) {
            const removedCount = participantIds.length - validParticipants.length;
            const removedIds = participantIds.filter(id => !validParticipants.includes(id));
            
            trip.participants = JSON.stringify(validParticipants);
            await tripRepo.save(trip);
            
            totalIssues += removedCount;
            totalCleaned++;
            
            cleanupLog.push({
              tripId: trip.id,
              tripName: trip.name,
              tribeId: trip.tribeId,
              removedCount,
              removedUserIds: removedIds
            });
            
            console.log(`[MAINTENANCE] Trip ${trip.id}: Removed ${removedCount} orphaned participants`);
          }
        } catch (e) {
          console.warn(`[MAINTENANCE] Failed to process trip ${trip.id}:`, e);
        }
      }
      
      console.log(`[MAINTENANCE] Cleanup complete: Found ${totalIssues} orphaned participants in ${totalCleaned} trips`);
      
      res.json({
        success: true,
        summary: {
          totalTripsProcessed: allTrips.length,
          tripsWithOrphanedParticipants: totalCleaned,
          totalOrphanedParticipantsRemoved: totalIssues
        },
        cleanupLog
      });
    } catch (error) {
      console.error('[MAINTENANCE] Error during cleanup:', error);
      res.status(500).json({ error: 'Cleanup failed', message: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // Send friend request
  app.post('/send-friend-request', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }
      
      const senderId = req.session.userId;
      const { receiverId } = req.body;
      
      console.debug('=== SEND FRIEND REQUEST ===');
      console.debug('senderId:', senderId, 'type:', typeof senderId);
      console.debug('receiverId:', receiverId, 'type:', typeof receiverId);
      console.debug('Body:', JSON.stringify(req.body));
      
      // Validate receiverId - parse as number if string
      let receiverIdNum = receiverId;
      if (typeof receiverId === 'string') {
        receiverIdNum = parseInt(receiverId, 10);
        console.debug('Parsed receiverId from string to number:', receiverIdNum);
      }
      
      if (!receiverIdNum || receiverIdNum === senderId) {
        console.error('Invalid receiver - receiverId:', receiverIdNum, 'senderId:', senderId);
        return res.status(400).json({ success: false, error: 'Invalid receiver' });
      }
      
      // Verify both users exist
      const sender = await userRepo.findOne({ where: { id: senderId } });
      const receiver = await userRepo.findOne({ where: { id: receiverIdNum } });
      console.debug('Sender exists:', !!sender, 'name:', sender?.name);
      console.debug('Receiver exists:', !!receiver, 'name:', receiver?.name);
      
      if (!receiver) {
        console.error('Receiver not found');
        return res.status(400).json({ success: false, error: 'Receiver not found' });
      }
      
      // Check if already friends
      const isFriend = await friendRepo.findOne({
        where: [
          { userId1: senderId, userId2: receiverIdNum },
          { userId1: receiverIdNum, userId2: senderId }
        ]
      });
      
      if (isFriend) {
        console.error('Already friends');
        return res.status(400).json({ success: false, error: 'Already friends' });
      }
      
      // Check for any existing request between the two users (either direction)
      let existingRequest = await friendRequestRepo.findOne({
        where: [
          { senderId, receiverId: receiverIdNum },
          { senderId: receiverIdNum, receiverId: senderId }
        ]
      });

      if (existingRequest) {
        // Update the existing entry
        existingRequest.senderId = senderId;
        existingRequest.receiverId = receiverIdNum;
        existingRequest.status = 'pending';
        existingRequest.updatedAt = new Date();
        const savedRequest = await friendRequestRepo.save(existingRequest);
        console.debug('Updated FriendRequest:', savedRequest);
        res.json({ success: true, message: 'Friend request sent (updated)', requestId: savedRequest.id, receiverId: receiverIdNum });
      } else {
        // Create new entry
        const friendRequest = new FriendRequest();
        friendRequest.senderId = senderId;
        friendRequest.receiverId = receiverIdNum;
        friendRequest.status = 'pending';
        friendRequest.updatedAt = new Date();
        const savedRequest = await friendRequestRepo.save(friendRequest);
        console.debug('Created FriendRequest:', savedRequest);
        res.json({ success: true, message: 'Friend request sent', requestId: savedRequest.id, receiverId: receiverIdNum });
      }
    } catch (error) {
      console.error('ERROR in send-friend-request:', error);
      res.status(500).json({ success: false, error: 'Server error: ' + (error as Error).message });
    }
  });

  // Accept friend request
  app.post('/accept-friend-request', async (req, res) => {
    try {
      if (!req.session.loggedIn) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }
      
      const userId = req.session.userId;
      const { requestId } = req.body;
      
      const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });
      
      if (!friendRequest || friendRequest.receiverId !== userId) {
        return res.status(403).json({ success: false, error: 'Invalid request' });
      }
      
      // Update request status to accepted
      friendRequest.status = 'accepted';
      await friendRequestRepo.save(friendRequest);
      
      // Create bidirectional friend relationship
      const friend = new Friend();
      friend.userId1 = friendRequest.senderId;
      friend.userId2 = friendRequest.receiverId;
      
      await friendRepo.save(friend);
      res.json({ success: true, message: 'Friend request accepted' });
    } catch (error) {
      console.error('Error accepting friend request:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Reject friend request
  app.post('/reject-friend-request', async (req, res) => {
    try {
      if (!req.session.loggedIn) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }
      
      const userId = req.session.userId;
      const { requestId } = req.body;
      
      const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });
      
      if (!friendRequest || friendRequest.receiverId !== userId) {
        return res.status(403).json({ success: false, error: 'Invalid request' });
      }
      
      // Update request status to rejected
      friendRequest.status = 'rejected';
      await friendRequestRepo.save(friendRequest);
      
      res.json({ success: true, message: 'Friend request rejected' });
    } catch (error) {
      console.error('Error rejecting friend request:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Remove friend
  app.post('/remove-friend', async (req, res) => {
    try {
      if (!req.session.loggedIn) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }
      
      const userId = req.session.userId;
      const { friendId } = req.body;
      
      // Find and delete the friend relationship
      await friendRepo.delete([
        { userId1: userId, userId2: friendId },
        { userId1: friendId, userId2: userId }
      ]);
      
      res.json({ success: true, message: 'Friend removed' });
    } catch (error) {
      console.error('Error removing friend:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Delete sent friend request
  app.post('/delete-sent-request', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }
      
      const userId = req.session.userId;
      const { requestId } = req.body;
      
      const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });
      
      if (!friendRequest || friendRequest.senderId !== userId) {
        return res.status(403).json({ success: false, error: 'Invalid request' });
      }
      
      // Delete the friend request
      await friendRequestRepo.delete(requestId);
      
      res.json({ success: true, message: 'Request deleted' });
    } catch (error) {
      console.error('Error deleting sent request:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Batch remove friends
  app.post('/batch-remove-friends', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }

      const userId = req.session.userId;
      const { friendIds } = req.body;

      if (!Array.isArray(friendIds) || friendIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid friendIds' });
      }

      for (const friendId of friendIds) {
        await friendRepo.delete([
          { userId1: userId, userId2: friendId },
          { userId1: friendId, userId2: userId }
        ]);
      }

      res.json({ success: true, message: 'Friends removed successfully' });
    } catch (error) {
      console.error('Error batch removing friends:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Batch accept requests
  app.post('/batch-accept-requests', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }

      const userId = req.session.userId;
      const { requestIds } = req.body;

      if (!Array.isArray(requestIds) || requestIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid requestIds' });
      }

      for (const requestId of requestIds) {
        const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });

        if (friendRequest && friendRequest.receiverId === userId) {
          const newFriend = new Friend();
          newFriend.userId1 = friendRequest.senderId;
          newFriend.userId2 = friendRequest.receiverId;
          await friendRepo.save(newFriend);

          await friendRequestRepo.delete(requestId);
        }
      }

      res.json({ success: true, message: 'Requests accepted successfully' });
    } catch (error) {
      console.error('Error batch accepting requests:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Batch reject requests
  app.post('/batch-reject-requests', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }

      const userId = req.session.userId;
      const { requestIds } = req.body;

      if (!Array.isArray(requestIds) || requestIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid requestIds' });
      }

      for (const requestId of requestIds) {
        const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });

        if (friendRequest && friendRequest.receiverId === userId) {
          await friendRequestRepo.delete(requestId);
        }
      }

      res.json({ success: true, message: 'Requests rejected successfully' });
    } catch (error) {
      console.error('Error batch rejecting requests:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Batch delete sent requests
  app.post('/batch-delete-sent-requests', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }

      const userId = req.session.userId;
      const { requestIds } = req.body;

      if (!Array.isArray(requestIds) || requestIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid requestIds' });
      }

      for (const requestId of requestIds) {
        const friendRequest = await friendRequestRepo.findOne({ where: { id: requestId } });

        if (friendRequest && friendRequest.senderId === userId) {
          await friendRequestRepo.delete(requestId);
        }
      }

      res.json({ success: true, message: 'Requests deleted successfully' });
    } catch (error) {
      console.error('Error batch deleting sent requests:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Batch send requests
  app.post('/batch-send-requests', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false, error: 'Not authenticated' });
      }

      const userId = req.session.userId;
      const { userIds } = req.body;

      if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid userIds' });
      }

      for (const receiverId of userIds) {
        if (receiverId === userId) continue;

        const existingRequest = await friendRequestRepo.findOne({
          where: [
            { senderId: userId, receiverId },
            { senderId: receiverId, receiverId: userId }
          ]
        });

        if (!existingRequest) {
          const newRequest = new FriendRequest();
          newRequest.senderId = userId;
          newRequest.receiverId = receiverId;
          await friendRequestRepo.save(newRequest);
        }
      }

      res.json({ success: true, message: 'Requests sent successfully' });
    } catch (error) {
      console.error('Error batch sending requests:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Chat routes
  app.get('/chat', async (req, res) => {
    if (!req.session.loggedIn || !req.session.userId) {
      return res.redirect('/');
    }
    
    try {
      const userId = req.session.userId;
      console.log(`[/chat] Loading chat page for user ${userId}`);
      
      const user = await userRepo.findOne({ where: { id: userId } });
      
      if (!user) {
        return res.status(404).render('error', { message: 'User not found' });
      }
      
      // Get friends using Friend entity (same logic as friends page)
      const friendRecords = await friendRepo.find({
        where: [
          { userId1: userId },
          { userId2: userId }
        ],
        relations: ['user1', 'user2']
      });

      // Extract friend IDs from both directions
      const friendIds = friendRecords.map(f => f.userId1 === userId ? f.userId2 : f.userId1);
      console.log(`[/chat] Found ${friendIds.length} friends for user ${userId}`);
      
      // Fetch the actual user objects
      const friends = friendIds.length > 0
        ? await userRepo.find({ where: { id: In(friendIds) } })
        : [];

      // Get tribes - both where user is member AND where user is creator
      const tribeMemberships = await tribeMemberRepo.find({ 
        where: { userId },
        relations: ['tribe']
      });
      
      const memberTribeIds = tribeMemberships.map((tm: any) => tm.tribe.id);
      console.log(`[/chat] User ${userId} - Member tribes:`, memberTribeIds);
      
      const createdTribes = await tribeRepo.find({ where: { creatorId: userId } });
      const createdTribeIds = createdTribes.map(t => t.id);
      console.log(`[/chat] User ${userId} - Created tribes:`, createdTribeIds);
      
      // Combine tribe IDs and remove duplicates
      const uniqueTribeIds = Array.from(new Set([...memberTribeIds, ...createdTribeIds]));
      console.log(`[/chat] User ${userId} - All tribes:`, uniqueTribeIds);
      
      // Get all tribes
      const allTribes = uniqueTribeIds.length > 0
        ? await tribeRepo.find({ where: { id: In(uniqueTribeIds) } })
        : [];
      
      const tribes = allTribes.map((t: any) => ({
        id: t.id,
        name: t.name,
        type: 'tribe'
      }));

      // Get trips - comprehensive approach
      const tripIdSet = new Set<number>();
      const tripsArray: any[] = [];
      
      // 1. Get trips from user's tribes (both member and created)
      let tribeTrips: Trip[] = [];
      if (uniqueTribeIds.length > 0) {
        tribeTrips = await tripRepo.find({ where: { tribeId: In(uniqueTribeIds) } });
      }
      console.log(`[/chat] User ${userId} - Trips in tribes:`, tribeTrips.map(t => t.id));
      
      tribeTrips.forEach(trip => {
        if (!tripIdSet.has(trip.id)) {
          tripIdSet.add(trip.id);
          tripsArray.push(trip);
        }
      });
      
      // 2. Get trips created by user
      const createdTrips = await tripRepo.find({ where: { creatorId: userId } });
      console.log(`[/chat] User ${userId} - Created trips:`, createdTrips.map(t => t.id));
      
      createdTrips.forEach(trip => {
        if (!tripIdSet.has(trip.id)) {
          tripIdSet.add(trip.id);
          tripsArray.push(trip);
        }
      });
      
      // 3. Check participants field for trips where user is a participant
      const allTripsInSystem = await tripRepo.find();
      console.log(`[/chat] Checking participants in ${allTripsInSystem.length} trips...`);
      
      let participantTripsCount = 0;
      allTripsInSystem.forEach(trip => {
        if (!tripIdSet.has(trip.id) && trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            if (Array.isArray(participantIds) && participantIds.includes(userId)) {
              tripIdSet.add(trip.id);
              tripsArray.push(trip);
              participantTripsCount++;
            }
          } catch (e) {
            console.warn(`[/chat] Failed to parse participants for trip ${trip.id}:`, e);
          }
        }
      });
      console.log(`[/chat] User ${userId} - Found as participant in ${participantTripsCount} trips`);

      const tripsData = tripsArray.map((trip: any) => ({
        id: trip.id,
        name: trip.name,
        type: 'trip'
      }));
      
      console.log(`[/chat] User ${userId} - FINAL: ${uniqueTribeIds.length} tribes, ${tripsData.length} trips`);
      
      res.render('chat', { 
        user, 
        friends,
        tribes,
        trips: tripsData,
        firebaseEnabled: res.locals.firebaseEnabled,
        firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
      });
    } catch (error) {
      console.error('Error loading chat:', error);
      res.status(500).render('error', { message: 'Error loading chat', error });
    }
  });

  app.get('/chat/:userId', async (req, res) => {
    if (!req.session.loggedIn || !req.session.userId) {
      return res.redirect('/');
    }
    
    try {
      const loggedInUserId = req.session.userId;
      const selectedUserId = parseInt(req.params.userId);
      
      console.log('=== CHAT-WITH ROUTE ===');
      console.log('Logged in user:', loggedInUserId);
      console.log('Selected user:', selectedUserId);
      
      const user = await userRepo.findOne({ where: { id: loggedInUserId } });
      const selectedUser = await userRepo.findOne({ where: { id: selectedUserId } });
      
      console.log('User found:', user?.name);
      console.log('Selected user found:', selectedUser?.name);
      
      if (!selectedUser) {
        return res.status(404).render('error', { message: 'User not found' });
      }
      
      // Get all messages between these two users
      const messages = await messageRepo.find({
        where: [
          { senderId: loggedInUserId, receiverId: selectedUserId },
          { senderId: selectedUserId, receiverId: loggedInUserId }
        ],
        order: { createdAt: 'ASC' }
      });
      
      console.log('Messages found:', messages.length);
      console.log('=== RENDERING CHAT-WITH PAGE ===');
      
      res.render('chat-with', { 
        user, 
        selectedUser, 
        messages,
        firebaseEnabled: res.locals.firebaseEnabled,
        firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
      });
    } catch (error) {
      console.error('Error loading chat:', error);
      res.status(500).render('error', { message: 'Error loading chat' });
    }
  });

  // Group chat route (tribe or trip)
  app.get('/chat/group/:groupType/:groupId', async (req, res) => {
    if (!req.session.loggedIn || !req.session.userId) {
      return res.redirect('/');
    }
    
    try {
      const userId = req.session.userId;
      const { groupType, groupId } = req.params;
      const groupIdNum = parseInt(groupId);
      
      const user = await userRepo.findOne({ where: { id: userId } });
      
      let group: any;
      let messages: any[];
      let groupMemberCount = 0;
      
      if (groupType === 'tribe') {
        group = await tribeRepo.findOne({ where: { id: groupIdNum } });
        if (!group) {
          return res.status(404).render('error', { message: 'Tribe not found' });
        }
        
        // Check if user is a member OR is the creator
        const membership = await tribeMemberRepo.findOne({ 
          where: { userId: Number(userId), tribeId: groupIdNum } 
        });
        const isCreator = group.creatorId === Number(userId);
        console.log(`[/chat/group/tribe] userId=${userId}, tribe.creatorId=${group.creatorId}, isMember=${!!membership}, isCreator=${isCreator}`);
        
        // If user is creator but not yet a member, add them
        if (isCreator && !membership) {
          const newMember = new TribeMember();
          newMember.tribeId = groupIdNum;
          newMember.userId = Number(userId);
          await tribeMemberRepo.save(newMember);
          console.log(`[/chat/group/tribe] Auto-added creator ${userId} to tribe ${groupIdNum}`);
        }
        
        if (!membership && !isCreator) {
          return res.status(403).render('error', { 
            message: `You are not a member of this tribe (User:${userId}, Creator:${group.creatorId})` 
          });
        }
        
        messages = await messageRepo.find({
          where: { tribeId: groupIdNum },
          relations: ['sender'],
          order: { createdAt: 'ASC' }
        });

        groupMemberCount = await tribeMemberRepo.count({ where: { tribeId: groupIdNum } });
      } else if (groupType === 'trip') {
        group = await tripRepo.findOne({ where: { id: groupIdNum }, relations: ['tribe'] });
        if (!group) {
          return res.status(404).render('error', { message: 'Trip not found' });
        }
        
        // Check if user is a member of the tribe OR is the creator of the tribe
        if (group.tribe) {
          const membership = await tribeMemberRepo.findOne({ 
            where: { userId: Number(userId), tribeId: group.tribe.id } 
          });
          const isCreator = group.tribe.creatorId === Number(userId);
          
          // If user is creator but not yet a member, add them
          if (isCreator && !membership) {
            const newMember = new TribeMember();
            newMember.tribeId = group.tribe.id;
            newMember.userId = Number(userId);
            await tribeMemberRepo.save(newMember);
            console.log(`[/chat/group/trip] Auto-added tribe creator ${userId} to tribe ${group.tribe.id}`);
          }
          
          if (!membership && !isCreator) {
            return res.status(403).render('error', { 
              message: `You are not a member of this trip's tribe (User:${userId}, Creator:${group.tribe.creatorId})` 
            });
          }
        }
        
        messages = await messageRepo.find({
          where: { tripId: groupIdNum },
          relations: ['sender'],
          order: { createdAt: 'ASC' }
        });

        let participants: number[] = [];
        if (Array.isArray(group.participants)) {
          participants = group.participants as number[];
        } else if (group.participants) {
          try {
            participants = JSON.parse(group.participants as any) || [];
          } catch {
            participants = [];
          }
        }

        if (participants.length > 0) {
          groupMemberCount = participants.length;
        } else if (group.tribe) {
          groupMemberCount = await tribeMemberRepo.count({ where: { tribeId: group.tribe.id } });
        }
      } else {
        return res.status(400).render('error', { message: 'Invalid group type' });
      }
      
      res.render('group-chat', { 
        user,
        group,
        groupType,
        groupId: groupIdNum,
        messages,
        groupMemberCount,
        firebaseEnabled: res.locals.firebaseEnabled,
        firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
      });
    } catch (error) {
      console.error('Error loading group chat:', error);
      res.status(500).render('error', { message: 'Error loading group chat', error });
    }
  });

  // API endpoint to fetch messages
  app.get('/api/messages/:userId', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false });
      }
      
      const loggedInUserId = req.session.userId;
      const selectedUserId = parseInt(req.params.userId);
      
      const messages = await messageRepo.find({
        where: [
          { senderId: loggedInUserId, receiverId: selectedUserId },
          { senderId: selectedUserId, receiverId: loggedInUserId }
        ],
        order: { createdAt: 'ASC' }
      });
      
      res.json({ success: true, messages });
    } catch (error) {
      console.error('Error fetching messages:', error);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  app.get('/api/chat-last-messages', async (req, res) => {
    try {
      if (!req.session.loggedIn || !req.session.userId) {
        return res.status(401).json({ success: false });
      }

      const userId = req.session.userId;
      const lastMessages: { [key: string]: { timestamp: string; content: string } } = {};

      const directMessages = await messageRepo.find({
        where: [
          { senderId: userId, receiverId: Not(IsNull()), tribeId: IsNull(), tripId: IsNull() },
          { receiverId: userId, tribeId: IsNull(), tripId: IsNull() }
        ]
      });

      directMessages.forEach(msg => {
        const otherId = msg.senderId === userId ? msg.receiverId : msg.senderId;
        if (!otherId) return;
        const chatId = String(otherId);
        const timestamp = msg.createdAt ? msg.createdAt.toISOString() : '';
        if (!lastMessages[chatId] || (timestamp && timestamp > lastMessages[chatId].timestamp)) {
          lastMessages[chatId] = { timestamp, content: msg.content || '' };
        }
      });

      // Get tribes - both where user is member AND where user is creator
      const userTribes = await tribeMemberRepo.find({
        where: { userId: userId },
        relations: ['tribe']
      });
      const memberTribeIds = userTribes.map(member => member.tribeId);
      
      const createdTribes = await tribeRepo.find({ where: { creatorId: userId } });
      const createdTribeIds = createdTribes.map(t => t.id);
      
      // Combine tribe IDs and remove duplicates
      const uniqueTribeIds = Array.from(new Set([...memberTribeIds, ...createdTribeIds]));

      if (uniqueTribeIds.length > 0) {
        const tribeMessages = await messageRepo.find({
          where: { tribeId: In(uniqueTribeIds) }
        });
        tribeMessages.forEach(msg => {
          if (!msg.tribeId) return;
          const chatId = `tribe_${msg.tribeId}`;
          const timestamp = msg.createdAt ? msg.createdAt.toISOString() : '';
          if (!lastMessages[chatId] || (timestamp && timestamp > lastMessages[chatId].timestamp)) {
            lastMessages[chatId] = { timestamp, content: msg.content || '' };
          }
        });
      }

      // Get trips comprehensively
      const tripIdSet = new Set<number>();
      const tripsArray: Trip[] = [];
      
      // 1. Get trips from user's tribes (both member and created)
      let tribeTrips: Trip[] = [];
      if (uniqueTribeIds.length > 0) {
        tribeTrips = await tripRepo.find({ where: { tribeId: In(uniqueTribeIds) } });
      }
      
      tribeTrips.forEach(trip => {
        if (!tripIdSet.has(trip.id)) {
          tripIdSet.add(trip.id);
          tripsArray.push(trip);
        }
      });
      
      // 2. Get trips created by user
      const createdTrips = await tripRepo.find({ where: { creatorId: userId } });
      createdTrips.forEach(trip => {
        if (!tripIdSet.has(trip.id)) {
          tripIdSet.add(trip.id);
          tripsArray.push(trip);
        }
      });
      
      // 3. Check participants field for trips where user is a participant
      const allTripsInSystem = await tripRepo.find();
      allTripsInSystem.forEach(trip => {
        if (!tripIdSet.has(trip.id) && trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            if (Array.isArray(participantIds) && participantIds.includes(userId)) {
              tripIdSet.add(trip.id);
              tripsArray.push(trip);
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      });

      const tripIds = Array.from(tripIdSet);

      let tripMessages: Message[] = [];
      if (tripIds.length > 0) {
        tripMessages = await messageRepo.find({
          where: { tripId: In(tripIds) }
        });
      }

      tripMessages.forEach(msg => {
        if (!msg.tripId) return;
        const chatId = `trip_${msg.tripId}`;
        const timestamp = msg.createdAt ? msg.createdAt.toISOString() : '';
        if (!lastMessages[chatId] || (timestamp && timestamp > lastMessages[chatId].timestamp)) {
          lastMessages[chatId] = { timestamp, content: msg.content || '' };
        }
      });

      res.json({ success: true, lastMessages });
    } catch (error) {
      console.error('Error fetching chat last messages:', error);
      res.status(500).json({ success: false });
    }
  });

  app.post('/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      const user = await userRepo.findOne({ where: { email } });
      if (user && user.password === password) {
        req.session.loggedIn = true;
        req.session.userName = user.name;
        req.session.userId = user.id;
        req.session.profilePhotoUrl = user.profilePhotoUrl;
        res.redirect('/menu');
      } else {
        res.render('login', { 
          message: 'Invalid credentials', 
          firebaseEnabled: res.locals.firebaseEnabled,
          firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
        });
      }
    } catch (error: any) {
      console.error('Login error:', error.message);
      res.render('login', { 
        message: 'Database connection error. Please try again later.', 
        firebaseEnabled: res.locals.firebaseEnabled,
        firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
      });
    }
  });

  // Firebase Sign-In Endpoint
  app.post('/auth/firebase-login', async (req, res) => {
    try {
      const { idToken } = req.body;
      
      if (!idToken) {
        return res.status(400).json({ success: false, message: 'Missing ID token' });
      }

      // Decode JWT to get user info (without verification for now)
      // In production, you should verify the token with Firebase Admin SDK
      let decodedToken: any;
      try {
        const parts = idToken.split('.');
        if (parts.length !== 3) {
          throw new Error('Invalid token format');
        }
        
        // Decode the payload (second part)
        const payload = parts[1];
        const decoded = Buffer.from(payload, 'base64').toString('utf-8');
        decodedToken = JSON.parse(decoded);
      } catch (error: any) {
        console.error('Error decoding JWT:', error);
        return res.status(400).json({ success: false, message: 'Invalid token format' });
      }

      const email = decodedToken.email;
      const name = decodedToken.name || decodedToken.email.split('@')[0];
      
      if (!email) {
        return res.status(400).json({ success: false, message: 'No email in token' });
      }

      // Find or create user
      let user = await userRepo.findOne({ where: { email } });
      
      if (!user) {
        // Create new user from Firebase
        user = new User();
        user.email = email;
        user.name = name;
        user.password = 'firebase-auth'; // Firebase-authenticated users don't have passwords
        user.isEmailVerified = true; // Firebase emails are pre-verified
        
        try {
          await userRepo.save(user);
          console.log(`New Firebase user created: ${email}`);
        } catch (error: any) {
          console.error('Error creating Firebase user:', error);
          return res.status(500).json({ success: false, message: 'Failed to create user' });
        }
      }

      // Set session
      req.session.loggedIn = true;
      req.session.userName = user.name;
      req.session.userId = user.id;
      req.session.profilePhotoUrl = user.profilePhotoUrl;

      return res.json({ 
        success: true, 
        message: 'Login successful',
        redirectUrl: '/menu'
      });
    } catch (error: any) {
      console.error('Firebase login error:', error);
      res.status(500).json({ success: false, message: 'Login failed' });
    }
  });

  app.post('/signup', async (req, res) => {
    const { name, email, phoneNumber, password, confirmPassword } = req.body;
    
    // Validate inputs
    if (!name || !email || !password || !confirmPassword) {
      return res.json({ success: false, message: 'Please fill in all fields' });
    }
    
    if (password !== confirmPassword) {
      return res.json({ success: false, message: 'Passwords do not match' });
    }
    
    // Check if user already exists
    const existingUser = await userRepo.findOne({ where: { email } });
    if (existingUser) {
      return res.json({ success: false, message: 'Email already registered. Please login.' });
    }
    
    // Generate OTP
    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
    
    // Create new user
    const user = new User();
    user.name = name;
    user.email = email;
    user.phoneNumber = phoneNumber || undefined;
    user.password = password;
    user.emailOtp = otp;
    user.otpExpiry = otpExpiry;
    user.isEmailVerified = false;
    
    try {
      await userRepo.save(user);
      
      // Send OTP via Email
      const sent = await sendEmailOTP(email, otp);
      
      if (sent) {
        res.json({ 
          success: true, 
          message: 'Account created! Please check your email for verification code.' 
        });
      } else {
        res.json({ 
          success: true, 
          message: 'Account created! (Note: Email failed - check email configuration)' 
        });
      }
    } catch (error: any) {
      console.error('Error creating account:', error);
      res.json({ success: false, message: 'Error creating account. Please try again.' });
    }
  });

  // Verify OTP endpoint
  app.post('/verify-otp', async (req, res) => {
    const { email, otp } = req.body;
    
    const user = await userRepo.findOne({ where: { email } });
    
    if (!user) {
      return res.render('login', { message: 'User not found', firebaseEnabled: res.locals.firebaseEnabled });
    }
    
    if (validateOTP(otp, user.emailOtp || '', user.otpExpiry || new Date())) {
      // OTP is valid - mark user as verified and log them in
      user.isEmailVerified = true;
      user.emailOtp = undefined as any;
      user.otpExpiry = undefined as any;
      await userRepo.save(user);
      
      req.session.loggedIn = true;
      req.session.userName = user.name;
      req.session.userId = user.id;
      
      res.redirect('/menu');
    } else {
      res.render('login', { message: 'Invalid or expired OTP code', firebaseEnabled: res.locals.firebaseEnabled });
    }
  });

  // Resend OTP endpoint
  app.post('/resend-otp', async (req, res) => {
    const { email } = req.body;
    
    const user = await userRepo.findOne({ where: { email } });
    
    if (!user) {
      return res.json({ success: false, message: 'User not found' });
    }
    
    // Generate new OTP
    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    
    user.emailOtp = otp;
    user.otpExpiry = otpExpiry;
    await userRepo.save(user);
    
    // Send OTP via Email
    const sent = await sendEmailOTP(email, otp);
    
    if (sent) {
      res.json({ success: true, message: 'New OTP sent to your WhatsApp!' });
    } else {
      res.json({ success: false, message: 'Error sending OTP. Please try again.' });
    }
  });

  app.get('/menu', (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = req.session.userName;
    res.render('menu', { userName: currentUser, user: currentUser });
  });

  app.get('/stories', (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.render('stories');
  });

  app.get('/forum', (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.render('forum');
  });

  // Admin route: Clean duplicate users (one-time use)
  app.get('/admin/cleanup-duplicates', async (req, res) => {
    try {
      const allUsers = await userRepo.find();
      
      // Group users by name (case-insensitive)
      const usersByName = new Map<string, User[]>();
      allUsers.forEach(user => {
        const nameLower = user.name.toLowerCase();
        if (!usersByName.has(nameLower)) {
          usersByName.set(nameLower, []);
        }
        usersByName.get(nameLower)!.push(user);
      });
      
      // Find duplicates and delete them (keep the first one)
      const deletedUsers: any[] = [];
      for (const [name, users] of usersByName) {
        if (users.length > 1) {
          // Sort by ID to keep the first one
          users.sort((a, b) => a.id! - b.id!);
          const toKeep = users[0];
          const toDelete = users.slice(1);
          
          for (const user of toDelete) {
            // Delete user's tribe memberships
            await tribeMemberRepo.delete({ userId: user.id });
            
            // Delete user's expenses (as payer)
            await expenseRepo.delete({ payerId: user.id });
            
            // Delete the user
            await userRepo.delete({ id: user.id });
            
            deletedUsers.push({
              id: user.id,
              name: user.name,
              email: user.email,
              keptId: toKeep.id
            });
          }
        }
      }
      
      res.json({
        success: true,
        message: `Cleaned up ${deletedUsers.length} duplicate users`,
        deletedUsers,
        totalRemaining: allUsers.length - deletedUsers.length
      });
    } catch (error: any) {
      console.error('Error cleaning duplicates:', error);
      res.status(500).json({
        success: false,
        message: 'Error cleaning duplicates',
        error: error.message
      });
    }
  });

  // SOS page route
  app.get('/sos', (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.render('sos', { 
      loggedIn: req.session.loggedIn,
      userId: req.session.userId 
    });
  });

  // Profile page route
  app.get('/profile', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    
    try {
      const userId = req.session.userId;
      const user = await userRepo.findOne({ where: { id: userId } });
      
      if (!user) {
        return res.redirect('/');
      }

      // Get friends count using Friend entity
      const friendRecords = await friendRepo.find({
        where: [
          { userId1: userId },
          { userId2: userId }
        ]
      });
      const friendsCount = friendRecords.length;

      // Get tribes count
      const tribesData = await tribeMemberRepo.find({ where: { userId } });
      const tribesCount = tribesData.length;

      // Get trips count (completed trips - where end date is before today)
      const tribeIds = tribesData.map((tm: any) => tm.tribeId);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      let allTrips: Trip[] = [];
      if (tribeIds.length > 0) {
        allTrips = await tripRepo.find({ where: { tribeId: In(tribeIds) } });
      }
      
      const parseDate = (dateStr: string): Date | null => parseDateInput(dateStr);
      
      // Count completed trips (end date < today)
      const tripsCount = allTrips.filter(trip => {
        const endDate = parseDate(trip.endDate);
        return endDate && endDate < today;
      }).length;

      // Count active trips (start date <= today AND end date >= today)
      const activeTripsCount = allTrips.filter(trip => {
        const startDate = parseDate(trip.startDate);
        const endDate = parseDate(trip.endDate);
        return startDate && endDate && startDate <= today && endDate >= today;
      }).length;
      
      res.render('profile', {
        loggedIn: true,
        userId: user.id,
        editMode: false,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber || '',
          createdAt: user.createdAt,
          isEmailVerified: user.isEmailVerified,
          profilePhotoUrl: user.profilePhotoUrl,
          dateOfBirth: formatDateOfBirth(user.dateOfBirth),
          addressLine1: user.addressLine1 || '',
          addressLine2: user.addressLine2 || '',
          city: user.city || '',
          state: user.state || '',
          pincode: user.pincode || '',
          privacyPhoto: user.privacyPhoto,
          privacyItinerary: user.privacyItinerary,
          privacyComments: user.privacyComments,
          privacyUserListing: user.privacyUserListing,
          description: user.description || '',
          friendsCount,
          tribesCount,
          tripsCount,
          activeTripsCount
        }
      });
    } catch (error) {
      console.error('Error fetching user profile:', error);
      res.status(500).send('Error loading profile: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  });

  // Edit profile page - GET
  app.get('/profile-edit', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    
    try {
      const userId = req.session.userId;
      const user = await userRepo.findOne({ where: { id: userId } });
      
      if (!user) {
        return res.redirect('/');
      }
      
      res.render('profile-edit', {
        loggedIn: true,
        userId: user.id,
        editMode: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber || '',
          profilePhotoUrl: user.profilePhotoUrl,
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt,
          dateOfBirth: formatDateOfBirth(user.dateOfBirth),
          addressLine1: user.addressLine1 || '',
          addressLine2: user.addressLine2 || '',
          city: user.city || '',
          state: user.state || '',
          pincode: user.pincode || '',
          privacyPhoto: user.privacyPhoto || false,
          privacyItinerary: user.privacyItinerary || false,
          privacyComments: user.privacyComments || false,
          privacyUserListing: user.privacyUserListing || false,
          description: user.description || ''
        }
      });
    } catch (error) {
      console.error('Error fetching user profile for edit:', error);
      res.status(500).send('Error loading profile: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  });

  // Update profile - POST
  app.post('/api/update-profile', upload.single('profilePhoto'), async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      const userId = req.session.userId;
      const { name, phoneNumber, dateOfBirth, addressLine1, addressLine2, city, state, pincode, privacyPhoto, privacyItinerary, privacyComments, privacyUserListing, description } = req.body;
      
      const user = await userRepo.findOne({ where: { id: userId } });
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      // Update basic info
      if (name && name.trim()) {
        user.name = name.trim();
      }
      if (phoneNumber && phoneNumber.trim()) {
        user.phoneNumber = phoneNumber.trim();
      }
      // Update description
      if (typeof description === 'string') {
        user.description = description.trim();
      }
      // Update address and personal info
      if (dateOfBirth && dateOfBirth.trim()) {
        const parsedDob = parseDateInput(dateOfBirth);
        if (!parsedDob) {
          return res.status(400).json({
            success: false,
            message: 'Invalid date.'
          });
        }
        const minDob = new Date(1960, 0, 1);
        if (parsedDob < minDob) {
          return res.status(400).json({
            success: false,
            message: 'Date of birth must be on or after 01-01-1960.'
          });
        }
        user.dateOfBirth = parsedDob;
      }
      if (addressLine1 && addressLine1.trim()) {
        user.addressLine1 = addressLine1.trim();
      }
      if (addressLine2 && addressLine2.trim()) {
        user.addressLine2 = addressLine2.trim();
      }
      if (city && city.trim()) {
        user.city = city.trim();
      }
      if (state && state.trim()) {
        user.state = state.trim();
      }
      if (pincode && pincode.trim()) {
        user.pincode = pincode.trim();
      }

      // Update privacy settings (Public = false, Private = true)
      user.privacyPhoto = privacyPhoto === 'Private' || privacyPhoto === 'true' || privacyPhoto === true;
      user.privacyItinerary = privacyItinerary === 'Private' || privacyItinerary === 'true' || privacyItinerary === true;
      user.privacyComments = privacyComments === 'Private' || privacyComments === 'true' || privacyComments === true;
      user.privacyUserListing = privacyUserListing === 'Private' || privacyUserListing === 'true' || privacyUserListing === true;

      // Handle profile photo upload if provided
      if (req.file) {
        const uploadedFile = await uploadFileToS3(req.file.buffer, req.file.originalname, req.file.mimetype);
        // Delete old profile photo if it exists
        if (user.profilePhotoKey) {
          try {
            await deleteFileFromS3(user.profilePhotoKey);
          } catch (err) {
            console.warn('Could not delete old profile photo:', err);
          }
        }
        user.profilePhotoUrl = uploadedFile.url;
        user.profilePhotoKey = uploadedFile.key;
      }

      await userRepo.save(user);
      // Update session name if changed
      if (name && name.trim()) {
        req.session.userName = name.trim();
      }
      // Update session profile photo if changed
      if (user.profilePhotoUrl) {
        req.session.profilePhotoUrl = user.profilePhotoUrl;
      }

      res.json({ 
        success: true, 
        message: 'Profile updated successfully!',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber,
          profilePhotoUrl: user.profilePhotoUrl,
          dateOfBirth: formatDateOfBirth(user.dateOfBirth),
          addressLine1: user.addressLine1,
          addressLine2: user.addressLine2,
          city: user.city,
          state: user.state,
          pincode: user.pincode,
          privacyPhoto: user.privacyPhoto,
          privacyItinerary: user.privacyItinerary,
          privacyComments: user.privacyComments,
          privacyUserListing: user.privacyUserListing,
          description: user.description || ''
        }
      });
    } catch (error: any) {
      console.error('Error updating profile:', error);
      res.status(500).json({ success: false, message: error.message || 'Error updating profile' });
    }
  });

  // Retrieve email - GET
  app.get('/retrieve-email', (req, res) => {
    res.render('retrieve-email', { email: null, message: null, success: false });
  });

  // Retrieve email - POST
  app.post('/retrieve-email', async (req, res) => {
    try {
      const { phoneNumber } = req.body;
      
      if (!phoneNumber) {
        return res.render('retrieve-email', { 
          email: null,
          message: 'Please enter your phone number.',
          success: false
        });
      }
      
      // Find user by phone number
      const user = await userRepo.findOne({ where: { phoneNumber } });
      
      if (!user) {
        return res.render('retrieve-email', { 
          email: null,
          message: 'No account found with this phone number.',
          success: false
        });
      }
      
      // Generate 6-digit reset code
      const resetCode = generateOTP();
      const resetExpiry = new Date();
      resetExpiry.setMinutes(resetExpiry.getMinutes() + 15); // 15 minutes expiry
      
      // Save code to user
      user.passwordResetToken = resetCode;
      user.passwordResetExpiry = resetExpiry;
      await userRepo.save(user);
      
      // Send password reset email
      const emailSent = await sendPasswordResetEmail(user.email, resetCode);
      
      if (emailSent) {
        // Show email and inform that code was sent
        return res.render('retrieve-email', { 
          email: user.email,
          message: null,
          success: true
        });
      } else {
        return res.render('retrieve-email', { 
          email: user.email,
          message: 'Email found, but failed to send reset code. Please try forgot password instead.',
          success: false
        });
      }
    } catch (error) {
      console.error('Error retrieving email:', error);
      return res.render('retrieve-email', { 
        email: null,
        message: 'An error occurred. Please try again.',
        success: false
      });
    }
  });

  // Forgot password - GET
  app.get('/forgot-password', (req, res) => {
    res.render('forgot-password', { message: null, success: false });
  });

  // Continue to reset password (from email retrieval)
  app.post('/continue-reset', async (req, res) => {
    const { email } = req.body;
    res.render('reset-password', { 
      email: email,
      message: 'Enter the verification code sent to your email.',
      success: false
    });
  });

  // Forgot password - POST
  app.post('/forgot-password', async (req, res) => {
    try {
      const { email } = req.body;
      
      // Find user by email
      const user = await userRepo.findOne({ where: { email } });
      
      if (!user) {
        // Don't reveal if email exists or not for security
        return res.render('reset-password', { 
          email: email,
          message: null,
          success: false
        });
      }
      
      // Generate 6-digit reset code
      const resetCode = generateOTP();
      const resetExpiry = new Date();
      resetExpiry.setMinutes(resetExpiry.getMinutes() + 15); // 15 minutes expiry
      
      // Save code to user
      user.passwordResetToken = resetCode;
      user.passwordResetExpiry = resetExpiry;
      await userRepo.save(user);
      
      // Send email
      const emailSent = await sendPasswordResetEmail(email, resetCode);
      
      if (emailSent) {
        res.render('reset-password', { 
          email: email,
          message: 'Verification code has been sent to your email.',
          success: false
        });
      } else {
        res.render('forgot-password', { 
          message: 'Error sending email. Please try again later.', 
          success: false 
        });
      }
    } catch (error) {
      console.error('Forgot password error:', error);
      res.render('forgot-password', { 
        message: 'An error occurred. Please try again.', 
        success: false 
      });
    }
  });

  // Reset password - POST
  app.post('/reset-password', async (req, res) => {
    const { email, code, password, confirmPassword } = req.body;
    
    if (!email || !code) {
      return res.render('reset-password', { 
        email: email,
        message: 'Please enter verification code.', 
        success: false
      });
    }
    
    if (!password || !confirmPassword) {
      return res.render('reset-password', { 
        email: email,
        message: 'Please enter both password fields.', 
        success: false
      });
    }
    
    if (password !== confirmPassword) {
      return res.render('reset-password', { 
        email: email,
        message: 'Passwords do not match.', 
        success: false
      });
    }
    
    if (password.length < 6) {
      return res.render('reset-password', { 
        email: email,
        message: 'Password must be at least 6 characters.', 
        success: false
      });
    }
    
    try {
      // Find user by email
      const user = await userRepo.findOne({ where: { email } });
      
      if (!user || !user.passwordResetToken || !user.passwordResetExpiry) {
        return res.render('reset-password', { 
          email: email,
          message: 'Invalid verification code. Please request a new one.', 
          success: false
        });
      }
      
      // Validate code using existing validateOTP function
      if (!validateOTP(code, user.passwordResetToken, user.passwordResetExpiry)) {
        return res.render('reset-password', { 
          email: email,
          message: 'Invalid or expired verification code.', 
          success: false
        });
      }
      
      // Update password
      user.password = password;
      user.passwordResetToken = undefined;
      user.passwordResetExpiry = undefined;
      await userRepo.save(user);
      
      res.render('reset-password', { 
        email: null,
        message: 'Password reset successful! You can now login with your new password.', 
        success: true
      });
    } catch (error) {
      console.error('Reset password POST error:', error);
      res.render('reset-password', { 
        email: email,
        message: 'An error occurred. Please try again.', 
        success: false
      });
    }
  });

  // Cleanup route - DELETE ALL EXPENSES
  app.get('/cleanup', async (req, res) => {
    try {
      // Delete all expenses using query builder
      await expenseRepo.createQueryBuilder().delete().from(Expense).execute();
      
      res.json({ success: true, message: 'All expenses deleted successfully' });
    } catch (error) {
      console.error('Error cleaning up data:', error);
      res.status(500).json({ error: 'Error cleaning up data' });
    }
  });

  app.get('/balance', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    try {
      // Prevent caching to ensure fresh data is always fetched
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.redirect('/menu');
      }
      
      // Fetch all users for mapping
      const allUsers = await userRepo.find();
      const userMap: { [key: number]: string } = {};
      allUsers.forEach(user => {
        userMap[user.id] = user.name;
      });
      
      // Fetch all expenses including settled ones (cash transfers)
      const allExpenses = await expenseRepo.find({
        relations: ['tribe', 'payer', 'trip', 'trip.tribe']
      });
      
      // Separate unsettled and settled expenses
      const unsettledExpenses = allExpenses.filter(expense => !expense.settledDate);
      const settledExpenses = allExpenses.filter(expense => expense.settledDate); // All settled expenses (cash transfers)
      
      // Filter unsettled and settled to only those where user is either payer or participant
      const userExpenses = [...unsettledExpenses, ...settledExpenses].filter(expense => {
        const isPayer = expense.payerId === currentUser.id;
        const participants = Array.isArray(expense.participants) 
          ? expense.participants 
          : (expense.participants ? JSON.parse(expense.participants as any) : []);
        const isParticipant = participants.includes(currentUser.id);
        return isPayer || isParticipant;
      });
      
      const formattedExpenses = userExpenses.map(exp => ({
        ...exp,
        participants: Array.isArray(exp.participants) ? exp.participants : (exp.participants ? JSON.parse(exp.participants as any) : [])
      }));
      
      // Calculate settlement data - who owes user and who user owes
      const settlementData: { [key: number]: { amount: number; name: string } } = {};
      
      formattedExpenses.forEach(expense => {
        const numParticipants = expense.participants ? expense.participants.length : 0;
        const yourShare = numParticipants > 0 ? parseFloat(expense.amount as any) / numParticipants : 0;
        const isPayer = expense.payerId === currentUser.id;
        const isParticipant = expense.participants && expense.participants.includes(currentUser.id);
        const payerName = expense.payer ? expense.payer.name : 'Unknown';
        const isSettled = expense.settledDate !== null;
        
        // Skip settled expenses (they're already accounted for)
        if (isSettled) return;
        
        if (isPayer && isParticipant) {
          // User paid but also participated - others owe them their share
          expense.participants.forEach((participantId: number) => {
            if (participantId !== currentUser.id) {
              if (!settlementData[participantId]) {
                settlementData[participantId] = { amount: 0, name: userMap[participantId] || `User ${participantId}` };
              }
              settlementData[participantId].amount += yourShare; // Positive = they owe user
            }
          });
        } else if (isPayer && !isParticipant) {
          // User paid but didn't participate - all participants owe their share
          expense.participants.forEach((participantId: number) => {
            const sharePerPerson = parseFloat(expense.amount as any) / expense.participants.length;
            if (!settlementData[participantId]) {
              settlementData[participantId] = { amount: 0, name: userMap[participantId] || `User ${participantId}` };
            }
            settlementData[participantId].amount += sharePerPerson; // Positive = they owe user
          });
        } else if (!isPayer && isParticipant) {
          // User didn't pay but participated - user owes payer their share
          if (!settlementData[expense.payerId]) {
            settlementData[expense.payerId] = { amount: 0, name: userMap[expense.payerId] || payerName };
          }
          settlementData[expense.payerId].amount -= yourShare; // Negative = user owes them
        }
      });
      
      // Deduct settled cash transfers from settlement data
      settledExpenses.forEach(expense => {
        const creditorId = expense.payerId;
        const debtorId = Array.isArray(expense.participants) 
          ? expense.participants[0] 
          : (expense.participants ? JSON.parse(expense.participants as any)[0] : null);
        const settledAmount = parseFloat(expense.amount as any);
        
        if (creditorId && debtorId && settledAmount > 0) {
          // Adjust settlement data based on who the current user is
          if (creditorId === currentUser.id && settlementData[debtorId]) {
            // Current user is receiving payment from debtorId
            // Reduce positive amounts (money owed to us) by the settled amount
            settlementData[debtorId].amount -= settledAmount;
          } else if (debtorId === currentUser.id && settlementData[creditorId]) {
            // Current user is paying to creditorId
            // Reduce negative amounts (money we owe) by the settled amount
            settlementData[creditorId].amount += settledAmount; // Add because amount is negative
          }
        }
      });
      
      // Separate into whoOwesMe and whoINeedToPay based on net amounts
      const whoOwesMe: { [key: number]: { amount: number; name: string } } = {};
      const whoINeedToPay: { [key: number]: { amount: number; name: string } } = {};
      
      Object.entries(settlementData).forEach(([userId, data]) => {
        const userId_num = parseInt(userId);
        // Only include if amount is not zero (fully settled)
        if (data.amount > 0) {
          whoOwesMe[userId_num] = { amount: data.amount, name: data.name };
        } else if (data.amount < 0) {
          whoINeedToPay[userId_num] = { amount: Math.abs(data.amount), name: data.name };
        }
      });
      
      res.render('balance', { 
        expenses: formattedExpenses, 
        userName: req.session.userName, 
        userId: currentUser.id, 
        userMap,
        whoOwesMe,
        whoINeedToPay
      });
    } catch (error) {
      console.error('Error fetching expenses:', error);
      res.redirect('/menu');
    }
  });

  app.post('/settle', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    try {
      const { creditorId, debtorId, amount } = req.body;
      
      if (!creditorId || !debtorId || !amount) {
        return res.status(400).json({ success: false, error: 'Missing required fields' });
      }
      
      // Convert IDs to integers
      const creditorIdNum = parseInt(creditorId);
      const debtorIdNum = parseInt(debtorId);
      
      // Get current user from session
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.status(401).json({ success: false, error: 'User not found' });
      }
      
      // Determine settlement type based on who current user is
      let payerId: number;
      let participantId: number;
      let otherUserId: number; // The user we're settling with
      
      if (creditorIdNum === currentUser.id) {
        // Settlement of "Who Owes Me" - other person is paying current user
        // Current user is the payer (credit entry)
        payerId = currentUser.id;
        participantId = debtorIdNum;
        otherUserId = debtorIdNum;
      } else if (debtorIdNum === currentUser.id) {
        // Settlement of "I Need To Pay" - current user is paying other person
        // Other person is the payer (debit entry)
        payerId = creditorIdNum;
        participantId = currentUser.id;
        otherUserId = creditorIdNum;
      } else {
        return res.status(400).json({ success: false, error: 'Invalid settlement request' });
      }
      
      // Mark all unsettled expenses involving this user pair as settled
      const now = new Date().toISOString();
      const unsettledExpenses = await expenseRepo.find({
        where: { settledDate: IsNull() }
      });
      
      for (const expense of unsettledExpenses) {
        const isPayer = expense.payerId === currentUser.id;
        const participantsArray = expense.participants ? JSON.parse(expense.participants as any) : [];
        const isParticipant = participantsArray.includes(currentUser.id);
        
        // Mark expense as settled if it involves both the current user and the other user
        if ((expense.payerId === currentUser.id && participantsArray.includes(otherUserId)) ||
            (expense.payerId === otherUserId && participantsArray.includes(currentUser.id))) {
          expense.settledDate = now;
          await expenseRepo.save(expense);
        }
      }
      
      // Create cash transfer expense entry
      const cashTransferExpense = expenseRepo.create({
        amount: parseFloat(amount as any),
        description: 'Cash entry to settlement',
        payerId: payerId,
        participants: JSON.stringify([participantId]),
        tribeId: null, // Cash transfer - not tied to a tribe
        date: new Date().toISOString().split('T')[0], // YYYY-MM-DD format
        settledDate: new Date().toISOString()
      });
      
      const savedExpense = await expenseRepo.save(cashTransferExpense);
      
      
      res.json({ success: true, message: 'Settlement recorded successfully' });
    } catch (error) {
      console.error('Error recording settlement:', error);
      res.status(500).json({ success: false, error: 'Failed to record settlement' });
    }
  });

  app.get('/dashboard', (req, res) => {
    res.redirect('/menu');
  });

  app.get('/page1', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    const users = await userRepo.find();
    const currentUserId = users.find(u => u.name === req.session.userName)?.id;
    const filteredUsers = users.filter(u => u.id !== currentUserId);
    const errorMessage = req.query.error as string || '';
    res.render('Buildyourtribe', { users: filteredUsers, tribe: null, error: errorMessage });
  });

  app.get('/page2', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user'] });
    res.render('page2', { tribe, members: tribe ? tribe.members : [], currentUserId: currentUser.id, creatorId: tribe ? tribe.creatorId : null });
  });

  app.get('/tribes', async (req, res) => {
    if (!req.session.loggedIn || !req.session.userId) {
      return res.redirect('/');
    }
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    
    const perfStart = Date.now();
    const userId = req.session.userId;
    
    // Get user data for rendering
    const userStart = Date.now();
    const currentUser = await userRepo.findOne({ where: { id: userId } });
    if (!currentUser) {
      return res.redirect('/');
    }
    console.log(`[/tribes] T1 - User lookup by ID: ${Date.now() - userStart}ms`);
    
    // Get tribe IDs: created and member - run both queries in parallel
    const t2Start = Date.now();
    const [createdTribeIds, membershipRecords] = await Promise.all([
      tribeRepo.find({ 
        where: { creatorId: userId },
        select: ['id']
      }),
      tribeMemberRepo.find({ 
        where: { userId: userId },
        select: ['tribeId']
      })
    ]);
    
    const allTribeIds = [...new Set([
      ...createdTribeIds.map(t => t.id),
      ...membershipRecords.map(m => m.tribeId)
    ])];
    console.log(`[/tribes] T2 - Get tribe IDs: ${Date.now() - t2Start}ms (found ${allTribeIds.length} tribes)`);
    
    // Load all tribes with their members in one query
    const t3Start = Date.now();
    const allTribes = allTribeIds.length > 0
      ? await tribeRepo.find({ 
          where: { id: In(allTribeIds) },
          relations: ['members', 'members.user'],
          order: { id: 'DESC' }
        })
      : [];
    console.log(`[/tribes] T3 - Load tribes with members: ${Date.now() - t3Start}ms`);
    
    console.log(`[/tribes] TOTAL TIME: ${Date.now() - perfStart}ms`);
    
    res.render('tribes', { 
      tribes: allTribes,
      user: currentUser
    });
  });

  app.get('/trips', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    
    // Get all trips from user's tribes
    const userTribes = await tribeMemberRepo.find({ where: { userId: currentUser.id }, relations: ['tribe'] });
    const tribeIds = userTribes.map(tm => tm.tribeId);
    
    // Get all trips
    let allTrips: Trip[] = [];
    if (tribeIds.length > 0) {
      allTrips = await tripRepo.find({ where: { tribeId: In(tribeIds) } });
    }
    
    // Also add trips created by user
    const createdTrips = await tripRepo.find({ where: { creatorId: currentUser.id } });
    console.log(`[/trips] allTrips count: ${allTrips.length}, createdTrips count: ${createdTrips.length}`);
    
    // Combine and remove duplicates
    const tripIdSet = new Set<number>();
    const finalTrips: any[] = [];
    
    allTrips.forEach(trip => {
      if (!tripIdSet.has(trip.id)) {
        tripIdSet.add(trip.id);
        finalTrips.push(trip);
      }
    });
    
    createdTrips.forEach(trip => {
      if (!tripIdSet.has(trip.id)) {
        tripIdSet.add(trip.id);
        finalTrips.push(trip);
      }
    });
    
    // Also check participants field for additional trips
    // Only scan all trips if needed (user has fewer trips than a threshold)
    if (finalTrips.length < 50) {
      const allTripsInSystem = await tripRepo.find({ where: { isDeleted: false } });
      allTripsInSystem.forEach(trip => {
        if (!tripIdSet.has(trip.id) && trip.participants) {
          try {
            const participantIds = JSON.parse(trip.participants as string);
            if (Array.isArray(participantIds) && participantIds.includes(currentUser.id)) {
              tripIdSet.add(trip.id);
              finalTrips.push(trip);
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      });
    }
    
    // Sort trips into three categories
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const currentTrips: Trip[] = [];      // No endDate or endDate in future
    const finishedTrips: Trip[] = [];     // endDate in the past
    const deletedTrips: Trip[] = [];      // Marked as deleted
    
    finalTrips.forEach(trip => {
      if (trip.isDeleted) {
        deletedTrips.push(trip);
      } else if (trip.endDate) {
        const endDate = new Date(trip.endDate);
        endDate.setHours(0, 0, 0, 0);
        if (endDate < today) {
          finishedTrips.push(trip);
        } else {
          currentTrips.push(trip);
        }
      } else {
        currentTrips.push(trip);
      }
    });
    
    // Sort current trips by start date (closest to today at top, farthest at bottom)
    currentTrips.sort((a, b) => {
      const aStart = a.startDate ? new Date(a.startDate).getTime() : 0;
      const bStart = b.startDate ? new Date(b.startDate).getTime() : 0;
      return aStart - bStart;  // Ascending: closest to today first
    });
    
    // Sort finished trips by end date (most recently finished at top)
    finishedTrips.sort((a, b) => {
      return new Date(b.endDate).getTime() - new Date(a.endDate).getTime();
    });
    
    // Sort deleted trips by creation date
    deletedTrips.sort((a, b) => {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    
    // Combine in order: current trips, finished trips, then deleted trips
    const sortedTrips = [...currentTrips, ...finishedTrips, ...deletedTrips];
    
    res.render('trips', { 
      trips: sortedTrips,
      user: currentUser
    });
  });

  // Trip routes
  app.get('/tribe-trips/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tribeId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    // Check if user is tribe creator or member
    const tribe = await tribeRepo.findOne({ where: { id: tribeId } });
    if (!tribe) {
      return res.redirect('/tribes');
    }
    
    // Prevent access to deleted tribes
    if (tribe.endDate) {
      return res.redirect('/tribes');
    }

    const membership = await tribeMemberRepo.findOne({ 
      where: { userId: currentUser.id, tribeId: tribeId } 
    });
    
    if (!membership && tribe.creatorId !== currentUser.id) {
      return res.redirect('/tribes');
    }

    // Get all trips for this tribe (including deleted)
    console.log('Fetching trips for tribeId:', tribeId);
    let trips = await tripRepo.find({ where: { tribeId: tribeId } });
    console.log('All trips for tribe:', trips.length, trips);
    
    // Display all trips even if they don't have valid dates yet - user might still be editing them
    
    // Separate trips into categories
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const currentTrips: typeof trips = [];
    const finishedTrips: typeof trips = [];
    const deletedTrips: typeof trips = [];
    
    trips.forEach(trip => {
      if (trip.isDeleted) {
        deletedTrips.push(trip);
      } else {
        // If no valid end date, treat as current trip
        if (!trip.endDate || trip.endDate.trim() === '') {
          currentTrips.push(trip);
        } else {
          const endDate = new Date(trip.endDate);
          if (isNaN(endDate.getTime())) {
            // Invalid date, treat as current
            currentTrips.push(trip);
          } else {
            endDate.setHours(0, 0, 0, 0);
            if (endDate < today) {
              finishedTrips.push(trip);
            } else {
              currentTrips.push(trip);
            }
          }
        }
      }
    });
    
    // Sort current trips by start date (closest to today first)
    currentTrips.sort((a, b) => {
      const aStart = a.startDate && a.startDate.trim() ? new Date(a.startDate).getTime() : Number.MAX_VALUE;
      const bStart = b.startDate && b.startDate.trim() ? new Date(b.startDate).getTime() : Number.MAX_VALUE;
      return aStart - bStart;
    });
    
    // Sort finished trips by end date (most recent first)
    finishedTrips.sort((a, b) => {
      return new Date(b.endDate).getTime() - new Date(a.endDate).getTime();
    });
    
    // Sort deleted trips by creation date (most recent first)
    deletedTrips.sort((a, b) => {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    
    // Combine in order: current, finished, deleted
    const sortedTrips = [...currentTrips, ...finishedTrips, ...deletedTrips];
    console.log('Sorted trips:', sortedTrips.length);
    
    res.render('tribe-trips', { tribe, trips: sortedTrips });
  });

  app.get('/create-trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tribeId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tribe = await tribeRepo.findOne({ 
      where: { id: tribeId },
      relations: ['creator', 'members', 'members.user']
    });

    if (!tribe) {
      return res.redirect('/tribes');
    }

    // Check if user is creator or member
    const isCreator = tribe.creatorId === currentUser.id;
    const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);

    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }

    // Build members list (ensure uniqueness and include creator)
    const memberMap = new Map<number, any>();
    
    if (tribe.creator) {
      memberMap.set(tribe.creator.id, { id: tribe.creator.id, name: tribe.creator.name, isCreator: true });
    }
    
    if (tribe.members) {
      tribe.members.forEach(m => {
        if (m.user && !memberMap.has(m.user.id)) {
          memberMap.set(m.user.id, { id: m.user.id, name: m.user.name, isCreator: false });
        }
      });
    }

    const members = Array.from(memberMap.values());
    const errorMessage = req.query.error as string || '';

    res.render('create-trip', { tribe, members, errorMessage });
  });

  app.post('/create-trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tribeId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    try {
      const { name, description, source, destination, startDate, endDate, participants } = req.body;
      
      console.log('Creating trip:', { name, tribeId, currentUserId: currentUser.id, participants });
      
      // Validate trip name is not empty
      if (!name || name.trim() === '') {
        return res.redirect(`/create-trip/${tribeId}?error=${encodeURIComponent('Trip name is required')}`);
      }
      
      // Check if a trip with the same name already exists in this tribe
      const existingTrip = await tripRepo.findOne({
        where: {
          tribeId: tribeId,
          name: name.trim(),
          isDeleted: false
        }
      });
      
      if (existingTrip) {
        const errorMsg = `A trip with the name "${name.trim()}" already exists in this tribe. Please choose a different name.`;
        return res.redirect(`/create-trip/${tribeId}?error=${encodeURIComponent(errorMsg)}`);
      }
      
      // Parse participants (comes as array of user IDs)
      let participantIds = Array.isArray(participants) ? participants : (participants ? [participants] : []);
      
      // Convert to numbers
      participantIds = participantIds.map(id => parseInt(id));
      
      // Always include the creator as a participant if not already included
      if (!participantIds.includes(currentUser.id)) {
        participantIds.push(currentUser.id);
      }
      
      console.log('Final participantIds:', participantIds);
      
      const normalizedStartDate = startDate ? formatDateDDMMYYYY(startDate) : '';
      const normalizedEndDate = endDate ? formatDateDDMMYYYY(endDate) : '';

      if (startDate && !normalizedStartDate) {
        return res.redirect(`/create-trip/${tribeId}?error=${encodeURIComponent('Invalid start date')}`);
      }
      if (endDate && !normalizedEndDate) {
        return res.redirect(`/create-trip/${tribeId}?error=${encodeURIComponent('Invalid end date')}`);
      }

      const trip = new Trip();
      trip.name = name.trim();
      trip.description = description || '';
      trip.source = source;
      trip.destination = destination;
      trip.startDate = normalizedStartDate;
      trip.endDate = normalizedEndDate;
      trip.tribeId = tribeId;
      trip.creatorId = currentUser.id;
      trip.participants = JSON.stringify(participantIds);
      
      console.log('Saving trip object:', trip);
      const savedTrip = await tripRepo.save(trip);
      console.log('Trip saved with ID:', savedTrip.id);
      
      res.redirect(`/tribe-trips/${tribeId}`);
    } catch (error) {
      console.error('Error creating trip:', error);
      res.redirect(`/create-trip/${tribeId}`);
    }
  });

  // Edit trip - GET endpoint
  app.get('/edit-trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip) {
      return res.redirect('/tribes');
    }

    // Prevent access to deleted trips
    if (trip.isDeleted) {
      return res.redirect('/tribe-trips/' + trip.tribeId);
    }

    // Only creator can edit
    if (trip.creatorId !== currentUser.id) {
      return res.redirect('/trip/' + tripId);
    }

    // Get tribe with members
    const tribe = await tribeRepo.findOne({ 
      where: { id: trip.tribeId },
      relations: ['creator', 'members', 'members.user']
    });

    if (!tribe) {
      return res.redirect('/trip/' + tripId);
    }

    // Parse existing participants
    let existingParticipants: User[] = [];
    if (trip.participants) {
      try {
        const participantIds = JSON.parse(trip.participants);
        existingParticipants = await userRepo.find({
          where: participantIds.map((id: number) => ({ id }))
        });
      } catch (e) {
        existingParticipants = [];
      }
    }

    // Build members list (all tribe members)
    const members = tribe.members ? tribe.members.map(m => m.user) : [];

    // Fetch trip media
    const tripMedia = await tribeMediaRepo.find({
      where: { tripId: tripId },
      relations: ['uploader']
    });

    res.render('edit-trip', { trip, tribe, members, participants: existingParticipants, tripMedia, currentUserId: currentUser.id });
  });

  // Edit trip - POST endpoint
  app.post('/edit-trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    try {
      const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
      if (!trip) {
        return res.redirect('/tribes');
      }

      // Only creator can edit
      if (trip.creatorId !== currentUser.id) {
        return res.redirect('/trip/' + tripId);
      }

      const { name, description, source, destination, startDate, endDate, participants } = req.body;
      
      // Parse participants (comes as array of user IDs)
      let participantIds = Array.isArray(participants) ? participants : (participants ? [participants] : []);
      
      // Convert to numbers
      participantIds = participantIds.map(id => parseInt(id));
      
      // Always include the creator as a participant if not already included
      if (!participantIds.includes(trip.creatorId)) {
        participantIds.push(trip.creatorId);
      }
      
      const normalizedStartDate = startDate ? formatDateDDMMYYYY(startDate) : '';
      const normalizedEndDate = endDate ? formatDateDDMMYYYY(endDate) : '';

      if (startDate && !normalizedStartDate) {
        return res.redirect(`/edit-trip/${tripId}`);
      }
      if (endDate && !normalizedEndDate) {
        return res.redirect(`/edit-trip/${tripId}`);
      }

      trip.name = name;
      trip.description = description || '';
      trip.source = source;
      trip.destination = destination;
      trip.startDate = normalizedStartDate;
      trip.endDate = normalizedEndDate;
      trip.participants = JSON.stringify(participantIds);
      
      await tripRepo.save(trip);
      
      res.redirect(`/trip/${tripId}`);
    } catch (error) {
      console.error('Error updating trip:', error);
      res.redirect(`/edit-trip/${tripId}`);
    }
  });

  app.post('/delete-trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not logged in' });
    }
    const tripId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    try {
      const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
      if (!trip) {
        return res.status(404).json({ success: false, message: 'Trip not found' });
      }

      // Only creator can delete
      if (trip.creatorId !== currentUser.id) {
        return res.status(403).json({ success: false, message: 'Only trip creator can delete' });
      }

      // Soft delete by marking as deleted
      trip.isDeleted = true;
      await tripRepo.save(trip);

      res.json({ success: true, message: 'Trip deleted successfully' });
    } catch (error) {
      console.error('Error deleting trip:', error);
      res.status(500).json({ success: false, message: 'Error deleting trip' });
    }
  });

  app.get('/set-location', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = req.query.trip ? parseInt(req.query.trip as string) : null;
    if (tripId) {
      const trip = await tripRepo.findOne({ where: { id: tripId } });
      if (!trip) {
        return res.redirect('/trips');
      }
      console.log('Rendering set-location for trip:', tripId);
      res.render('set-location', { entity: trip, type: 'trip' });
    } else {
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.redirect('/');
      }
      console.log('Rendering set-location for user:', currentUser.id);
      res.render('set-location', { entity: currentUser, type: 'user' });
    }
  });

  app.post('/set-location', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not logged in' });
    }
    const { latitude, longitude, location, type, entityId } = req.body;
    
    try {
      if (type === 'trip') {
        const trip = await tripRepo.findOne({ where: { id: parseInt(entityId) } });
        if (trip) {
          trip.latitude = parseFloat(latitude);
          trip.longitude = parseFloat(longitude);
          trip.location = location;
          await tripRepo.save(trip);
          console.log('Saved location for trip:', entityId);
          return res.json({ success: true, message: 'Location saved', redirectUrl: `/trip/${entityId}` });
        } else {
          return res.status(404).json({ success: false, message: 'Trip not found' });
        }
      } else {
        // User location logic
        const user = await userRepo.findOne({ where: { id: parseInt(entityId) } });
        if (user) {
          // Store user location if needed
          console.log('Saved location for user:', entityId);
          return res.json({ success: true, message: 'Location saved', redirectUrl: '/menu' });
        } else {
          return res.status(404).json({ success: false, message: 'User not found' });
        }
      }
    } catch (error) {
      console.error('Error saving location:', error);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  app.get('/trip/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ 
      where: { id: tripId },
      relations: ['tribe']
    });

    if (!trip) {
      return res.redirect('/tribes');
    }
    
    // Prevent access to deleted trips
    if (trip.isDeleted) {
      return res.redirect('/tribe-trips/' + trip.tribeId);
    }

    // Verify user is part of the tribe
    const isCreator = trip.tribe.creatorId === currentUser.id;
    const membership = await tribeMemberRepo.findOne({ 
      where: { userId: currentUser.id, tribeId: trip.tribeId } 
    });

    if (!isCreator && !membership) {
      return res.redirect('/tribes');
    }

    // Parse participants and include creator
    let participants: User[] = [];
    
    // Get the creator as the first participant
    const creator = await userRepo.findOne({ where: { id: trip.creatorId } });
    if (creator) {
      participants.push(creator);
    }
    
    // Add additional participants
    if (trip.participants) {
      try {
        const participantIds = JSON.parse(trip.participants);
        if (Array.isArray(participantIds) && participantIds.length > 0) {
          const additionalParticipants = await userRepo.find({
            where: participantIds.map((id: number) => ({ id }))
          });
          participants.push(...additionalParticipants);
        }
      } catch (e) {
        // If parsing fails, keep only the creator
      }
    }

    // Get trip expenses
    const expenses = await expenseRepo.find({
      where: { tripId: tripId },
      relations: ['payer']
    });

    // Convert amount to number for each expense
    expenses.forEach(exp => {
      exp.amount = parseFloat(exp.amount as any);
    });

    // Get payers map for display
    const payers: any = {};
    if (expenses) {
      for (const exp of expenses) {
        if (exp.payerId && !payers[exp.payerId]) {
          const payer = await userRepo.findOne({ where: { id: exp.payerId } });
          if (payer) payers[exp.payerId] = payer;
        }
      }
    }

    // Get trip media with uploader info
    const tripMedia = await tribeMediaRepo.find({
      where: { tripId: tripId },
      relations: ['uploader']
    });

    res.render('trip-details', { tribe: trip.tribe, trip, participants, expenses, payers, tripMedia, currentUserId: currentUser.id });
  });

  app.get('/trip-tracking/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tripId = parseInt(req.params.id);
    const trip = await tripRepo.findOne({
      where: { id: tripId, isDeleted: false },
      relations: ['tribe', 'creator']
    });

    if (!trip) {
      console.log(`Trip not found: ${tripId}`);
      return res.redirect('/tribes');
    }

    // Check if user has access to this trip
    try {
      const participantIds = JSON.parse(trip.participants || '[]');
      console.log(`Trip ${tripId} participants:`, participantIds);
      const hasAccess = trip.creatorId === currentUser.id || participantIds.includes(currentUser.id);
      
      if (!hasAccess) {
        console.log(`User ${currentUser.id} doesn't have access to trip ${tripId}`);
        return res.redirect('/tribes');
      }

      // Get all trip participants with their location data
      const allParticipantIds = [trip.creatorId, ...participantIds];
      const uniqueIds = [...new Set(allParticipantIds)];
      
      console.log(`Fetching participants with IDs:`, uniqueIds);

      let participants: User[] = [];
      if (uniqueIds && uniqueIds.length > 0) {
        participants = await userRepo.find({
          where: uniqueIds.map((id: number) => ({ id }))
        });
      }
      
      console.log(`Found ${participants.length} participants`);

      // Add default locations if not set (India center as default)
      const participantsWithLocation = participants.map(user => ({
        ...user,
        latitude: user.latitude ? parseFloat(user.latitude.toString()) : 20.5937,
        longitude: user.longitude ? parseFloat(user.longitude.toString()) : 78.9629
      }));

      console.log(`Rendering trip-tracking with ${participantsWithLocation.length} participants`);
      res.render('trip-tracking', { trip, participants: participantsWithLocation, googleMapsApiKey: 'AIzaSyCaqSAhuBSi0CpyVgz9HWCHQ8siLmspSr8' });
    } catch (error: unknown) {
      console.error('Error in trip tracking:', error);
      return res.redirect('/tribes');
    }
  });

  app.get('/add-trip-member/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.tripId);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip || trip.creatorId !== currentUser.id) {
      return res.status(403).redirect('/trip/' + tripId);
    }
    
    // Prevent access to deleted trips
    if (trip.isDeleted) {
      return res.redirect('/tribe-trips/' + trip.tribeId);
    }

    // Get tribe members
    const tribe = await tribeRepo.findOne({ 
      where: { id: trip.tribeId },
      relations: ['creator', 'members', 'members.user']
    });

    if (!tribe) return res.redirect('/trip/' + tripId);

    // Build members list (ensure uniqueness and includes creator)
    const memberMap = new Map<number, any>();
    
    if (tribe.creator) {
      memberMap.set(tribe.creator.id, { id: tribe.creator.id, name: tribe.creator.name, profilePhotoUrl: tribe.creator.profilePhotoUrl });
    }
    
    if (tribe.members) {
      tribe.members.forEach(m => {
        if (m.user && !memberMap.has(m.user.id)) {
          memberMap.set(m.user.id, { id: m.user.id, name: m.user.name, profilePhotoUrl: m.user.profilePhotoUrl });
        }
      });
    }

    const allMembers = Array.from(memberMap.values());

    // Filter out already added participants
    let currentParticipants: number[] = [];
    if (trip.participants) {
      try {
        currentParticipants = JSON.parse(trip.participants).map(Number);
      } catch (e) {}
    }
    const availableMembers = allMembers.filter(m => !currentParticipants.includes(m.id));

    res.render('add-trip-member', { trip, members: availableMembers, tribe });
  });

  app.post('/add-trip-member/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.tripId);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId } });
    if (!trip || trip.creatorId !== currentUser.id) {
      return res.status(403).redirect('/trip/' + tripId);
    }

    const { members: newMembers } = req.body;
    const membersToAdd = Array.isArray(newMembers) ? newMembers : (newMembers ? [newMembers] : []);

    // STRICT BUSINESS LOGIC: Only add members who are actually tribe members
    const validMembersToAdd: number[] = [];
    const invalidMembers: number[] = [];
    
    for (const memberId of membersToAdd.map(Number)) {
      // Check if member is tribe member OR is the trip creator
      const isTribeMember = await tribeMemberRepo.findOne({
        where: { tribeId: trip.tribeId, userId: memberId }
      });
      
      if (isTribeMember || memberId === trip.creatorId) {
        validMembersToAdd.push(memberId);
      } else {
        invalidMembers.push(memberId);
        console.warn(`[/add-trip-member] User ${memberId} is NOT a member of tribe ${trip.tribeId}, skipping`);
      }
    }

    let currentParticipants: number[] = [];
    if (trip.participants) {
      try {
        currentParticipants = JSON.parse(trip.participants).map(Number);
      } catch (e) {}
    }

    const updatedParticipants = [...new Set([...currentParticipants, ...validMembersToAdd])];
    trip.participants = JSON.stringify(updatedParticipants);
    await tripRepo.save(trip);
    
    console.log(`[/add-trip-member] Trip ${tripId}: Added ${validMembersToAdd.length} valid members, rejected ${invalidMembers.length} non-members`);

    res.redirect(`/trip/${tripId}`);
  });

  app.get('/remove-trip-member/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.tripId);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip || trip.creatorId !== currentUser.id) {
      return res.status(403).redirect('/trip/' + tripId);
    }

    // Parse current participants
    let participants: User[] = [];
    if (trip.participants) {
      try {
        const participantIds = JSON.parse(trip.participants);
        participants = await userRepo.find({
          where: participantIds.map((id: number) => ({ id }))
        });
      } catch (e) {
        participants = [];
      }
    }

    res.render('remove-trip-member', { trip, participants });
  });

  app.post('/remove-trip-member/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.tripId);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId } });
    if (!trip || trip.creatorId !== currentUser.id) {
      return res.status(403).redirect('/trip/' + tripId);
    }

    const { members: membersToRemove } = req.body;
    const membersArray = Array.isArray(membersToRemove) ? membersToRemove : (membersToRemove ? [membersToRemove] : []);

    let currentParticipants: number[] = [];
    if (trip.participants) {
      try {
        currentParticipants = JSON.parse(trip.participants).map(Number);
      } catch (e) {}
    }

    const updatedParticipants = currentParticipants.filter(id => !membersArray.map(Number).includes(id));
    trip.participants = JSON.stringify(updatedParticipants);
    await tripRepo.save(trip);

    res.redirect(`/trip/${tripId}`);
  });

  app.post('/remove-trip-participant/:tripId/:participantId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const tripId = parseInt(req.params.tripId);
    const participantId = parseInt(req.params.participantId);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const trip = await tripRepo.findOne({ where: { id: tripId } });
    if (!trip || trip.creatorId !== currentUser.id) {
      return res.status(403).redirect('/trip/' + tripId);
    }

    let currentParticipants: number[] = [];
    if (trip.participants) {
      try {
        currentParticipants = JSON.parse(trip.participants).map(Number);
      } catch (e) {}
    }

    // Remove the participant while retaining expenses and photos
    const updatedParticipants = currentParticipants.filter(id => id !== participantId);
    trip.participants = JSON.stringify(updatedParticipants);
    await tripRepo.save(trip);

    res.redirect(`/trip/${tripId}`);
  });

  app.get('/trip-expenses/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    
    const tripId = parseInt(req.params.tripId);
    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip) {
      return res.redirect('/tribes');
    }
    
    // Check if user is creator or tribe member
    const isCreator = trip.tribe.creatorId === currentUser.id;
    const isMember = await tribeMemberRepo.findOne({ 
      where: { userId: currentUser.id, tribeId: trip.tribeId } 
    });
    
    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }
    
    // Get trip participants
    let tripParticipants: User[] = [];
    if (trip.participants) {
      try {
        const participantIds = JSON.parse(trip.participants);
        tripParticipants = await userRepo.find({
          where: participantIds.map((id: number) => ({ id }))
        });
      } catch (e) {
        tripParticipants = [];
      }
    }
    
    res.render('trip-expenses', { trip, participants: tripParticipants, currentUserId: currentUser.id });
  });

  app.get('/trip-expense-list/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tripId = parseInt(req.params.tripId);
    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    
    if (!trip) {
      return res.redirect('/page1');
    }

    // Verify user is creator or tribe member
    const isCreator = trip.creatorId === currentUser.id;
    const tribeMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id, tribeId: trip.tribeId } });
    const isMember = !!tribeMember;

    if (!isCreator && !isMember) {
      return res.redirect('/page1');
    }

    // Get expenses for this trip
    const expenses = await expenseRepo.find({ 
      where: { tripId: tripId }, 
      relations: ['payer'], 
      order: { date: 'DESC' } 
    });

    // Parse participants JSON string back to array and convert amount to number
    expenses.forEach(exp => {
      exp.date = formatDate(exp.date);
      exp.amount = parseFloat(exp.amount as any); // Convert to number
      try {
        if (typeof exp.participants === 'string') {
          exp.participants = JSON.parse(exp.participants);
        } else if (!Array.isArray(exp.participants)) {
          exp.participants = [];
        }
      } catch (e) {
        console.error('Error parsing participants:', e);
        exp.participants = [];
      }
    });

    // Get all trip participants from the trip.participants JSON
    let tripParticipants: any[] = [];
    try {
      if (typeof trip.participants === 'string') {
        const participantIds = JSON.parse(trip.participants);
        if (participantIds && participantIds.length > 0) {
          const users = await userRepo.find({ where: { id: In(participantIds) } });
          tripParticipants = users;
        }
      }
    } catch (e) {
      tripParticipants = [];
    }

    res.render('trip-expense-list', { expenses, tripParticipants, tripId: trip.id, tripName: trip.name, tribeName: trip.tribe.name });
  });

  app.get('/tribe-expenses/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }
    
    // Prevent access to deleted tribes
    if (tribe.endDate) {
      return res.redirect('/tribes');
    }
    
    // Check if user is creator or member
    const isCreator = tribe.creatorId === currentUser.id;
    const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
    
    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }
    
    // Build list of all users (creator + members)
    const memberIdSet = new Set<number>();
    const allUsers: any[] = [];
    
    if (tribe.creator && tribe.creator.id) {
      memberIdSet.add(tribe.creator.id);
      allUsers.push(tribe.creator);
    }
    
    if (tribe.members && tribe.members.length > 0) {
      tribe.members.forEach(m => {
        if (m.user && m.user.id && !memberIdSet.has(m.user.id)) {
          memberIdSet.add(m.user.id);
          allUsers.push(m.user);
        }
      });
    }
    
    res.render('tribe-expenses', { tribe, members: tribe.members, allUsers, currentUserId: currentUser.id });
  });

  app.get('/tribe-tracking/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }
    
    // Prevent access to deleted tribes
    if (tribe.endDate) {
      return res.redirect('/tribes');
    }
    
    if (tribe.creatorId !== currentUser.id && !tribe.members.some(m => m.userId === currentUser.id)) {
      return res.redirect('/tribes');
    }
    // Get all tribe members with location data
    const memberIds = new Set<number>();
    const uniqueUsersList: any[] = [];
    
    if (tribe.creator && tribe.creator.id) {
      memberIds.add(tribe.creator.id);
      uniqueUsersList.push(tribe.creator);
    }
    
    if (tribe.members && tribe.members.length > 0) {
      tribe.members.forEach(m => {
        if (m.user && m.user.id && !memberIds.has(m.user.id)) {
          memberIds.add(m.user.id);
          uniqueUsersList.push(m.user);
        }
      });
    }
    
    // Add default locations if not set (India center as default)
    const membersWithLocation = uniqueUsersList.map(user => ({
      ...user,
      latitude: user.latitude ? parseFloat(user.latitude.toString()) : 20.5937,
      longitude: user.longitude ? parseFloat(user.longitude.toString()) : 78.9629
    }));
    res.render('tribe-tracking', { tribe, members: membersWithLocation, googleMapsApiKey: 'AIzaSyCaqSAhuBSi0CpyVgz9HWCHQ8siLmspSr8' });
  });

  app.get('/track-your-tribe', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    // Find tribe where user is a member or creator
    let tribe = null;
    const tribeMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id }, relations: ['tribe', 'tribe.members', 'tribe.members.user', 'tribe.creator'] });
    if (tribeMember) {
      tribe = tribeMember.tribe;
    } else {
      tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user', 'creator'] });
    }
    if (!tribe) {
      return res.redirect('/page1');
    }
    // Get all tribe members
    const memberIdSet = new Set<number>();
    const allUsersList: any[] = [];
    
    if (tribe.creator && tribe.creator.id) {
      memberIdSet.add(tribe.creator.id);
      allUsersList.push(tribe.creator);
    }
    
    if (tribe.members && tribe.members.length > 0) {
      tribe.members.forEach(m => {
        if (m.user && m.user.id && !memberIdSet.has(m.user.id)) {
          memberIdSet.add(m.user.id);
          allUsersList.push(m.user);
        }
      });
    }
    
    // Add default locations if not set (India center as default)
    const membersWithLocation = allUsersList.map(user => ({
      ...user,
      latitude: user.latitude ? parseFloat(user.latitude.toString()) : 20.5937,
      longitude: user.longitude ? parseFloat(user.longitude.toString()) : 78.9629
    }));
    res.render('track-your-tribe', { tribe, members: membersWithLocation, googleMapsApiKey: 'AIzaSyCaqSAhuBSi0CpyVgz9HWCHQ8siLmspSr8' });
  });

  app.get('/set-location', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.render('set-location');
  });

  app.post('/update-location', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.json({ success: false, message: 'Not logged in' });
    }
    
    const { latitude, longitude, address } = req.body;
    
    // Accept either GPS coordinates or address
    if (!latitude || !longitude) {
      if (!address) {
        return res.json({ success: false, message: 'Location data is required' });
      }
      
      // If only address is provided, geocode it
      try {
        const geocodeUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=AIzaSyCaqSAhuBSi0CpyVgz9HWCHQ8siLmspSr8`;
        
        const fetch_response = await fetch(geocodeUrl);
        const geocodeData = await fetch_response.json();
        
        if (geocodeData.results && geocodeData.results.length > 0) {
          const location = geocodeData.results[0].geometry.location;
          const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
          if (!currentUser) {
            return res.json({ success: false, message: 'User not found' });
          }
          
          currentUser.latitude = location.lat;
          currentUser.longitude = location.lng;
          await userRepo.save(currentUser);
          
          return res.json({ success: true, message: 'Location saved successfully' });
        } else {
          return res.json({ success: false, message: 'Address not found. Please try a different address.' });
        }
      } catch (error: unknown) {
        console.error('Error geocoding address:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return res.json({ success: false, message: 'Error processing location: ' + errorMessage });
      }
    }
    
    try {
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.json({ success: false, message: 'User not found' });
      }
      
      // GPS coordinates provided directly
      currentUser.latitude = parseFloat(latitude as any);
      currentUser.longitude = parseFloat(longitude as any);
      await userRepo.save(currentUser);
      
      console.log(`✓ Location updated for user ${req.session.userName}: ${currentUser.latitude}, ${currentUser.longitude}`);
      
      return res.json({ success: true, message: 'Location saved successfully' });
    } catch (error: unknown) {
      console.error('Error updating location:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.json({ success: false, message: 'Error updating location: ' + errorMessage });
    }
  });

  app.get('/edit-tribe/:id?', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    let tribe;
    let isCreator = false;
    
    if (req.params.id) {
      tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
    } else {
      tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user', 'creator'] });
    }
    
    if (!tribe) {
      return res.redirect('/page1');
    }
    
    // Prevent access to deleted tribes
    if (tribe.endDate) {
      return res.redirect('/tribes');
    }
    
    // Check if current user is the creator
    if (tribe.creatorId === currentUser.id) {
      isCreator = true;
    } else {
      // Check if current user is a member of the tribe
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      if (!isMember) {
        return res.redirect('/page1');
      }
    }
    
    // Fetch tribe media with uploader information
    const tribeMedia = await tribeMediaRepo.find({ where: { tribeId: tribe.id }, relations: ['uploader'], order: { uploadedAt: 'DESC' } });
    
    // Only fetch available users if user is the creator
    let availableUsers: User[] = [];
    if (isCreator) {
      const allUsers = await userRepo.find();
      const memberIds = tribe.members.map(m => m.userId);
      availableUsers = allUsers.filter(u => !memberIds.includes(u.id) && u.id !== currentUser.id);
    }

    // Build user stats for tribe members + creator
    const statsUserIds = Array.from(new Set<number>([
      tribe.creatorId,
      ...(tribe.members ? tribe.members.map(m => m.userId) : [])
    ].filter(Boolean)));
    const userStats: Record<number, {
      friendsCount: number;
      tribesCount: number;
      tripsCount: number;
      activeTripsCount: number;
    }> = {};

    statsUserIds.forEach(id => {
      userStats[id] = {
        friendsCount: 0,
        tribesCount: 0,
        tripsCount: 0,
        activeTripsCount: 0
      };
    });

    if (statsUserIds.length > 0) {
      // Calculate friendsCount for each user (count where they are userId1 OR userId2)
      for (const userId of statsUserIds) {
        const friendRecords = await friendRepo.find({
          where: [
            { userId1: userId },
            { userId2: userId }
          ]
        });
        if (userStats[userId]) {
          userStats[userId].friendsCount = friendRecords.length;
        }
      }

      // Calculate tribes, trips, and active trips for each user
      for (const userId of statsUserIds) {
        // Get tribes count (user is member of)
        const tribesData = await tribeMemberRepo.find({ where: { userId } });
        if (userStats[userId]) {
          userStats[userId].tribesCount = tribesData.length;
        }

        // Get trips count (all trips in user's tribes)
        const tribeIds = tribesData.map((tm: any) => tm.tribeId);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        let allTrips: Trip[] = [];
        if (tribeIds.length > 0) {
          allTrips = await tripRepo.find({ where: { tribeId: In(tribeIds) } });
        }
        
        // Helper to parse DD-MM-YYYY format
        const parseDate = (dateStr: string): Date | null => {
          if (!dateStr) return null;
          const [day, month, year] = dateStr.split('-').map(Number);
          const date = new Date(year, month - 1, day);
          return date;
        };
        
        // Count completed trips (end date < today)
        const tripsCount = allTrips.filter(trip => {
          const endDate = parseDate(trip.endDate);
          return endDate && endDate < today;
        }).length;

        // Count active trips (start date <= today AND end date >= today)
        const activeTripsCount = allTrips.filter(trip => {
          const startDate = parseDate(trip.startDate);
          const endDate = parseDate(trip.endDate);
          return startDate && endDate && startDate <= today && endDate >= today;
        }).length;

        if (userStats[userId]) {
          userStats[userId].tripsCount = tripsCount;
          userStats[userId].activeTripsCount = activeTripsCount;
        }
      }
    }

    res.render('edit-tribe', { tribe, members: tribe.members, tribeMedia, availableUsers, isCreator, currentUserId: currentUser.id, userStats });
  });

  app.get('/upload-media/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }

    // Check if current user is the creator or a member
    const isMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id, tribeId: tribe.id } });
    const isCreator = tribe.creatorId === currentUser.id;
    
    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }

    res.render('upload-media', { tribe });
  });

  app.get('/upload-tribe-media/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tribeId = parseInt(req.params.id);
    const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }

    // Check if current user is the creator or a member
    const isMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id, tribeId: tribeId } });
    const isCreator = tribe.creatorId === currentUser.id;
    
    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }

    // Get tribe media with uploader information
    const tribeMedia = await tribeMediaRepo.find({ 
      where: { tribeId: tribeId },
      relations: ['uploader'],
      order: { uploadedAt: 'DESC' }
    });

    res.render('upload-tribe-media', { 
      tribe, 
      tribeMedia: tribeMedia || [],
      currentUserId: currentUser.id
    });
  });

  app.get('/tribe-media/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tribeId = parseInt(req.params.id);
    const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }

    // Check if current user is the creator or a member
    const isMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id, tribeId: tribeId } });
    const isCreator = tribe.creatorId === currentUser.id;
    
    if (!isCreator && !isMember) {
      return res.redirect('/tribes');
    }

    // Get tribe media with uploader information
    const tribeMedia = await tribeMediaRepo.find({ 
      where: { tribeId: tribeId },
      relations: ['uploader'],
      order: { uploadedAt: 'DESC' }
    });

    res.render('upload-tribe-media', { 
      tribe, 
      tribeMedia: tribeMedia || [],
      currentUserId: currentUser.id,
      viewOnly: true
    });
  });

  app.get('/upload-trip-media/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }

    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tripId = parseInt(req.params.id);
    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip) {
      return res.redirect('/tribes');
    }

    const isCreator = trip.creatorId === currentUser.id;
    let isParticipant = false;
    if (trip.participants) {
      try {
        const participantIds: number[] = JSON.parse(trip.participants);
        isParticipant = participantIds.includes(currentUser.id);
      } catch (e) {
        isParticipant = false;
      }
    }

    if (!isCreator && !isParticipant) {
      return res.redirect(`/trip/${tripId}`);
    }

    const tripMedia = await tribeMediaRepo.find({
      where: { tripId },
      relations: ['uploader'],
      order: { uploadedAt: 'DESC' }
    });

    res.render('upload-trip-media', {
      trip,
      tripMedia: tripMedia || [],
      currentUserId: currentUser.id
    });
  });

  app.get('/trip-media/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }

    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tripId = parseInt(req.params.id);
    const trip = await tripRepo.findOne({ where: { id: tripId }, relations: ['tribe'] });
    if (!trip) {
      return res.redirect('/tribes');
    }

    const isCreator = trip.creatorId === currentUser.id;
    let isParticipant = false;
    if (trip.participants) {
      try {
        const participantIds: number[] = JSON.parse(trip.participants);
        isParticipant = participantIds.includes(currentUser.id);
      } catch (e) {
        isParticipant = false;
      }
    }

    if (!isCreator && !isParticipant) {
      return res.redirect(`/trip/${tripId}`);
    }

    const tripMedia = await tribeMediaRepo.find({
      where: { tripId },
      relations: ['uploader'],
      order: { uploadedAt: 'DESC' }
    });

    res.render('upload-trip-media', {
      trip,
      tripMedia: tripMedia || [],
      currentUserId: currentUser.id,
      viewOnly: true
    });
  });

  app.get('/tribe-details/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
    
    if (!tribe) {
      return res.redirect('/page1');
    }
    
    // Check if current user is the creator
    let isCreator = false;
    if (tribe.creatorId === currentUser.id) {
      isCreator = true;
    } else {
      // Check if current user is a member of the tribe
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      if (!isMember) {
        return res.redirect('/page1');
      }
    }
    
    // Fetch tribe media with uploader information
    const tribeMedia = await tribeMediaRepo.find({ where: { tribeId: tribe.id }, relations: ['uploader'], order: { uploadedAt: 'DESC' } });
    
    // Only fetch available users if user is the creator
    let availableUsers: User[] = [];
    if (isCreator) {
      const allUsers = await userRepo.find();
      const memberIds = tribe.members.map(m => m.userId);
      availableUsers = allUsers.filter(u => !memberIds.includes(u.id) && u.id !== currentUser.id);
    }

    // Build user stats for tribe members + creator
    const statsUserIds = Array.from(new Set<number>([
      tribe.creatorId,
      ...(tribe.members ? tribe.members.map(m => m.userId) : [])
    ].filter(Boolean)));
    const userStats: Record<number, {
      friendsCount: number;
      tribesCount: number;
      tripsCount: number;
      activeTripsCount: number;
    }> = {};

    statsUserIds.forEach(id => {
      userStats[id] = {
        friendsCount: 0,
        tribesCount: 0,
        tripsCount: 0,
        activeTripsCount: 0
      };
    });

    if (statsUserIds.length > 0) {
      // Calculate friendsCount for each user (count where they are userId1 OR userId2)
      for (const userId of statsUserIds) {
        const friendRecords = await friendRepo.find({
          where: [
            { userId1: userId },
            { userId2: userId }
          ]
        });
        if (userStats[userId]) {
          userStats[userId].friendsCount = friendRecords.length;
        }
      }

      // Calculate tribes, trips, and active trips for each user
      for (const userId of statsUserIds) {
        // Get tribes count (user is member of)
        const tribesData = await tribeMemberRepo.find({ where: { userId } });
        if (userStats[userId]) {
          userStats[userId].tribesCount = tribesData.length;
        }

        // Get trips count (all trips in user's tribes)
        const tribeIds = tribesData.map((tm: any) => tm.tribeId);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        let allTrips: Trip[] = [];
        if (tribeIds.length > 0) {
          allTrips = await tripRepo.find({ where: { tribeId: In(tribeIds) } });
        }
        
        // Helper to parse DD-MM-YYYY format
        const parseDate = (dateStr: string): Date | null => {
          if (!dateStr) return null;
          const [day, month, year] = dateStr.split('-').map(Number);
          const date = new Date(year, month - 1, day);
          return date;
        };
        
        // Count completed trips (end date < today)
        const tripsCount = allTrips.filter(trip => {
          const endDate = parseDate(trip.endDate);
          return endDate && endDate < today;
        }).length;

        // Count active trips (start date <= today AND end date >= today)
        const activeTripsCount = allTrips.filter(trip => {
          const startDate = parseDate(trip.startDate);
          const endDate = parseDate(trip.endDate);
          return startDate && endDate && startDate <= today && endDate >= today;
        }).length;

        if (userStats[userId]) {
          userStats[userId].tripsCount = tripsCount;
          userStats[userId].activeTripsCount = activeTripsCount;
        }
      }
    }

    res.render('edit-tribe', { tribe, members: tribe.members, tribeMedia, availableUsers, isCreator, currentUserId: currentUser.id, userStats });
  });

  app.get('/add-member/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }

    const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
    if (!tribe) {
      return res.redirect('/tribes');
    }

    // Check if current user is the creator
    if (tribe.creatorId !== currentUser.id) {
      return res.redirect(`/edit-tribe/${tribe.id}`);
    }

    // Get available users (not already members)
    const allUsers = await userRepo.find();
    const memberIds = tribe.members.map(m => m.userId);
    const availableUsers = allUsers.filter(u => !memberIds.includes(u.id) && u.id !== currentUser.id);

    res.render('add-member', { tribe, availableUsers });
  });

  app.get('/remove-member/:id', async (req, res) => {
    try {
      if (!req.session.loggedIn) {
        return res.redirect('/');
      }
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.redirect('/');
      }

      const tribe = await tribeRepo.findOne({ where: { id: parseInt(req.params.id) }, relations: ['members', 'members.user', 'creator'] });
      if (!tribe) {
        return res.redirect('/tribes');
      }

      // Check if current user is the creator
      if (tribe.creatorId !== currentUser.id) {
        return res.redirect(`/edit-tribe/${tribe.id}`);
      }

      // Filter members to only show users (those without user relation shouldn't appear)
      const validMembers = tribe.members.filter(m => m.user && m.user.id);
      
      console.log('=== REMOVE MEMBER PAGE ===');
      console.log('Tribe ID:', tribe.id);
      console.log('Tribe Name:', tribe.name);
      console.log('Total Members:', tribe.members.length);
      console.log('Valid Members:', validMembers.map(m => ({ userId: m.userId, userName: m.user?.name })));
      
      res.render('remove-member', { tribe, members: validMembers });
    } catch (error) {
      console.error('Error in remove-member:', error);
      res.status(500).render('error', { message: 'Error loading remove member page', error });
    }
  });

  app.get('/page3/:tribeId?', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    // Find tribe where user is a member or creator
    let tribe = null;
    
    // If tribeId is provided in URL, use that
    if (req.params.tribeId) {
      const tribeId = parseInt(req.params.tribeId);
      tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members', 'members.user', 'creator'] });
      
      // Verify user is creator or member
      if (tribe) {
        const isCreator = tribe.creatorId === currentUser.id;
        const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
        if (!isCreator && !isMember) {
          tribe = null;
        } else {
          // Save tribeId to session for back/forward navigation
          req.session.currentTribeId = tribeId;
        }
      }
    }
    
    // Try session tribeId if not found from URL
    if (!tribe && req.session.currentTribeId) {
      tribe = await tribeRepo.findOne({ where: { id: req.session.currentTribeId }, relations: ['members', 'members.user', 'creator'] });
      
      // Verify user is still a member or creator
      if (tribe) {
        const isCreator = tribe.creatorId === currentUser.id;
        const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
        if (!isCreator && !isMember) {
          tribe = null;
        }
      }
    }
    
    // Otherwise find the first tribe user is a member of
    if (!tribe) {
      const tribeMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id }, relations: ['tribe', 'tribe.members', 'tribe.members.user', 'tribe.creator'] });
      if (tribeMember) {
        tribe = tribeMember.tribe;
        req.session.currentTribeId = tribe.id;
      } else {
        // Check if user created a tribe
        tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user', 'creator'] });
        if (tribe) {
          req.session.currentTribeId = tribe.id;
        }
      }
    }
    
    if (!tribe) {
      return res.redirect('/page1');
    }
    // Build list of all users (creator + members), ensuring no duplicates
    const userIds = new Set<number>();
    const allUsers: any[] = [];
    
    // Add creator first
    if (tribe.creator && tribe.creator.id) {
      userIds.add(tribe.creator.id);
      allUsers.push(tribe.creator);
    }
    
    // Add members that aren't already in the list
    if (tribe.members && tribe.members.length > 0) {
      tribe.members.forEach(m => {
        if (m.user && m.user.id && !userIds.has(m.user.id)) {
          userIds.add(m.user.id);
          allUsers.push(m.user);
        }
      });
    }
    
    console.log('All users for expense form:', allUsers.map(u => ({ id: u.id, name: u.name })));
    res.render('expenseentry', { tribe, members: tribe.members, allUsers });
  });

  // API endpoint to fetch messages for a specific user
  app.post('/set-tribe-name', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { name } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    let tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id } });
    if (!tribe) {
      tribe = new Tribe();
      tribe.creatorId = currentUser.id;
      tribe.name = name;
      const savedTribe = await tribeRepo.save(tribe);
      
      // Ensure creator is added as a member
      const existingCreatorMembership = await tribeMemberRepo.findOne({
        where: { tribeId: savedTribe.id, userId: currentUser.id }
      });
      if (!existingCreatorMembership) {
        const creatorMember = new TribeMember();
        creatorMember.tribeId = savedTribe.id;
        creatorMember.userId = currentUser.id;
        creatorMember.user = currentUser;
        await tribeMemberRepo.save(creatorMember);
      }
      
      res.redirect('/page1');
      return;
    }
    tribe.name = name;
    await tribeRepo.save(tribe);
    res.redirect('/page1');
  });

  app.post('/create-tribe-with-members', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { tribeName, tribeDescription, members } = req.body;
    
    if (!tribeName || tribeName.trim() === '') {
      return res.redirect('/page1?error=' + encodeURIComponent('Tribe name is required'));
    }
    
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    
    try {
      // Check if a tribe with the same name already exists for this user
      const existingTribe = await tribeRepo.findOne({
        where: {
          creatorId: currentUser.id,
          name: tribeName.trim()
        }
      });
      
      if (existingTribe) {
        const errorMsg = `You already have a tribe named "${tribeName.trim()}". Please choose a different name.`;
        return res.redirect('/page1?error=' + encodeURIComponent(errorMsg));
      }
      
      // Create tribe
      const tribe = new Tribe();
      tribe.name = tribeName.trim();
      tribe.description = tribeDescription ? tribeDescription.trim() : null;
      tribe.creatorId = currentUser.id;
      const savedTribe = await tribeRepo.save(tribe);
      
      // Build unique list of members to add, always include creator only once
      const memberIdSet = new Set<number>();
      // Add all provided members except the creator
      if (members) {
        const extraMemberIds = Array.isArray(members) ? members : [members];
        extraMemberIds.forEach(id => {
          const numId = parseInt(id);
          if (!isNaN(numId) && numId !== currentUser.id) {
            memberIdSet.add(numId);
          }
        });
      }
      // Always add the creator at the end (guaranteed only once)
      memberIdSet.add(currentUser.id);
      // Add all members to tribe
      for (const memberId of memberIdSet) {
        const user = await userRepo.findOne({ where: { id: memberId } });
        if (user) {
          const tribeMember = new TribeMember();
          tribeMember.tribeId = savedTribe.id;
          tribeMember.userId = user.id;
          tribeMember.user = user;
          await tribeMemberRepo.save(tribeMember);
        }
      }
      
      res.redirect('/tribes');
    } catch (error) {
      console.error('Error creating tribe:', error);
      res.redirect('/page1');
    }
  });

  app.post('/update-tribe-name', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { name } = req.body;
    
    if (!name || name.trim() === '') {
      return res.redirect('/edit-tribe?error=' + encodeURIComponent('Tribe name is required'));
    }
    
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id } });
    if (!tribe) {
      return res.redirect('/page1');
    }
    
    // Check if trying to rename to a name that already exists
    const existingTribe = await tribeRepo.findOne({
      where: {
        creatorId: currentUser.id,
        name: name.trim(),
        id: Not(tribe.id)
      }
    });
    
    if (existingTribe) {
      const errorMsg = `You already have a tribe named "${name.trim()}". Please choose a different name.`;
      return res.redirect('/edit-tribe?error=' + encodeURIComponent(errorMsg));
    }
    
    tribe.name = name.trim();
    await tribeRepo.save(tribe);
    res.redirect('/edit-tribe');
  });

  app.post('/remove-from-tribe/:userId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { userId } = req.params;
    const { tribeId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(tribeId), creatorId: currentUser.id } });
    if (!tribe) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    
    const userIdNum = parseInt(userId);
    const memberToRemove = await tribeMemberRepo.findOne({ where: { tribeId: tribe.id, userId: userIdNum } });
    
    if (memberToRemove) {
      await tribeMemberRepo.remove(memberToRemove);
      
      // STRICT BUSINESS LOGIC: Auto-remove this user from all trip participants in this tribe
      const tripsInTribe = await tripRepo.find({ where: { tribeId: tribe.id } });
      
      let tripsUpdated = 0;
      for (const trip of tripsInTribe) {
        if (trip.participants) {
          try {
            const participantIds: number[] = JSON.parse(trip.participants);
            const updatedParticipants = participantIds.filter(id => id !== userIdNum);
            
            if (updatedParticipants.length !== participantIds.length) {
              trip.participants = JSON.stringify(updatedParticipants);
              await tripRepo.save(trip);
              tripsUpdated++;
              console.log(`[/remove-from-tribe] Removed user ${userIdNum} from trip ${trip.id} participants`);
            }
          } catch (e) {
            console.warn(`[/remove-from-tribe] Failed to parse participants for trip ${trip.id}:`, e);
          }
        }
      }
      
      console.log(`[/remove-from-tribe] Removed user ${userIdNum} from tribe ${tribe.id}, cleaned up ${tripsUpdated} trips`);
      return res.status(200).json({ success: true, message: 'Member removed', tripsUpdated });
    }
    res.status(404).json({ success: false, message: 'Member not found' });
  });

  app.post('/remove-tribal-member', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not logged in' });
    }
    const { memberId, tribeId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.status(403).json({ success: false, message: 'User not found' });
    }
    
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(tribeId) } });
    if (!tribe || tribe.creatorId !== currentUser.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to remove members' });
    }
    
    const userIdNum = parseInt(memberId);
    const memberToRemove = await tribeMemberRepo.findOne({ where: { tribeId: tribe.id, userId: userIdNum } });
    
    if (memberToRemove) {
      await tribeMemberRepo.remove(memberToRemove);
      
      // Remove this user from all trip participants in this tribe
      const tripsInTribe = await tripRepo.find({ where: { tribeId: tribe.id } });
      
      let tripsUpdated = 0;
      for (const trip of tripsInTribe) {
        if (trip.participants) {
          try {
            const participantIds: number[] = JSON.parse(trip.participants);
            const updatedParticipants = participantIds.filter(id => id !== userIdNum);
            
            if (updatedParticipants.length !== participantIds.length) {
              trip.participants = JSON.stringify(updatedParticipants);
              await tripRepo.save(trip);
              tripsUpdated++;
              console.log(`[/remove-tribal-member] Removed user ${userIdNum} from trip ${trip.id} participants`);
            }
          } catch (e) {
            console.warn(`[/remove-tribal-member] Failed to parse participants for trip ${trip.id}:`, e);
          }
        }
      }
      
      console.log(`[/remove-tribal-member] Removed user ${userIdNum} from tribe ${tribe.id}, cleaned up ${tripsUpdated} trips`);
      return res.status(200).json({ success: true, message: 'Member removed', tripsUpdated });
    }
    res.status(404).json({ success: false, message: 'Member not found' });
  });

  app.post('/add-to-tribe', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.json({ success: false, message: 'Not logged in' });
    }
    const { userId, tribeId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.json({ success: false, message: 'User not found' });
    }
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(tribeId), creatorId: currentUser.id } });
    if (!tribe) {
      return res.json({ success: false, message: 'Tribe not found or unauthorized' });
    }
    
    // Check if user is already a member
    const existingMember = await tribeMemberRepo.findOne({ where: { tribeId: tribe.id, userId: parseInt(userId) } });
    if (existingMember) {
      return res.json({ success: false, message: 'User is already a member of this tribe' });
    }
    
    // Add user to tribe
    const newMember = new TribeMember();
    newMember.tribeId = tribe.id;
    newMember.userId = parseInt(userId);
    await tribeMemberRepo.save(newMember);
    
    res.json({ success: true, message: 'Member added successfully' });
  });

  app.post('/calculate-trip-expense', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { description, amount, date, splitWith, tripId, payerId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    console.log('=== CALCULATE TRIP EXPENSE ===');
    console.log('User:', currentUser.name, '(ID:', currentUser.id, ')');
    console.log('Trip ID from form:', tripId);
    console.log('Description:', description);
    console.log('Amount:', amount);
    
    // Find trip by id and verify user is creator or member
    const trip = await tripRepo.findOne({ where: { id: parseInt(tripId) }, relations: ['tribe'] });
    if (!trip) {
      console.log('Trip not found:', tripId);
      return res.redirect('/page1');
    }
    console.log('Found trip:', trip.name, '(ID:', trip.id, ')');
    console.log('Trip creator ID:', trip.creatorId);
    
    // Check if user is trip creator
    const isCreator = trip.creatorId === currentUser.id;
    
    // Check if user is a tribe member
    let isTribeMember = false;
    if (!isCreator) {
      const tribeMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id, tribeId: trip.tribeId } });
      isTribeMember = !!tribeMember;
    }
    
    if (!isCreator && !isTribeMember) {
      console.log('User is not trip creator or tribe member');
      return res.redirect('/page1');
    }
    
    // splitWith is array of userIds - only selected members are included
    const selectedUserIds = Array.isArray(splitWith) ? splitWith.map(id => parseInt(id)) : [parseInt(splitWith)].filter(id => id);
    // Only include selected members
    const allParticipants = selectedUserIds.length > 0 ? selectedUserIds : [];
    
    if (allParticipants.length === 0) {
      console.log('No participants selected');
      return res.status(400).send('Please select at least one member to split the expense');
    }
    
    const numPeople = allParticipants.length;
    const share = parseFloat(amount) / numPeople;
    
    // Get user names
    const participants = [];
    for (const id of allParticipants) {
      const user = await userRepo.findOne({ where: { id } });
      if (user) participants.push({ id, name: user.name, share: share.toFixed(2) });
    }
    
    const normalizedDate = date ? formatDateDDMMYYYY(date) : '';
    if (date && !normalizedDate) {
      return res.status(400).send('Invalid date format');
    }

    // Save expense
    const expense = new Expense();
    expense.description = description;
    expense.amount = parseFloat(amount);
    expense.date = normalizedDate;
    expense.tripId = parseInt(tripId);
    expense.payerId = parseInt(payerId);
    expense.participants = JSON.stringify(allParticipants); // Convert array to JSON string
    
    console.log('About to save trip expense:', {
      description,
      amount: expense.amount,
      date: expense.date,
      tripId: expense.tripId,
      payerId: expense.payerId,
      participants: expense.participants
    });
    
    try {
      const savedExpense = await expenseRepo.save(expense);
      console.log('Trip expense saved successfully:', savedExpense);
    } catch (error: any) {
      console.error('Error saving trip expense:', error.message);
      return res.status(500).send('Error saving trip expense: ' + error.message);
    }
    
    res.render('expense-result', { description, amount, date: formatDate(normalizedDate), participants, tripId: parseInt(tripId), tribeId: trip.tribeId, tripName: trip.name, tribeName: trip.tribe.name });
  });

  app.post('/calculate-expense', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { description, amount, date, splitWith, tribeId, payerId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    console.log('=== CALCULATE EXPENSE ===');
    console.log('User:', currentUser.name, '(ID:', currentUser.id, ')');
    console.log('Tribe ID from form:', tribeId);
    console.log('Description:', description);
    console.log('Amount:', amount);
    
    // Find tribe by id and verify user is a member
    const tribe = await tribeRepo.findOne({ where: { id: parseInt(tribeId) }, relations: ['members', 'members.user'] });
    if (!tribe) {
      console.log('Tribe not found:', tribeId);
      return res.redirect('/page1');
    }
    console.log('Found tribe:', tribe.name, '(ID:', tribe.id, ')');
    console.log('Tribe creator ID:', tribe.creatorId);
    console.log('Tribe members:', tribe.members.map(m => ({ id: m.userId, name: m.user?.name })));
    // Check if user is a member or creator
    const isMemberOrCreator = tribe.members.some(member => member.userId === currentUser.id) || tribe.creatorId === currentUser.id;
    if (!isMemberOrCreator) {
      console.log('User is not member or creator');
      return res.redirect('/page1');
    }
    // Check if payer is a member or creator
    const payerIdNum = parseInt(payerId);
    const isPayerMemberOrCreator = tribe.members.some(member => member.userId === payerIdNum) || tribe.creatorId === payerIdNum;
    if (!isPayerMemberOrCreator) {
      console.log('Payer is not member or creator');
      return res.redirect('/page1');
    }
    // splitWith is array of userIds - only selected members are included
    const selectedUserIds = Array.isArray(splitWith) ? splitWith.map(id => parseInt(id)) : [parseInt(splitWith)].filter(id => id);
    // Only include selected members (payer is NOT automatically included)
    const allParticipants = selectedUserIds.length > 0 ? selectedUserIds : [];
    
    if (allParticipants.length === 0) {
      console.log('No participants selected');
      return res.status(400).send('Please select at least one member to split the expense');
    }
    
    const numPeople = allParticipants.length;
    const share = parseFloat(amount) / numPeople;
    // Get user names
    const participants = [];
    for (const id of allParticipants) {
      const user = await userRepo.findOne({ where: { id } });
      if (user) participants.push({ id, name: user.name, share: share.toFixed(2) });
    }
    const normalizedDate = date ? formatDateDDMMYYYY(date) : '';
    if (date && !normalizedDate) {
      return res.status(400).send('Invalid date format');
    }

    // Save expense
    const expense = new Expense();
    expense.description = description;
    expense.amount = parseFloat(amount);
    expense.date = normalizedDate;
    expense.tribeId = tribe.id;
    expense.payerId = payerIdNum;
    expense.participants = JSON.stringify(allParticipants); // Convert array to JSON string
    console.log('About to save expense:', {
      description,
      amount: expense.amount,
      date: expense.date,
      tribeId: expense.tribeId,
      payerId: expense.payerId,
      participants: expense.participants
    });
    try {
      const savedExpense = await expenseRepo.save(expense);
      console.log('Expense saved successfully:', savedExpense);
      // Save tribeId to session for back/forward navigation
      req.session.currentTribeId = tribe.id;
    } catch (error: any) {
      console.error('Error saving expense:', error.message);
      return res.status(500).send('Error saving expense: ' + error.message);
    }
    res.render('expense-result', { description, amount, date: formatDate(normalizedDate), participants, tripId: null, tribeId: tribe.id, tribeName: tribe.name });
  });

  app.get('/expense-list/:tribeId?', async (req, res) => {
    try {
      if (!req.session.loggedIn) {
        return res.redirect('/');
      }
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      if (!currentUser) {
        return res.redirect('/');
      }
      // Find tribe where user is a member or creator
      let tribe = null;
      
      // If tribeId is provided in URL, use that
      if (req.params.tribeId) {
        const tribeId = parseInt(req.params.tribeId);
        tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members', 'members.user', 'creator'] });
        
        // Verify user is creator or member
        if (tribe) {
          const isCreator = tribe.creatorId === currentUser.id;
          const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
          if (!isCreator && !isMember) {
            tribe = null;
          } else {
            // Save tribeId to session for back/forward navigation
            req.session.currentTribeId = tribeId;
          }
        }
      }
      
      // Try session tribeId if not found from URL
      if (!tribe && req.session.currentTribeId) {
        tribe = await tribeRepo.findOne({ where: { id: req.session.currentTribeId }, relations: ['members', 'members.user', 'creator'] });
        
        // Verify user is still a member or creator
        if (tribe) {
          const isCreator = tribe.creatorId === currentUser.id;
          const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
          if (!isCreator && !isMember) {
            tribe = null;
          }
        }
      }
      
      // Otherwise find the first tribe user is a member of
      if (!tribe) {
        const tribeMember = await tribeMemberRepo.findOne({ where: { userId: currentUser.id }, relations: ['tribe', 'tribe.members', 'tribe.members.user', 'tribe.creator'] });
        if (tribeMember) {
          tribe = tribeMember.tribe;
          req.session.currentTribeId = tribe.id;
        } else {
          tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user', 'creator'] });
          if (tribe) {
            req.session.currentTribeId = tribe.id;
          }
        }
      }
      
      if (!tribe) {
        return res.redirect('/page1');
      }
      console.log('=== EXPENSE LIST ===');
      console.log('Current User:', currentUser.name, '(ID:', currentUser.id, ')');
      console.log('Found Tribe ID:', tribe.id);
      
      const expenses = await expenseRepo.find({ where: { tribeId: tribe.id }, relations: ['payer'], order: { date: 'DESC' } });
      console.log('Found expenses for tribe:', expenses.length, 'count');
      
      // Parse participants JSON string back to array and convert amount to number
      expenses.forEach(exp => {
        exp.date = formatDate(exp.date);
        exp.amount = parseFloat(exp.amount as any); // Convert to number
        try {
          if (typeof exp.participants === 'string') {
            exp.participants = JSON.parse(exp.participants);
          } else if (!Array.isArray(exp.participants)) {
            exp.participants = [];
          }
        } catch (e) {
          console.error('Error parsing participants:', e);
          exp.participants = [];
        }
      });
      // Get all tribe members including creator
      const memberIdSet = new Set<number>();
      const tribeMemberssList: any[] = [];
      
      if (tribe.creator && tribe.creator.id) {
        memberIdSet.add(tribe.creator.id);
        tribeMemberssList.push(tribe.creator);
      }
      
      if (tribe.members && tribe.members.length > 0) {
        tribe.members.forEach(m => {
          if (m.user && m.user.id && !memberIdSet.has(m.user.id)) {
            memberIdSet.add(m.user.id);
            tribeMemberssList.push(m.user);
          }
        });
      }
      
      const tribeMembers = tribeMemberssList;
      console.log('Expense list - tribe members:', tribeMembers.map(u => ({ id: u.id, name: u.name })));
      console.log('Expenses with parsed participants:', expenses);
      res.render('expense-list', { expenses, tribeMembers, tribeId: tribe.id, tribe });
    } catch (error) {
      console.error('Error in expense-list:', error);
      res.status(500).render('error', { message: 'Internal server error loading expenses. Please try again.', error });
    }
  });

  app.post('/add-to-tribe', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { userId } = req.body;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    const userToAdd = await userRepo.findOne({ where: { id: parseInt(userId) } });
    if (!currentUser || !userToAdd) {
      return res.redirect('/page1');
    }

    // Find tribe for current user
    const tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id } });
    if (!tribe) {
      return res.redirect('/page1');
    }

    // Check if already member
    const existingMember = await tribeMemberRepo.findOne({ where: { tribeId: tribe.id, userId: userToAdd.id } });
    if (!existingMember) {
      const member = new TribeMember();
      member.tribeId = tribe.id;
      member.userId = userToAdd.id;
      await tribeMemberRepo.save(member);
    }

    res.redirect('/page1');
  });
  app.get('/logout', (req, res) => {
    req.session.destroy(() => {
      res.redirect('/');
    });
  });

  // Upload tribe media route
  app.post('/tribe/:id/upload-media', upload.single('media'), async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      const tribeId = parseInt(req.params.id);
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      // Check if user is the tribe creator or a member
      const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members'] });
      if (!tribe) {
        return res.status(404).json({ success: false, message: 'Tribe not found' });
      }
      
      const isCreator = tribe.creatorId === currentUser.id;
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      
      if (!isCreator && !isMember) {
        return res.status(403).json({ success: false, message: 'Not authorized to upload to this tribe' });
      }

      if (!req.file) {
        return res.status(400).json({ success: false, message: 'No file provided' });
      }

      // Upload file to local storage
      const uploadedFile = await uploadFileToS3(req.file.buffer, req.file.originalname, req.file.mimetype);

      // Save to database
      const tribeMedia = new TribeMedia();
      tribeMedia.tribeId = tribeId;
      tribeMedia.uploadedBy = currentUser.id;
      tribeMedia.fileKey = uploadedFile.key;
      tribeMedia.fileUrl = uploadedFile.url;
      tribeMedia.fileType = uploadedFile.fileType;
      
      await tribeMediaRepo.save(tribeMedia);

      res.json({ success: true, message: 'File uploaded successfully' });
    } catch (error: any) {
      console.error('Upload error:', error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.post('/upload-tribe-media/:id', upload.array('mediaFile', 20), async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      const tribeId = parseInt(req.params.id);
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      // Check if user is the tribe creator or a member
      const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members'] });
      if (!tribe) {
        return res.status(404).json({ success: false, message: 'Tribe not found' });
      }
      
      const isCreator = tribe.creatorId === currentUser.id;
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      
      if (!isCreator && !isMember) {
        return res.status(403).json({ success: false, message: 'Not authorized to upload to this tribe' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'No file provided' });
      }

      // Upload all files
      const uploads = [];
      for (const file of req.files) {
        try {
          const uploadedFile = await uploadFileToS3(file.buffer, file.originalname, file.mimetype);
          
          const tribeMedia = new TribeMedia();
          tribeMedia.tribeId = tribeId;
          tribeMedia.uploadedBy = currentUser.id;
          tribeMedia.fileKey = uploadedFile.key;
          tribeMedia.fileUrl = uploadedFile.url;
          tribeMedia.fileType = uploadedFile.fileType;
          
          await tribeMediaRepo.save(tribeMedia);
          uploads.push(tribeMedia);
        } catch (fileError: any) {
          console.error(`Error uploading file ${file.originalname}:`, fileError);
        }
      }

      if (uploads.length === 0) {
        return res.status(500).json({ success: false, message: 'No files were successfully uploaded' });
      }

      res.json({ success: true, message: `${uploads.length} file(s) uploaded successfully`, files: uploads });
    } catch (error: any) {
      console.error('Upload error:', error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Legacy multi-file upload route (kept for backward compatibility)
  app.post('/upload-tribe-media-multi/:id', upload.array('media', 10), async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      const tribeId = parseInt(req.params.id);
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      // Check if user is the tribe creator or a member
      const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members'] });
      if (!tribe) {
        return res.status(404).json({ success: false, message: 'Tribe not found' });
      }
      
      const isCreator = tribe.creatorId === currentUser.id;
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      
      if (!isCreator && !isMember) {
        return res.status(403).json({ success: false, message: 'Not authorized to upload to this tribe' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'No files provided' });
      }

      // Upload all files
      const uploads = [];
      for (const file of req.files) {
        const uploadedFile = await uploadFileToS3(file.buffer, file.originalname, file.mimetype);
        
        const tribeMedia = new TribeMedia();
        tribeMedia.tribeId = tribeId;
        tribeMedia.uploadedBy = currentUser.id;
        tribeMedia.fileKey = uploadedFile.key;
        tribeMedia.fileUrl = uploadedFile.url;
        tribeMedia.fileType = uploadedFile.fileType;
        
        await tribeMediaRepo.save(tribeMedia);
        uploads.push(tribeMedia);
      }

      res.json({ success: true, message: `${uploads.length} file(s) uploaded successfully`, files: uploads });
    } catch (error: any) {
      console.error('Upload error:', error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Delete tribe media route
  app.post('/delete-tribe-media/:id', async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }

    try {
      const tribeId = parseInt(req.params.id);
      const mediaKey = req.body.mediaKey;
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.redirect('/');
      }

      // Check if user is part of the tribe
      const tribe = await tribeRepo.findOne({ where: { id: tribeId }, relations: ['members'] });
      if (!tribe) {
        return res.status(404).send('Tribe not found');
      }
      
      const isCreator = tribe.creatorId === currentUser.id;
      const isMember = tribe.members && tribe.members.some(m => m.userId === currentUser.id);
      
      if (!isCreator && !isMember) {
        return res.status(403).send('Not authorized');
      }

      // Find media and check if user is the uploader
      const media = await tribeMediaRepo.findOne({ where: { tribeId, fileKey: mediaKey } });
      if (!media) {
        return res.status(404).send('Media not found');
      }
      
      // Only allow deletion if user is the uploader
      if (media.uploadedBy !== currentUser.id) {
        return res.status(403).send('You can only delete media you uploaded');
      }

      // Delete file from storage
      await deleteFileFromS3(mediaKey);
      // Delete from database
      await tribeMediaRepo.remove(media);

      res.redirect(`/edit-tribe/${tribeId}`);
    } catch (error: any) {
      console.error('Delete error:', error);
      res.status(500).send('Error deleting media');
    }
  });

  // Upload trip media
  app.post('/upload-trip-media/:id', upload.array('media', 10), async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      const tripId = parseInt(req.params.id);
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      // Check if user is the trip creator or a participant
      const trip = await tripRepo.findOne({ where: { id: tripId } });
      if (!trip) {
        return res.status(404).json({ success: false, message: 'Trip not found' });
      }
      
      const isCreator = trip.creatorId === currentUser.id;
      let isParticipant = false;
      if (trip.participants) {
        try {
          const participantIds = JSON.parse(trip.participants);
          isParticipant = participantIds.includes(currentUser.id);
        } catch (e) {
          isParticipant = false;
        }
      }
      
      if (!isCreator && !isParticipant) {
        return res.status(403).json({ success: false, message: 'Not authorized to upload to this trip' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'No files provided' });
      }

      // Upload all files
      const uploads = [];
      for (const file of req.files) {
        const uploadedFile = await uploadFileToS3(file.buffer, file.originalname, file.mimetype);
        
        const tripMedia = new TribeMedia();
        tripMedia.tripId = tripId;
        tripMedia.tribeId = trip.tribeId; // Store tribe ID as well
        tripMedia.uploadedBy = currentUser.id;
        tripMedia.fileKey = uploadedFile.key;
        tripMedia.fileUrl = uploadedFile.url;
        tripMedia.fileType = uploadedFile.fileType;
        
        await tribeMediaRepo.save(tripMedia);
        uploads.push(tripMedia);
      }

      res.json({ success: true, message: `${uploads.length} file(s) uploaded successfully`, files: uploads });
    } catch (error: any) {
      console.error('Upload error:', error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Delete trip media
  app.post('/delete-trip-media/:id', async (req: any, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }

    try {
      const tripId = parseInt(req.params.id);
      const mediaKey = req.body.mediaKey;
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.redirect('/');
      }

      // Find media
      const media = await tribeMediaRepo.findOne({ where: { tripId, fileKey: mediaKey } });
      if (!media) {
        return res.status(404).send('Media not found');
      }

      // Check if user is the trip creator or the uploader
      const trip = await tripRepo.findOne({ where: { id: tripId } });
      const isCreator = trip && trip.creatorId === currentUser.id;
      const isUploader = media.uploadedBy === currentUser.id;
      
      if (!isCreator && !isUploader) {
        return res.status(403).send('You can only delete media you uploaded or you must be the trip creator');
      }

      // Delete file from storage
      await deleteFileFromS3(mediaKey);
      // Delete from database
      await tribeMediaRepo.remove(media);

      res.redirect(`/edit-trip/${tripId}`);
    } catch (error: any) {
      console.error('Delete error:', error);
      res.status(500).send('Error deleting media');
    }
  });

  // Delete tribe (soft delete - mark with endDate)
  app.post('/delete-tribe/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not logged in' });
    }

    try {
      const tribeId = parseInt(req.params.id);
      const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
      
      if (!currentUser) {
        return res.status(401).json({ error: 'User not found' });
      }

      const tribe = await tribeRepo.findOne({ where: { id: tribeId } });
      if (!tribe) {
        return res.status(404).json({ error: 'Tribe not found' });
      }

      // Only creator can delete
      if (tribe.creatorId !== currentUser.id) {
        return res.status(403).json({ error: 'Only tribe creator can delete' });
      }

      // Soft delete: mark tribe with endDate
      tribe.endDate = new Date().toISOString();
      await tribeRepo.save(tribe);

      // Also mark all trips in this tribe as deleted
      const trips = await tripRepo.find({ where: { tribeId } });
      for (const trip of trips) {
        trip.isDeleted = true;
        await tripRepo.save(trip);
      }

      return res.json({ success: true, message: 'Tribe deleted successfully' });
    } catch (error: any) {
      console.error('Error deleting tribe:', error);
      res.status(500).json({ error: 'Error deleting tribe' });
    }
  });

  // Create HTTP server for Socket.io
  const httpServer = createServer(app);

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Setup Socket.io
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  // Socket.io connection handling
  io.on('connection', (socket) => {
    // Join user to their own room (using userId)
    socket.on('join_user_room', (userId: number) => {
      socket.join(`user_${userId}`);
    });

    // Handle sending messages (1-on-1)
    socket.on('send-message', async (data: { senderId: number; receiverId: number; content: string; fileUrl?: string; fileName?: string; fileType?: string; clientTempId?: string }) => {
      try {
        const serverNow = new Date();
        
        // Save message with explicit timestamp using query builder to override DB default
        const result = await messageRepo
          .createQueryBuilder()
          .insert()
          .into(Message)
          .values({
            senderId: data.senderId,
            receiverId: data.receiverId,
            content: data.content,
            fileUrl: data.fileUrl || undefined,
            fileName: data.fileName || undefined,
            fileType: data.fileType || undefined,
            createdAt: serverNow,
            readBy: [String(data.senderId)]
          })
          .returning('*')
          .execute();
        
        const savedMessage = await messageRepo.findOne({ where: { id: result.identifiers[0].id } });

        if (!savedMessage) {
          throw new Error('Failed to retrieve saved message');
        }

        // Get sender info
        const sender = await userRepo.findOne({ where: { id: data.senderId } });

        // Emit to receiver's room
        io.to(`user_${data.receiverId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          receiverId: savedMessage.receiverId,
          content: savedMessage.content,
          fileUrl: savedMessage.fileUrl,
          fileName: savedMessage.fileName,
          fileType: savedMessage.fileType,
          createdAt: savedMessage.createdAt,
          readBy: savedMessage.readBy || [],
          clientTempId: data.clientTempId,
          sender: { id: data.senderId, name: sender?.name || 'Unknown' }
        });

        // Emit back to sender for confirmation
        io.to(`user_${data.senderId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          receiverId: savedMessage.receiverId,
          content: savedMessage.content,
          fileUrl: savedMessage.fileUrl,
          fileName: savedMessage.fileName,
          fileType: savedMessage.fileType,
          createdAt: savedMessage.createdAt,
          readBy: savedMessage.readBy || [],
          clientTempId: data.clientTempId,
          senderName: sender?.name || 'Unknown'
        });
      } catch (error) {
        console.error('Error saving message:', error);
        socket.emit('message-error', { error: 'Failed to send message' });
      }
    });

    // Handle group messages (tribes and trips)
    socket.on('send-group-message', async (data: { senderId: number; groupType: string; groupId: number; content: string; fileUrl?: string; fileName?: string; fileType?: string; clientTempId?: string }) => {
      try {
        const serverNow = new Date();
        
        const messageData: any = {
          senderId: data.senderId,
          content: data.content,
          fileUrl: data.fileUrl || undefined,
          fileName: data.fileName || undefined,
          fileType: data.fileType || undefined,
          createdAt: serverNow,
          readBy: [String(data.senderId)]
        };

        if (data.groupType === 'tribe') {
          messageData.tribeId = data.groupId;
        } else if (data.groupType === 'trip') {
          messageData.tripId = data.groupId;
        }

        // Save message
        const result = await messageRepo
          .createQueryBuilder()
          .insert()
          .into(Message)
          .values(messageData)
          .returning('*')
          .execute();
        
        const savedMessage = await messageRepo.findOne({ where: { id: result.identifiers[0].id } });

        if (!savedMessage) {
          throw new Error('Failed to retrieve saved message');
        }

        // Get sender info
        const sender = await userRepo.findOne({ where: { id: data.senderId } });

        // Broadcast to group room
        const roomName = `${data.groupType}_${data.groupId}`;
        io.to(roomName).emit('receive-group-message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          content: savedMessage.content,
          fileUrl: savedMessage.fileUrl,
          fileName: savedMessage.fileName,
          fileType: savedMessage.fileType,
          createdAt: savedMessage.createdAt,
          readBy: savedMessage.readBy || [],
          clientTempId: data.clientTempId,
          groupId: data.groupId,
          groupType: data.groupType,
          sender: { id: data.senderId, name: sender?.name || 'Unknown' }
        });
      } catch (error) {
        console.error('Error saving group message:', error);
        socket.emit('message-error', { error: 'Failed to send message' });
      }
    });

    async function buildUnreadCounts(userId: number) {
      const unreadCounts: { [key: string]: number } = {};
      const userIdStr = String(userId);

      const receivedMessages = await messageRepo.find({
        where: { receiverId: userId, tribeId: IsNull(), tripId: IsNull() }
      });

      receivedMessages.forEach(msg => {
        const readBy = (msg.readBy || []).map(String);
        if (readBy.includes(userIdStr)) {
          return;
        }
        const key = String(msg.senderId);
        unreadCounts[key] = (unreadCounts[key] || 0) + 1;
      });

      const userTribes = await tribeMemberRepo.find({
        where: { userId: userId },
        relations: ['tribe']
      });
      const tribeIds = userTribes.map(member => member.tribeId);

      if (tribeIds.length > 0) {
        const tribeMessages = await messageRepo.find({
          where: { tribeId: In(tribeIds) }
        });
        tribeMessages.forEach(msg => {
          const readBy = (msg.readBy || []).map(String);
          if (readBy.includes(userIdStr)) {
            return;
          }
          const key = `tribe_${msg.tribeId}`;
          unreadCounts[key] = (unreadCounts[key] || 0) + 1;
        });
      }

      const tripWhere: Array<{ creatorId?: number; tribeId?: any }> = [{ creatorId: userId }];
      if (tribeIds.length > 0) {
        tripWhere.push({ tribeId: In(tribeIds) });
      }

      const trips = await tripRepo.find({
        where: tripWhere,
        select: ['id']
      });
      const tripIds = trips.map(trip => trip.id);

      let tripMessages: Message[] = [];
      if (tripIds.length > 0) {
        tripMessages = await messageRepo.find({
          where: { tripId: In(tripIds) }
        });
      }

      tripMessages.forEach(msg => {
        if (!msg.tripId) return;
        const readBy = (msg.readBy || []).map(String);
        if (readBy.includes(userIdStr)) {
          return;
        }
        const key = `trip_${msg.tripId}`;
        unreadCounts[key] = (unreadCounts[key] || 0) + 1;
      });

      return unreadCounts;
    }

    socket.on('mark_chat_read', async (data: { userId: number; chatType: 'direct' | 'tribe' | 'trip'; chatId: number }) => {
      try {
        const userId = data.userId;
        const userIdStr = String(userId);

        let messages: Message[] = [];
        if (data.chatType === 'direct') {
          messages = await messageRepo.find({
            where: {
              receiverId: userId,
              senderId: data.chatId,
              tribeId: IsNull(),
              tripId: IsNull()
            }
          });
        } else if (data.chatType === 'tribe') {
          messages = await messageRepo.find({
            where: { tribeId: data.chatId }
          });
        } else if (data.chatType === 'trip') {
          messages = await messageRepo.find({
            where: { tripId: data.chatId }
          });
        }

        const updated = messages.filter(msg => !(msg.readBy || []).map(String).includes(userIdStr));
        if (updated.length > 0) {
          updated.forEach(msg => {
            const readBy = (msg.readBy || []).map(String);
            if (!readBy.includes(userIdStr)) {
              readBy.push(userIdStr);
              msg.readBy = readBy;
            }
          });
          await messageRepo.save(updated);

          if (data.chatType === 'direct') {
            const messageIds = updated.map(msg => msg.id);
            const senderIds = Array.from(new Set(updated.map(msg => msg.senderId)));
            senderIds.forEach(senderId => {
              if (senderId !== userId) {
                io.to(`user_${senderId}`).emit('messages_read', {
                  messageIds,
                  readerId: userId,
                  chatType: 'direct',
                  chatId: data.chatId
                });
              }
            });
          } else {
            const roomName = `${data.chatType}_${data.chatId}`;
            const readUpdates = updated.map(msg => ({
              id: msg.id,
              readByCount: (msg.readBy || []).length
            }));
            io.to(roomName).emit('group_messages_read', {
              readerId: userId,
              chatType: data.chatType,
              chatId: data.chatId,
              readUpdates
            });
          }
        }

        const unreadCounts = await buildUnreadCounts(userId);
        io.to(`user_${userId}`).emit('unread_messages_count', { unreadCounts });
      } catch (error) {
        console.error('Error marking chat as read:', error);
      }
    });

    // Handle request for unread messages
    socket.on('get_unread_messages', async (data: { userId: number }) => {
      try {
        const unreadCounts = await buildUnreadCounts(data.userId);
        io.to(`user_${data.userId}`).emit('unread_messages_count', { unreadCounts });
      } catch (error) {
        console.error('Error getting unread messages:', error);
      }
    });

    // Join group room
    socket.on('join-group', (groupType: string, groupId: number | string) => {
      const roomName = `${groupType}_${groupId}`;
      socket.join(roomName);
      console.log(`User ${socket.id} joined room: ${roomName}`);
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
    
    // Initialize database in the background AFTER server is listening
    initializeDatabase().then(result => {
      console.log('✓ Database initialized successfully in background');
      userRepo = result.userRepo;
      tribeRepo = result.tribeRepo;
      tribeMemberRepo = result.tribeMemberRepo;
      expenseRepo = result.expenseRepo;
      tribeMediaRepo = result.tribeMediaRepo;
      tripRepo = result.tripRepo;
      friendRepo = result.friendRepo;
      friendRequestRepo = result.friendRequestRepo;
      messageRepo = result.messageRepo;
    }).catch(error => {
      console.warn('⚠ Database initialization failed in background:', error.message);
      console.warn('Continuing with mock repos - some features will be unavailable');
    });
  });

  // Handle uncaught exceptions
  process.on('uncaughtException', (error: any) => {
    console.error('Uncaught exception:', error);
  });
  
  // Handle unhandled rejections
  process.on('unhandledRejection', (error: any) => {
    console.error('Unhandled rejection:', error);
  });
}

main().catch(console.error);