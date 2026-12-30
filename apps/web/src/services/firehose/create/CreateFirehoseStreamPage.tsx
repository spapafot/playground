import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { serviceRoleError } from '../../../components/service-role';
import { useFormFlash } from '../../../shell/use-form-flash';
import { validateTags } from '../../../utils/tags';
import { findBackupErrors } from '../fields/backup-values';
import { BackupFields } from '../fields/BackupFields';
import {
  findHttpDestinationErrors,
  findS3DestinationErrors,
  hasErrors,
} from '../fields/destination-values';
import { findEncryptionError } from '../fields/encryption-values';
import { HttpDestinationFields } from '../fields/HttpDestinationFields';
import { S3DestinationFields } from '../fields/S3DestinationFields';
import { SourceStreamField } from '../fields/SourceStreamField';
import { findTransformationErrors } from '../fields/transformation-values';
import { TransformationFields } from '../fields/TransformationFields';
import { firehosePaths, SOURCE_STREAM_PARAMETER } from '../firehose-paths';
import { useCreateFirehoseStream } from '../firehose-queries';
import { AdvancedSettings } from './AdvancedSettings';
import { SourceAndDestination } from './SourceAndDestination';
import {
  backupOf,
  findNameError,
  findSourceStreamError,
  isReady,
  nameOf,
  newStreamDraft,
  type ReadyDraft,
  roleOf,
  type StreamDraft,
  toCreateInput,
} from './stream-draft';

const TITLE = 'Create Firehose stream';

function findDraftErrors(draft: ReadyDraft) {
  const isS3 = draft.destination === 'S3';
  return {
    sourceStream: findSourceStreamError(draft),
    name: findNameError(nameOf(draft)),
    transformation: findTransformationErrors(draft.transformation),
    s3: isS3
      ? findS3DestinationErrors(draft.s3, { hasFunction: draft.transformation.usesLambda })
      : {},
    http: isS3 ? {} : findHttpDestinationErrors(draft.http),
    backup: findBackupErrors(backupOf(draft)),
    encryption: draft.source === 'DirectPut' ? findEncryptionError(draft.encryption) : undefined,
  };
}

type DraftErrors = ReturnType<typeof findDraftErrors>;

const NO_ERRORS: DraftErrors = {
  sourceStream: undefined,
  name: undefined,
  transformation: {},
  s3: {},
  http: {},
  backup: {},
  encryption: undefined,
};

function isComplete(draft: ReadyDraft, errors: DraftErrors): boolean {
  const { sourceStream, name, encryption, ...groups } = errors;
  return (
    !hasErrors({ sourceStream, name, encryption }) &&
    !Object.values(groups).some(hasErrors) &&
    serviceRoleError(roleOf(draft)) === null &&
    !validateTags(draft.tags).some(Boolean)
  );
}

interface StreamSettingsProps {
  draft: ReadyDraft;
  showErrors: boolean;
  change: (changes: Partial<StreamDraft>) => void;
}

/** The form after the source and the destination were chosen. */
function StreamSettings({ draft, showErrors, change }: StreamSettingsProps) {
  const errors = showErrors ? findDraftErrors(draft) : NO_ERRORS;
  const isS3 = draft.destination === 'S3';
  const backup = backupOf(draft);

  return (
    <SpaceBetween size="l">
      {draft.source === 'Kinesis' && (
        <Container header={<Header variant="h2">Source settings</Header>}>
          <SourceStreamField
            value={draft.sourceStreamArn}
            errorText={errors.sourceStream}
            onChange={(sourceStreamArn) => change({ sourceStreamArn })}
          />
        </Container>
      )}
      <Container header={<Header variant="h2">Firehose stream name</Header>}>
        <FormField
          label="Firehose stream name"
          constraintText="Acceptable characters are uppercase and lowercase letters, numbers, underscores, hyphens, and periods."
          errorText={errors.name}
        >
          <Input
            value={nameOf(draft)}
            placeholder="Enter a Firehose stream name"
            ariaRequired
            onChange={({ detail }) => change({ typedName: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Configure Amazon Data Firehose to transform and convert your record data."
          >
            Transform and convert records - <i>optional</i>
          </Header>
        }
      >
        <TransformationFields
          values={draft.transformation}
          errors={errors.transformation}
          canDecompress={isS3}
          isNew
          onChange={(changes) =>
            change({ transformation: { ...draft.transformation, ...changes } })
          }
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Destination settings" />}
            description="Specify the destination settings for your Firehose stream."
          >
            Destination settings
          </Header>
        }
      >
        {isS3 ? (
          <S3DestinationFields
            values={draft.s3}
            errors={errors.s3}
            isNew
            onChange={(changes) => change({ s3: { ...draft.s3, ...changes } })}
          />
        ) : (
          <HttpDestinationFields
            values={draft.http}
            errors={errors.http}
            onChange={(changes) => change({ http: { ...draft.http, ...changes } })}
          />
        )}
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Backup settings" />}
            description="Enabling source data backup ensures that the data can be recovered if record processing transformation does not produce the desired results."
          >
            Backup settings
          </Header>
        }
      >
        <BackupFields
          values={backup}
          errors={errors.backup}
          isHttpEndpoint={!isS3}
          onChange={(changes) =>
            change({ [isS3 ? 's3Backup' : 'httpBackup']: { ...backup, ...changes } })
          }
        />
      </Container>
      <AdvancedSettings
        draft={draft}
        encryptionError={errors.encryption}
        tagErrors={validateTags(draft.tags)}
        showErrors={showErrors}
        onChange={change}
      />
    </SpaceBetween>
  );
}

export function CreateFirehoseStreamPage() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash('create-firehose-stream');
  const creation = useCreateFirehoseStream();
  const [draft, setDraft] = useState(() => newStreamDraft(query.get(SOURCE_STREAM_PARAMETER)));
  const [showErrors, setShowErrors] = useState(false);

  function change(changes: Partial<StreamDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (!isReady(draft) || !isComplete(draft, findDraftErrors(draft))) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    const name = nameOf(draft);
    creation.mutate(
      { role: roleOf(draft), input: toCreateInput(draft) },
      {
        onSuccess: () => {
          reportSuccess(`Firehose stream ${name} is being created.`);
          navigate(firehosePaths.stream(name));
        },
        onError: (error) => reportFailure(error, 'Failed to create the Firehose stream'),
      },
    );
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create Firehose stream" />}>
            {TITLE}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={TITLE}
            isSubmitting={creation.isPending}
            onCancel={() => navigate(firehosePaths.streams)}
          />
        }
      >
        <SpaceBetween size="l">
          <SourceAndDestination
            draft={draft}
            showErrors={showErrors}
            onChange={(changes) => {
              change(changes);
              // The fields that appear now have not been filled in yet
              setShowErrors(false);
            }}
          />
          {isReady(draft) && (
            <StreamSettings draft={draft} showErrors={showErrors} change={change} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
