/**
 * Single place for links and release state.
 * After `npm publish -w spreadpulse`: set onNpm = true (shows npm links, removes the "publishing soon" notes).
 */
export const SITE = {
  /** Is `spreadpulse` live on npm? */
  onNpm: false,
  /** Show the one-command setup (`npx spreadpulse init`, v0.2.0+). */
  cliReady: true,
  version: '0.2.0',
  pkg: 'spreadpulse',
  github: 'https://github.com/Jay8500/pulse',
  npm: 'https://www.npmjs.com/package/spreadpulse',
  spreadApps: 'https://spreadapps.in',
  engine: 'https://engine.spreadapps.in',
  tools: 'https://tools.spreadapps.in',
};
