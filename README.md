# WhatsApp Scheduler

A Progressive Web App (PWA) for scheduling WhatsApp messages to be sent at a later time. Uses your personal WhatsApp account via WhatsApp Web.

## Features

- 📱 **PWA Support** - Install on your phone or desktop like a native app
- ⏰ **Schedule Messages** - Set exact date and time for message delivery
- 👥 **Contact Integration** - Select from your WhatsApp contacts or groups
- 🔄 **Recurring Options** - Quick schedule for 30 min, 1 hour, or tomorrow
- 📊 **Message History** - Track all your scheduled, sent, and failed messages
- 🔒 **Secure** - Uses your personal WhatsApp account, no third-party servers

## Prerequisites

- Node.js 18+
- npm or yarn
- A WhatsApp account

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd whatsapp-scheduler
```

2. Install all dependencies:
```bash
npm run install:all
```

## Development

Start both the backend and frontend in development mode:

```bash
npm run dev
```

This will start:
- Backend server at http://localhost:3001
- Frontend dev server at http://localhost:3000

## Production Build

1. Build the frontend:
```bash
npm run build
```

2. Start the server:
```bash
npm start
```

## How It Works

1. **Connect WhatsApp**: Open the app and scan the QR code with your phone
2. **Select Contact**: Choose a contact or group from your WhatsApp
3. **Write Message**: Enter the message you want to schedule
4. **Choose Time**: Pick when you want the message sent
5. **Done**: The message will be automatically sent at the scheduled time

## Tech Stack

- **Frontend**: React, Tailwind CSS, Zustand (state management)
- **Backend**: Node.js, Express, whatsapp-web.js
- **Database**: SQLite (stored locally)
- **PWA**: Vite PWA plugin, service workers

## Project Structure

```
whatsapp-scheduler/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── pages/          # Page components
│   │   ├── context/        # State management
│   └── vite.config.js      # Vite configuration with PWA
├── server/                 # Node.js backend
│   ├── routes/             # API routes
│   ├── services/           # Business logic
│   ├── models/             # Database models
│   └── index.js            # Server entry point
└── package.json            # Root package.json
```

## Known Limitations

- Your phone must be connected to the internet
- WhatsApp may rate-limit message sending
- Session data is stored locally (one device at a time)

## License

MIT License
