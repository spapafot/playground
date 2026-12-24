import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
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
import { elasticIpPaths } from './elastic-ip-paths';
import { useAllocateElasticIp } from './elastic-ips-queries';

/** The emulator runs one Region, whose network border group has the Region's name. */
const NETWORK_BORDER_GROUP = 'us-east-1';
const AMAZON_POOL = 'amazon';

const POOL_ITEMS = [
  { value: AMAZON_POOL, label: "Amazon's pool of IPv4 addresses" },
  {
    value: 'byoip',
    label:
      'Public IPv4 address that you bring to your AWS account with BYOIP. (option disabled because no pools found)',
    disabled: true,
  },
  {
    value: 'customer-owned',
    label:
      'Customer-owned pool of IPv4 addresses created from your on-premises network for use with an Outpost. (option disabled because no customer owned pools found)',
    disabled: true,
  },
  {
    value: 'ipam',
    label:
      'Allocate using an IPv4 IPAM pool (option disabled because no public IPv4 IPAM pools with AWS service as EC2 were found)',
    disabled: true,
  },
];

export function AllocateElasticIpPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const allocate = useAllocateElasticIp();
  const [networkBorderGroup, setNetworkBorderGroup] = useState(NETWORK_BORDER_GROUP);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tagErrors = validateEc2Tags(tags);
  const borderGroupError = networkBorderGroup.trim() ? undefined : 'Choose a network border group.';

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (borderGroupError || tagErrors.some(Boolean)) return;
    allocate.mutate(
      {
        networkBorderGroup: networkBorderGroup.trim(),
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ allocationId, publicIp }) => {
          notify({
            type: 'success',
            header: 'Elastic IP address allocated successfully.',
            content: `Elastic IP address ${publicIp}`,
            action: (
              <Button onClick={() => navigate(elasticIpPaths.associate(allocationId))}>
                Associate this Elastic IP address
              </Button>
            ),
          });
          navigate(ec2Paths.elasticIps);
        },
        onError: (error) => reportError(error, 'Failed to allocate Elastic IP address'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Allocate Elastic IP address" />}>
            Allocate Elastic IP address
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Allocate"
            isSubmitting={allocate.isPending}
            onCancel={() => navigate(ec2Paths.elasticIps)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Elastic IP address settings" />}>
                Elastic IP address settings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Public IPv4 address pool">
                <RadioGroup
                  ariaLabel="Public IPv4 address pool"
                  value={AMAZON_POOL}
                  items={POOL_ITEMS}
                  onChange={() => undefined}
                />
              </FormField>
              <FormField
                label="Network border group"
                info={<InfoLink topic="Network border group" />}
                controlId="allocate-network-border-group"
                errorText={hasSubmitted ? borderGroupError : undefined}
              >
                <Autosuggest
                  controlId="allocate-network-border-group"
                  value={networkBorderGroup}
                  placeholder="Choose a network border group"
                  options={[{ value: NETWORK_BORDER_GROUP }]}
                  enteredTextLabel={(value) => `Use: "${value}"`}
                  clearAriaLabel="Clear"
                  onChange={({ detail }) => setNetworkBorderGroup(detail.value)}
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
