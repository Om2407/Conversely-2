const Task = require('../models/Task');

// GET /api/tags  — list all unique tags used by this user
const getAllTags = async (req, res, next) => {
  try {
    const tags = await Task.distinct('tags', { userId: req.user.id });
    const sorted = tags.filter(Boolean).sort();
    res.json({ success: true, data: { tags: sorted, count: sorted.length } });
  } catch (error) {
    next(error);
  }
};

module.exports = { getAllTags };
