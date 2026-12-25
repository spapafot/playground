import { changesSince } from '../../changes-since';
import type { RiskSettings, RiskSettingsChanges } from '../security-types';

/** The settings that the user changed, or undefined without a change. */
export function toRiskChanges(
  opened: RiskSettings,
  edited: RiskSettings,
): RiskSettingsChanges | undefined {
  const changes = changesSince(opened, edited);
  return changes && { ...changes, loaded: opened };
}

function mergeRanges(
  opened: readonly string[],
  edited: readonly string[],
  current: readonly string[],
): string[] {
  const kept = current.filter((range) => edited.includes(range) || !opened.includes(range));
  const added = edited.filter((range) => !opened.includes(range) && !current.includes(range));
  return [...kept, ...added];
}

/** The user's changes on top of the settings as they are now, after a change made elsewhere. */
export function moveRiskChanges(
  opened: RiskSettings,
  edited: RiskSettings,
  current: RiskSettings,
): RiskSettings {
  return {
    ...current,
    ...changesSince(opened, edited),
    allowedIpRanges: mergeRanges(
      opened.allowedIpRanges,
      edited.allowedIpRanges,
      current.allowedIpRanges,
    ),
    blockedIpRanges: mergeRanges(
      opened.blockedIpRanges,
      edited.blockedIpRanges,
      current.blockedIpRanges,
    ),
  };
}
