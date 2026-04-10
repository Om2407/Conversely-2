const axios = require('axios');

const WEBHOOK_URL = () => process.env.ANALYTICS_WEBHOOK_URL;
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000; // 1s, 2s, 4s (exponential)

/**
 * Send task completion event to the external analytics webhook.
 * Retries up to 3 times with exponential backoff on failure.
 */
const sendCompletionWebhook = async (task) => {
  const url = WEBHOOK_URL();
  if (!url) {
    console.log('ANALYTICS_WEBHOOK_URL not set — skipping webhook');
    return;
  }

  const payload = {
    event: 'task_completed',
    taskId: task._id.toString(),
    title: task.title,
    userId: task.userId,
    completedAt: task.completedAt || new Date().toISOString(),
    category: task.category || null,
    tags: task.tags || [],
  };

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(url, payload, { timeout: 5000 });
      console.log('Analytics webhook delivered on attempt', attempt, '| Status:', response.status);
      return;
    } catch (err) {
      const isLast = attempt === MAX_RETRIES;
      const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1); // 1s, 2s, 4s

      console.error(
        'Analytics webhook attempt', attempt, 'failed:', err.message,
        isLast ? '| No more retries.' : '| Retrying in ' + delayMs + 'ms...'
      );

      if (isLast) break;
      await new Promise((res) => setTimeout(res, delayMs));
    }
  }

  console.error('Analytics webhook FAILED after', MAX_RETRIES, 'attempts for task:', task._id);
};

module.exports = { sendCompletionWebhook };
