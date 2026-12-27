import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { suggestRoleName } from '../components/service-role';
import {
  type AbTestFormValues,
  hasAbTestErrors,
  newAbTestValues,
  ROLE_NAME_PREFIX,
  toCreateAbTestInput,
  validateAbTestForm,
} from './ab-test-form';
import { AbTestFormFields } from './AbTestFormFields';
import { AB_TEST_LIMITATION } from './optimizations-format';
import { optimizationsPaths } from './optimizations-paths';
import { useCreateAbTest } from './optimizations-queries';

/** Built without a capture. */
export function CreateAbTestPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createAbTest = useCreateAbTest();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<AbTestFormValues>(() => newAbTestValues(defaultRoleName));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAbTestForm(values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAbTestErrors(errors)) return;
    createAbTest.mutate(toCreateAbTestInput(values), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `A/B test ${name} created.` });
        navigate(optimizationsPaths.abTest(id));
      },
      onError: (error) => reportError(error, 'Failed to create A/B test'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={AB_TEST_LIMITATION}>
            Create A/B test
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create A/B test"
            isSubmitting={createAbTest.isPending}
            onCancel={() => navigate(agentCorePaths.optimizations)}
          />
        }
      >
        <AbTestFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
