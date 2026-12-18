// Extends app.json. Android push (FCM) needs the Firebase file google-services.json in the build:
//   - local: put it in the project root (git-ignored), or
//   - EAS: upload it as a file environment variable named GOOGLE_SERVICES_JSON.
// Without it the APK still works, with local notifications only (see docs/push-notifications.md).
const { existsSync } = require('node:fs');

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || (existsSync('./google-services.json') ? './google-services.json' : undefined);
  return file ? { ...config, android: { ...config.android, googleServicesFile: file } } : config;
};
