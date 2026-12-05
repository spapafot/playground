import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { formatIdWithName } from '../vpc-format';
import { VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';
import { useCreateRouteTable } from './route-tables-queries';

const VPC_SELECT_ID = 'create-route-table-vpc';
const MAX_NAME_LENGTH = 256;
const NAME_TOO_LONG = 'The name can be up to 256 characters long.';

export function CreateRouteTablePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTable = useCreateRouteTable();
  const presetVpcId = searchParams.get(VPC_SEARCH_PARAMS.vpcId);
  const [name, setName] = useState('');
  const [vpcId, setVpcId] = useState<string | null>(presetVpcId);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = name.length > MAX_NAME_LENGTH ? NAME_TOO_LONG : undefined;
  const vpcError = vpcId ? undefined : 'Select a VPC.';
  const tagErrors = validateTags(tags);
  const onVpcChange = useCallback((nextVpcId: string) => setVpcId(nextVpcId), []);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!vpcId || nameError || tagErrors.some(Boolean)) return;
    const trimmedName = name.trim();
    createTable.mutate(
      {
        vpcId,
        name: trimmedName || undefined,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ routeTableId }) => {
          notify({
            type: 'success',
            content: `Route table ${formatIdWithName(routeTableId, trimmedName)} was created successfully.`,
          });
          navigate(vpcPaths.routeTable(routeTableId));
        },
        onError: (error) => reportError(error, 'Failed to create route table'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create route table" />}
            description="A route table specifies how packets are forwarded between the subnets within your VPC, the internet, and your VPN connection."
          >
            Create route table
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create route table"
            isSubmitting={createTable.isPending}
            onCancel={() => navigate(vpcPaths.routeTables)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Route table settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name - optional"
                description="Create a tag with a key of 'Name' and a value that you specify."
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  value={name}
                  placeholder="my-route-table-01"
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label="VPC"
                description="The VPC to use for this route table."
                controlId={VPC_SELECT_ID}
                errorText={hasSubmitted ? vpcError : undefined}
              >
                <VpcSelect
                  controlId={VPC_SELECT_ID}
                  selectedVpcId={vpcId}
                  // No preselection: the user picks the VPC, as the console asks for it
                  invalid={hasSubmitted && vpcError !== undefined}
                  onChange={onVpcChange}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
              >
                Tags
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
