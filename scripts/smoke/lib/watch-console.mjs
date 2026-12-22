// What every smoke script treats as a problem in the browser console.

// Cloudscape reports misused components (duplicate links, bad props, wrong locales) as console
// warnings with this prefix
const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';
const FAILED_RESOURCE_PREFIX = 'Failed to load resource';
const API_PATH = '/api/';

/**
 * Patterns of messages no script should fail on, each with a comment that says why. Find the
 * cause of a message before adding one.
 */
const ALLOWED_MESSAGES = [];

function isProblem(message) {
  const text = message.text();
  if (message.type() === 'warning') return text.startsWith(CLOUDSCAPE_WARNING_PREFIX);
  if (message.type() !== 'error') return false;
  // The browser logs every failed response; the script's own response handler judges API calls,
  // because some steps make one fail on purpose
  return !(text.startsWith(FAILED_RESOURCE_PREFIX) && message.location().url.includes(API_PATH));
}

/** Reports console errors, page errors and Cloudscape warnings to `recordProblem`. */
export function watchConsole(page, recordProblem) {
  page.on('console', (message) => {
    const text = message.text();
    if (!isProblem(message) || ALLOWED_MESSAGES.some((pattern) => pattern.test(text))) return;
    recordProblem(`console ${message.type()}: ${text} (${message.location().url})`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
}
