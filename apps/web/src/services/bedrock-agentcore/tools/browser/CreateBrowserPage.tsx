import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { TagsContainer } from '../../components/TagsContainer';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useCreateBrowser } from '../tools-queries';
import {
  BROWSER_DESCRIPTION_CONSTRAINT,
  type BrowserFormValues,
  TOOL_NAME_CONSTRAINT,
  validateBrowserForm,
} from './browser-form';

const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreBrowserRole';

/**
 * Built without a capture. Network mode is Public only (VPC is left out); recording writes
 * sessions to S3 with an execution role.
 */
export function CreateBrowserPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createBrowser = useCreateBrowser();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<BrowserFormValues>(() => ({
    name: '',
    description: '',
    recordingEnabled: false,
    recordingS3Uri: '',
    role: { mode: 'new', roleName: defaultRoleName },
  }));
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isResolvingRole, setIsResolvingRole] = useState(false);
  const errors = validateBrowserForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<BrowserFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors) || validateTags(tags).some(Boolean)) return;
    let executionRoleArn: string | undefined;
    if (values.recordingEnabled) {
      setIsResolvingRole(true);
      try {
        executionRoleArn = await resolveServiceRoleArn(values.role, {
          recordingS3Uri: values.recordingS3Uri,
        });
        // A retry after a failed create reuses the role instead of creating it again
        if (values.role.mode === 'new')
          change({ role: { mode: 'existing', roleArn: executionRoleArn } });
      } catch (error) {
        reportError(error as ApiError, 'Failed to create the execution role');
        return;
      } finally {
        setIsResolvingRole(false);
      }
    }
    createBrowser.mutate(
      {
        name: values.name,
        description: values.description || undefined,
        executionRoleArn,
        recordingS3Uri: values.recordingEnabled ? values.recordingS3Uri : undefined,
        tags: toTagMap(tags),
      },
      {
        onSuccess: (browser) => {
          notify({ type: 'success', content: `Browser ${browser.name} created.` });
          navigate(toolsPaths.browserDetails(browser.id));
        },
        onError: (error) => reportError(error, 'Failed to create browser'),
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={<Header variant="h1">Create browser</Header>}
        actions={
          <FormActions
            submitLabel="Create browser"
            isSubmitting={isResolvingRole || createBrowser.isPending}
            onCancel={() => navigate(toolsPaths.browser())}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Browser details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={TOOL_NAME_CONSTRAINT}
                errorText={shownErrors?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter name"
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText={BROWSER_DESCRIPTION_CONSTRAINT}
                errorText={shownErrors?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Network settings</Header>}>
            <FormField label="Network mode">
              <RadioGroup
                value="PUBLIC"
                items={[
                  {
                    value: 'PUBLIC',
                    label: 'Public',
                    description: 'The browser can reach the public internet.',
                  },
                ]}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Session recording</Header>}>
            <SpaceBetween size="l">
              <Checkbox
                checked={values.recordingEnabled}
                description="Record browser sessions to Amazon S3 for replay."
                onChange={({ detail }) => change({ recordingEnabled: detail.checked })}
              >
                Enable session recording
              </Checkbox>
              {values.recordingEnabled && (
                <SpaceBetween size="l">
                  <FormField
                    label="S3 location"
                    constraintText="Enter an S3 URI with a prefix, such as s3://bucket/recordings/."
                    errorText={shownErrors?.recordingS3Uri ?? undefined}
                  >
                    <S3LocationField
                      value={values.recordingS3Uri}
                      onChange={(recordingS3Uri) => change({ recordingS3Uri })}
                      ariaLabel="S3 location"
                      placeholder="s3://bucket/recordings/"
                      invalid={Boolean(shownErrors?.recordingS3Uri)}
                    />
                  </FormField>
                  <FormField
                    label="Execution role"
                    description="The role the browser uses to write recordings to S3. A new role gets permission to write to the S3 location above."
                  >
                    <ServiceRoleField
                      value={values.role}
                      onChange={(role) => change({ role })}
                      defaultRoleName={defaultRoleName}
                      errorText={shownErrors?.role}
                    />
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
