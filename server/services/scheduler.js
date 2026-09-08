import cron from 'node-cron';

export default class SchedulerService {
  constructor(whatsappInstances, db, logger) {
    this.whatsappInstances = whatsappInstances; // Map<userId, WhatsAppService>
    this.db = db;
    this.logger = logger;
    this.runningJobs = new Map();
  }

  start() {
    this.cronJob = cron.schedule('* * * * *', () => this.processScheduledMessages());
    this.logger.info('Scheduler started');
  }

  stop() {
    if (this.cronJob) this.cronJob.stop();
    this.runningJobs.clear();
  }

  async processScheduledMessages() {
    try {
      const messages = await this.db.getDueMessages();
      for (const message of messages) {
        if (this.runningJobs.has(message.id)) continue;
        this.runningJobs.set(message.id, true);

        const whatsappService = this.whatsappInstances.get(message.user_id);
        if (!whatsappService || !whatsappService.isConnected()) {
          await this.db.markMessageAsFailed(message.id, 'WhatsApp not connected for this user');
          this.runningJobs.delete(message.id);
          continue;
        }

        try {
          if (message.status_type === 'status') {
            const content = message.media_url || message.message;
            const statusType = message.media_mime_type
              ? (message.media_mime_type.startsWith('video') ? 'video' : message.media_mime_type.startsWith('audio') ? 'audio' : 'image')
              : 'text';
            await whatsappService.sendStatus(statusType, content, message.caption);
          } else if (message.media_url) {
            if (message.chat_id) {
              await whatsappService.sendMediaMessageById(message.chat_id, message.media_url, message.media_mime_type, message.caption, message.view_once);
            } else {
              await whatsappService.sendMediaMessage(message.phone_number, message.media_url, message.media_mime_type, message.caption, message.view_once);
            }
          } else if (message.chat_id) {
            await whatsappService.sendMessageById(message.chat_id, message.message);
          } else {
            await whatsappService.sendMessage(message.phone_number, message.message);
          }
          await this.db.markMessageAsSent(message.id);
          this.logger.info(`Scheduled message ${message.id} sent`);
        } catch (error) {
          this.logger.error(`Failed to send message ${message.id}:`, error);
          await this.db.markMessageAsFailed(message.id, error.message);
        } finally {
          this.runningJobs.delete(message.id);
        }
      }
    } catch (error) {
      this.logger.error('Error processing scheduled messages:', error);
    }
  }

  scheduleMessage(messageId) {
    this.logger.info(`Message ${messageId} queued`);
  }

  cancelScheduledMessage(messageId) {
    this.runningJobs.delete(messageId);
  }
}
