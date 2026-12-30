import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useFormFlash } from '../../../shell/use-form-flash';
import { validateTags } from '../../../utils/tags';
import { CapacityModeField, OnDemandNote, ShardCountField } from '../fields/CapacityFields';
import { MAX_RECORD_SIZE_DESCRIPTION, MaxRecordSizeField } from '../fields/MaxRecordSizeField';
import { RecordDistributionField } from '../fields/RecordDistributionField';
import {
  findNameError,
  findRecordSizeError,
  findShardCountError,
  shardRangeOfNewStream,
} from '../fields/stream-rules';
import { kinesisPaths } from '../kinesis-paths';
import { useCreateDataStream, useStreamLimits } from '../kinesis-queries';
import { EMPTY_STREAM_DRAFT, type StreamDraft, toCreateInput } from './stream-draft';
import { StreamSettingsTable } from './StreamSettingsTable';

const TITLE = 'Create data stream';

export function CreateDataStreamPage() {
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash('create-data-stream');
  const creation = useCreateDataStream();
  const limits = useStreamLimits();
  const [draft, setDraft] = useState(EMPTY_STREAM_DRAFT);
  const [showErrors, setShowErrors] = useState(false);
  const isProvisioned = draft.capacityMode === 'PROVISIONED';
  const shardRange = shardRangeOfNewStream(limits.data);

  const tagErrors = validateTags(draft.tags);
  const errors = {
    name: findNameError(draft.name, 'data stream'),
    shardCount: isProvisioned ? findShardCountError(draft.shardCount, shardRange) : undefined,
    maxRecordSizeKib: findRecordSizeError(draft.maxRecordSizeKib),
  };
  const shownErrors: Partial<typeof errors> = showErrors ? errors : {};

  function change(changes: Partial<StreamDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean)) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    creation.mutate(toCreateInput(draft), {
      onSuccess: () => {
        reportSuccess(`Data stream ${draft.name} is being created.`);
        navigate(kinesisPaths.stream(draft.name));
      },
      onError: (error) => reportFailure(error, 'Failed to create the data stream'),
    });
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create data stream" />}>
            {TITLE}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={TITLE}
            isSubmitting={creation.isPending}
            onCancel={() => navigate(kinesisPaths.dataStreams)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Data stream configuration</Header>}>
            <FormField
              label="Data stream name"
              constraintText="Acceptable characters are uppercase and lowercase letters, numbers, underscores, hyphens and periods."
              errorText={shownErrors.name}
            >
              <Input
                value={draft.name}
                placeholder="Enter name"
                ariaRequired
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
          </Container>

          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Data stream capacity" />}>
                Data stream capacity
              </Header>
            }
          >
            <SpaceBetween size="l">
              <CapacityModeField
                value={draft.capacityMode}
                onChange={(capacityMode) => change({ capacityMode })}
              />
              {isProvisioned ? (
                <ShardCountField
                  value={draft.shardCount}
                  range={shardRange}
                  errorText={shownErrors.shardCount}
                  onChange={(shardCount) => change({ shardCount })}
                />
              ) : (
                <OnDemandNote />
              )}
              {isProvisioned && limits.error && (
                <Alert type="warning">
                  The quota of the account couldn&apos;t be read: {limits.error.message}
                </Alert>
              )}
            </SpaceBetween>
          </Container>

          {!isProvisioned && (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="Record distribution strategy" />}>
                  Record distribution strategy
                </Header>
              }
            >
              <RecordDistributionField
                value={draft.recordDistribution}
                onChange={(recordDistribution) => change({ recordDistribution })}
              />
            </Container>
          )}

          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Maximum record size" />}
                description={MAX_RECORD_SIZE_DESCRIPTION}
              >
                Maximum record size
              </Header>
            }
          >
            <MaxRecordSizeField
              value={draft.maxRecordSizeKib}
              errorText={shownErrors.maxRecordSizeKib}
              onChange={(maxRecordSizeKib) => change({ maxRecordSizeKib })}
            />
          </Container>

          <StreamSettingsTable draft={draft} />

          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Tags" />}
                description="You can add tags to organize your AWS resources, track costs, and control access."
              >
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={draft.tags}
              keyErrors={showErrors ? tagErrors : {}}
              empty="No tags associated with this resource."
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
