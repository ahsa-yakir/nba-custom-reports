/**
 * Career data API service with dynamic URL resolution
 */

const getApiUrl = () => {
  if (window.runtimeConfig && window.runtimeConfig.API_URL) {
    return window.runtimeConfig.API_URL;
  }
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'http://localhost:3001';
  }
  return '';
};

const fetchJson = async (path, errorPrefix) => {
  try {
    const response = await fetch(`${getApiUrl()}${path}`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || errorPrefix);
    }
    return data;
  } catch (error) {
    console.error(`${errorPrefix}:`, error);
    throw new Error(`${errorPrefix}: ${error.message}`);
  }
};

export const careerApiService = {
  getPlayerCareerData: (playerId) =>
    fetchJson(`/api/career/player/${playerId}`, 'Failed to fetch career data'),

  getPlayerGameLog: (playerId) =>
    fetchJson(`/api/career/player/${playerId}/gamelog`, 'Failed to fetch game log'),

  getPlayerSplits: (playerId) =>
    fetchJson(`/api/career/player/${playerId}/splits`, 'Failed to fetch player splits'),

  searchPlayersByName: async (name) => {
    if (!name || name.length < 2) {
      return { success: true, players: [] };
    }
    return fetchJson(`/api/career/search?name=${encodeURIComponent(name)}`, 'Failed to search players');
  }
};
