/**
 * Controller for the Natural-Language NBA Prompt Engine API.
 */

const { resolveEntities } = require('../utils/promptEngine/entityResolver');
const { parsePrompt } = require('../utils/promptEngine/promptParser');
const { executePromptPlan } = require('../utils/promptEngine/promptExecutor');

const EXAMPLE_PROMPTS = [
  {
    category: 'Career Comparison',
    prompt: "Compare Mikal Bridges and Miles Bridges' first five seasons"
  },
  {
    category: '4-Category Report',
    prompt: 'Top scorers averaging over 20 PPG with > 58% TS, > 1.5 deflections, and > 40% unassisted FGM'
  },
  {
    category: 'Team Matchup',
    prompt: 'Compare SAS and OKC over their last 10 games'
  },
  {
    category: 'Team Defense',
    prompt: 'Best defensive teams holding opponents under 53% Opp eFG% with over 48 Paint PTS'
  },
  {
    category: 'Player Spotlight',
    prompt: "Show Victor Wembanyama's last 10 games"
  },
  {
    category: 'Shot Creation',
    prompt: 'Self-creators under age 25 averaging over 18 PPG and > 40% unassisted FGM'
  }
];

const executePrompt = async (req, res) => {
  const startTime = Date.now();
  try {
    const { prompt } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a prompt (e.g., "Compare Mikal Bridges and Miles Bridges\' first five seasons").'
      });
    }

    const cleanedPrompt = prompt.trim();
    const resolved = await resolveEntities(cleanedPrompt);
    const plan = parsePrompt(cleanedPrompt, resolved);

    if (plan.intent === 'unrecognized') {
      return res.status(400).json({
        success: false,
        error: plan.error || 'Could not understand that query. Try asking for player or team stats, or compare players/teams.'
      });
    }

    const data = await executePromptPlan(plan);

    const elapsedMs = Date.now() - startTime;

    res.json({
      success: true,
      prompt: cleanedPrompt,
      elapsedMs,
      ...data
    });
  } catch (error) {
    console.error('❌ Prompt execution error:', error);
    res.status(500).json({
      success: false,
      error: 'Could not execute prompt',
      message: error.message
    });
  }
};

const getExamples = async (req, res) => {
  res.json({
    success: true,
    examples: EXAMPLE_PROMPTS
  });
};

module.exports = {
  executePrompt,
  getExamples,
  EXAMPLE_PROMPTS
};
