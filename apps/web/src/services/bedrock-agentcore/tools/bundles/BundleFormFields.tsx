import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import {
  BUNDLE_NAME_CONSTRAINT,
  type BundleFormErrors,
  type BundleFormValues,
  type ComponentRow,
  MAX_COMPONENTS,
  newRow,
} from './bundle-form';

interface BundleFormFieldsProps {
  values: BundleFormValues;
  onChange: (changes: Partial<BundleFormValues>) => void;
  errors: BundleFormErrors | null;
  commitMessageLabel: ReactNode;
  commitMessageDescription: string;
  /** False for a bundle that is stored without components. */
  needsComponent?: boolean;
}

/** The fields of a configuration bundle, for the create and the edit form. */
export function BundleFormFields({
  values,
  onChange: change,
  errors,
  commitMessageLabel,
  commitMessageDescription,
  needsComponent = true,
}: BundleFormFieldsProps) {
  const rows = values.components;

  function changeRow(key: number, changes: Partial<ComponentRow>): void {
    change({ components: rows.map((row) => (row.key === key ? { ...row, ...changes } : row)) });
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
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            errorText={errors?.description ?? undefined}
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          <FormField
            label={commitMessageLabel}
            description={commitMessageDescription}
            errorText={errors?.commitMessage ?? undefined}
          >
            <Input
              value={values.commitMessage}
              placeholder="Enter commit message"
              onChange={({ detail }) => change({ commitMessage: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Each component maps a component identifier ARN to its configuration. The component type is inferred from the ARN."
          >
            Components
          </Header>
        }
      >
        <SpaceBetween size="l">
          {rows.map((row, index) => (
            <SpaceBetween key={row.key} size="s">
              <FormField
                label="Component identifier"
                errorText={errors?.componentIds[index] ?? undefined}
                secondaryControl={
                  <Button
                    formAction="none"
                    disabled={needsComponent && rows.length === 1}
                    ariaLabel={`Remove component ${index + 1}`}
                    onClick={() =>
                      change({ components: rows.filter(({ key }) => key !== row.key) })
                    }
                  >
                    Remove
                  </Button>
                }
              >
                <Input
                  value={row.id}
                  ariaLabel={`Component identifier ${index + 1}`}
                  placeholder="arn:aws:bedrock-agentcore:us-east-1:<account>:gateway/<id>"
                  invalid={Boolean(errors?.componentIds[index])}
                  onChange={({ detail }) => changeRow(row.key, { id: detail.value })}
                />
              </FormField>
              <FormField
                label="Configuration"
                errorText={errors?.configurations[index] ?? undefined}
                stretch
              >
                <JsonEditor
                  ariaLabel={`Configuration of component ${index + 1}`}
                  value={row.configuration}
                  onChange={(configuration) => changeRow(row.key, { configuration })}
                  height={160}
                  validate
                />
              </FormField>
            </SpaceBetween>
          ))}
          <Button
            formAction="none"
            iconName="add-plus"
            disabled={rows.length >= MAX_COMPONENTS}
            onClick={() => change({ components: [...rows, newRow(rows)] })}
          >
            Add component
          </Button>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
