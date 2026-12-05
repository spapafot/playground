import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatEngine, isAuroraEngine, SERVED_ENGINES } from '../../rds-format';
import { type ParameterGroupKind, rdsPaths } from '../../rds-paths';
import { useEngineVersions } from '../../rds-queries';
import type { ServedEngine } from '../../rds-types';
import {
  descriptionError,
  familiesOf,
  groupIdentifierError,
  PARAMETER_GROUP_NAME_CONSTRAINT,
  PARAMETER_GROUP_TYPE_LABELS,
} from '../groups-format';
import { useCreateParameterGroup } from '../groups-queries';

// The capture opens on Aurora MySQL, the first engine of the console's list
const INITIAL_ENGINE: ServedEngine = 'aurora-mysql';

const ENGINE_OPTIONS: SelectProps.Option[] = SERVED_ENGINES.map((engine) => ({
  value: engine,
  label: formatEngine(engine),
}));

function typeOptions(engine: ServedEngine): SelectProps.Option[] {
  const kinds: ParameterGroupKind[] = isAuroraEngine(engine)
    ? ['instance', 'cluster']
    : ['instance'];
  return kinds.map((kind) => ({ value: kind, label: PARAMETER_GROUP_TYPE_LABELS[kind] }));
}

export function CreateParameterGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const versions = useEngineVersions();
  const createParameterGroup = useCreateParameterGroup();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [engine, setEngine] = useState<ServedEngine>(INITIAL_ENGINE);
  // null follows the engine's first family until the user picks one
  const [chosenFamily, setChosenFamily] = useState<string | null>(null);
  const [kind, setKind] = useState<ParameterGroupKind>('instance');
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const families = familiesOf(versions.data ?? [], engine);
  const family = chosenFamily ?? families[0] ?? null;
  const familyOptions = families.map((value) => ({ value, label: value }));
  const kindOptions = typeOptions(engine);
  const errors = {
    name: groupIdentifierError(name),
    description: descriptionError(description),
    family: family === null ? 'Choose a parameter group family.' : null,
  };
  const shownErrors = hasSubmitted ? errors : null;

  function changeEngine(nextEngine: ServedEngine): void {
    setEngine(nextEngine);
    setChosenFamily(null);
    if (!isAuroraEngine(nextEngine)) setKind('instance');
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null) || family === null) return;
    createParameterGroup.mutate(
      { kind, input: { name, family, description: description.trim() } },
      {
        onSuccess: (group) => {
          notify({ type: 'success', content: `Successfully created ${group.name}.` });
          navigate(rdsPaths.parameterGroups);
        },
        onError: (error) => reportError(error, 'Failed to create parameter group'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create parameter group</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createParameterGroup.isPending}
            onCancel={() => navigate(rdsPaths.parameterGroups)}
          />
        }
      >
        <Container header={<Header variant="h2">Parameter group details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Parameter group name"
              controlId="parameter-group-name"
              constraintText={PARAMETER_GROUP_NAME_CONSTRAINT}
              errorText={shownErrors?.name}
            >
              <Input
                controlId="parameter-group-name"
                value={name}
                invalid={Boolean(shownErrors?.name)}
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <FormField
              label="Description"
              controlId="parameter-group-description"
              description="This description appears in the Parameter groups dashboard. You can use it to quickly identify the purpose of the parameter group."
              errorText={shownErrors?.description}
            >
              <Input
                controlId="parameter-group-description"
                value={description}
                invalid={Boolean(shownErrors?.description)}
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
            <FormField label="Engine type" controlId="parameter-group-engine">
              <Select
                controlId="parameter-group-engine"
                options={ENGINE_OPTIONS}
                selectedOption={ENGINE_OPTIONS.find((option) => option.value === engine) ?? null}
                onChange={({ detail }) =>
                  changeEngine((detail.selectedOption.value ?? INITIAL_ENGINE) as ServedEngine)
                }
              />
            </FormField>
            <FormField
              label="Parameter group family"
              controlId="parameter-group-family"
              description="You can associate a DB parameter group with only one DB parameter group family. You can apply the parameter group only to a DB instance whose DB engine is compatible with the parameter group family."
              errorText={shownErrors?.family}
            >
              <Select
                controlId="parameter-group-family"
                options={familyOptions}
                selectedOption={familyOptions.find((option) => option.value === family) ?? null}
                placeholder="Choose a parameter group family"
                empty="No parameter group families"
                statusType={versions.isPending ? 'loading' : versions.error ? 'error' : 'finished'}
                loadingText="Loading parameter group families"
                errorText={versions.error?.message}
                onChange={({ detail }) => setChosenFamily(detail.selectedOption.value ?? null)}
              />
            </FormField>
            <FormField
              label="Type"
              controlId="parameter-group-type"
              description="Type for the DB parameter group"
            >
              <Select
                controlId="parameter-group-type"
                options={kindOptions}
                selectedOption={kindOptions.find((option) => option.value === kind) ?? null}
                onChange={({ detail }) =>
                  setKind((detail.selectedOption.value ?? 'instance') as ParameterGroupKind)
                }
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
