import ExpandableSection from '@cloudscape-design/components/expandable-section';

import { JsonBlock } from '../../components/JsonBlock';
import { ChangedElsewhereAlert } from './ChangedElsewhereAlert';
import { indentJson } from './ecr-format';

interface ChangedPolicyAlertProps {
  /** Such as "registry policy". */
  policyName: string;
  /** The policy that is stored now, null when it was deleted. */
  storedPolicy: string | null;
}

/** Stands above a policy editor whose save was refused, as the save replaces the whole policy. */
export function ChangedPolicyAlert({ policyName, storedPolicy }: ChangedPolicyAlertProps) {
  return (
    <ChangedElsewhereAlert setting={`The ${policyName}`}>
      {storedPolicy === null
        ? 'The policy was deleted. Saving again stores yours.'
        : 'Saving again replaces the policy that is stored now.'}
      {storedPolicy !== null && (
        <ExpandableSection headerText="Stored policy">
          <JsonBlock text={indentJson(storedPolicy)} label={`Stored ${policyName}`} />
        </ExpandableSection>
      )}
    </ChangedElsewhereAlert>
  );
}
