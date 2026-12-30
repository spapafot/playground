import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { toVpcOption } from '../../ec2/components/VpcSelect';
import { useVpcs } from '../../ec2/shared/network-queries';
import { regionName } from '../../secretsmanager/replica-regions';
import type { VpcDraft } from './hosted-zone-form';

const TITLE = 'VPCs to associate with the hosted zone';
const DNS_SETTINGS_URL = 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-dns.html';

interface VpcsContainerProps {
  vpcs: VpcDraft[];
  onChange: (vpcs: VpcDraft[]) => void;
  /** For the list as a whole, for example when it is empty. */
  error?: string;
  rowErrors?: readonly (string | null)[];
}

function toRegionOption(region: string): SelectProps.Option {
  return { value: region, label: regionName(region), description: region };
}

/** The VPCs of a private zone. The emulator has VPCs in one Region only. */
export function VpcsContainer({ vpcs, onChange, error, rowErrors = [] }: VpcsContainerProps) {
  const lookup = useVpcs();
  const [showsNote, setShowsNote] = useState(true);
  const vpcOptions = (lookup.data ?? []).map(toVpcOption);

  function addRow(): void {
    const nextKey = Math.max(-1, ...vpcs.map(({ key }) => key)) + 1;
    onChange([...vpcs, { key: nextKey, vpcId: null, region: DEFAULT_REGION }]);
  }

  function changeRow(index: number, change: Partial<VpcDraft>): void {
    onChange(vpcs.map((vpc, vpcIndex) => (vpcIndex === index ? { ...vpc, ...change } : vpc)));
  }

  /** A VPC that is not in the list any more still shows its ID. */
  function selectedVpc({ vpcId }: VpcDraft): SelectProps.Option | null {
    if (!vpcId) return null;
    return vpcOptions.find(({ value }) => value === vpcId) ?? { value: vpcId, label: vpcId };
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={TITLE} />}
          description="To use this hosted zone to resolve DNS queries for one or more VPCs, choose the VPCs. To associate a VPC with a hosted zone when the VPC was created using a different AWS account, you must use a programmatic method, such as the AWS CLI."
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {showsNote && (
          <Alert
            type="info"
            dismissible
            dismissAriaLabel="Dismiss"
            onDismiss={() => setShowsNote(false)}
          >
            For each VPC that you associate with a private hosted zone, you must set the Amazon VPC
            settings{' '}
            <Link external href={DNS_SETTINGS_URL}>
              enableDnsHostnames and enableDnsSupport
            </Link>{' '}
            to true.
          </Alert>
        )}
        {error && <Alert type="error">{error}</Alert>}
        <AttributeEditor
          items={vpcs}
          addButtonText="Add VPC"
          removeButtonText="Remove VPC"
          empty="No VPCs associated with the hosted zone."
          definition={[
            {
              label: 'Region',
              info: <InfoLink topic="Region" />,
              control: (vpc, index) => (
                <Select
                  placeholder="Choose region"
                  options={[toRegionOption(DEFAULT_REGION)]}
                  selectedOption={toRegionOption(vpc.region)}
                  onChange={({ detail }) =>
                    changeRow(index, { region: detail.selectedOption.value ?? DEFAULT_REGION })
                  }
                />
              ),
            },
            {
              label: 'VPC ID',
              info: <InfoLink topic="VPC ID" />,
              control: (vpc, index) => (
                <Select
                  placeholder="Choose VPC"
                  filteringType="auto"
                  empty="No VPCs found"
                  options={vpcOptions}
                  selectedOption={selectedVpc(vpc)}
                  onChange={({ detail }) =>
                    changeRow(index, { vpcId: detail.selectedOption.value ?? null })
                  }
                  {...lookupStatusProps(lookup, 'Loading VPCs')}
                />
              ),
              errorText: (_vpc, index) => rowErrors[index],
            },
          ]}
          onAddButtonClick={addRow}
          onRemoveButtonClick={({ detail }) =>
            onChange(vpcs.filter((_vpc, index) => index !== detail.itemIndex))
          }
        />
      </SpaceBetween>
    </Container>
  );
}
