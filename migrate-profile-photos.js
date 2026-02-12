"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const typeorm_1 = require("typeorm");
const User_1 = require("./src/entities/User");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
// Initialize database connection
const AppDataSource = new typeorm_1.DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['src/entities/*.ts'],
    synchronize: false,
    logging: false,
});
async function migrateProfilePhotos() {
    try {
        await AppDataSource.initialize();
        console.log('✓ Database connected');
        const userRepo = AppDataSource.getRepository(User_1.User);
        const users = await userRepo.find();
        const bucketName = process.env.GCS_BUCKET_NAME || 'parigam-profile-photos';
        let updatedCount = 0;
        for (const user of users) {
            if (user.profilePhotoUrl && user.profilePhotoUrl.startsWith('/uploads/')) {
                // Extract filename from local path
                const filename = user.profilePhotoUrl.split('/').pop();
                // Create new GCS URL
                const newUrl = `https://storage.googleapis.com/${bucketName}/${filename}`;
                console.log(`Updating ${user.name}: ${user.profilePhotoUrl} → ${newUrl}`);
                user.profilePhotoUrl = newUrl;
                user.profilePhotoKey = filename;
                await userRepo.save(user);
                updatedCount++;
            }
        }
        console.log(`\n✓ Migration complete! Updated ${updatedCount} user profile photos`);
        process.exit(0);
    }
    catch (error) {
        console.error('✗ Migration failed:', error);
        process.exit(1);
    }
}
migrateProfilePhotos();
