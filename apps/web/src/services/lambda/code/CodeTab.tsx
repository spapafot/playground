import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  formatArchitecture,
  formatPackageSize,
  formatRelativeTime,
  runtimeLabel,
} from '../lambda-format';
import { FunctionLayersContainer } from '../layers/FunctionLayersContainer';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionCode } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { CodeSource } from './CodeSource';
import { useRuntimeManagement, type UpdateRuntimeOn } from './package-api';

const UPDATE_LABELS: Record<UpdateRuntimeOn, string> = {
  Auto: 'Auto',
  FunctionUpdate: 'Function update',
  Manual: 'Manual',
};

interface CodeTabProps {
  functionDetail: FunctionDetail;
  qualifier?: string;
}

export function CodeTab({ functionDetail, qualifier }: CodeTabProps) {
  const navigate = useNavigate();
  const { functionName, runtimeVersionArn } = functionDetail;
  const isVersion = qualifier !== undefined;
  const runtimeManagement = useRuntimeManagement(functionName, qualifier);
  const updateRuntimeOn = runtimeManagement.data?.updateRuntimeOn;
  const { data: code } = useFunctionCode(functionName, qualifier);

  return (
    <SpaceBetween size="l">
      <CodeSource functionDetail={functionDetail} qualifier={qualifier} />
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Code properties" />}>
            Code properties
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Package size', value: formatPackageSize(functionDetail.codeSize) },
            {
              label: 'SHA256 hash',
              value: <CopyableValue label="SHA-256 hash" value={functionDetail.codeSha256} />,
            },
            {
              label: 'Last modified',
              value: (
                <span title={formatDateTime(functionDetail.lastModified)}>
                  {formatRelativeTime(functionDetail.lastModified)}
                </span>
              ),
            },
            {
              label: 'Encryption with AWS KMS customer managed KMS key',
              value: code?.sourceKmsKeyArn ? (
                <CopyableValue label="AWS KMS key ARN" value={code.sourceKmsKeyArn} />
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Runtime settings" />}
            actions={
              !isVersion && (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => navigate(lambdaPaths.editRuntimeSettings(functionName))}>
                    Edit
                  </Button>
                  <Button onClick={() => navigate(lambdaPaths.editRuntimeManagement(functionName))}>
                    Edit runtime management configuration
                  </Button>
                </SpaceBetween>
              )
            }
          >
            Runtime settings
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Runtime', value: runtimeLabel(functionDetail.runtime) },
            {
              label: 'Handler',
              info: <InfoLink topic="Handler" />,
              value: functionDetail.handler ?? '-',
            },
            {
              label: 'Architecture',
              info: <InfoLink topic="Architecture" />,
              value: formatArchitecture(functionDetail.architectures),
            },
          ]}
        />
        <ExpandableSection headerText="Runtime management configuration" defaultExpanded>
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Runtime version ARN',
                info: <InfoLink topic="Runtime version ARN" />,
                value: runtimeVersionArn ? (
                  <CopyableValue label="Runtime version ARN" value={runtimeVersionArn} />
                ) : (
                  EMPTY_VALUE
                ),
              },
              {
                label: 'Update runtime version',
                info: <InfoLink topic="Update runtime version" />,
                value: updateRuntimeOn ? UPDATE_LABELS[updateRuntimeOn] : EMPTY_VALUE,
              },
            ]}
          />
        </ExpandableSection>
      </Container>
      <FunctionLayersContainer functionName={functionName} qualifier={qualifier} />
    </SpaceBetween>
  );
}
