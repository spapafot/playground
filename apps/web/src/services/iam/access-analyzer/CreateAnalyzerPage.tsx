import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { iamPaths } from '../iam-paths';
import { hasTagErrors, toKeyErrors, validateIamTags } from '../iam-tags';
import type { ExternalAccessType } from './access-analyzer-api';
import { useCreateAnalyzer } from './access-analyzer-queries';
import { validateAccessAnalyzerName } from './archive-rule-model';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const NAME_SUFFIX_LENGTH = 8;

/** The console suggests "ExternalAccess-ConsoleAnalyzer-<random>". */
export function suggestAnalyzerName(random: () => number = Math.random): string {
  const suffix = Array.from({ length: NAME_SUFFIX_LENGTH }, () =>
    Math.floor(random() * 16).toString(16),
  ).join('');
  return `ExternalAccess-ConsoleAnalyzer-${suffix}`;
}

/** Built without a capture; offers external access analysis only. */
export function CreateAnalyzerPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const creation = useCreateAnalyzer();
  const [name, setName] = useState(() => suggestAnalyzerName());
  const [type, setType] = useState<ExternalAccessType>('ACCOUNT');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [nameApiError, setNameApiError] = useState<string | null>(null);
  const nameError = hasSubmitted ? validateAccessAnalyzerName(name, 'analyzer name') : null;
  const tagErrors = validateIamTags(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateAccessAnalyzerName(name, 'analyzer name') || hasTagErrors(tagErrors)) return;
    creation.mutate(
      { name, type, tags: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Analyzer ${name} created.` });
          navigate(iamPaths.analyzer(name));
        },
        onError: (error: ApiError) => {
          if (error.status === HTTP_CONFLICT || error.status === HTTP_BAD_REQUEST) {
            setNameApiError(error.message);
            return;
          }
          reportError(error, 'Failed to create the analyzer');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="An analyzer with external access analysis finds the resources in your zone of trust that are shared with principals outside it."
          >
            Create analyzer
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create analyzer"
            isSubmitting={creation.isPending}
            onCancel={() => navigate(iamPaths.analyzers)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Analyzer details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText="Start with a letter. Use letters, numbers, periods, hyphens and underscores, up to 255 characters."
                errorText={nameApiError ?? nameError}
              >
                <Input
                  value={name}
                  onChange={({ detail }) => {
                    setName(detail.value);
                    setNameApiError(null);
                  }}
                />
              </FormField>
              <FormField
                label="Zone of trust"
                description="Principals outside the zone of trust are external. Their access to your resources becomes a finding."
              >
                <RadioGroup
                  value={type}
                  onChange={({ detail }) => setType(detail.value as ExternalAccessType)}
                  items={[
                    { value: 'ACCOUNT', label: 'Current account' },
                    { value: 'ORGANIZATION', label: 'Current organization' },
                  ]}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Tags are key-value pairs that you can add to AWS resources to help identify, organize, or search for resources."
              >
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={hasSubmitted ? toKeyErrors(tagErrors) : undefined}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
