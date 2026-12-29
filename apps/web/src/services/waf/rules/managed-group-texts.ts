import type { ManagedRuleGroup } from '../waf-types';

interface ManagedGroupText {
  title: string;
  /** AWS charges extra for these. The emulator doesn't. */
  isPaid?: true;
  /** How the group differs from AWS in the emulator. */
  emulatorNote?: string;
}

const MATCHES_NO_ATTACK_NOTE =
  "In the emulator, this rule group didn't match typical attacks: expect it to let them through.";
const BLOCKS_LOCALHOST_NOTE =
  'This rule group blocks every request whose Host header is localhost or 127.0.0.1, which is how a local load balancer is called: send another Host header, or set the rule Host_localhost_HEADER to Count.';

/** The names that the console shows, in its order. */
const MANAGED_GROUP_TEXTS: ReadonlyMap<string, ManagedGroupText> = new Map(
  Object.entries<ManagedGroupText>({
    AWSManagedRulesCommonRuleSet: { title: 'Core rule set' },
    AWSManagedRulesAdminProtectionRuleSet: { title: 'Admin protection' },
    AWSManagedRulesKnownBadInputsRuleSet: {
      title: 'Known bad inputs',
      emulatorNote: BLOCKS_LOCALHOST_NOTE,
    },
    AWSManagedRulesSQLiRuleSet: { title: 'SQL database' },
    AWSManagedRulesLinuxRuleSet: {
      title: 'Linux operating system',
      emulatorNote: MATCHES_NO_ATTACK_NOTE,
    },
    AWSManagedRulesUnixRuleSet: {
      title: 'POSIX operating system',
      emulatorNote: MATCHES_NO_ATTACK_NOTE,
    },
    AWSManagedRulesWindowsRuleSet: {
      title: 'Windows operating system',
      emulatorNote: MATCHES_NO_ATTACK_NOTE,
    },
    AWSManagedRulesPHPRuleSet: {
      title: 'PHP application',
      emulatorNote: MATCHES_NO_ATTACK_NOTE,
    },
    AWSManagedRulesWordPressRuleSet: {
      title: 'WordPress application',
      emulatorNote: MATCHES_NO_ATTACK_NOTE,
    },
    AWSManagedRulesAmazonIpReputationList: { title: 'Amazon IP reputation list' },
    AWSManagedRulesAnonymousIpList: { title: 'Anonymous IP list' },
    AWSManagedRulesBotControlRuleSet: { title: 'Bot Control', isPaid: true },
    AWSManagedRulesATPRuleSet: { title: 'Account takeover prevention', isPaid: true },
    AWSManagedRulesACFPRuleSet: { title: 'Account creation fraud prevention', isPaid: true },
    AWSManagedRulesAntiDDoSRuleSet: {
      title: 'AntiDDoS Protection for Layer 7 attacks',
      isPaid: true,
    },
    AWSManagedRulesAPISecurityRuleSet: { title: 'API Security', isPaid: true },
    AWSManagedRulesAISecurityRuleSet: { title: 'AI Security', isPaid: true },
  }),
);
const GROUP_ORDER = [...MANAGED_GROUP_TEXTS.keys()];

/** The console's name of the group, or the name in the API for one that is not known here. */
export function managedGroupTitle(name: string): string {
  return MANAGED_GROUP_TEXTS.get(name)?.title ?? name;
}

/** What a user has to know about the group before a local test; undefined when it acts as on AWS. */
export function managedGroupNote(name: string): string | undefined {
  return MANAGED_GROUP_TEXTS.get(name)?.emulatorNote;
}

export function isPaidGroup(name: string): boolean {
  return MANAGED_GROUP_TEXTS.get(name)?.isPaid ?? false;
}

/** In the order of the console. Groups that are not known here come last. */
export function sortManagedGroups(groups: readonly ManagedRuleGroup[]): ManagedRuleGroup[] {
  const placeOf = ({ name }: ManagedRuleGroup) => {
    const place = GROUP_ORDER.indexOf(name);
    return place === -1 ? GROUP_ORDER.length : place;
  };
  return [...groups].sort((first, second) => placeOf(first) - placeOf(second));
}
