import type { Firewall, FirewallRule, FirewallSettings, KeptWebAcl } from './hosting-types';

export type Protection = keyof FirewallSettings;

/** How many rules Playground writes for a protection: one, or one per recommended rule group. */
const RULE_COUNTS: Readonly<Record<Protection, number>> = {
  amplifyRecommended: 3,
  restrictDefaultDomain: 1,
  ipProtection: 1,
  countryProtection: 1,
};
const ALLOW_ACTION = 'Allow';
const BLOCK_ACTION = 'Block';
const COUNT_ACTION = 'Count';

function listNames(rules: readonly FirewallRule[]): string {
  return rules.map(({ name }) => name).join(', ');
}

/** Such as "CountryProtection (Count)", or "(other settings)" when the rule still blocks. */
function describeChangedRules(rules: readonly FirewallRule[]): string {
  return rules
    .map(({ name, action }) => {
      const change = action === null || action === BLOCK_ACTION ? 'other settings' : action;
      return `${name} (${change})`;
    })
    .join(', ');
}

/** Whether the rule is exactly as Playground writes it for a protection. */
function isPlaygroundRule(rule: FirewallRule): boolean {
  return rule.protection !== null && !rule.isChanged;
}

/**
 * Whether the web ACL is one that the protections describe: Playground manages it, or a rule of
 * Playground is in it. About any other web ACL "Not enabled" would say that it protects nothing.
 */
export function hasProtections({ webAcl, rules }: Firewall): boolean {
  return webAcl?.managedByPlayground === true || rules.some(isPlaygroundRule);
}

/** The rules of a web ACL without protections, where Playground's names mean nothing. */
export function withoutProtections(rules: readonly FirewallRule[]): FirewallRule[] {
  return rules.map((rule) => ({ ...rule, protection: null, isChanged: false }));
}

/** What "Remove firewall" does with the web ACL. */
export function describeRemoval({ webAcl, rules }: Firewall): string {
  if (!webAcl?.managedByPlayground) {
    return 'The app stops using the web ACL, which stays in AWS WAF.';
  }
  const others = rules.filter((rule) => !isPlaygroundRule(rule));
  return others.length === 0
    ? 'The app stops using the web ACL that Playground created for it. The web ACL is deleted ' +
        'with its IP sets, unless another app uses it.'
    : 'The app stops using its web ACL. The web ACL and its IP sets stay in AWS WAF, because ' +
        `somebody added or changed these rules there: ${listNames(others)}.`;
}

const OTHER_APP_TEXT = 'Another app uses it too, so the change applies to that app as well.';

/**
 * What a save does with the web ACL that the app left in AWS WAF. `protections` are those that are
 * enabled in it, such as "Country protection: Enabled - Block Germany".
 */
export function describeKeptWebAcl(
  { name, isUsedByOtherApps }: KeptWebAcl,
  protections: readonly string[],
): string {
  const sentences = [
    `The web ACL ${name} of this app is still in AWS WAF.`,
    'Saving uses it again instead of creating a new one, and sets its protections as they are below.',
  ];
  if (protections.length > 0) sentences.push(`Stored there now: ${protections.join('; ')}.`);
  if (isUsedByOtherApps) sentences.push(OTHER_APP_TEXT);
  return sentences.join(' ');
}

/** Before an edit of the app's web ACL that another app chose as its existing configuration. */
export function describeSharedWebAcl({ webAcl }: Firewall): string | null {
  return webAcl?.managedByPlayground && webAcl.isUsedByOtherApps
    ? `This edits the web ACL ${webAcl.name}. ${OTHER_APP_TEXT}`
    : null;
}

/** A sentence to go after a success message, or nothing when no IP set stayed. */
export function describeKeptIpSets(names: readonly string[]): string {
  if (names.length === 0) return '';
  return names.length === 1
    ? ` The IP set ${names[0]} stays in AWS WAF as it is, because other rules still use it.`
    : ` The IP sets ${names.join(' and ')} stay in AWS WAF as they are, because other rules still use them.`;
}

/** The rules that somebody added in AWS WAF, in the order that WAF evaluates them. */
export function describeOtherRules(rules: readonly FirewallRule[]): string | null {
  const others = rules
    .filter(({ protection }) => protection === null)
    .sort((left, right) => left.priority - right.priority)
    .map(({ name, action, managedRuleGroup }) => {
      const details = [action, managedRuleGroup].filter((detail) => detail !== null);
      return details.length > 0 ? `${name} (${details.join(', ')})` : name;
    });
  return others.length > 0 ? others.join(', ') : null;
}

/** What somebody made of the rules of a protection, for a text about its stored state. */
export function describeChangeOf(protection: Protection, rules: readonly FirewallRule[]): string {
  const changed = rules.filter((rule) => rule.isChanged && rule.protection === protection);
  return changed.length > 0 ? ` (changed in AWS WAF: ${describeChangedRules(changed)})` : '';
}

/**
 * The priority of the last rule that blocks for a protection. In the form these are the rules as
 * they are after a save, and a rule that is not there yet goes after all others.
 */
function lastBlockingPriority(
  rules: readonly FirewallRule[],
  turnedOn: readonly Protection[] | undefined,
): number {
  const priorities = turnedOn
    ? turnedOn.flatMap((protection) => {
        const own = rules.filter((rule) => rule.protection === protection);
        return own.length < RULE_COUNTS[protection] ? [Infinity] : own.map((rule) => rule.priority);
      })
    : rules.filter(isPlaygroundRule).map((rule) => rule.priority);
  return Math.max(-1, ...priorities);
}

/**
 * What the switches alone don't tell about a web ACL whose rules somebody changed in AWS WAF. The
 * form gives the protections that are turned on in it.
 */
export function firewallWarnings(
  rules: readonly FirewallRule[],
  turnedOn?: readonly Protection[],
): string[] {
  const warnings: string[] = [];

  const changed = rules.filter((rule) => rule.isChanged);
  if (changed.length > 0) {
    warnings.push(
      'Somebody changed these rules in AWS WAF, so their protections are not enabled: ' +
        `${describeChangedRules(changed)}.` +
        (turnedOn ? ' A protection that you turn on and save gets its own rule back.' : ''),
    );
  }

  const inPlace = rules.filter(
    (rule) => rule.protection === 'amplifyRecommended' && !rule.isChanged,
  );
  if (inPlace.length > 0 && inPlace.length < RULE_COUNTS.amplifyRecommended) {
    warnings.push(
      'Only these rules of the Amplify-recommended protection are in place: ' +
        `${listNames(inPlace)}.` +
        (turnedOn ? ' Turning the protection on and saving adds the others.' : ''),
    );
  }

  const counting = rules.filter(
    ({ protection, action }) => protection === null && action === COUNT_ACTION,
  );
  if (counting.length > 0) {
    warnings.push(`These rules only count requests and block nothing: ${listNames(counting)}.`);
  }

  const lastBlocking = lastBlockingPriority(rules, turnedOn);
  const allowing = rules.filter(
    ({ action, priority, protection }) =>
      action === ALLOW_ACTION &&
      priority < lastBlocking &&
      // A changed rule of a protection that is turned on blocks again after the save
      !(protection && turnedOn?.includes(protection)),
  );
  if (allowing.length > 0) {
    warnings.push(
      'These rules allow requests before the protections can block them, so what they match gets ' +
        `through: ${listNames(allowing)}.`,
    );
  }
  return warnings;
}
