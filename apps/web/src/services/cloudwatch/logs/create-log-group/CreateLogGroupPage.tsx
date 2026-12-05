import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { isUnsupported, type ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { RETENTION_SELECT_OPTIONS } from '../log-groups/EditRetentionModal';
import { CREATE_LOG_CLASS_OPTIONS } from '../logs-format';
import { useCreateLogGroup } from '../logs-queries';
import type { LogGroupClass } from '../logs-types';
import {
  buildCreateLogGroupInput,
  createDefaultLogGroupValues,
  type CreateLogGroupErrors,
  type CreateLogGroupValues,
  hasCreateLogGroupErrors,
  validateCreateLogGroup,
} from './create-log-group-model';

const LOG_CLASSES_URL =
  'https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatch_Logs_Log_Classes.html';
const NO_ERRORS: CreateLogGroupErrors = { tagKeys: {} };
const HTTP_CONFLICT = 409;

/** A name in use comes back as 409 and belongs under the name field. */
function isNameError(error: ApiError): boolean {
  return !isUnsupported(error) && error.status === HTTP_CONFLICT;
}

export function CreateLogGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createLogGroup = useCreateLogGroup();
  const [values, setValues] = useState<CreateLogGroupValues>(createDefaultLogGroupValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [nameApiError, setNameApiError] = useState<string>();
  const errors = hasSubmitted ? validateCreateLogGroup(values) : NO_ERRORS;

  function change(changes: Partial<CreateLogGroupValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCreateLogGroupErrors(values)) {
      return;
    }
    const input = buildCreateLogGroupInput(values);
    createLogGroup.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Log group ${input.name} created successfully.` });
        navigate(cloudwatchPaths.logGroup(input.name));
      },
      onError: (error) => {
        if (isNameError(error)) {
          setNameApiError(error.message);
          return;
        }
        reportError(error, 'Failed to create log group');
      },
    });
  }

  const selectedRetention =
    RETENTION_SELECT_OPTIONS.find((option) => option.value === values.retention) ?? null;
  const selectedLogClass =
    CREATE_LOG_CLASS_OPTIONS.find((option) => option.value === values.logGroupClass) ?? null;

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create log group</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createLogGroup.isPending}
            onCancel={() => navigate(cloudwatchPaths.logGroups)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Log group details" />}>
                Log group details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Alert type="info">
                CloudWatch Logs offers three log classes: Standard, Essentials (formerly known as
                Infrequent Access), and Delivery.{' '}
                <Link external href={LOG_CLASSES_URL}>
                  Learn more about the features offered by each log class.
                </Link>
              </Alert>
              <FormField label="Log group name" errorText={errors.name ?? nameApiError}>
                <Input
                  value={values.name}
                  placeholder="Enter log group name"
                  ariaRequired
                  onChange={({ detail }) => {
                    setNameApiError(undefined);
                    change({ name: detail.value });
                  }}
                />
              </FormField>
              <FormField label="Retention setting">
                <Select
                  selectedOption={selectedRetention}
                  options={RETENTION_SELECT_OPTIONS}
                  onChange={({ detail }) =>
                    change({ retention: detail.selectedOption.value ?? values.retention })
                  }
                />
              </FormField>
              <FormField label="Log class" info={<InfoLink topic="Log class" />}>
                <Select
                  selectedOption={selectedLogClass}
                  options={CREATE_LOG_CLASS_OPTIONS}
                  onChange={({ detail }) =>
                    change({ logGroupClass: detail.selectedOption.value as LogGroupClass })
                  }
                />
              </FormField>
              <FormField
                label={
                  <>
                    KMS key ARN - <i>optional</i>
                  </>
                }
              >
                <Input
                  value={values.kmsKeyId}
                  placeholder="Choose an AWS KMS key or enter an ARN"
                  onChange={({ detail }) => change({ kmsKeyId: detail.value })}
                />
              </FormField>
              <Checkbox
                checked={values.deletionProtection}
                description={
                  'Deletion protection is turned off by default. Deletion protection helps ' +
                  'prevent accidental or unintended deletion of log groups that store critical ' +
                  'operational or compliance data.'
                }
                onChange={({ detail }) => change({ deletionProtection: detail.checked })}
              >
                Deletion protection
              </Checkbox>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description={
                  'A tag is a label that you assign to an Amazon Web Services resource. Each ' +
                  'tag consists of a key and an optional value. You can use tags to search and ' +
                  'filter your resources or track your Amazon Web Services costs.'
                }
              >
                Tags
              </Header>
            }
          >
            <TagsEditor
              tags={values.tags}
              keyErrors={errors.tagKeys}
              empty="No tags are associated with this log group."
              additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tag(s).`}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
