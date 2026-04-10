const express = require('express');
const router = express.Router();
const { register, login, getProfile } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { registerValidator, loginValidator } = require('../validators');

router.post('/register', registerValidator, register);
router.post('/login', loginValidator, login);
router.get('/profile', authenticate, getProfile);

module.exports = router;
