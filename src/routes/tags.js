const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getAllTags } = require('../controllers/tagController');

const router = express.Router();
router.use(authenticate);
router.get('/', getAllTags);

module.exports = router;
