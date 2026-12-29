import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { OptionalLabel } from '../../components/OptionalLabel';
import {
  BUNDLE_NAME_CONSTRAINT,
  type BundleFormErrors,
  type BundleFormValues,
  type ComponentRow,
  EMPTY_CONFIGURATION,
  MAX_COMPONENTS,
  newRow,
} from './bundle-form';
import { ComponentFields } from './ComponentFields';

interface BundleFormFieldsProps {
  values: BundleFormValues;
  onChange: (changes: Partial<BundleFormValues>) => void;
  errors: BundleFormErrors | null;
  /** The components of the bundle that the form changes. */
  storedComponents?: readonly ComponentRow[];
  /** False when a dialog asks for it after the form. */
  hasCommitMessage?: boolean;
}

/** The fields of a configuration bundle, for the create and the edit form. */
export function BundleFormFields({
  values,
  onChange: change,
  errors,
  storedComponents,
  hasCommitMessage = true,
}: BundleFormFieldsProps) {
  const rows = values.components;
  // A bundle that is stored without components can stay so
  const needsComponent = storedComponents?.length !== 0;

  function changeRow(key: number, changes: Partial<ComponentRow>): void {
    change({ components: rows.map((row) => (row.key === key ? { ...row, ...changes } : row)) });
  }

  function initialConfiguration(row: ComponentRow): string {
    const stored = storedComponents?.find(({ id }) => id === row.id.trim());
    return stored?.configuration ?? EMPTY_CONFIGURATION;
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration bundle details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Name"
            constraintText={BUNDLE_NAME_CONSTRAINT}
            errorText={errors?.name ?? undefined}
          >
            <Input
              value={values.name}
              placeholder="Enter name"
              invalid={Boolean(errors?.name)}
              onChange={({ detail }) => change({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={<OptionalLabel>Description</OptionalLabel>}
            errorText={errors?.description ?? undefined}
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          {hasCommitMessage && (
            <FormField
              label={<OptionalLabel>Commit message</OptionalLabel>}
              description="Describes the first version of the bundle."
              constraintText="The commit message can have up to 500 characters."
              errorText={errors?.commitMessage ?? undefined}
            >
              <Input
                value={values.commitMessage}
                placeholder="Enter commit message"
                onChange={({ detail }) => change({ commitMessage: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {rows.map((row, index) => (
        <ComponentFields
          key={row.key}
          row={row}
          position={index + 1}
          idError={errors?.componentIds[index]}
          configurationError={errors?.configurations[index]}
          initialConfiguration={initialConfiguration(row)}
          isRemovable={!needsComponent || rows.length > 1}
          onChange={(changes) => changeRow(row.key, changes)}
          onRemove={() => change({ components: rows.filter(({ key }) => key !== row.key) })}
        />
      ))}
      <Button
        formAction="none"
        iconName="add-plus"
        disabled={rows.length >= MAX_COMPONENTS}
        onClick={() => change({ components: [...rows, newRow(rows)] })}
      >
        Add another component
      </Button>
    </SpaceBetween>
  );
}
