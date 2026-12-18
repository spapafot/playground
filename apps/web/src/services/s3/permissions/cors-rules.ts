/** The members a CORS rule can have; S3 refuses any other. */
const RULE_MEMBERS = new Set([
  'ID',
  'AllowedHeaders',
  'AllowedMethods',
  'AllowedOrigins',
  'ExposeHeaders',
  'MaxAgeSeconds',
]);
const ALLOWED_METHODS = ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'];
const LIST_MEMBERS = ['AllowedHeaders', 'ExposeHeaders'];

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function ruleError(rule: unknown, ruleNumber: number): string | null {
  const name = `Rule ${ruleNumber}`;
  if (typeof rule !== 'object' || rule === null || Array.isArray(rule)) {
    return `${name} must be a JSON object.`;
  }
  const members = rule as Record<string, unknown>;
  const unknownMember = Object.keys(members).find((member) => !RULE_MEMBERS.has(member));
  if (unknownMember) return `${name} has "${unknownMember}", which CORS rules don't have.`;
  const { AllowedMethods: methods, AllowedOrigins: origins, MaxAgeSeconds: maxAge } = members;
  if (!isStringList(methods) || methods.length === 0) {
    return `${name} needs "AllowedMethods", a list such as ["GET", "PUT"].`;
  }
  const badMethod = methods.find((method) => !ALLOWED_METHODS.includes(method));
  if (badMethod !== undefined) {
    return `${name} has the method "${badMethod}". Use GET, PUT, POST, DELETE or HEAD.`;
  }
  if (!isStringList(origins) || origins.length === 0) {
    return `${name} needs "AllowedOrigins", a list such as ["https://www.example.com"].`;
  }
  const badList = LIST_MEMBERS.find(
    (member) => members[member] !== undefined && !isStringList(members[member]),
  );
  if (badList) return `${name} needs "${badList}" as a list of text values.`;
  if (maxAge !== undefined && !Number.isInteger(maxAge)) {
    return `${name} needs "MaxAgeSeconds" as a whole number.`;
  }
  return null;
}

/** The first problem S3 would refuse in a list of CORS rules, in plain words, or null. */
export function getCorsRulesError(rules: readonly unknown[]): string | null {
  for (const [index, rule] of rules.entries()) {
    const error = ruleError(rule, index + 1);
    if (error) return error;
  }
  return null;
}
