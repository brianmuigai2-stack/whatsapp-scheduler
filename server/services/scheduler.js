import cron from 'node-cron';

export default class SchedulerService {
  constructor(whatsappService, db, logger) {
    this.whatsappService = whatsappService;
    this.db = db;
    this.logger = logger;
    this.runningJobs = new Map();
  }

  start() {
    this.cronJob = cron.schedule('* * * * *', async () => {
      await this.processScheduledMessages();
    });
    this.logger.info('Scheduler started');
  }

  stop() {
    if (this.cronJob) this.cronJob.stop();
    this.runningJobs.clear();
    this.logger.info('Scheduler stopped');
  }

  async processScheduledMessages() {
    try {
      const messages = this.db.getDueMessages();
      for (const message of messages) {
        if (this.runningJobs.has(message.id)) continue;
        this.runningJobs.set(message.id, true);

        try {
          if (message.is_group) {
            await this.whatsappService.sendMessageById(message.chat_id, message.message);
          } else {
            await this.whatsappService.sendMessage(message.phone_number, message.message);
          }
          this.db.markMessageAsSent(message.id);
          this.logger.info(`Scheduled message ${message.id} sent successfully`);
        } catch (error) {
          this.logger.error(`Failed to send scheduled message ${message.id}:`, error);
          this.db.markMessageAsFailed(message.id, error.message);
        } finally {
          this.runningJobs.delete(message.id);
        }
      }
    } catch (error) {
      this.logger.error('Error processing scheduled messages:', error);
    }
  }

  scheduleMessage(messageId, scheduledTime) {
    this.logger.info(`Message ${messageId} scheduled for ${scheduledTime}`);
  }

  cancelScheduledMessage(messageId) {
    this.runningJobs.delete(messageId);
    this.logger.info(`Cancelled scheduled message ${messageId}`);
  }
}
