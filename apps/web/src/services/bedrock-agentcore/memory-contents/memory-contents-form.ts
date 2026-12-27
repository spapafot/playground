const MAX_ACTOR_ID_LENGTH = 255;
const MAX_SESSION_ID_LENGTH = 100;
const MAX_NAMESPACE_LENGTH = 1024;
const MAX_MESSAGE_LENGTH = 100_000;
const MAX_RECORD_LENGTH = 16_000;
const NUMBERS = new Intl.NumberFormat('en-US');

const ACTOR_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-_/:]*$/;
const SESSION_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-_]*$/;
const NAMESPACE_PATTERN = /^[a-zA-Z0-9/*][a-zA-Z0-9-_/*:]*$/;

export const ACTOR_ID_CONSTRAINT =
  'Start with a letter or number. Use letters, numbers and the characters - _ / :';
export const SESSION_ID_CONSTRAINT =
  'Start with a letter or number. Use letters, numbers, hyphens (-) and underscores (_).';
export const NAMESPACE_CONSTRAINT = 'Use letters, numbers and the characters / - _ * :';

export function validateActorId(actorId: string): string | undefined {
  if (!actorId.trim()) return 'Enter an actor ID.';
  const isValid = ACTOR_ID_PATTERN.test(actorId.trim()) && actorId.length <= MAX_ACTOR_ID_LENGTH;
  return isValid ? undefined : ACTOR_ID_CONSTRAINT;
}

export function validateSessionId(sessionId: string): string | undefined {
  if (!sessionId.trim()) return undefined;
  if (sessionId.trim().length > MAX_SESSION_ID_LENGTH) {
    return `Enter up to ${MAX_SESSION_ID_LENGTH} characters.`;
  }
  return SESSION_ID_PATTERN.test(sessionId.trim()) ? undefined : SESSION_ID_CONSTRAINT;
}

export function validateNamespace(namespace: string): string | undefined {
  if (!namespace.trim()) return 'Enter a namespace.';
  const isValid =
    NAMESPACE_PATTERN.test(namespace.trim()) && namespace.length <= MAX_NAMESPACE_LENGTH;
  return isValid ? undefined : NAMESPACE_CONSTRAINT;
}

function validateText(text: string, subject: string, maxLength: number): string | undefined {
  if (!text.trim()) return `Enter ${subject}.`;
  if (text.length > maxLength) return `Enter up to ${NUMBERS.format(maxLength)} characters.`;
  return undefined;
}

export function validateMessage(text: string): string | undefined {
  return validateText(text, 'a message', MAX_MESSAGE_LENGTH);
}

export function validateRecordText(text: string): string | undefined {
  return validateText(text, 'the content of the record', MAX_RECORD_LENGTH);
}
