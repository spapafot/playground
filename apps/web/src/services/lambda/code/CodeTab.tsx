import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { formatDateTime } from '../../../utils/format';
import { formatArchitecture, formatRelativeTime, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { CodeSource } from './CodeSource';

const BYTES_PER_KILOBYTE = 1024;
const BYTES_PER_MEGABYTE = BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;

/** "263 byte", "2.4 kB", "38.2 MB", as the console's Package size. */
export function formatPackageSize(bytes: number): string {
  if (bytes < BYTES_PER_KILOBYTE) return `${bytes} byte`;
  if (bytes < BYTES_PER_MEGABYTE) return `${(bytes / BYTES_PER_KILOBYTE).toFixed(1)} kB`;
  return `${(bytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
}

interface CodeTabProps {
  functionDetail: FunctionDetail;
  qualifier?: string;
}

export function CodeTab({ functionDetail, qualifier }: CodeTabProps) {
  const navigate = useNavigate();
  const isVersion = qualifier !== undefined;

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
                <Button
                  onClick={() =>
                    navigate(lambdaPaths.editRuntimeSettings(functionDetail.functionName))
                  }
                >
                  Edit
                </Button>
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
      </Container>
    </SpaceBetween>
  );
}
