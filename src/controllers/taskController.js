const Task = require('../models/Task');
const { AppError } = require('../middleware/errorHandler');
const { scheduleReminder, cancelReminder } = require('../queues/reminderQueue');
const { sendCompletionWebhook } = require('../services/webhookService');

// POST /api/tasks
const createTask = async (req, res, next) => {
  try {
    const { title, description, dueDate, status, category, tags } = req.body;

    const task = await Task.create({
      title,
      description,
      dueDate,
      status: status || 'pending',
      category: category || null,
      tags: Array.isArray(tags) ? tags.map((t) => t.trim().toLowerCase()) : [],
      userId: req.user.id,
    });

    // Schedule reminder if dueDate provided
    const jobId = await scheduleReminder(task);
    if (jobId) {
      task.reminderJobId = jobId;
      await task.save();
    }

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/tasks  — with optional filters: status, category, tags
const getAllTasks = async (req, res, next) => {
  try {
    const {
      status,
      category,
      tags,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query;

    const filter = { userId: req.user.id };

    if (status && ['pending', 'in-progress', 'completed'].includes(status)) {
      filter.status = status;
    }

    if (category) {
      filter.category = category;
    }

    // tags can be comma-separated: ?tags=bug,urgent
    if (tags) {
      const tagList = tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      if (tagList.length > 0) {
        filter.tags = { $all: tagList }; // task must have ALL specified tags
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(parseInt(limit)),
      Task.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        tasks,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/tasks/:id
const getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) throw new AppError('Task not found', 404);
    if (task.userId !== req.user.id) throw new AppError('Unauthorized', 403);

    res.json({ success: true, data: { task } });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/tasks/:id
const updateTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) throw new AppError('Task not found', 404);
    if (task.userId !== req.user.id) throw new AppError('Unauthorized', 403);

    const wasCompleted = task.status === 'completed';
    const allowedUpdates = ['title', 'description', 'dueDate', 'status', 'category', 'tags'];
    const updates = {};

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // Normalize tags
    if (updates.tags) {
      updates.tags = updates.tags.map((t) => t.trim().toLowerCase());
    }

    // Handle dueDate change: cancel old reminder, schedule new one
    if (updates.dueDate && updates.dueDate !== task.dueDate?.toISOString()) {
      await cancelReminder(task.reminderJobId);
      updates.reminderJobId = null; // will be set after save
    }

    // Handle status → completed
    if (updates.status === 'completed' && !wasCompleted) {
      updates.completedAt = new Date();
      // Cancel pending reminder since task is done
      await cancelReminder(task.reminderJobId);
      updates.reminderJobId = null;
    }

    // Handle un-completing (edge case)
    if (updates.status && updates.status !== 'completed' && wasCompleted) {
      updates.completedAt = null;
    }

    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    // Schedule new reminder if dueDate changed and not completed
    if (updates.dueDate && updatedTask.status !== 'completed') {
      const jobId = await scheduleReminder(updatedTask);
      if (jobId) {
        updatedTask.reminderJobId = jobId;
        await updatedTask.save();
      }
    }

    // Fire analytics webhook if just completed
    if (updates.status === 'completed' && !wasCompleted) {
      sendCompletionWebhook(updatedTask).catch((err) =>
        console.error('Webhook dispatch error:', err.message)
      );
    }

    res.json({
      success: true,
      message: 'Task updated successfully',
      data: { task: updatedTask },
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/tasks/:id
const deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) throw new AppError('Task not found', 404);
    if (task.userId !== req.user.id) throw new AppError('Unauthorized', 403);

    // Cancel any pending reminder before deleting
    await cancelReminder(task.reminderJobId);
    await Task.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = { createTask, getAllTasks, getTaskById, updateTask, deleteTask };
