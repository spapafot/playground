import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Grid from '@cloudscape-design/components/grid';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { JsonBlock } from '../../../components/JsonBlock';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { packageDownloadUrl } from '../code/package-api';
import { formatRelativeTime } from '../lambda-format';
import type { FunctionDetail } from '../lambda-types';
import { downloadText, downloadUrl } from './download';
import { FunctionDiagram } from './FunctionDiagram';
import { toSamTemplate } from './sam-template';

const DIAGRAM_COLUMNS = { left: 8, right: 4 };
const DIAGRAM_VIEW = 'diagram';
const TEMPLATE_VIEW = 'template';
const DOWNLOAD_CODE = 'code';
const DOWNLOAD_TEMPLATE = 'template';
const DOWNLOAD_BOTH = 'both';

interface FunctionOverviewProps {
  functionDetail: FunctionDetail;
  isVersion: boolean;
}

export function FunctionOverview({ functionDetail, isVersion }: FunctionOverviewProps) {
  const { functionName, version } = functionDetail;
  const [view, setView] = useState(DIAGRAM_VIEW);

  function download(itemId: string): void {
    if (itemId !== DOWNLOAD_TEMPLATE) {
      downloadUrl(packageDownloadUrl(functionName, isVersion ? version : undefined));
    }
    if (itemId !== DOWNLOAD_CODE) {
      downloadText(toSamTemplate(functionDetail), `${functionName}.yaml`, 'application/yaml');
    }
  }

  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Function overview"
      headerInfo={<InfoLink topic="Function overview" />}
      headerActions={
        <ButtonDropdown
          items={[
            { id: DOWNLOAD_CODE, text: 'Download function code .zip' },
            { id: DOWNLOAD_TEMPLATE, text: 'Download AWS SAM file' },
            { id: DOWNLOAD_BOTH, text: 'Download both' },
          ]}
          onItemClick={({ detail }) => download(detail.id)}
        >
          Download
        </ButtonDropdown>
      }
    >
      <Grid
        gridDefinition={[
          { colspan: { default: 12, m: DIAGRAM_COLUMNS.left } },
          { colspan: { default: 12, m: DIAGRAM_COLUMNS.right } },
        ]}
      >
        <SpaceBetween size="s">
          <SegmentedControl
            selectedId={view}
            label="Function overview view"
            options={[
              { id: DIAGRAM_VIEW, text: 'Diagram' },
              { id: TEMPLATE_VIEW, text: 'Template' },
            ]}
            onChange={({ detail }) => setView(detail.selectedId)}
          />
          {view === TEMPLATE_VIEW ? (
            <JsonBlock
              text={toSamTemplate(functionDetail)}
              label="AWS SAM template"
              showCopyButton
            />
          ) : (
            <FunctionDiagram functionDetail={functionDetail} isVersion={isVersion} />
          )}
        </SpaceBetween>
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
