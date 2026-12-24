import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { toTagMap, type TagDraft, validateTags } from '../../../utils/tags';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  useCodeSigningConfig,
  useCreateCodeSigningConfig,
  useUpdateCodeSigningConfig,
  type CodeSigningConfigDetail,
  type CodeSigningConfigInput,
  type CreateCodeSigningConfigInput,
  type UntrustedArtifactPolicy,
} from './code-signing-api';

const MAX_SIGNING_PROFILES = 20;
const PROFILE_VERSION_PATTERN =
  /^arn:aws[\w-]*:signer:[a-z0-9-]+:\d{12}:\/signing-profiles\/\w{2,64}\/\w{10}$/;
const NEW_CONFIG: CodeSigningConfigInput = {
  description: '',
  signingProfileVersionArns: [''],
  untrustedArtifactPolicy: 'Warn',
};

interface CodeSigningConfigFormProps {
  title: string;
  submitLabel: string;
  initial: CodeSigningConfigInput;
  withTags: boolean;
  isSubmitting: boolean;
  onSubmit: (input: CreateCodeSigningConfigInput) => void;
}

function CodeSigningConfigForm({
  title,
  submitLabel,
  initial,
  withTags,
  isSubmitting,
  onSubmit,
}: CodeSigningConfigFormProps) {
  const navigate = useNavigate();
  const [description, setDescription] = useState(initial.description);
  const [profiles, setProfiles] = useState(initial.signingProfileVersionArns);
  const [policy, setPolicy] = useState<UntrustedArtifactPolicy>(initial.untrustedArtifactPolicy);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagErrors = validateTags(tags);
  const areProfilesValid =
    profiles.length > 0 && profiles.every((arn) => PROFILE_VERSION_PATTERN.test(arn));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!areProfilesValid || tagErrors.some((error) => error !== null)) return;
    onSubmit({
      description,
      signingProfileVersionArns: profiles,
      untrustedArtifactPolicy: policy,
      tags: toTagMap(tags),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(lambdaPaths.codeSigningConfigs)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Configuration details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label={
                  <span>
                    Description - <i>optional</i>
                  </span>
                }
              >
                <Input
                  value={description}
                  ariaLabel="Description"
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Signing profile version ARN"
                description="Enter the versions of up to 20 AWS Signer profiles. The function accepts code that any of them signed."
                errorText={
                  isSubmitted && profiles.length === 0 ? 'Add a signing profile.' : undefined
                }
                stretch
              >
                <AttributeEditor
                  items={profiles}
                  addButtonText="Add signing profiles"
                  removeButtonText="Remove"
                  disableAddButton={profiles.length >= MAX_SIGNING_PROFILES}
                  onAddButtonClick={() => setProfiles((current) => [...current, ''])}
                  onRemoveButtonClick={({ detail }) =>
                    setProfiles((current) =>
                      current.filter((_arn, index) => index !== detail.itemIndex),
                    )
                  }
                  definition={[
                    {
                      label: 'Profile version ARN',
                      control: (arn, index) => (
                        <Input
                          value={arn}
                          ariaLabel={`Signing profile version ARN ${index + 1}`}
                          placeholder="arn:aws:signer:us-east-1:000000000000:/signing-profiles/name/version"
                          onChange={({ detail }) =>
                            setProfiles((current) =>
                              current.map((item, itemIndex) =>
                                itemIndex === index ? detail.value.trim() : item,
                              ),
                            )
                          }
                        />
                      ),
                      errorText: (arn) =>
                        isSubmitted && !PROFILE_VERSION_PATTERN.test(arn)
                          ? 'Enter the ARN of a signing profile version.'
                          : undefined,
                    },
                  ]}
                />
              </FormField>
              <FormField label="Signature validation policy">
                <RadioGroup
                  ariaLabel="Signature validation policy"
                  value={policy}
                  onChange={({ detail }) => setPolicy(detail.value as UntrustedArtifactPolicy)}
                  items={[
                    {
                      value: 'Warn',
                      label: 'Warn',
                      description: 'Lambda deploys code that fails the signature check.',
                    },
                    {
                      value: 'Enforce',
                      label: 'Enforce',
                      description: 'Lambda blocks code that fails the signature check.',
                    },
                  ]}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {withTags && (
            <Container header={<Header variant="h2">Tags</Header>}>
              <TagsEditor
                tags={tags}
                onChange={setTags}
                keyErrors={isSubmitted ? tagErrors : undefined}
              />
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateCodeSigningConfigPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createConfig = useCreateCodeSigningConfig();
  return (
    <CodeSigningConfigForm
      title="Create code signing configuration"
      submitLabel="Create configuration"
      initial={NEW_CONFIG}
      withTags
      isSubmitting={createConfig.isPending}
      onSubmit={(input) =>
        createConfig.mutate(input, {
          onSuccess: (config) => {
            notify({
              type: 'success',
              content: `The code signing configuration ${config.id} was created.`,
            });
            navigate(lambdaPaths.codeSigningConfig(config.arn));
          },
          onError: (error: ApiError) =>
            reportError(error, 'Failed to create the code signing configuration'),
        })
      }
    />
  );
}

export function EditCodeSigningConfigPage() {
  const { arn = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useCodeSigningConfig(arn);
  const updateConfig = useUpdateCodeSigningConfig(arn);

  function save(config: CodeSigningConfigDetail, input: CodeSigningConfigInput): void {
    const { description, signingProfileVersionArns, untrustedArtifactPolicy } = input;
    const changes = changedFields<CodeSigningConfigInput>(config, {
      description,
      signingProfileVersionArns,
      untrustedArtifactPolicy,
    });
    if (Object.keys(changes).length === 0) {
      navigate(lambdaPaths.codeSigningConfig(arn));
      return;
    }
    const loaded = changes.signingProfileVersionArns && {
      signingProfileVersionArns: config.signingProfileVersionArns,
    };
    updateConfig.mutate(
      { ...changes, loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The code signing configuration ${config.id} was updated.`,
          });
          navigate(lambdaPaths.codeSigningConfig(arn));
        },
        onError: (error) => reportError(error, 'Failed to update the code signing configuration'),
      },
    );
  }

  return (
    <FormQueryState
      query={query}
      resourceLabel="code signing configuration"
      notFound={{
        name: arn,
        backHref: lambdaPaths.codeSigningConfigs,
        backText: 'Go to Code signing configurations',
      }}
    >
      {(config) => (
        <CodeSigningConfigForm
          title="Edit code signing configuration"
          submitLabel="Save"
          initial={config}
          withTags={false}
          isSubmitting={updateConfig.isPending}
          onSubmit={(input) => save(config, input)}
        />
      )}
    </FormQueryState>
  );
}
