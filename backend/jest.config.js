module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 15000,
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/server.js',
    '!src/utils/setupDatabase.js',
    '!src/utils/seedData.js',
    '!src/utils/runMigrations.js'
  ]
};