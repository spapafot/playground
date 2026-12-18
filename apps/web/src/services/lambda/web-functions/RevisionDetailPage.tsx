import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { roleNameFromArn, runtimeLabel } from '../lambda-format';
import { externalPaths } from '../lambda-paths';
import { useWebRevision, type WebRevisionDetail } from './web-functions-api';
import { WebFunctionState } from './WebFunctionState';

function RevisionDetails({ revision }: { revision: WebRevisionDetail }) {
  const roleName = revision.executionRoleArn ? roleNameFromArn(revision.executionRoleArn) : null;
  return (
    <Container header={<Header variant="h2">Revision details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <WebFunctionState state={revision.state} /> },
          { label: 'State reason', value: revision.stateReason ?? EMPTY_VALUE },
          { label: 'Description', value: revision.description || EMPTY_VALUE },
          {
            label: 'Code location',
            value:
              revision.s3Bucket && revision.s3Key
                ? `s3://${revision.s3Bucket}/${revision.s3Key}`
                : EMPTY_VALUE,
          },
          { label: 'Runtime', value: runtimeLabel(revision.runtime) },
          {
            label: 'Execution role',
            value: roleName ? (
              <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Timeout',
            value:
              revision.timeoutSeconds === null ? EMPTY_VALUE : `${revision.timeoutSeconds} sec`,
          },
          {
            label: 'Maximum concurrency per environment',
            value: revision.maxConcurrencyPerEnvironment ?? EMPTY_VALUE,
          },
          { label: 'Network connector', value: revision.networkConnectorArn ?? EMPTY_VALUE },
          { label: 'Log group', value: revision.logGroup ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(revision.createdAt) },
        ]}
      />
    </Container>
  );
}

export function RevisionDetailPage() {
  const { webFunction: name = '', revision: revisionId = '' } = useParams();
  const query = useWebRevision(name, revisionId);
  return (
    <QueryState
      query={query}
      resourceLabel="revision"
      notFound={{
        name: revisionId,
        backHref: lambdaPaths.webFunction(name, 'revisions'),
        backText: `Go to ${name}`,
      }}
    >
      {(revision) => (
        <SpaceBetween size="l">
          <Header variant="h1">Revision {revision.revisionId}</Header>
          <RevisionDetails revision={revision} />
          <TagsTable
            tags={revision.environment}
            title="Environment variables"
            emptyDescription="This revision has no environment variables."
          />
        </SpaceBetween>
      )}
    </QueryState>
  );
}
