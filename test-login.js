"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
require("reflect-metadata");
const typeorm_1 = require("typeorm");
const User_1 = require("./src/entities/User");
const Message_1 = require("./src/entities/Message");
const Tribe_1 = require("./src/entities/Tribe");
const TribeMember_1 = require("./src/entities/TribeMember");
const Expense_1 = require("./src/entities/Expense");
const TribeMedia_1 = require("./src/entities/TribeMedia");
const Trip_1 = require("./src/entities/Trip");
const FriendRequest_1 = require("./src/entities/FriendRequest");
const Friend_1 = require("./src/entities/Friend");
async function testLogin() {
    console.log('🧪 Testing Local Database Login Setup...\n');
    // Database Configuration
    const dataSourceConfig = {
        type: "postgres",
        host: process.env.DB_HOST || "127.0.0.1",
        port: parseInt(process.env.DB_PORT || "5432"),
        username: process.env.DB_USER || "postgres",
        password: process.env.DB_PASSWORD || "password",
        database: process.env.DB_NAME || "tribe_tracker",
        synchronize: true,
        logging: false,
        entities: [User_1.User, Message_1.Message, Tribe_1.Tribe, TribeMember_1.TribeMember, Expense_1.Expense, TribeMedia_1.TribeMedia, Trip_1.Trip, FriendRequest_1.FriendRequest, Friend_1.Friend],
    };
    console.log('📊 Database Configuration:');
    console.log(`  - Host: ${dataSourceConfig.host}`);
    console.log(`  - Port: ${dataSourceConfig.port}`);
    console.log(`  - User: ${dataSourceConfig.username}`);
    console.log(`  - Database: ${dataSourceConfig.database}`);
    console.log(`\n`);
    const AppDataSource = new typeorm_1.DataSource(dataSourceConfig);
    try {
        // Connect to database
        console.log('🔌 Connecting to database...');
        await AppDataSource.initialize();
        console.log('✅ Database connected successfully!\n');
        const userRepo = AppDataSource.getRepository(User_1.User);
        // Check existing users
        console.log('👥 Checking existing users...');
        const users = await userRepo.find();
        console.log(`Found ${users.length} user(s) in database\n`);
        if (users.length > 0) {
            console.log('📋 Existing users:');
            users.forEach((user, index) => {
                console.log(`  ${index + 1}. ${user.name} (${user.email}) - ID: ${user.id}`);
            });
            console.log('');
        }
        // Create test user if doesn't exist
        const testEmail = 'test@example.com';
        const testPassword = 'test123';
        const testName = 'Test User';
        let testUser = await userRepo.findOne({ where: { email: testEmail } });
        if (testUser) {
            console.log(`✅ Test user already exists: ${testUser.name} (${testUser.email})`);
        }
        else {
            console.log(`➕ Creating test user...`);
            const newUser = new User_1.User();
            newUser.name = testName;
            newUser.email = testEmail;
            newUser.password = testPassword;
            newUser.isEmailVerified = true;
            testUser = await userRepo.save(newUser);
            console.log(`✅ Test user created successfully!`);
        }
        // Test login
        console.log(`\n🔐 Testing Login...`);
        console.log(`  - Email: ${testUser.email}`);
        console.log(`  - Password: ${testPassword}`);
        const verifyUser = await userRepo.findOne({ where: { email: testEmail } });
        if (verifyUser && verifyUser.password === testPassword) {
            console.log(`✅ Login test PASSED! User authenticated successfully`);
        }
        else {
            console.log(`❌ Login test FAILED! Password mismatch`);
            if (verifyUser) {
                console.log(`  - Stored password: ${verifyUser.password}`);
                console.log(`  - Expected password: ${testPassword}`);
            }
        }
        console.log(`\n📝 Login Credentials for Testing:`);
        console.log(`  - Email: ${testUser.email}`);
        console.log(`  - Password: ${testPassword}`);
        console.log(`\n✅ Database setup and login verification complete!\n`);
    }
    catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
        process.exit(1);
    }
    finally {
        await AppDataSource.destroy();
    }
}
testLogin();
