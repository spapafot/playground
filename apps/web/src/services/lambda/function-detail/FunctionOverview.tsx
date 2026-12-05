import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Grid from '@cloudscape-design/components/grid';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { SERVICE_ICONS } from '../../../components/service-icons';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useEventSourceMappings } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import './function-detail.css';

const DIAGRAM_COLUMNS = { left: 8, right: 4 };
const DIAGRAM_ICON_SIZE = 32;

interface FunctionOverviewProps {
  functionDetail: FunctionDetail;
  isVersion: boolean;
}

/** The trigger boxes of the diagram; only event source mappings are known to Playground. */
function TriggerColumn({ functionName }: { functionName: string }) {
  const navigate = useNavigate();
  const { data: mappings } = useEventSourceMappings(functionName);
  const sqsCount = (mappings ?? []).filter((mapping) =>
    mapping.eventSourceArn?.startsWith('arn:aws:sqs:'),
  ).length;

  return (
    <SpaceBetween size="xs">
      {sqsCount > 0 && (
        <RouterLink href={lambdaPaths.function(functionName, 'configure', 'triggers')}>
          <span className="lambda-diagram-box lambda-diagram-trigger">
            <span className="lambda-diagram-label">
              <ServiceIcon icon={SERVICE_ICONS.sqs} size={DIAGRAM_ICON_SIZE} />
              <span>SQS</span>
            </span>
            <span>({sqsCount})</span>
          </span>
        </RouterLink>
      )}
      <Button iconName="add-plus" onClick={() => navigate(lambdaPaths.addTrigger(functionName))}>
        Add trigger
      </Button>
    </SpaceBetween>
  );
}

export function FunctionOverview({ functionDetail, isVersion }: FunctionOverviewProps) {
  const { functionName } = functionDetail;

  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Function overview"
      headerInfo={<InfoLink topic="Function overview" />}
    >
      <Grid
        gridDefinition={[
          { colspan: { default: 12, m: DIAGRAM_COLUMNS.left } },
          { colspan: { default: 12, m: DIAGRAM_COLUMNS.right } },
        ]}
      >
        <div className="lambda-diagram" aria-label="Function diagram">
          {!isVersion && <TriggerColumn functionName={functionName} />}
          <div className="lambda-diagram-box lambda-diagram-function">
            <ServiceIcon icon={SERVICE_ICONS.lambda} size={DIAGRAM_ICON_SIZE} />
            <div>
              <Box variant="h3" margin="n">
                {functionName}
              </Box>
              {isVersion && (
                <Box variant="small" color="text-body-secondary">
                  Version {functionDetail.version}
                </Box>
              )}
            </div>
          </div>
        </div>
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'Description',
              value: functionDetail.description || EMPTY_VALUE,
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
              label: 'Function ARN',
              value: <CopyableValue label="ARN" value={functionDetail.functionArn} />,
            },
            ...(functionDetail.functionUrl
              ? [
                  {
                    label: 'Function URL',
                    value: (
                      <Link external href={functionDetail.functionUrl}>
                        {functionDetail.functionUrl}
                      </Link>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Grid>
    </ExpandableSection>
  );
}
