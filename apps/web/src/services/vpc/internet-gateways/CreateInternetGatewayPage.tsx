import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { vpcPaths } from '../vpc-paths';
import { useCreateInternetGateway } from './internet-gateways-queries';

/** EC2 tag values, the Name tag included, have up to 256 characters. */
const MAX_NAME_LENGTH = 256;
const NAME_TOO_LONG = 'The name can be up to 256 characters long.';

export function CreateInternetGatewayPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGateway = useCreateInternetGateway();
  const [name, setName] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = name.length > MAX_NAME_LENGTH ? NAME_TOO_LONG : undefined;
  const tagErrors = validateTags(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || tagErrors.some(Boolean)) return;
    const trimmedName = name.trim();
    createGateway.mutate(
      {
        name: trimmedName || undefined,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ internetGatewayId }) => {
          const label = trimmedName ? `${internetGatewayId} - ${trimmedName}` : internetGatewayId;
          notify({
            type: 'success',
            content: `The following internet gateway was created: ${label}. You can now attach to a VPC to enable the VPC to communicate with the internet.`,
            action: (
              <Button onClick={() => navigate(vpcPaths.attachInternetGateway(internetGatewayId))}>
                Attach to a VPC
              </Button>
            ),
          });
          navigate(vpcPaths.internetGateway(internetGatewayId));
        },
        onError: (error) => reportError(error, 'Failed to create internet gateway'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create internet gateway" />}
            description="An internet gateway is a virtual router that connects a VPC to the internet. To create a new internet gateway specify the name for the gateway below."
          >
            Create internet gateway
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create internet gateway"
            isSubmitting={createGateway.isPending}
            onCancel={() => navigate(vpcPaths.internetGateways)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Internet gateway settings</Header>}>
            <FormField
              label="Name tag"
              description="Creates a tag with a key of 'Name' and a value that you specify."
              errorText={hasSubmitted ? nameError : undefined}
            >
              <Input
                value={name}
                placeholder="my-internet-gateway-01"
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
              >
                Tags - optional
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              onChange={setTags}
              keyErrors={hasSubmitted ? tagErrors : undefined}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
