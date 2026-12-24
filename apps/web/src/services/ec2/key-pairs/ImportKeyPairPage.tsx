import Container from '@cloudscape-design/components/container';
import FileInput from '@cloudscape-design/components/file-input';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { validateEc2Tags } from '../shared/ec2-tags';
import { KeyPairNameField, validateKeyPairName } from './CreateKeyPairFields';
import { useImportKeyPair } from './key-pairs-queries';

const PUBLIC_KEY_ROWS = 6;
// A public key file is a few hundred bytes; the API takes up to 16 KiB
const MAX_PUBLIC_KEY_LENGTH = 16_384;

function validatePublicKey(text: string): string | undefined {
  if (!text.trim()) return 'Enter the public key contents, or choose a public key file.';
  if (text.length > MAX_PUBLIC_KEY_LENGTH) return 'The public key can have up to 16 KiB.';
  return undefined;
}

export function ImportKeyPairPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const importKeyPair = useImportKeyPair();
  const [keyName, setKeyName] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [publicKey, setPublicKey] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tagErrors = validateEc2Tags(tags);
  const publicKeyError = validatePublicKey(publicKey);

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (file) setPublicKey(await file.text());
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateKeyPairName(keyName) || publicKeyError || tagErrors.some(Boolean)) return;
    importKeyPair.mutate(
      {
        keyName,
        publicKeyMaterial: publicKey.trim(),
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: (keyPair) => {
          notify({
            type: 'success',
            content: `Successfully imported key pair ${keyPair.keyName}.`,
          });
          navigate(ec2Paths.keyPairs);
        },
        onError: (error) => reportError(error, 'Failed to import key pair'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Import key pair" />}>
            Import key pair
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Import key pair"
            isSubmitting={importKeyPair.isPending}
            onCancel={() => navigate(ec2Paths.keyPairs)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Key pair</Header>}>
            <SpaceBetween size="l">
              <KeyPairNameField
                controlId="import-key-pair-name"
                value={keyName}
                showErrors={hasSubmitted}
                onChange={setKeyName}
              />
              <FormField
                label="Public key contents"
                controlId="import-key-pair-public-key"
                description="Choose a public key file from your computer, or paste the public key."
                constraintText="Supported formats: OpenSSH public key, base64 encoded DER and SSH public key file format (RFC 4716). ED25519 keys are also supported."
                errorText={hasSubmitted ? publicKeyError : undefined}
              >
                <SpaceBetween size="xs">
                  {/* Without a field of its own, the input would take the ID of the text area */}
                  <FormField>
                    <FileInput
                      value={files}
                      accept=".pub,.pem,.txt"
                      ariaLabel="Choose a public key file"
                      onChange={({ detail }) => void chooseFile(detail.value)}
                    >
                      Browse
                    </FileInput>
                  </FormField>
                  <Textarea
                    controlId="import-key-pair-public-key"
                    value={publicKey}
                    rows={PUBLIC_KEY_ROWS}
                    placeholder="ssh-rsa AAAA..."
                    spellcheck={false}
                    onChange={({ detail }) => setPublicKey(detail.value)}
                  />
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2">
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={hasSubmitted ? tagErrors : {}}
              additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
