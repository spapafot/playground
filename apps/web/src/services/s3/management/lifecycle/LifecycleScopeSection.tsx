import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ObjectFilterFields } from '../../filters/ObjectFilterFields';
import { hasSizeFilter } from './lifecycle-draft';
import type { LifecycleSectionProps } from './lifecycle-section-props';
import { ObjectSizeFields } from './ObjectSizeFields';

/** "Lifecycle rule configuration": the name and which objects the rule acts on. */
export function LifecycleScopeSection({ draft, onChange, errors }: LifecycleSectionProps) {
  return (
    <Container header={<Header variant="h2">Lifecycle rule configuration</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Lifecycle rule name"
          constraintText="Up to 255 characters"
          errorText={errors?.name}
        >
          <Input
            value={draft.name}
            placeholder="Enter rule name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <ObjectFilterFields
          label="Choose a rule scope"
          itemLabel="rule"
          value={draft.filter}
          onChange={(filter) => onChange({ filter })}
          showErrors={errors !== undefined}
          hasOtherCondition={hasSizeFilter(draft)}
          otherFields={
            <ObjectSizeFields
              minObjectSize={draft.minObjectSize}
              maxObjectSize={draft.maxObjectSize}
              onChange={onChange}
              minErrorText={errors?.minObjectSize}
              maxErrorText={errors?.maxObjectSize}
            />
          }
        />
        {draft.filter.appliesToAll && (
          <Alert type="warning" header="Apply to all objects in the bucket">
            <SpaceBetween size="s">
              <div>
                If you want the rule to apply to specific objects, you must use a filter to identify
                those objects. Choose &quot;Limit the scope of this rule using one or more
                filters&quot;.
              </div>
              <FormField errorText={errors?.acknowledgement}>
                <Checkbox
                  checked={draft.isAllObjectsAcknowledged}
                  onChange={({ detail }) => onChange({ isAllObjectsAcknowledged: detail.checked })}
                >
                  I acknowledge that this rule will apply to all objects in the bucket.
                </Checkbox>
              </FormField>
            </SpaceBetween>
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}
