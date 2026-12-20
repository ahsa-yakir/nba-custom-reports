const express = require('express');
const router = express.Router();
const { executePrompt, getExamples } = require('../controllers/promptController');

// POST /api/prompt/execute - Parse natural-language prompt and return structured report/comparison
router.post('/execute', executePrompt);

// GET /api/prompt/examples - Curated example prompts across all modes
router.get('/examples', getExamples);

module.exports = router;
