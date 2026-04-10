const axios = require('axios');

// In-memory store of scheduled reminders: jobId -> timeoutHandle
const scheduledReminders = new Map();
let jobCounter = 1;

// ─── Worker logic ─────────────────────────────────────────────────────────────
const processReminder = async ({ taskId, taskTitle, userId, dueDate }) => {
  console.log('\n' + '='.repeat(60));
  console.log('TASK REMINDER TRIGGERED');
  console.log('  Task ID   :', taskId);
  console.log('  Title     :', taskTitle);
  console.log('  User ID   :', userId);
  console.log('  Due Date  :', new Date(dueDate).toLocaleString());
  console.log('  Fired At  :', new Date().toLocaleString());
  console.log('='.repeat(60) + '\n');

  const webhookUrl = process.env.REMINDER_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      await axios.post(webhookUrl, {
        event: 'task_reminder',
        taskId,
        taskTitle,
        userId,
        dueDate,
        triggeredAt: new Date().toISOString(),
      });
      console.log('Reminder webhook sent for task:', taskId);
    } catch (err) {
      console.error('Reminder webhook failed:', err.message);
    }
  }
};

// ─── Schedule reminder 1 hour before due date ─────────────────────────────────
const scheduleReminder = async (task) => {
  const dueDate = new Date(task.dueDate);
  const reminderTime = new Date(dueDate.getTime() - 60 * 60 * 1000); // 1 hour before
  const delay = reminderTime.getTime() - Date.now();

  if (delay <= 0) {
    console.log('Due date too soon to schedule reminder for task:', task._id.toString());
    return null;
  }

  const jobId = 'reminder_' + (jobCounter++);

  const handle = setTimeout(() => {
    scheduledReminders.delete(jobId);
    processReminder({
      taskId: task._id.toString(),
      taskTitle: task.title,
      userId: task.userId,
      dueDate: task.dueDate,
    });
  }, delay);

  scheduledReminders.set(jobId, handle);

  console.log(
    'Reminder scheduled for: "' + task.title + '"',
    '| Job ID:', jobId,
    '| Fires at:', reminderTime.toLocaleString()
  );

  return jobId;
};

// ─── Cancel a scheduled reminder ─────────────────────────────────────────────
const cancelReminder = async (jobId) => {
  if (!jobId) return;
  const handle = scheduledReminders.get(jobId);
  if (handle) {
    clearTimeout(handle);
    scheduledReminders.delete(jobId);
    console.log('Reminder cancelled. Job ID:', jobId);
  }
};

module.exports = { scheduleReminder, cancelReminder };
