# Tribe Tracker

A TypeScript web application for managing tribes, tracking expenses, and monitoring member locations using Google Maps. Built with Express.js, TypeORM, and SQLite.

## Features

- **User Authentication**: Secure login and session management
- **Tribe Management**: Create tribes, manage members, and view tribe details
- **Expense Tracking**: Split expenses among tribe members with detailed calculations
- **Location Tracking**: Track tribe members' locations on an interactive Google Maps interface
- **Chat System**: Direct messaging between tribe members
- **User Management**: Add new users and manage your contact list
- **AI Assistant**: Chat with an AI assistant powered by Groq API

## Setup

1. Install dependencies: `npm install`
2. Build the project: `npm run build`
3. Run the project: `npm start`

The app will start a server at http://localhost:3000. Open in browser to access the login page. Default user: admin@example.com / password.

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

- **Backend**: TypeScript, Express.js
- **Database**: TypeORM, SQLite3
- **Template Engine**: EJS
- **Maps**: Google Maps API
- **AI**: Groq API (llama-3.1-8b-instant model)
- **Session Management**: express-session