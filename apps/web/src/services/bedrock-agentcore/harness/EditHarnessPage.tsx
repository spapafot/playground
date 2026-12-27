import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { suggestRoleName } from '../components/service-role';
import { storedValues } from '../components/stored-values';
import { useReportUpdateFailure } from '../components/update-failure';
import {
  describeHarness,
  harnessChanges,
  harnessValuesFrom,
  reapplyHarnessEdits,
  ROLE_NAME_PREFIX,
  validateHarnessChanges,
} from './harness-form';
import { managedMemoryId } from './harness-format';
import { harnessPaths } from './harness-paths';
import { harnessKeys, useHarness, useUpdateHarness } from './harness-queries';
import type { Harness } from './harness-types';
import { HarnessFormFields } from './HarnessFormFields';
import { HarnessNotFound } from './HarnessNotFound';

/** Sends only what the user changed: a harness can hold settings that this form does not have. */
function EditHarnessForm({ harness }: { harness: Harness }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportFailure = useReportUpdateFailure(`harness ${harness.name}`);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    opened: openedValues,
    firstOpened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(harnessKeys.harness(harness.id), harness, harnessValuesFrom, {
    reapply: reapplyHarnessEdits,
    describe: describeHarness,
  });
  const updateHarness = useUpdateHarness(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateHarnessChanges(values, storedValues(firstOpened, openedValues));
  const detailsPath = harnessPaths.harness(harness.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const changes = harnessChanges(opened, values);
    if (Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    const keptMemory = changes.memory ? managedMemoryId(opened.memory) : null;
    updateHarness.mutate(changes, {
      onSuccess: ({ name }) => {
        const kept = keptMemory ? ` The memory ${keptMemory} stays, with everything in it.` : '';
        notify({ type: 'success', content: `Harness ${name} updated.${kept}` });
        navigate(detailsPath);
      },
      onError: (error) => reportFailure(error, reloadAfter(error)),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {harness.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateHarness.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <HarnessFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            storedHarness={opened}
            defaultRoleName={defaultRoleName}
          />
          {hasChanged && <ChangedFieldsAlert setting="The harness" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditHarnessPage() {
  const { harnessId = '' } = useParams();
  const query = useHarness(harnessId);
  const { error, refetch } = query;
  const harness = freshData(query);

  if (isNotFound(error)) return <HarnessNotFound id={harnessId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="harness" onRetry={() => void refetch()} />
    );
  }
  if (!harness) return <LoadingState text="Loading harness" />;
  return <EditHarnessForm harness={harness} />;
}
