import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AdvancedSection } from './AdvancedSection';
import { type AgentFormErrors, type AgentFormValues, runsOnInstances } from './agent-form';
import { AgentSourceFields } from './AgentSourceFields';
import { FileSystemsSection } from './FileSystemsSection';
import { InboundAuthSection } from './InboundAuthSection';
import { PermissionsSection } from './PermissionsSection';
import { RuntimeDetailsSection } from './RuntimeDetailsSection';

interface AgentRuntimeFormFieldsProps {
  values: AgentFormValues;
  /** The errors to show: null until the first submit. */
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
  /** An agent keeps its name. */
  isUpdate?: boolean;
  defaultRoleName: string;
}

/** The sections of "Create runtime", which the update form has too. */
export function AgentRuntimeFormFields({
  values,
  errors,
  onChange,
  isUpdate = false,
  defaultRoleName,
}: AgentRuntimeFormFieldsProps) {
  const isOnInstances = runsOnInstances(values);
  return (
    <SpaceBetween size="l">
      <RuntimeDetailsSection
        values={values}
        errors={errors}
        onChange={onChange}
        hasName={!isUpdate}
      />
      <Container header={<Header variant="h2">Agent source</Header>}>
        <AgentSourceFields
          values={values.source}
          errors={errors?.source ?? null}
          onChange={(changes) => onChange({ source: { ...values.source, ...changes } })}
        />
      </Container>
      <PermissionsSection
        role={values.role}
        defaultRoleName={defaultRoleName}
        errorText={errors?.role}
        onChange={(role) => onChange({ role })}
      />
      <InboundAuthSection
        values={values}
        errors={errors}
        onChange={onChange}
        offersQuickCreate={!isUpdate}
      />
      {(!isOnInstances || values.fileSystems.length > 0) && (
        <FileSystemsSection
          fileSystems={values.fileSystems}
          offersBuckets={values.platformVersion !== 'V1'}
          canAdd={!isOnInstances}
          onChange={(fileSystems) => onChange({ fileSystems })}
        />
      )}
      <AdvancedSection values={values} errors={errors} onChange={onChange} />
    </SpaceBetween>
  );
}
