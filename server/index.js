import express from 'express';
import cors from 'cors';
import pino from 'pino';
import WhatsAppService from './services/whatsapp.js';
import SchedulerService from './services/scheduler.js';
import Database from './models/database.js';
import whatsappRoutes from './routes/whatsapp.js';
import messageRoutes from './routes/messages.js';
import contactRoutes from './routes/contacts.js';
import { serverEvents } from './events.js';

const logger = pino({ level: 'info' });
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const db = new Database();
const whatsappService = new WhatsAppService(logger);
const schedulerService = new SchedulerService(whatsappService, db, logger);

app.locals.whatsappService = whatsappService;
app.locals.schedulerService = schedulerService;
app.locals.db = db;
app.locals.logger = logger;

app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/contacts', contactRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    whatsapp: whatsappService.isConnected(),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const onEvent = (event, data) => sendEvent(event, data);
  serverEvents.on('whatsapp:disconnected', onEvent);
  serverEvents.on('whatsapp:connected', onEvent);

  req.on('close', () => {
    serverEvents.off('whatsapp:disconnected', onEvent);
    serverEvents.off('whatsapp:connected', onEvent);
  });
});

app.use((err, req, res, next) => {
  logger.error(err);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, async () => {
  logger.info(`Server running on port ${PORT}`);
  schedulerService.start();
  whatsappService.cleanupOldSessions();
  await new Promise(r => setTimeout(r, 1000));
  whatsappService.initialize().then(() => {
    logger.info('WhatsApp client initialization started');
  }).catch(err => {
    logger.error({ err }, 'Failed to initialize WhatsApp client on startup');
  });
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down...');
  schedulerService.stop();
  await whatsappService.destroy();
  process.exit(0);
});
