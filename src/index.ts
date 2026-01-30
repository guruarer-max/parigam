import 'dotenv/config';
import "reflect-metadata";
import { DataSource, Repository, In, IsNull } from "typeorm";
import { User } from "./entities/User";
import { Message } from "./entities/Message";
import { Tribe } from "./entities/Tribe";
import { TribeMember } from "./entities/TribeMember";
import { Expense } from "./entities/Expense";
import { TribeMedia } from "./entities/TribeMedia";
import { Trip } from "./entities/Trip";
import express from 'express';
import session from 'express-session';
import path from 'path';
import multer from 'multer';
import { uploadFileToS3, deleteFileFromS3, getDecompressedFile } from './services/s3Service';
import { generateOTP, sendEmailOTP, validateOTP, generateResetToken, sendPasswordResetEmail } from './services/emailService';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const day = date.getDate().toString().padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

declare module 'express-session' {
  interface SessionData {
    loggedIn: boolean;
    userName: string;
    currentTribeId?: number;
    userId?: number;
  }
}

const app = express();
const port = 3000;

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

// Handle compressed media files - decompress on the fly
app.get('/uploads/:filename', async (req, res) => {
  const filename = req.params.filename;
  
  try {
    // If file is compressed (ends with .gz), decompress and serve
    if (filename.endsWith('.gz')) {
      const decompressedBuffer = await getDecompressedFile(filename);
      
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
      res.sendFile(path.join(__dirname, '../uploads', filename));
    }
  } catch (error) {
    console.error('Error serving file:', error);
    res.status(404).send('File not found');
  }
});

// Serve static files from uploads directory (for non-gz files)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Serve static files from views directory (for CSS, etc.)
app.use('/views', express.static(path.join(__dirname, '../src/views')));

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

app.use(express.json());

app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'secret',
  resave: false,
  saveUninitialized: true
}));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../src/views'));

// Middleware to pass loggedIn status to all views
app.use((req, res, next) => {
  res.locals.loggedIn = req.session.loggedIn || false;
  res.locals.userName = req.session.userName || null;
  res.locals.userId = req.session.userId || null;
  next();
});

async function initializeDatabase(): Promise<{ userRepo: Repository<User>, messageRepo: Repository<Message>, tribeRepo: Repository<Tribe>, tribeMemberRepo: Repository<TribeMember>, expenseRepo: Repository<Expense>, tribeMediaRepo: Repository<TribeMedia>, tripRepo: Repository<Trip> }> {
  console.log("Initializing database...");
  const dbHost = process.env.DB_HOST;
  const dbPort = process.env.DB_PORT;
  const dbUser = process.env.DB_USER;
  const dbName = process.env.DB_NAME;
  const dbPassword = process.env.DB_PASSWORD;
  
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
    synchronize: true,
    logging: false,
    entities: [User, Message, Tribe, TribeMember, Expense, TribeMedia, Trip],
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
  
  const AppDataSource = new DataSource(dataSourceConfig);

  // Retry logic for database connection
  let retries = 15;
  let lastError: any;
  
  while (retries > 0) {
    try {
      console.log(`Attempting database connection (${16 - retries}/15)...`);
      await AppDataSource.initialize();
      console.log("PostgreSQL Database connected successfully");
      console.log("TypeORM Entities:", AppDataSource.entityMetadatas.map(em => em.tableName));
      
      const userRepo = AppDataSource.getRepository(User);
      const messageRepo = AppDataSource.getRepository(Message);
      const tribeRepo = AppDataSource.getRepository(Tribe);
      const tribeMemberRepo = AppDataSource.getRepository(TribeMember);
      const expenseRepo = AppDataSource.getRepository(Expense);
      const tribeMediaRepo = AppDataSource.getRepository(TribeMedia);
      const tripRepo = AppDataSource.getRepository(Trip);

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

      return { userRepo, messageRepo, tribeRepo, tribeMemberRepo, expenseRepo, tribeMediaRepo, tripRepo };
    } catch (error: any) {
      lastError = error;
      retries--;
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
          messageRepo: createMockRepo() as any,
          tribeRepo: createMockRepo() as any,
          tribeMemberRepo: createMockRepo() as any,
          expenseRepo: createMockRepo() as any,
          tribeMediaRepo: createMockRepo() as any,
          tripRepo: createMockRepo() as any
        };
      }
    }
  }
  
  // Shouldn't reach here, but just in case
  throw lastError;
}

async function main() {
  let userRepo: Repository<User>;
  let messageRepo: Repository<Message>;
  let tribeRepo: Repository<Tribe>;
  let tribeMemberRepo: Repository<TribeMember>;
  let expenseRepo: Repository<Expense>;
  let tribeMediaRepo: Repository<TribeMedia>;
  let tripRepo: Repository<Trip>;
  
  try {
    const result = await initializeDatabase();
    userRepo = result.userRepo;
    messageRepo = result.messageRepo;
    tribeRepo = result.tribeRepo;
    tribeMemberRepo = result.tribeMemberRepo;
    expenseRepo = result.expenseRepo;
    tribeMediaRepo = result.tribeMediaRepo;
    tripRepo = result.tripRepo;
  } catch (error: any) {
    console.warn('Database connection failed:', error.message);
    console.warn('Starting server without database. Features will be limited.');
    // Create dummy repos that will error if used
    userRepo = {} as any;
    messageRepo = {} as any;
    tribeRepo = {} as any;
    tribeMemberRepo = {} as any;
    expenseRepo = {} as any;
    tribeMediaRepo = {} as any;
    tripRepo = {} as any;
  }

  // Health check endpoint for Cloud Run
  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy' });
  });

  app.get('/', (req, res) => {
    if (req.session.loggedIn) {
      res.redirect('/dashboard');
    } else {
      res.render('login', { message: null });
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
        res.redirect('/menu');
      } else {
        res.render('login', { message: 'Invalid credentials' });
      }
    } catch (error: any) {
      console.error('Login error:', error.message);
      res.render('login', { message: 'Database connection error. Please try again later.' });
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
      return res.render('login', { message: 'User not found' });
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
      res.render('login', { message: 'Invalid or expired OTP code' });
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
    res.render('menu', { userName: req.session.userName });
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
            
            // Delete user's messages
            await messageRepo.delete({ senderId: user.id });
            await messageRepo.delete({ receiverId: user.id });
            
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
      
      res.render('profile', {
        loggedIn: true,
        userId: user.id,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber,
          createdAt: user.createdAt,
          isEmailVerified: user.isEmailVerified
        }
      });
    } catch (error) {
      console.error('Error fetching user profile:', error);
      res.status(500).send('Error loading profile');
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
  app.get('/chat', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    
    const tribeId = req.query.tribeId ? parseInt(req.query.tribeId as string) : null;
    const mode = req.query.mode as string; // 'users-only' or 'all'
    
    console.log('Chat route - tribeId:', tribeId, 'mode:', mode);
    
    const allUsers = await userRepo.find();
    const currentUser = allUsers.find(u => u.name === req.session.userName);
    if (!currentUser) {
      return res.redirect('/');
    }
    const currentUserId = currentUser.id;
    // Filter out the current user from all users
    const otherUsers = allUsers.filter(u => u.id !== currentUserId);
    let users = otherUsers;
    let tribes: any[] = [];
    
    if (mode === 'users-only') {
      // Home page mode: show all users, and also load tribes for filtering
      console.log('Mode: users-only - showing all users, loading tribes for filter');
      console.log('Total users being sent:', users.length);
      console.log('User IDs:', users.map(u => ({ id: u.id, name: u.name })));
      
      // Get user's tribes for the filter option
      const createdTribes = await tribeRepo.find({ 
        where: { creatorId: currentUserId },
        relations: ['members']
      });
      
      const memberTribes = await tribeMemberRepo.find({
        where: { userId: currentUserId },
        relations: ['tribe', 'tribe.members']
      });
      
      console.log('Created tribes:', createdTribes.length);
      console.log('Member tribes:', memberTribes.length);
      
      // Exclude deleted tribes (endDate means deleted)
      const createdActiveTribes = createdTribes.filter(t => !t.endDate);
      const memberActiveTribes = memberTribes.filter(m => !m.tribe.endDate).map(m => m.tribe);
      
      tribes = [
        ...createdActiveTribes,
        ...memberActiveTribes
      ];
      
      console.log('Total tribes for filter:', tribes.length);
      console.log('Tribe names:', tribes.map(t => ({ id: t.id, name: t.name })));
    } else if (tribeId) {
      // Tribe page mode: show only users in this tribe
      console.log('🔵 TRIBE CHAT MODE - tribeId:', tribeId);
      
      const tribe = await tribeRepo.findOne({ 
        where: { id: tribeId },
        relations: ['members']
      });
      
      if (tribe && !tribe.endDate) {
        // Get members of this tribe
        const tribeMembers = await tribeMemberRepo.find({
          where: { tribeId: tribeId }
        });
        
        console.log('🔵 Tribe found:', tribe.name);
        console.log('🔵 Tribe members found:', tribeMembers.length);
        console.log('🔵 Tribe creator:', tribe.creatorId);
        console.log('🔵 Current user:', currentUserId);
        
        // Get user IDs from tribe members plus the creator
        const tribeUserIds = tribeMembers.map(m => m.userId);
        if (!tribeUserIds.includes(tribe.creatorId)) {
          tribeUserIds.push(tribe.creatorId);
        }
        
        console.log('🔵 All tribe user IDs:', tribeUserIds);
        console.log('🔵 Total other users before filter:', otherUsers.length);
        
        // Filter to show only users who are in this tribe (excluding current user)
        users = otherUsers.filter(u => tribeUserIds.includes(u.id!));
        
        console.log('🔵 Filtered users count:', users.length);
        console.log('🔵 Filtered user IDs:', users.map(u => ({ id: u.id, name: u.name })));
        
        // When in tribe mode, only show the current tribe in the list
        tribes = [tribe];
      } else {
        console.log('🔵 Tribe not found for id:', tribeId);
        // If tribe not found, show no users and no tribes
        users = [];
        tribes = [];
      }
    } else {
      // Default mode: show all users and all active tribes
      const createdTribes = await tribeRepo.find({ 
        where: { creatorId: currentUserId },
        relations: ['members']
      });
      
      const memberTribes = await tribeMemberRepo.find({
        where: { userId: currentUserId },
        relations: ['tribe', 'tribe.members']
      });
      
      // Exclude deleted tribes
      const createdActiveTribes = createdTribes.filter(t => !t.endDate);
      const memberActiveTribes = memberTribes.filter(m => !m.tribe.endDate).map(m => m.tribe);
      
      tribes = [
        ...createdActiveTribes,
        ...memberActiveTribes
      ];
    }
    
    // Get all trips where user is a participant or creator, excluding deleted trips
    const trips = await tripRepo.find();
    console.log('All trips:', trips.map(t => ({ id: t.id, name: t.name, creatorId: t.creatorId, participants: t.participants })));
    const userTrips = trips.filter(trip => {
      // Skip deleted trips
      if (trip.isDeleted) return false;
      // Include if user is creator
      if (trip.creatorId === currentUser.id) return true;
      // Or if user is a participant
      if (!trip.participants) return false;
      try {
        const ids = JSON.parse(trip.participants).map(Number);
        return Array.isArray(ids) && ids.includes(Number(currentUser.id));
      } catch {
        return false;
      }
    });
    console.log('User trips for user', currentUser.id, ':', userTrips.map(t => ({ id: t.id, name: t.name, creatorId: t.creatorId, participants: t.participants })));
    res.render('chat-with', { users, currentUserId: currentUser.id, tribes, trips: userTrips || [] });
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
    res.render('Buildyourtribe', { users: filteredUsers, tribe: null });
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
    
    // Get tribes where user is creator
    const createdTribes = await tribeRepo.find({ where: { creatorId: currentUser.id }, relations: ['members', 'members.user'] });
    
    // Get tribes where user is a member
    const memberTribes = await tribeMemberRepo.find({ where: { userId: currentUser.id }, relations: ['tribe', 'tribe.members', 'tribe.members.user'] });
    
    // Combine tribes and remove duplicates using Set
    const tribeIdSet = new Set<number>();
    const allTribes: any[] = [];
    
    createdTribes.forEach(tribe => {
      if (!tribeIdSet.has(tribe.id)) {
        tribeIdSet.add(tribe.id);
        allTribes.push(tribe);
      }
    });
    
    memberTribes.forEach(tm => {
      if (!tribeIdSet.has(tm.tribe.id)) {
        tribeIdSet.add(tm.tribe.id);
        allTribes.push(tm.tribe);
      }
    });
    
    res.render('tribes', { tribes: allTribes });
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
    const trips = await tripRepo.find({ where: { tribeId: tribeId }, order: { startDate: 'ASC' } });
    console.log('All trips for tribe:', trips.length, trips);
    const activeTrips = trips; // Include all trips, deleted ones will be greyed out
    console.log('Active trips:', activeTrips.length, activeTrips);
    
    // Always ensure trips is an array
    const tripsToRender = activeTrips || [];
    console.log('Rendering with trips:', tripsToRender.length);
    
    res.render('tribe-trips', { tribe, trips: tripsToRender });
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

    // Build members list (just the users, not the creator)
    const members = (tribe.members || []).map(m => ({ id: m.user.id, name: m.user.name }));

    res.render('create-trip', { tribe, members });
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
      
      // Parse participants (comes as array of user IDs)
      let participantIds = Array.isArray(participants) ? participants : (participants ? [participants] : []);
      
      // Convert to numbers
      participantIds = participantIds.map(id => parseInt(id));
      
      // Always include the creator as a participant if not already included
      if (!participantIds.includes(currentUser.id)) {
        participantIds.push(currentUser.id);
      }
      
      console.log('Final participantIds:', participantIds);
      
      const trip = new Trip();
      trip.name = name;
      trip.description = description || '';
      trip.source = source;
      trip.destination = destination;
      trip.startDate = startDate;
      trip.endDate = endDate;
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
      
      trip.name = name;
      trip.description = description || '';
      trip.source = source;
      trip.destination = destination;
      trip.startDate = startDate;
      trip.endDate = endDate;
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

    // Parse participants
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

    // Build members list
    const allMembers = tribe.creator ? [{ id: tribe.creator.id, name: tribe.creator.name }] : [];
    if (tribe.members) {
      tribe.members.forEach(m => {
        if (m.user && !allMembers.find(x => x.id === m.user.id)) {
          allMembers.push({ id: m.user.id, name: m.user.name });
        }
      });
    }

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

    let currentParticipants: number[] = [];
    if (trip.participants) {
      try {
        currentParticipants = JSON.parse(trip.participants).map(Number);
      } catch (e) {}
    }

    const updatedParticipants = [...new Set([...currentParticipants, ...membersToAdd.map(Number)])];
    trip.participants = JSON.stringify(updatedParticipants);
    await tripRepo.save(trip);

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

  app.get('/chatgpt', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    res.render('chatgpt');
  });

  app.post('/chatgpt-ask', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.json({ success: false, message: 'Not logged in' });
    }
    
    const { prompt, tone, length, language, fromPlace, toPlace, date, modeOfTravel, numberOfDays } = req.body;
    
    if (!prompt || !tone || !length || !language || !fromPlace || !toPlace || !date || !modeOfTravel || !numberOfDays) {
      return res.json({ success: false, message: 'All fields are required' });
    }
    
    try {
      // Create a refined prompt based on user inputs
      const refinedPrompt = `${prompt}\\n\\nFrom: ${fromPlace}\\nTo: ${toPlace}\\nDate: ${date}\\nMode of Travel: ${modeOfTravel}\\n\\nRespond in ${tone} tone with ${length} length response in ${language} language.`;
      
      // Use Groq API (Free tier)
      const apiKey = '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';
      
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'system',
              content: `You are a helpful assistant. From place: ${fromPlace}, To place: ${toPlace}, Date: ${date}, Number of Days: ${numberOfDays}, Mode of Travel: ${modeOfTravel}. Respond in ${tone} tone with ${length} length response in ${language} language.`
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.7,
          max_tokens: length === 'Short' ? 300 : length === 'Medium' ? 600 : 1000
        })
      });
      
      const data = await response.json();
      
      if (data.choices && data.choices[0] && data.choices[0].message) {
        const aiResponse = data.choices[0].message.content;
        return res.json({ success: true, response: aiResponse });
      } else if (data.error) {
        return res.json({ success: false, message: 'AI Error: ' + (data.error.message || JSON.stringify(data.error)) });
      } else {
        return res.json({ success: false, message: 'Unexpected response from AI' });
      }
    } catch (error: unknown) {
      console.error('Error calling Groq API:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return res.json({ success: false, message: 'Error: ' + errorMessage });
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
    
    res.render('edit-tribe', { tribe, members: tribe.members, tribeMedia, availableUsers, isCreator, currentUserId: currentUser.id });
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
    
    res.render('edit-tribe', { tribe, members: tribe.members, tribeMedia, availableUsers, isCreator, currentUserId: currentUser.id });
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

  app.get('/chat/:userId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }
    const { userId } = req.params;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    const otherUser = await userRepo.findOne({ where: { id: parseInt(userId) } });
    if (!currentUser || !otherUser) {
      return res.redirect('/chat');
    }
    const messages = await messageRepo.find({
      where: [
        { senderId: currentUser.id, receiverId: otherUser.id },
        { senderId: otherUser.id, receiverId: currentUser.id }
      ],
      relations: ['sender', 'receiver'],
      order: { createdAt: 'ASC' }
    });
    
    // Get all users except current user for the sidebar
    const allUsers = await userRepo.find();
    const usersList = allUsers.filter(u => u.id !== currentUser.id);
    
    // Get user's tribes (as creator or member)
    const createdTribes = await tribeRepo.find({ 
      where: { creatorId: currentUser.id },
      relations: ['members']
    });
    
    const memberTribes = await tribeMemberRepo.find({
      where: { userId: currentUser.id },
      relations: ['tribe', 'tribe.members']
    });

    // Filter out deleted tribes (endDate means deleted)
    const activeCreatedTribes = createdTribes.filter(t => !t.endDate);
    const activeMemberTribes = memberTribes.filter(m => !m.tribe.endDate).map(m => m.tribe);
    
    const tribes = [
      ...activeCreatedTribes,
      ...activeMemberTribes
    ];
    
    console.log('User tribes:', tribes.length, tribes.map(t => ({ id: t.id, name: t.name })));
    console.log('Rendering chat-with with tribes:', tribes.length);
    
    // Get all trips where user is a participant or creator, excluding deleted trips
    const trips = await tripRepo.find();
    console.log('All trips:', trips.map(t => ({ id: t.id, name: t.name, creatorId: t.creatorId, participants: t.participants })));
    const userTrips = trips.filter(trip => {
      // Skip deleted trips
      if (trip.isDeleted) return false;
      // Include if user is creator
      if (trip.creatorId === currentUser.id) return true;
      // Or if user is a participant
      if (!trip.participants) return false;
      try {
        const ids = JSON.parse(trip.participants).map(Number);
        return Array.isArray(ids) && ids.includes(Number(currentUser.id));
      } catch {
        return false;
      }
    });
    console.log('User trips for user', currentUser.id, ':', userTrips.map(t => ({ id: t.id, name: t.name, creatorId: t.creatorId, participants: t.participants })));
    res.render('chat-with', { 
      otherUser, 
      messages, 
      currentUserId: currentUser.id, 
      users: usersList, 
      tribes: tribes || [],
      trips: userTrips
    });
  });

  // API endpoint to fetch messages for a specific user
  app.get('/api/messages/:userId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { userId } = req.params;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const messages = await messageRepo.find({
      where: [
        { senderId: currentUser.id, receiverId: parseInt(userId) },
        { senderId: parseInt(userId), receiverId: currentUser.id }
      ],
      relations: ['sender', 'receiver'],
      order: { createdAt: 'DESC' }
    });

    res.json(messages);
  });

  // API endpoint to get user's tribes
  app.get('/api/user/tribes', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get user's tribes (as creator or member)
    const createdTribes = await tribeRepo.find({ 
      where: { creatorId: currentUser.id }
    });
    
    const memberTribes = await tribeMemberRepo.find({
      where: { userId: currentUser.id },
      relations: ['tribe']
    });
    
    const tribes = [
      ...createdTribes,
      ...memberTribes.map(m => m.tribe)
    ];

    const tribeIds = tribes.map(t => t.id);
    res.json({ tribeIds });
  });

  // API endpoint to fetch messages for a tribe
  app.get('/api/messages/tribe/:tribeId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { tribeId } = req.params;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify user is a member of this tribe
    const tribe = await tribeRepo.findOne({ 
      where: { id: parseInt(tribeId) },
      relations: ['members', 'members.user']
    });

    if (!tribe) {
      return res.status(404).json({ error: 'Tribe not found' });
    }

    const isMember = tribe.creatorId === currentUser.id || 
                     tribe.members.some(m => m.userId === currentUser.id);

    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this tribe' });
    }

    const messages = await messageRepo.find({
      where: { tribeId: parseInt(tribeId) },
      relations: ['sender'],
      order: { createdAt: 'DESC' }
    });

    res.json(messages);
  });

  app.get('/api/messages/trip/:tripId', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { tripId } = req.params;
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify user is a participant of this trip
    const trip = await tripRepo.findOne({ where: { id: parseInt(tripId) } });

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const isCreator = trip.creatorId === currentUser.id;
    const isParticipant = trip.participants ? 
      JSON.parse(trip.participants).map(Number).includes(currentUser.id) : false;

    if (!isCreator && !isParticipant) {
      return res.status(403).json({ error: 'Not a participant of this trip' });
    }

    const messages = await messageRepo.find({
      where: { tripId: parseInt(tripId) },
      relations: ['sender'],
      order: { createdAt: 'DESC' }
    });

    res.json(messages);
  });

  // API endpoint to send a message (both 1-on-1 and group)
  app.post('/api/messages', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { content, receiverId, tribeId, tripId } = req.body;

    if (!content || content.trim() === '') {
      return res.status(400).json({ error: 'Message content is required' });
    }

    const message = new Message();
    message.senderId = currentUser.id;
    message.content = content.trim();

    if (tribeId) {
      // Group message (tribe)
      const tribe = await tribeRepo.findOne({ 
        where: { id: parseInt(tribeId) },
        relations: ['members']
      });

      if (!tribe) {
        return res.status(404).json({ error: 'Tribe not found' });
      }

      const isMember = tribe.creatorId === currentUser.id || 
                       tribe.members.some(m => m.userId === currentUser.id);

      if (!isMember) {
        return res.status(403).json({ error: 'Not a member of this tribe' });
      }

      message.tribeId = parseInt(tribeId);
    } else if (tripId) {
      // Group message (trip)
      const trip = await tripRepo.findOne({ where: { id: parseInt(tripId) } });

      if (!trip) {
        return res.status(404).json({ error: 'Trip not found' });
      }

      // Check if user is creator or participant
      const isCreator = trip.creatorId === currentUser.id;
      const isParticipant = trip.participants ? 
        JSON.parse(trip.participants).map(Number).includes(currentUser.id) : false;

      if (!isCreator && !isParticipant) {
        return res.status(403).json({ error: 'Not a participant of this trip' });
      }

      message.tripId = parseInt(tripId);
    } else if (receiverId) {
      // Private message
      const receiver = await userRepo.findOne({ where: { id: parseInt(receiverId) } });

      if (!receiver) {
        return res.status(404).json({ error: 'Receiver not found' });
      }

      message.receiverId = parseInt(receiverId);
    } else {
      return res.status(400).json({ error: 'Either receiverId, tribeId, or tripId is required' });
    }

    try {
      const savedMessage = await messageRepo.save(message);
      
      // Fetch the message with relations for the response
      const fullMessage = await messageRepo.findOne({
        where: { id: savedMessage.id },
        relations: ['sender', 'receiver']
      });

      if (!fullMessage) {
        return res.status(500).json({ error: 'Failed to retrieve message' });
      }

      // Emit socket event for real-time delivery
      if (tribeId) {
        // Emit to tribe room
        console.log('📨 Emitting tribe message to tribe_' + tribeId);
        io.to(`tribe_${tribeId}`).emit('receive_message', {
          id: fullMessage.id,
          senderId: fullMessage.senderId,
          tribeId: fullMessage.tribeId,
          content: fullMessage.content,
          createdAt: fullMessage.createdAt,
          sender: { id: currentUser.id, name: currentUser.name }
        });
      } else if (tripId) {
        // Emit to trip room
        console.log('📨 Emitting trip message to trip_' + tripId);
        io.to(`trip_${tripId}`).emit('receive_message', {
          id: fullMessage.id,
          senderId: fullMessage.senderId,
          tripId: fullMessage.tripId,
          content: fullMessage.content,
          createdAt: fullMessage.createdAt,
          sender: { id: currentUser.id, name: currentUser.name }
        });
      } else if (receiverId) {
        // Emit only to receiver, not to sender (prevents sender notification)
        console.log('📨 Emitting user message to user_' + receiverId);
        const messageData = {
          id: fullMessage.id,
          senderId: fullMessage.senderId,
          receiverId: fullMessage.receiverId,
          content: fullMessage.content,
          createdAt: fullMessage.createdAt,
          sender: { id: currentUser.id, name: currentUser.name }
        };
        io.to(`user_${receiverId}`).emit('receive_message', messageData);
        // Do NOT emit to sender - prevents duplicate notifications
      }

      res.json(fullMessage);
    } catch (error) {
      console.error('Error saving message:', error);
      res.status(500).json({ error: 'Failed to send message' });
    }
  });

  // Handle sending a message to another user
  app.post('/send-message/:id', async (req, res) => {
    if (!req.session.loggedIn) {
      return res.redirect('/');
    }

    const receiverId = parseInt(req.params.id);
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    const receiver = await userRepo.findOne({ where: { id: receiverId } });

    if (!currentUser || !receiver) {
      return res.redirect('/chat');
    }

    const { content } = req.body;
    if (!content || content.trim() === '') {
      return res.redirect(`/chat/${receiverId}`);
    }

    const message = new Message();
    message.senderId = currentUser.id;
    message.receiverId = receiver.id;
    message.content = content.trim();

    try {
      await messageRepo.save(message);
    } catch (error) {
      console.error('Error saving message:', error);
    }

    res.redirect(`/chat/${receiverId}`);
  });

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
      return res.redirect('/page1');
    }
    
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    
    try {
      // Create tribe
      const tribe = new Tribe();
      tribe.name = tribeName.trim();
      tribe.description = tribeDescription ? tribeDescription.trim() : null;
      tribe.creatorId = currentUser.id;
      const savedTribe = await tribeRepo.save(tribe);
      
      // Add members to tribe
      if (members) {
        const memberIds = Array.isArray(members) ? members : [members];
        for (const memberId of memberIds) {
          const userId = parseInt(memberId);
          if (!isNaN(userId)) {
            const user = await userRepo.findOne({ where: { id: userId } });
            if (user) {
              const tribeMember = new TribeMember();
              tribeMember.tribeId = savedTribe.id;
              tribeMember.userId = user.id;
              tribeMember.user = user;
              await tribeMemberRepo.save(tribeMember);
            }
          }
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
    const currentUser = await userRepo.findOne({ where: { name: req.session.userName } });
    if (!currentUser) {
      return res.redirect('/');
    }
    const tribe = await tribeRepo.findOne({ where: { creatorId: currentUser.id } });
    if (!tribe) {
      return res.redirect('/page1');
    }
    tribe.name = name;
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
    const memberToRemove = await tribeMemberRepo.findOne({ where: { tribeId: tribe.id, userId: parseInt(userId) } });
    if (memberToRemove) {
      await tribeMemberRepo.remove(memberToRemove);
      return res.status(200).json({ success: true, message: 'Member removed' });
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
    
    // Save expense
    const expense = new Expense();
    expense.description = description;
    expense.amount = parseFloat(amount);
    expense.date = date; // Keep as string (YYYY-MM-DD format)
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
    
    res.render('expense-result', { description, amount, date: formatDate(date), participants, tripId: parseInt(tripId), tribeId: trip.tribeId, tripName: trip.name, tribeName: trip.tribe.name });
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
    // Save expense
    const expense = new Expense();
    expense.description = description;
    expense.amount = parseFloat(amount);
    expense.date = date; // Keep as string (YYYY-MM-DD format)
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
    res.render('expense-result', { description, amount, date: formatDate(date), participants, tripId: null, tribeId: tribe.id, tribeName: tribe.name });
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

  app.post('/upload-tribe-media/:id', upload.array('media', 10), async (req: any, res) => {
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

  const httpServer = createServer(app);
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

    // Join a tribe chat room
    socket.on('join_tribe', (tribeId: number) => {
      socket.join(`tribe_${tribeId}`);
    });

    // Join a trip chat room
    socket.on('join_trip', (tripId: number) => {
      socket.join(`trip_${tripId}`);
    });

    // Leave a tribe chat room
    socket.on('leave_tribe', (tribeId: number) => {
      socket.leave(`tribe_${tribeId}`);
    });

    // Leave a trip chat room
    socket.on('leave_trip', (tripId: number) => {
      socket.leave(`trip_${tripId}`);
    });

    // Handle sending messages (1-on-1)
    socket.on('send-message', async (data: { senderId: number; receiverId: number; content: string }) => {
      try {
        // Save message to PostgreSQL
        const message = new Message();
        message.senderId = data.senderId;
        message.receiverId = data.receiverId;
        message.content = data.content;
        const savedMessage = await messageRepo.save(message);

        // Get sender info
        const sender = await userRepo.findOne({ where: { id: data.senderId } });

        // Emit to receiver's room
        io.to(`user_${data.receiverId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          receiverId: savedMessage.receiverId,
          content: savedMessage.content,
          createdAt: savedMessage.createdAt,
          sender: { id: data.senderId, name: sender?.name || 'Unknown' }
        });

        // Emit back to sender for confirmation
        io.to(`user_${data.senderId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          receiverId: savedMessage.receiverId,
          content: savedMessage.content,
          createdAt: savedMessage.createdAt,
          senderName: sender?.name || 'Unknown'
        });
      } catch (error) {
        console.error('Error saving message:', error);
        socket.emit('message-error', { error: 'Failed to send message' });
      }
    });

    // Handle sending group messages (tribe)
    socket.on('send-group-message', async (data: { senderId: number; tribeId: number; content: string }) => {
      try {
        // Save message to PostgreSQL
        const message = new Message();
        message.senderId = data.senderId;
        message.tribeId = data.tribeId;
        message.content = data.content;
        const savedMessage = await messageRepo.save(message);

        // Get sender info
        const sender = await userRepo.findOne({ where: { id: data.senderId } });

        // Emit to all members in the tribe room
        io.to(`tribe_${data.tribeId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          tribeId: savedMessage.tribeId,
          content: savedMessage.content,
          createdAt: savedMessage.createdAt,
          sender: { id: data.senderId, name: sender?.name || 'Unknown' }
        });
      } catch (error) {
        console.error('Error saving group message:', error);
        socket.emit('message-error', { error: 'Failed to send group message' });
      }
    });

    // Handle sending trip messages
    socket.on('send-trip-message', async (data: { senderId: number; tripId: number; content: string }) => {
      try {
        // Save message to PostgreSQL
        const message = new Message();
        message.senderId = data.senderId;
        message.tripId = data.tripId;
        message.content = data.content;
        const savedMessage = await messageRepo.save(message);

        // Get sender info
        const sender = await userRepo.findOne({ where: { id: data.senderId } });

        // Emit to all members in the trip room
        io.to(`trip_${data.tripId}`).emit('receive_message', {
          id: savedMessage.id,
          senderId: savedMessage.senderId,
          tripId: savedMessage.tripId,
          content: savedMessage.content,
          createdAt: savedMessage.createdAt,
          sender: { id: data.senderId, name: sender?.name || 'Unknown' }
        });
      } catch (error) {
        console.error('Error saving trip message:', error);
        socket.emit('message-error', { error: 'Failed to send trip message' });
      }
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });

  // Debug endpoint
  app.get('/debug/trips/:tribeId', async (req, res) => {
    const tribeId = parseInt(req.params.tribeId);
    try {
      const trips = await tripRepo.find({ where: { tribeId: tribeId } });
      const allTrips = await tripRepo.find();
      res.json({ 
        tribeId, 
        tripCount: trips.length, 
        trips: trips,
        totalTripsInDB: allTrips.length,
        allTrips: allTrips.map(t => ({ id: t.id, name: t.name, tribeId: t.tribeId, creatorId: t.creatorId }))
      });
    } catch(error: any) {
      res.json({ error: error.message, stack: error.stack });
    }
  });

  app.get('/debug/all-trips', async (req, res) => {
    try {
      const trips = await tripRepo.find();
      res.json({ tripCount: trips.length, trips });
    } catch(error: any) {
      res.json({ error: error.message });
    }
  });

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
  });
}

main().catch(console.error);