import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rdsPaths } from '../../rds-paths';
import { useAddOption, useAvailableOptions } from '../groups-queries';
import type { AvailableOption, OptionGroup } from '../groups-types';
import { ApplyImmediatelyField } from './ApplyImmediatelyField';
import { EditedOptionGroup } from './EditedOptionGroup';
import {
  changedOptionValues,
  hasOptionErrors,
  NO_OPTION_VALUES,
  optionErrors,
  type OptionFormValues,
  settingValues,
} from './option-form';
import { OptionPortFields, OptionSettingsContainer } from './OptionFields';

function defaultValues(option: AvailableOption): OptionFormValues {
  return {
    port: option.defaultPort === null ? '' : String(option.defaultPort),
    securityGroupIds: [],
    settings: settingValues(option.settings),
  };
}

function removalNote(option: AvailableOption | null): string | undefined {
  if (option?.permanent) return "A permanent option can't be removed from the group again.";
  if (option?.persistent) {
    return 'A persistent option can be removed only while no DB instance uses the group.';
  }
  return undefined;
}

function AddOptionForm({ group }: { group: OptionGroup }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addOption = useAddOption();
  const available = useAvailableOptions(group.name);
  const [option, setOption] = useState<AvailableOption | null>(null);
  const [values, setValues] = useState(NO_OPTION_VALUES);
  const [applyImmediately, setApplyImmediately] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const engineText = `${group.engine} ${group.majorEngineVersion}`;
  const defaults = option ? defaultValues(option) : NO_OPTION_VALUES;
  const errors = optionErrors(option?.settings ?? [], defaults, values, {
    hasPort: option?.requiresPort ?? false,
    isNew: true,
  });
  const shownErrors = hasSubmitted ? errors : null;
  const isOptionMissing = hasSubmitted && !option;
  const installed = new Set(group.options.map(({ name }) => name));
  const choices = (available.data ?? []).map(({ name, description }) => ({
    value: name,
    label: name,
    description: description ?? undefined,
    disabled: installed.has(name),
    disabledReason: installed.has(name) ? 'The group has this option already.' : undefined,
  }));
  const hasNoOptions = available.data?.length === 0;

  function change(changes: Partial<OptionFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function choose(name: string | undefined): void {
    const chosen = available.data?.find((candidate) => candidate.name === name);
    if (!chosen || chosen.name === option?.name) return;
    setOption(chosen);
    setValues(defaultValues(chosen));
    setHasSubmitted(false);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!option || hasOptionErrors(errors)) return;
    addOption.mutate(
      {
        name: group.name,
        option: {
          name: option.name,
          ...changedOptionValues(defaults, values),
          ...(option.requiresPort && { port: Number(values.port) }),
          applyImmediately: applyImmediately || option.requiresPort,
        },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully added ${option.name} to ${group.name}.`,
          });
          navigate(rdsPaths.optionGroup(group.name));
        },
        onError: (error) => reportError(error, `Failed to add ${option.name} to ${group.name}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add option</Header>}
        actions={
          <FormActions
            submitLabel="Add option"
            isSubmitting={addOption.isPending}
            isSubmitDisabled={hasNoOptions}
            onCancel={() => navigate(rdsPaths.optionGroup(group.name))}
          />
        }
      >
        <SpaceBetween size="l">
          {hasNoOptions && <Alert type="info">RDS has no options for {engineText}.</Alert>}
          <Container
            header={
              <Header
                variant="h2"
                description={`An option of ${engineText} for the group ${group.name}.`}
              >
                Option details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Option name"
                controlId="option-name"
                constraintText={removalNote(option)}
                errorText={isOptionMissing ? 'Choose an option.' : null}
              >
                <Select
                  controlId="option-name"
                  placeholder="Choose an option"
                  empty="No options"
                  options={choices}
                  selectedOption={choices.find((choice) => choice.value === option?.name) ?? null}
                  invalid={isOptionMissing}
                  statusType={
                    available.isPending ? 'loading' : available.error ? 'error' : 'finished'
                  }
                  loadingText="Loading options"
                  errorText={available.error?.message}
                  onChange={({ detail }) => choose(detail.selectedOption.value)}
                />
              </FormField>
              {option?.requiresPort && (
                <OptionPortFields values={values} change={change} errors={shownErrors} />
              )}
              <ApplyImmediatelyField
                value={applyImmediately}
                onChange={setApplyImmediately}
                opensPort={option?.requiresPort}
              />
            </SpaceBetween>
          </Container>
          <OptionSettingsContainer
            settings={option?.settings ?? []}
            values={values}
            change={change}
            errors={shownErrors}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture, from the RDS User Guide and console conventions. */
export function AddOptionPage() {
  return <EditedOptionGroup>{(group) => <AddOptionForm group={group} />}</EditedOptionGroup>;
}
