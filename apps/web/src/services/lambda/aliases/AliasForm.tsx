import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import { FormActions } from '../../../components/FormActions';
import { changedFields } from '../../../utils/changed-fields';
import { LATEST_VERSION } from '../lambda-format';
import { useVersions } from '../lambda-queries';
import type { AliasInput, FunctionAlias, UpdateAliasInput } from '../lambda-types';
import '../components/lambda-components.css';

const MAX_ALIAS_NAME_LENGTH = 128;
const ALIAS_NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;
const DIGITS_ONLY_PATTERN = /^\d+$/;
const MAX_WEIGHT_PERCENT = 100;
// Select options need a non-empty value; this one stands for "no additional version"
const NO_ADDITIONAL_VERSION = 'none';

export interface AliasFormValues {
  name: string;
  description: string;
  version: string;
  additionalVersion: string;
  weight: string;
}

type AliasFormErrors = Partial<Record<keyof AliasFormValues, string>>;

export function validateAliasForm(values: AliasFormValues, isCreate: boolean): AliasFormErrors {
  const errors: AliasFormErrors = {};
  if (isCreate) {
    if (!values.name) errors.name = 'Enter an alias name.';
    else if (
      values.name.length > MAX_ALIAS_NAME_LENGTH ||
      !ALIAS_NAME_PATTERN.test(values.name) ||
      DIGITS_ONLY_PATTERN.test(values.name)
    ) {
      errors.name =
        'Alias names can have up to 128 letters, numbers, hyphens and underscores, and cannot be only digits.';
    }
  }
  if (!values.version) errors.version = 'Choose a version.';
  if (values.additionalVersion) {
    if (values.version === LATEST_VERSION) {
      errors.version = 'A weighted alias must point to a published version, not $LATEST.';
    }
    const weight = Number(values.weight);
    if (values.weight.trim() === '' || !(weight >= 0 && weight <= MAX_WEIGHT_PERCENT)) {
      errors.weight = 'Enter a weight between 0 and 100.';
    }
  }
  return errors;
}

export function toAliasInput(values: AliasFormValues): AliasInput {
  return {
    functionVersion: values.version,
    description: values.description || undefined,
    additionalVersion: values.additionalVersion
      ? { version: values.additionalVersion, weight: Number(values.weight) }
      : undefined,
  };
}

/**
 * The fields that differ from the alias as the form opened with it. An additional version goes
 * with the one that is `stored`, so that the API can refuse to replace another one.
 */
export function toAliasUpdate(
  alias: FunctionAlias,
  values: AliasFormValues,
  { additionalVersionWeights }: FunctionAlias,
): UpdateAliasInput {
  const toFields = (formValues: AliasFormValues) => {
    const { functionVersion, additionalVersion = null } = toAliasInput(formValues);
    return { functionVersion, description: formValues.description, additionalVersion };
  };
  const changes = changedFields(toFields(initialAliasValues(alias)), toFields(values));
  return changes.additionalVersion === undefined
    ? changes
    : { ...changes, loaded: { additionalVersionWeights } };
}

export function initialAliasValues(alias?: FunctionAlias): AliasFormValues {
  const [additionalVersion = '', weight = 0] =
    Object.entries(alias?.additionalVersionWeights ?? {})[0] ?? [];
  return {
    name: alias?.name ?? '',
    description: alias?.description ?? '',
    version: alias?.functionVersion ?? '',
    additionalVersion,
    weight: additionalVersion ? String(weight) : '',
  };
}

interface AliasFormProps {
  functionName: string;
  /** Present when editing; the name cannot change then. */
  alias?: FunctionAlias;
  isSubmitting: boolean;
  /** Why a save was refused, shown above the buttons. */
  notice?: ReactNode;
  onSubmit: (values: AliasFormValues) => void;
  onCancel: () => void;
}

function OptionalLabel({ text }: { text: string }) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}

export function AliasForm({
  functionName,
  alias,
  isSubmitting,
  notice,
  onSubmit,
  onCancel,
}: AliasFormProps) {
  const isCreate = alias === undefined;
  const versions = useVersions(functionName);
  const [values, setValues] = useState<AliasFormValues>(() => initialAliasValues(alias));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validateAliasForm(values, isCreate) : {};
  const publishedVersions = (versions.data ?? []).map((version) => version.version);
  const versionOptions: SelectProps.Option[] = [LATEST_VERSION, ...publishedVersions].map(
    (version) => ({ value: version, label: version }),
  );
  const additionalOptions: SelectProps.Option[] = [
    { value: NO_ADDITIONAL_VERSION, label: 'None' },
    ...publishedVersions
      .filter((version) => version !== values.version)
      .map((version) => ({ value: version, label: version })),
  ];
  const update = (key: keyof AliasFormValues) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const optionFor = (value: string, options: SelectProps.Option[]) =>
    value ? (options.find((option) => option.value === value) ?? { value, label: value }) : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.keys(validateAliasForm(values, isCreate)).length > 0) return;
    onSubmit(values);
  }

  const refreshButton = (
    <Button
      iconName="refresh"
      ariaLabel="Refresh versions"
      formAction="none"
      loading={versions.isFetching}
      onClick={() => void versions.refetch()}
    />
  );

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{isCreate ? 'Create alias' : 'Edit alias'}</Header>}
        actions={<FormActions submitLabel="Save" isSubmitting={isSubmitting} onCancel={onCancel} />}
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="An alias is a pointer to one or two versions. Choose each version that you want the alias to point to."
              >
                Alias configuration
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Name" errorText={errors.name}>
                <Input
                  value={values.name}
                  disabled={!isCreate}
                  ariaLabel="Name"
                  onChange={({ detail }) => update('name')(detail.value)}
                />
              </FormField>
              <FormField label={<OptionalLabel text="Description" />}>
                <Input
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => update('description')(detail.value)}
                />
              </FormField>
              <FormField label="Version" errorText={errors.version}>
                <div className="lambda-picker-row">
                  <div className="lambda-picker-main">
                    <Select
                      selectedOption={optionFor(values.version, versionOptions)}
                      options={versionOptions}
                      placeholder="Search Version"
                      filteringType="auto"
                      statusType={versions.isPending ? 'loading' : 'finished'}
                      loadingText="Loading versions"
                      ariaLabel="Version"
                      onChange={({ detail }) =>
                        update('version')(detail.selectedOption.value ?? '')
                      }
                    />
                  </div>
                  {refreshButton}
                </div>
              </FormField>
              <ExpandableSection
                headerText="Weighted alias"
                headerDescription="You can shift traffic between two versions, based on weights (%) that you assign."
                defaultExpanded={values.additionalVersion !== ''}
              >
                <SpaceBetween size="l">
                  <FormField label={<OptionalLabel text="Additional version" />}>
                    <Select
                      selectedOption={optionFor(values.additionalVersion, additionalOptions)}
                      options={additionalOptions}
                      placeholder="Search Additional version"
                      filteringType="auto"
                      ariaLabel="Additional version"
                      onChange={({ detail }) => {
                        const { value = NO_ADDITIONAL_VERSION } = detail.selectedOption;
                        update('additionalVersion')(value === NO_ADDITIONAL_VERSION ? '' : value);
                      }}
                    />
                  </FormField>
                  {values.additionalVersion !== '' && (
                    <FormField
                      label="Weight"
                      description="The percentage of invocations that go to the additional version."
                      errorText={errors.weight}
                    >
                      <div className="lambda-picker-row">
                        <Input
                          type="number"
                          value={values.weight}
                          ariaLabel="Weight"
                          onChange={({ detail }) => update('weight')(detail.value)}
                        />
                        <span>%</span>
                      </div>
                    </FormField>
                  )}
                </SpaceBetween>
              </ExpandableSection>
            </SpaceBetween>
          </Container>
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
