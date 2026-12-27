import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rdsPaths } from '../../rds-paths';
import { groupsKeys, useModifyOption } from '../groups-queries';
import type { OptionGroup, OptionGroupOption } from '../groups-types';
import { ApplyImmediatelyField } from './ApplyImmediatelyField';
import { EditedOptionGroup } from './EditedOptionGroup';
import {
  describeOption,
  hasOptionErrors,
  openedOptionValues,
  optionChange,
  optionErrors,
  reapplyOption,
} from './option-form';
import { OptionPortFields, OptionSettingsContainer } from './OptionFields';

function findOption(group: OptionGroup, optionName: string): OptionGroupOption | undefined {
  return group.options.find((option) => option.name === optionName);
}

interface ModifyOptionFormProps {
  openedWith: OptionGroup;
  optionName: string;
}

function ModifyOptionForm({ openedWith, optionName }: ModifyOptionFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyOption = useModifyOption();
  const {
    state: group,
    opened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(
    groupsKeys.optionGroup(openedWith.name),
    openedWith,
    (state) => openedOptionValues(findOption(state, optionName)),
    { reapply: reapplyOption, describe: describeOption },
  );
  const [applyImmediately, setApplyImmediately] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const option = findOption(group, optionName);
  const settings = option?.settings ?? [];
  const hasPort = opened.port !== '';
  const opensPort = values.port !== opened.port;
  const errors = optionErrors(settings, opened, values, { hasPort, isNew: false });
  const shownErrors = hasSubmitted ? errors : null;
  const installed = group.options.map(({ name, description }) => ({
    value: name,
    label: name,
    description: description ?? undefined,
  }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasOptionErrors(errors)) return;
    const changes = optionChange(option, opened, values);
    if (!changes) {
      navigate(rdsPaths.optionGroup(group.name));
      return;
    }
    modifyOption.mutate(
      {
        name: group.name,
        optionName,
        change: { ...changes, applyImmediately: applyImmediately || opensPort },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully modified ${optionName} of ${group.name}.`,
          });
          navigate(rdsPaths.optionGroup(group.name));
        },
        onError: (error) => {
          if (!reloadAfter(error)) reportError(error, `Failed to modify ${optionName}`);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Modify option</Header>}
        actions={
          <FormActions
            submitLabel="Modify option"
            isSubmitting={modifyOption.isPending}
            onCancel={() => navigate(rdsPaths.optionGroup(group.name))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description={`An option of the group ${group.name}.`}>
                Option details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Installed options" controlId="installed-option">
                <Select
                  controlId="installed-option"
                  options={installed}
                  selectedOption={{ value: optionName, label: optionName }}
                  onChange={({ detail }) =>
                    navigate(
                      rdsPaths.modifyOption(group.name, detail.selectedOption.value ?? optionName),
                    )
                  }
                />
              </FormField>
              {hasPort && <OptionPortFields values={values} change={change} errors={shownErrors} />}
              <ApplyImmediatelyField
                value={applyImmediately}
                onChange={setApplyImmediately}
                opensPort={opensPort}
              />
            </SpaceBetween>
          </Container>
          <OptionSettingsContainer
            settings={settings}
            values={values}
            change={change}
            errors={shownErrors}
          />
          {hasChanged && <ChangedFieldsAlert setting="The option" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function OpenedOption({ group, optionName }: { group: OptionGroup; optionName: string }) {
  // The form stays when the option is removed elsewhere while the user edits it
  const [wasFound] = useState(() => findOption(group, optionName) !== undefined);
  if (!wasFound) {
    return (
      <NotFoundState
        title="Option not found"
        message={`The option group ${group.name} has no option ${optionName}.`}
        backHref={rdsPaths.optionGroup(group.name)}
        backText={`Go to ${group.name}`}
      />
    );
  }
  return <ModifyOptionForm openedWith={group} optionName={optionName} />;
}

/** Built without a capture, from the RDS User Guide and console conventions. */
export function ModifyOptionPage() {
  const { option = '' } = useParams();
  return (
    <EditedOptionGroup>
      {(group) => <OpenedOption group={group} optionName={option} />}
    </EditedOptionGroup>
  );
}
