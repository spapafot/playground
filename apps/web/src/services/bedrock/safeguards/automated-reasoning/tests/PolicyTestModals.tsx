import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../../../api/fresh-data';
import { useEditForm } from '../../../../../api/use-edit-form';
import { saveFailure } from '../../../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { LoadingState } from '../../../../../components/LoadingState';
import { OpenedForm } from '../../../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import { errorsOfChanges } from '../../../../../utils/edited-form';
import { hasErrors } from '../../../components/form-errors';
import {
  describeTest,
  type PolicyTestErrors,
  reapplyTestValues,
  testValues,
  toTestSettings,
  validateTest,
} from './policy-test-form';
import {
  policyTestKeys,
  useCreatePolicyTest,
  usePolicyTest,
  useUpdatePolicyTest,
} from './policy-tests-queries';
import type { PolicyTest } from './policy-tests-types';
import { PolicyTestFields } from './PolicyTestFields';

const NO_ERRORS: PolicyTestErrors = {};

interface AddPolicyTestModalProps {
  policyId: string;
  onDismiss: () => void;
}

/** "Add tests", built without a capture. Mount it only while it is open. */
export function AddPolicyTestModal({ policyId, onDismiss }: AddPolicyTestModalProps) {
  const { notify } = useNotifications();
  const createTest = useCreatePolicyTest(policyId);
  const [values, setValues] = useState(() => testValues());
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTest(values);

  function create(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createTest.mutate(toTestSettings(values), {
      onSuccess: ({ id }) => {
        notify({ type: 'success', content: `Test ${id} created.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Add tests"
      saveLabel="Save"
      saving={createTest.isPending}
      error={dialogFailure(createTest.error, 'Failed to create the test')}
      onSave={create}
      onDismiss={onDismiss}
    >
      <PolicyTestFields
        values={values}
        errors={hasSubmitted ? errors : NO_ERRORS}
        onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      />
    </FormModal>
  );
}

interface EditPolicyTestModalProps {
  policyId: string;
  testId: string;
  onDismiss: () => void;
}

function EditPolicyTestForm({
  policyId,
  test,
  onDismiss,
}: Omit<EditPolicyTestModalProps, 'testId'> & { test: PolicyTest }) {
  const { notify } = useNotifications();
  const updateTest = useUpdatePolicyTest(policyId, test.id);
  const form = useEditForm(policyTestKeys.test(policyId, test.id), test, testValues, {
    reapply: reapplyTestValues,
    describe: describeTest,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = errorsOfChanges(validateTest(form.values), form.values, form.opened);

  function save(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    if (isSameValue(form.values, form.opened)) {
      onDismiss();
      return;
    }
    updateTest.mutate(
      { ...toTestSettings(form.values), loaded: toTestSettings(form.opened) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Test ${test.id} updated.` });
          onDismiss();
        },
        onError: (error) => form.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={`Edit test ${test.id}`}
      saving={updateTest.isPending}
      error={saveFailure(updateTest.error, 'Failed to update the test')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <PolicyTestFields
          values={form.values}
          errors={hasSubmitted ? errors : NO_ERRORS}
          onChange={form.change}
        />
        {form.hasChanged && <ChangedFieldsAlert setting="The test" replaced={form.replaced} />}
      </SpaceBetween>
    </FormModal>
  );
}

/** "Edit test", built without a capture. It reads the test first, to start from its state now. */
export function EditPolicyTestModal({ policyId, testId, onDismiss }: EditPolicyTestModalProps) {
  const query = usePolicyTest(policyId, testId);
  const test = freshData(query);
  if (test) {
    return (
      <OpenedForm openedWith={test}>
        {(opened) => <EditPolicyTestForm policyId={policyId} test={opened} onDismiss={onDismiss} />}
      </OpenedForm>
    );
  }
  return (
    <Modal
      visible
      header={`Edit test ${testId}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
    >
      {query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="test"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState text="Loading test" />
      )}
    </Modal>
  );
}
