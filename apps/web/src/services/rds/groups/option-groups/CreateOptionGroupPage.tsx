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
import { rdsPaths } from '../../rds-paths';
import { useEngineVersions } from '../../rds-queries';
import type { ServedEngine } from '../../rds-types';
import {
  descriptionError,
  groupIdentifierError,
  majorVersionsOf,
  OPTION_GROUP_ENGINES,
  OPTION_GROUP_NAME_CONSTRAINT,
} from '../groups-format';
import { useCreateOptionGroup } from '../groups-queries';

const ENGINE_OPTIONS: SelectProps.Option[] = OPTION_GROUP_ENGINES.map((engine) => ({
  value: engine,
  label: engine,
}));
const [INITIAL_ENGINE = 'mysql'] = OPTION_GROUP_ENGINES;

/** Built without a capture, from console conventions. */
export function CreateOptionGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createOptionGroup = useCreateOptionGroup();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [engine, setEngine] = useState<ServedEngine>(INITIAL_ENGINE);
  // null follows the engine's newest major version until the user picks one
  const [chosenMajor, setChosenMajor] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const versions = useEngineVersions(engine);

  const majors = majorVersionsOf(versions.data ?? [], engine);
  const majorEngineVersion = chosenMajor ?? majors[0] ?? null;
  const majorOptions = majors.map((value) => ({ value, label: value }));
  const errors = {
    name: groupIdentifierError(name),
    description: descriptionError(description),
    major: majorEngineVersion === null ? 'Choose a major engine version.' : null,
  };
  const shownErrors = hasSubmitted ? errors : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null) || majorEngineVersion === null) {
      return;
    }
    createOptionGroup.mutate(
      { name, description: description.trim(), engine, majorEngineVersion },
      {
        onSuccess: (group) => {
          notify({ type: 'success', content: `Successfully created ${group.name}.` });
          navigate(rdsPaths.optionGroup(group.name));
        },
        onError: (error) => reportError(error, 'Failed to create option group'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create option group</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createOptionGroup.isPending}
            onCancel={() => navigate(rdsPaths.optionGroups)}
          />
        }
      >
        <Container header={<Header variant="h2">Option group details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Name"
              controlId="option-group-name"
              constraintText={OPTION_GROUP_NAME_CONSTRAINT}
              errorText={shownErrors?.name}
            >
              <Input
                controlId="option-group-name"
                value={name}
                invalid={Boolean(shownErrors?.name)}
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <FormField
              label="Description"
              controlId="option-group-description"
              errorText={shownErrors?.description}
            >
              <Input
                controlId="option-group-description"
                value={description}
                invalid={Boolean(shownErrors?.description)}
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
            <FormField label="Engine" controlId="option-group-engine">
              <Select
                controlId="option-group-engine"
                options={ENGINE_OPTIONS}
                selectedOption={ENGINE_OPTIONS.find((option) => option.value === engine) ?? null}
                onChange={({ detail }) => {
                  setEngine((detail.selectedOption.value ?? INITIAL_ENGINE) as ServedEngine);
                  setChosenMajor(null);
                }}
              />
            </FormField>
            <FormField
              label="Major engine version"
              controlId="option-group-major"
              errorText={shownErrors?.major}
            >
              <Select
                controlId="option-group-major"
                options={majorOptions}
                selectedOption={
                  majorOptions.find((option) => option.value === majorEngineVersion) ?? null
                }
                placeholder="Choose a major engine version"
                empty="No engine versions"
                statusType={versions.isPending ? 'loading' : versions.error ? 'error' : 'finished'}
                loadingText="Loading engine versions"
                errorText={versions.error?.message}
                onChange={({ detail }) => setChosenMajor(detail.selectedOption.value ?? null)}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
