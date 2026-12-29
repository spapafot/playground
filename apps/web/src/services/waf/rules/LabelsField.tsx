import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { TextListEditor } from '../components/TextListEditor';

interface LabelsFieldProps {
  labels: string[];
  errors: readonly (string | undefined)[];
  onChange: (labels: string[]) => void;
}

/** The labels that a rule puts on the requests that match it. */
export function LabelsField({ labels, errors, onChange }: LabelsFieldProps) {
  return (
    <SpaceBetween size="s">
      <Box color="text-body-secondary" fontSize="body-s">
        Add labels to requests that match this rule. Rules that are evaluated later in the same
        protection pack (web ACL) can reference the labels that this rule adds.
      </Box>
      <FieldGroup
        label="Labels"
        description={
          <>
            Enter the string containing the label name and optional prefix and namespaces. For
            example, namespace1:name or awswaf:managed:aws:managed-rule-set:namespace1:name.
            <ul>
              <li>Each namespace or name can have up to 256 characters</li>
              <li>You can specify up to 5 namespaces in a label</li>
              <li>Labels are case sensitive</li>
              <li>
                You can&apos;t use reserved names in labels. Reserved names include
                &quot;awswaf&quot;, &quot;aws&quot;, &quot;waf&quot;, &quot;rulegroup&quot;,
                &quot;webacl&quot;, &quot;regexpatternset&quot;, &quot;ipset&quot;, and
                &quot;managed&quot;.
              </li>
            </ul>
          </>
        }
      >
        <TextListEditor
          values={labels}
          itemLabel="Label"
          emptyText="No labels"
          addLabel="Add label"
          placeholder="namespace1:name"
          errors={errors}
          onChange={onChange}
        />
      </FieldGroup>
    </SpaceBetween>
  );
}
