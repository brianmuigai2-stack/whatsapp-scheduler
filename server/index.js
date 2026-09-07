import express from 'express';
import cors from 'cors';
import pino from 'pino';
import WhatsAppService from './services/whatsapp.js';
import SchedulerService from './services/scheduler.js';
import Database from './models/database.js';
import whatsappRoutes from './routes/whatsapp.js';
import messageRoutes from './routes/messages.js';
import contactRoutes from './routes/contacts.js';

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

app.use((err, req, res, next) => {
  logger.error(err);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  schedulerService.start();
  whatsappService.cleanupOldSessions();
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
