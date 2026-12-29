import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { resourceHref } from '../../resource-pages';
import { TierBadge } from '../components/TierBadge';
import { describePolicy, policyTypeLabel } from '../parameter-policies';
import { formatGmt } from '../ssm-format';
import type { ParameterDetail, ParameterPolicy } from '../ssm-types';
import { ParameterValueText } from './ParameterValueText';

const COLUMNS = 2;

function KeyId({ keyId }: { keyId: string }) {
  const href = resourceHref(keyId);
  return href ? <RouterLink href={href}>{keyId}</RouterLink> : keyId;
}

function detailItems(parameter: ParameterDetail): KeyValuePairsProps.Item[] {
  const { arn, keyId, allowedPattern } = parameter;
  return [
    { label: 'Name', value: parameter.name },
    { label: 'Description', value: parameter.description || EMPTY_VALUE },
    { label: 'ARN', value: arn ? <CopyableValue label="ARN" value={arn} /> : EMPTY_VALUE },
    { label: 'Data type', value: parameter.dataType ?? EMPTY_VALUE },
    { label: 'Tier', value: <TierBadge tier={parameter.tier} /> },
    { label: 'Last modified user', value: parameter.lastModifiedUser ?? EMPTY_VALUE },
    { label: 'Type', value: parameter.type ?? EMPTY_VALUE },
    { label: 'Last modified date', value: formatGmt(parameter.lastModifiedDate) },
    { label: 'Value', value: <ParameterValueText parameter={parameter} /> },
    { label: 'Version', value: parameter.version },
    // The two below are not on the saved page, whose parameter has neither
    ...(keyId ? [{ label: 'KMS Key ID', value: <KeyId keyId={keyId} /> }] : []),
    ...(allowedPattern ? [{ label: 'Allowed pattern', value: allowedPattern }] : []),
  ];
}

function PoliciesTable({ policies }: { policies: ParameterPolicy[] }) {
  return (
    <Table
      header={<Header counter={`(${policies.length})`}>Parameter policies</Header>}
      items={policies}
      trackBy="text"
      ariaLabels={{ tableLabel: 'Parameter policies' }}
      wrapLines
      columnDefinitions={[
        {
          id: 'type',
          header: 'Policy type',
          cell: ({ type }) => policyTypeLabel(type),
          isRowHeader: true,
        },
        { id: 'details', header: 'Details', cell: describePolicy },
        { id: 'status', header: 'Status', cell: ({ status }) => status ?? EMPTY_VALUE },
      ]}
    />
  );
}

export function OverviewTab({ parameter }: { parameter: ParameterDetail }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Parameter details</Header>}>
        <KeyValuePairs columns={COLUMNS} items={detailItems(parameter)} />
      </Container>
      {parameter.policies.length > 0 && <PoliciesTable policies={parameter.policies} />}
    </SpaceBetween>
  );
}
