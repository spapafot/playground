import { ManagedTags } from '../components/ManagedTags';
import { useSetRuleTags } from '../eventbridge-queries';
import type { RuleDetail } from '../eventbridge-types';

export function RuleTagsTab({ rule }: { rule: RuleDetail }) {
  return (
    <ManagedTags
      resourceLabel={`rule ${rule.name}`}
      tags={rule.tags}
      saving={useSetRuleTags(rule.eventBusName, rule.name)}
    />
  );
}
