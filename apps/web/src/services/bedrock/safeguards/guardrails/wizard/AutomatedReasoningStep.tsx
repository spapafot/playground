import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../../../components/RouterLink';
import { versionLabel } from '../../safeguards-format';
import { safeguardsPaths } from '../../safeguards-paths';
import { usePolicies, usePolicyVersions } from '../../safeguards-queries';
import {
  MAX_REASONING_POLICIES,
  type GuardrailFormValues,
  type ReasoningErrors,
  type ReasoningPolicyRow,
} from '../guardrail-form';

interface PolicyVersionSelectProps {
  policyId: string;
  versionArn: string;
  index: number;
  onChange: (versionArn: string) => void;
}

/** The chosen policy's numbered versions; a guardrail uses a version, not the DRAFT. */
function PolicyVersionSelect({ policyId, versionArn, index, onChange }: PolicyVersionSelectProps) {
  const versions = usePolicyVersions(policyId);
  const options: SelectProps.Option[] = (versions.data ?? []).map((version) => ({
    value: version.arn,
    label: versionLabel(version.version),
  }));
  const hasNoVersions = versions.isSuccess && options.length === 0;
  return (
    <Select
      ariaLabel={`Policy version ${index + 1}`}
      disabled={!policyId}
      selectedOption={options.find((option) => option.value === versionArn) ?? null}
      options={options}
      placeholder="Choose a version"
      statusType={
        versions.isPending && policyId ? 'loading' : versions.isError ? 'error' : 'finished'
      }
      loadingText="Loading versions"
      errorText="The versions could not be loaded."
      empty="This policy has no versions. Create a version on the policy's page."
      invalid={hasNoVersions}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}

interface AutomatedReasoningStepProps {
  values: GuardrailFormValues;
  errors: ReasoningErrors;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** Step 7, built without a capture from the CreateGuardrail Automated Reasoning policy. */
export function AutomatedReasoningStep({ values, errors, onChange }: AutomatedReasoningStepProps) {
  const policies = usePolicies();
  const policyOptions: SelectProps.Option[] = (policies.data ?? []).map((policy) => ({
    value: policy.id,
    label: policy.name,
    description: policy.description ?? undefined,
  }));

  function updateRow(index: number, change: Partial<ReasoningPolicyRow>): void {
    onChange({
      reasoningPolicies: values.reasoningPolicies.map((row, position) =>
        position === index ? { ...row, ...change } : row,
      ),
    });
  }

  function enable(checked: boolean): void {
    const rows =
      checked && values.reasoningPolicies.length === 0
        ? [{ policyId: '', versionArn: '' }]
        : values.reasoningPolicies;
    onChange({ automatedReasoningEnabled: checked, reasoningPolicies: rows });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Validate model responses against the rules of your Automated Reasoning policies."
        >
          Automated Reasoning check
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={values.automatedReasoningEnabled}
          onChange={({ detail }) => enable(detail.checked)}
        >
          Enable Automated Reasoning policy
        </Checkbox>
        {values.automatedReasoningEnabled && policies.isSuccess && policyOptions.length === 0 && (
          <Alert type="info">
            There are no Automated Reasoning policies. Create one on the{' '}
            <RouterLink href={safeguardsPaths.policies}>Automated Reasoning</RouterLink> page.
          </Alert>
        )}
        {values.automatedReasoningEnabled && (
          <FormField errorText={errors.policies}>
            <AttributeEditor
              items={values.reasoningPolicies}
              definition={[
                {
                  label: 'Policy',
                  control: (row, index) => (
                    <Select
                      ariaLabel={`Policy ${index + 1}`}
                      selectedOption={
                        policyOptions.find((option) => option.value === row.policyId) ?? null
                      }
                      options={policyOptions}
                      placeholder="Choose a policy"
                      statusType={
                        policies.isPending ? 'loading' : policies.isError ? 'error' : 'finished'
                      }
                      loadingText="Loading policies"
                      errorText="The policies could not be loaded."
                      onChange={({ detail }) =>
                        updateRow(index, {
                          policyId: detail.selectedOption.value ?? '',
                          versionArn: '',
                        })
                      }
                    />
                  ),
                  errorText: (_row, index) => errors.rows[index]?.policy,
                },
                {
                  label: 'Policy version',
                  control: (row, index) => (
                    <PolicyVersionSelect
                      policyId={row.policyId}
                      versionArn={row.versionArn}
                      index={index}
                      onChange={(versionArn) => updateRow(index, { versionArn })}
                    />
                  ),
                  errorText: (_row, index) => errors.rows[index]?.version,
                },
              ]}
              addButtonText="Add policy"
              removeButtonText="Remove"
              empty="No policies added."
              disableAddButton={values.reasoningPolicies.length >= MAX_REASONING_POLICIES}
              additionalInfo="You can add up to 2 policies."
              onAddButtonClick={() =>
                onChange({
                  reasoningPolicies: [
                    ...values.reasoningPolicies,
                    { policyId: '', versionArn: '' },
                  ],
                })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  reasoningPolicies: values.reasoningPolicies.filter(
                    (_row, index) => index !== detail.itemIndex,
                  ),
                })
              }
            />
          </FormField>
        )}
        {values.automatedReasoningEnabled && (
          <FormField
            label={
              <>
                Confidence threshold - <i>optional</i>
              </>
            }
            constraintText="Enter a value between 0 and 1."
            errorText={errors.confidenceThreshold}
          >
            <Input
              type="number"
              inputMode="decimal"
              step={0.01}
              value={values.confidenceThreshold}
              onChange={({ detail }) => onChange({ confidenceThreshold: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
