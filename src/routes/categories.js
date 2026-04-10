const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  createCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const {
  createCategoryValidator,
  updateCategoryValidator,
  categoryIdValidator,
} = require('../validators');

const router = express.Router();
router.use(authenticate);

router.post('/', createCategoryValidator, createCategory);
router.get('/', getAllCategories);
router.get('/:id', categoryIdValidator, getCategoryById);
router.patch('/:id', categoryIdValidator, updateCategoryValidator, updateCategory);
router.delete('/:id', categoryIdValidator, deleteCategory);

module.exports = router;
