import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { validateEc2Tags } from '../shared/ec2-tags';
import {
  CreateKeyPairFields,
  DEFAULT_KEY_PAIR_DRAFT,
  validateKeyPairName,
  type KeyPairDraft,
} from './CreateKeyPairFields';
import { useCreateKeyPair } from './key-pairs-queries';

export function CreateKeyPairPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKeyPair = useCreateKeyPair();
  const [draft, setDraft] = useState<KeyPairDraft>(DEFAULT_KEY_PAIR_DRAFT);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tagErrors = validateEc2Tags(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateKeyPairName(draft.keyName) || tagErrors.some(Boolean)) return;
    createKeyPair.mutate(
      { ...draft, tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })) },
      {
        onSuccess: (keyPair) => {
          notify({
            type: 'success',
            content: `Successfully created key pair ${keyPair.keyName}. The private key file was downloaded.`,
          });
          navigate(ec2Paths.keyPairs);
        },
        onError: (error) => reportError(error, 'Failed to create key pair'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create key pair" />}>
            Create key pair
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create key pair"
            isSubmitting={createKeyPair.isPending}
            onCancel={() => navigate(ec2Paths.keyPairs)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="A key pair, consisting of a private key and a public key, is a set of security credentials that you use to prove your identity when connecting to an instance."
              >
                Key pair
              </Header>
            }
          >
            <SpaceBetween size="l">
              <CreateKeyPairFields value={draft} onChange={setDraft} showErrors={hasSubmitted} />
              {/* The console keeps the tags inside the Key pair container */}
              <FormField
                label={
                  <>
                    Tags - <i>optional</i>
                  </>
                }
              >
                <TagsEditor
                  tags={tags}
                  keyErrors={hasSubmitted ? tagErrors : {}}
                  additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
                  onChange={setTags}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
