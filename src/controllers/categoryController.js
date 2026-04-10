const Category = require('../models/Category');
const Task = require('../models/Task');
const { AppError } = require('../middleware/errorHandler');

// POST /api/categories
const createCategory = async (req, res, next) => {
  try {
    const { name, description, color } = req.body;

    const existing = await Category.findOne({ userId: req.user.id, name: name.trim() });
    if (existing) {
      throw new AppError('Category with this name already exists', 409);
    }

    const category = await Category.create({
      name,
      description,
      color,
      userId: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Category created', data: { category } });
  } catch (error) {
    next(error);
  }
};

// GET /api/categories
const getAllCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({ userId: req.user.id }).sort({ name: 1 });
    res.json({ success: true, data: { categories } });
  } catch (error) {
    next(error);
  }
};

// GET /api/categories/:id
const getCategoryById = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) throw new AppError('Category not found', 404);
    if (category.userId !== req.user.id) throw new AppError('Unauthorized', 403);
    res.json({ success: true, data: { category } });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/categories/:id
const updateCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) throw new AppError('Category not found', 404);
    if (category.userId !== req.user.id) throw new AppError('Unauthorized', 403);

    const { name, description, color } = req.body;
    if (name) category.name = name;
    if (description !== undefined) category.description = description;
    if (color) category.color = color;

    await category.save();
    res.json({ success: true, message: 'Category updated', data: { category } });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/categories/:id
const deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) throw new AppError('Category not found', 404);
    if (category.userId !== req.user.id) throw new AppError('Unauthorized', 403);

    // Unset category from all tasks using it
    await Task.updateMany(
      { userId: req.user.id, category: category.name },
      { $set: { category: null } }
    );

    await Category.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Category deleted. Tasks uncategorized.' });
  } catch (error) {
    next(error);
  }
};

module.exports = { createCategory, getAllCategories, getCategoryById, updateCategory, deleteCategory };
