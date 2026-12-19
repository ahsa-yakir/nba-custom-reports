/**
 * Career data API routes
 */
const express = require('express');
const router = express.Router();
const careerController = require('../controllers/careerController');

// Get complete career data for a player (totals, seasons, rankings, current-season advanced)
router.get('/player/:playerId', careerController.getPlayerCareerData);

// Get 2026-27 regular-season game-by-game log with rolling averages
router.get('/player/:playerId/gamelog', careerController.getPlayerGameLog);

// Get 2026-27 contextual splits, recent form, and opponent matchups
router.get('/player/:playerId/splits', careerController.getPlayerSplits);

// Search players by name (used for Head-to-Head comparison)
router.get('/search', careerController.getPlayersByName);

module.exports = router;
