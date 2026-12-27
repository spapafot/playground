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
  abTestChanges,
  abTestFormValues,
  describeAbTest,
  hasAbTestErrors,
  ROLE_NAME_PREFIX,
  validateAbTestChanges,
} from './ab-test-form';
import { AbTestFormFields } from './AbTestFormFields';
import { AbTestNotFound } from './AbTestNotFound';
import { AB_TEST_LIMITATION } from './optimizations-format';
import { optimizationsPaths } from './optimizations-paths';
import { abTestKey, useAbTest, useUpdateAbTest } from './optimizations-queries';
import type { AbTest } from './optimizations-types';

function EditAbTestForm({ test }: { test: AbTest }) {
  const { id } = test;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateAbTest = useUpdateAbTest(id);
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
  } = useEditForm(abTestKey(id), test, abTestFormValues, { describe: describeAbTest });
  const reportFailure = useReportUpdateFailure(`A/B test ${opened.name}`);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAbTestChanges(values, storedValues(firstOpened, openedValues));
  const detailsPath = optimizationsPaths.abTest(id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAbTestErrors(errors)) return;
    const changes = abTestChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updateAbTest.mutate(changes, {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `A/B test ${name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => reportFailure(error, reloadAfter(error)),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={AB_TEST_LIMITATION}>
            Edit {opened.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateAbTest.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <AbTestFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            defaultRoleName={defaultRoleName}
            isEdit
          />
          {hasChanged && <ChangedFieldsAlert setting="The A/B test" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditAbTestPage() {
  const { abTestId = '' } = useParams();
  const query = useAbTest(abTestId);
  const { error, refetch } = query;
  const test = freshData(query);

  if (isNotFound(error)) return <AbTestNotFound id={abTestId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="A/B test" onRetry={() => void refetch()} />
    );
  }
  if (!test) return <LoadingState text="Loading A/B test" />;
  return <EditAbTestForm test={test} />;
}
