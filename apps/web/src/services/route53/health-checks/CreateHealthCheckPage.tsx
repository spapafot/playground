import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { validateTagKeys } from '../../../utils/tags';
import { useCreateHealthCheck } from '../health-checks-queries';
import { route53Paths } from '../route53-paths';
import { healthCheckName } from './health-check-format';
import {
  type HealthCheckValues,
  START_VALUES,
  toCreateHealthCheckInput,
  validateHealthCheck,
} from './health-check-form';
import { HealthCheckFields } from './HealthCheckFields';

const TITLE = 'Create health check';

export function CreateHealthCheckPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createHealthCheck = useCreateHealthCheck();
  const [values, setValues] = useState<HealthCheckValues>(START_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const failure = dialogFailure(createHealthCheck.error, 'Failed to create health check');
  const currentErrors = validateHealthCheck(values);
  const tagErrors = validateTagKeys(values.tags);
  const hasErrors = Object.keys(currentErrors).length > 0 || tagErrors.some(Boolean);

  function restoreDefaults(): void {
    setValues(START_VALUES);
    setHasSubmitted(false);
    createHealthCheck.reset();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors) return;
    createHealthCheck.mutate(toCreateHealthCheckInput(values), {
      onSuccess: (check) => {
        notify({ type: 'success', content: `Health check ${healthCheckName(check)} was created.` });
        navigate(route53Paths.healthCheck(check.id));
      },
    });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="Create a new health check to monitor the health of a specified resource."
          actions={
            <Button disabled={isSameValue(values, START_VALUES)} onClick={restoreDefaults}>
              Restore defaults
            </Button>
          }
        >
          {TITLE}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel={TITLE}
              isSubmitting={createHealthCheck.isPending}
              onCancel={() => navigate(route53Paths.healthChecks)}
            />
          }
        >
          <SpaceBetween size="l">
            <HealthCheckFields
              values={values}
              errors={hasSubmitted ? currentErrors : {}}
              onChange={(change) => setValues((current) => ({ ...current, ...change }))}
            />
            <Container
              header={
                <Header
                  variant="h2"
                  description="A tag is a label that you assign to an AWS resource. You can use tags to search and filter your resources or track your AWS costs."
                >
                  Tags - <i>optional</i>
                </Header>
              }
            >
              <TagsEditor
                tags={values.tags}
                keyErrors={hasSubmitted ? tagErrors : []}
                onChange={(tags) => setValues((current) => ({ ...current, tags }))}
                addButtonText="Add new tags"
                additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
              />
            </Container>
            {failure && <DialogError error={failure} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
