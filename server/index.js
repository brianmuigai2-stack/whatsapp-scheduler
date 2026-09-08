import { fileURLToPath } from 'url';
import path from 'path';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
import express from 'express';
import cors from 'cors';
import pino from 'pino';
import WhatsAppService from './services/whatsapp.js';
import SchedulerService from './services/scheduler.js';
import Database from './models/database.js';
import whatsappRoutes from './routes/whatsapp.js';
import messageRoutes from './routes/messages.js';
import contactRoutes from './routes/contacts.js';
import authRoutes from './routes/auth.js';
import statusRoutes from './routes/statuses.js';
import { serverEvents } from './events.js';

const logger = pino({ level: 'info' });
const app = express();
const PORT = process.env.PORT || 3001;

const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:3000',
  process.env.CLIENT_URL || 'http://localhost:3000',
];

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());

const db = new Database();
// Map<userId, WhatsAppService>
const whatsappInstances = new Map();
const schedulerService = new SchedulerService(whatsappInstances, db, logger);

app.locals.db = db;
app.locals.whatsappInstances = whatsappInstances;
app.locals.schedulerService = schedulerService;
app.locals.logger = logger;

app.use('/api/auth', authRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/statuses', statusRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/events', (req, res) => {
  const userId = req.query.userId;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const onEvent = (event, data) => {
    if (!userId || data.userId === userId || !data.userId) sendEvent(event, data);
  };

  serverEvents.on('whatsapp:disconnected', onEvent);
  serverEvents.on('whatsapp:connected', onEvent);
  serverEvents.on('whatsapp:code_sent', onEvent);
  serverEvents.on('whatsapp:phone_login_failed', onEvent);

  req.on('close', () => {
    serverEvents.off('whatsapp:disconnected', onEvent);
    serverEvents.off('whatsapp:connected', onEvent);
    serverEvents.off('whatsapp:code_sent', onEvent);
    serverEvents.off('whatsapp:phone_login_failed', onEvent);
  });
});

app.use((err, req, res, next) => {
  logger.error(err);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, async () => {
  logger.info(`Server running on port ${PORT}`);
  schedulerService.start();
  db.init()
    .then(() => logger.info('Database initialized'))
    .catch(err => logger.error({ err }, 'Database init failed - will retry on first request'));
});

process.on('SIGTERM', async () => {
  schedulerService.stop();
  for (const [, svc] of whatsappInstances) {
    await svc.destroy().catch(() => {});
  }
  process.exit(0);
});
