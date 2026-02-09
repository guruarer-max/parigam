# Parigam

A TypeScript web application for managing tribes, tracking expenses, and monitoring member locations using Google Maps. Built with Express.js, TypeORM, and SQLite.

## Features

- **User Authentication**: Secure login with email/password or Firebase Google Sign-In
- **Email OTP Verification**: Two-factor authentication via email
- **Firebase Integration**: Optional Google Sign-In for one-click authentication
- **Friend System**: Send/receive friend requests with confirmed friends list
- **Tribe Management**: Create tribes, manage members, and view tribe details
- **Expense Tracking**: Split expenses among tribe members with detailed calculations
- **Location Tracking**: Track tribe members' locations on an interactive Google Maps interface
- **Chat System**: Direct messaging between tribe members (friends only)
- **User Management**: Add new users and manage your contact list
- **AI Assistant**: Chat with an AI assistant powered by Groq API
- **Mobile Responsive**: Fully responsive design with mobile bottom navigation

## Setup

### Quick Start
1. Install dependencies: `npm install`
2. Build the project: `npm run build`
3. Run the project: `npm start`

The app will start a server at http://localhost:3000.

### Local Database Configuration

The application connects to a local PostgreSQL database at `127.0.0.1:5432`.

**Database Credentials** (in `.env`):
```
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=tribe_tracker
```

Ensure PostgreSQL is running on port 5432 before starting the application.

### Authentication Methods

**Method 1: Email/Password with OTP**
- **Test Credentials**: 
  - Email: `test@example.com`
  - Password: `test123`
- Or use any existing user account
- Verify email via OTP code sent to inbox

**Method 2: Other Test Accounts**
Available test accounts (password: same as indicated):
- `admin@example.com` / `password`
- `prapthiarer@gmail.com` (sign up for full details)
- `mahindraimperio@gmail.com` (sign up for full details)

**Method 3: Firebase Google Sign-In** (Optional)
- Click "Sign in with Google" button
- Complete Google authentication
- Account automatically created/linked
- See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) for detailed setup

### Testing Login

To verify login functionality works with your local database:

```bash
npx ts-node test-login.ts
```

This script will:
1. âœ… Test database connection
2. ðŸ“‹ List all existing users
3. âž• Create a test user (if not exists)
4. ðŸ” Verify login credentials work
5. ðŸ“ Display test credentials for manual testing

Open browser to http://localhost:3000 to access the login page.

## Navigation

### Main Menu
- **See Users**: View and manage users you've added
- **Tribe**: View all your tribes with options to edit, enter expenses, or track members
- **Enter Expenses**: Quickly enter an expense (general expense tracking)
- **Track Your Tribe**: View all tribe members on a map (primary tribe)
- **AI Assistant**: Chat with an AI assistant
- **Logout**: Log out of the application

### Tribe Management
- **Your Tribes**: Centralized page showing all tribes you've created
  - Create New Tribe: Add a new tribe with members
  - Edit: Manage tribe members and enter expenses
  - Enter Expense: Dedicated page to split expenses among tribe members
  - Track Members: View tribe members' locations on Google Maps

### Expense Tracking
- **Enter Expenses**: Split expenses among tribe members
- **Calculate & View Results**: See how the expense is split among participants
- **Expense List**: View all expenses you've entered

### Location Tracking
- **Google Maps Integration**: View all member locations with interactive markers
- **Set Location**: Update your location coordinates
- **Member List**: See all tribe members with their coordinates

## Database

Uses SQLite database file `database.sqlite` with the following entities:
- **User**: User accounts with location data (latitude, longitude)
- **Tribe**: Tribe information with creator details
- **TribeMember**: Mapping of users to tribes
- **Expense**: Expense records with split information
- **Message**: Direct messages between users

## Development

For development with live compilation: `npm run dev` (requires ts-node)

## Technologies

- **Backend**: TypeScript, Express.js, Node.js
- **Database**: TypeORM, PostgreSQL (Cloud SQL in production)
- **Template Engine**: EJS
- **Authentication**: Firebase Admin SDK, Email OTP
- **Maps**: Google Maps API
- **AI**: Groq API (llama-3.1-8b-instant model)
- **Real-time**: Socket.io for live notifications
- **Session Management**: express-session
- **File Storage**: AWS S3 (optional)
- **Mobile**: Fully responsive CSS with mobile-first design
