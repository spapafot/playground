import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { DEFAULT_REGION } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import {
  TAGS_DESCRIPTION,
  createFormTagsHint,
  toEc2Tags,
  validateEc2TagDrafts,
} from '../volumes/ebs-tags';
import { resourceTitle } from '../volumes/volume-format';
import {
  AMI_NAME_CONSTRAINT,
  MAX_AMI_DESCRIPTION_LENGTH,
  MAX_AMI_NAME_LENGTH,
  amiDescriptionError,
  amiNameError,
} from './ami-rules';
import { useCopyImage, useImage } from './images-queries';
import type { ImageSummary } from './images-types';

const COPY_NAME_SUFFIX = '-copy';

/**
 * A name the copy can take: AMI names are unique in a Region, and the emulator has one Region,
 * so the source's own name would be refused.
 */
function copyName(image: ImageSummary): string {
  const name = image.name ?? image.imageId;
  return `${name.slice(0, MAX_AMI_NAME_LENGTH - COPY_NAME_SUFFIX.length)}${COPY_NAME_SUFFIX}`;
}

/** The console's default description of a copy. */
function copyDescription(image: ImageSummary): string {
  const text = `[Copied ${image.imageId} from ${DEFAULT_REGION}]`;
  const source = image.description ?? image.name;
  return (source ? `${text} ${source}` : text).slice(0, MAX_AMI_DESCRIPTION_LENGTH);
}

function CopyAmiForm({ image }: { image: ImageSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyImage = useCopyImage(image.imageId);
  const [name, setName] = useState(() => copyName(image));
  const [description, setDescription] = useState(() => copyDescription(image));
  const [copyTags, setCopyTags] = useState(false);
  const sourceEncrypted = image.blockDevices.some((device) => device.encrypted);
  const [encrypted, setEncrypted] = useState(false);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = amiNameError(name);
  const descriptionError = amiDescriptionError(description);
  const tagErrors = validateEc2TagDrafts(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || descriptionError || tagErrors.some((error) => error !== null)) return;
    copyImage.mutate(
      {
        name,
        description: description || undefined,
        copyTags,
        encrypted: encrypted || undefined,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (copyId) => {
          notify({
            type: 'success',
            content: `Successfully started copying AMI ${image.imageId} to ${copyId}.`,
          });
          navigate(ec2Paths.amis);
        },
        onError: (error) => reportError(error, `Failed to copy AMI ${image.imageId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Copy AMI" />}
            description="Copy an AMI to the same Region or to another Region. The emulator runs in one Region, so the copy stays in it."
          >
            Copy AMI
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Copy AMI"
            isSubmitting={copyImage.isPending}
            onCancel={() => navigate(ec2Paths.ami(image.imageId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">AMI copy details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Source AMI" controlId="copy-ami-source">
                <Input
                  controlId="copy-ami-source"
                  value={resourceTitle(image.imageId, image.name)}
                  readOnly
                />
              </FormField>
              <FormField
                label="AMI copy name"
                constraintText={isSubmitted && nameError ? undefined : AMI_NAME_CONSTRAINT}
                errorText={isSubmitted ? nameError : undefined}
                controlId="copy-ami-name"
              >
                <Input
                  controlId="copy-ami-name"
                  value={name}
                  invalid={isSubmitted && Boolean(nameError)}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    AMI copy description - <i>optional</i>
                  </>
                }
                constraintText={descriptionError ? undefined : '255 characters maximum'}
                errorText={descriptionError}
                controlId="copy-ami-description"
              >
                <Textarea
                  controlId="copy-ami-description"
                  value={description}
                  rows={2}
                  invalid={Boolean(descriptionError)}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Destination Region"
                description="The emulator runs in one Region."
                controlId="copy-ami-region"
              >
                <Input controlId="copy-ami-region" value={DEFAULT_REGION} readOnly />
              </FormField>
              <FormField label="Copy tags">
                <Checkbox checked={copyTags} onChange={({ detail }) => setCopyTags(detail.checked)}>
                  Copy tags from source AMI to new AMI
                </Checkbox>
              </FormField>
              <FormField
                label="Encryption"
                info={<InfoLink topic="Encryption" />}
                constraintText={
                  sourceEncrypted
                    ? 'The snapshots of the source AMI are encrypted, so the copy is encrypted too.'
                    : undefined
                }
              >
                <Checkbox
                  checked={sourceEncrypted || encrypted}
                  disabled={sourceEncrypted}
                  onChange={({ detail }) => setEncrypted(detail.checked)}
                >
                  Encrypt EBS snapshots of AMI copy
                </Checkbox>
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Tags" />} description={TAGS_DESCRIPTION}>
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={isSubmitted ? tagErrors : {}}
              additionalInfo={createFormTagsHint}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CopyAmiPage() {
  const { imageId = '' } = useParams();
  const image = useImage(imageId);

  if (image.isPending) return <LoadingState text="Loading AMI" />;
  if (image.error) {
    return isNotFound(image.error) ? (
      <NotFoundState
        title="AMI not found"
        message={`The AMI ${imageId} does not exist.`}
        backHref={ec2Paths.amis}
        backText="Go to AMIs"
      />
    ) : (
      <ResourceErrorAlert
        error={image.error}
        resourceLabel="AMI"
        onRetry={() => void image.refetch()}
      />
    );
  }
  return <CopyAmiForm image={image.data} />;
}
