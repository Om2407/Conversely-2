const express = require('express');
const router = express.Router();
const {
  createTask,
  getAllTasks,
  getTaskById,
  updateTask,
  deleteTask,
} = require('../controllers/taskController');
const { authenticate } = require('../middleware/auth');
const { createTaskValidator, updateTaskValidator, taskIdValidator } = require('../validators');

// All task routes require authentication
router.use(authenticate);

router.post('/', createTaskValidator, createTask);
router.get('/', getAllTasks);
router.get('/:id', taskIdValidator, getTaskById);
router.patch('/:id', taskIdValidator, updateTaskValidator, updateTask);
router.delete('/:id', taskIdValidator, deleteTask);

module.exports = router;
