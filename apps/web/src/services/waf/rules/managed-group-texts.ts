import type { ManagedRuleGroup } from '../waf-types';

interface ManagedGroupText {
  title: string;
  /** AWS charges extra for these. The emulator doesn't. */
  isPaid?: true;
}

/** The names that the console shows, in its order. */
const MANAGED_GROUP_TEXTS: ReadonlyMap<string, ManagedGroupText> = new Map(
  Object.entries<ManagedGroupText>({
    AWSManagedRulesCommonRuleSet: { title: 'Core rule set' },
    AWSManagedRulesAdminProtectionRuleSet: { title: 'Admin protection' },
    AWSManagedRulesKnownBadInputsRuleSet: { title: 'Known bad inputs' },
    AWSManagedRulesSQLiRuleSet: { title: 'SQL database' },
    AWSManagedRulesLinuxRuleSet: { title: 'Linux operating system' },
    AWSManagedRulesUnixRuleSet: { title: 'POSIX operating system' },
    AWSManagedRulesWindowsRuleSet: { title: 'Windows operating system' },
    AWSManagedRulesPHPRuleSet: { title: 'PHP application' },
    AWSManagedRulesWordPressRuleSet: { title: 'WordPress application' },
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
