import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { QueryState } from '../components/QueryState';
import { formatJsonText, roleNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { useExecutionRole, type ExecutionRole, type RoleStatement } from './execution-role-api';
import {
  groupByService,
  rowsByAction,
  rowsByResource,
  statementSource,
  type SummaryRow,
} from './role-summary';

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function SummaryTable({
  rows,
  nameHeader,
  detailHeader,
}: {
  rows: SummaryRow[];
  nameHeader: string;
  detailHeader: string;
}) {
  return (
    <Table
      items={rows}
      trackBy="name"
      variant="embedded"
      wrapLines
      ariaLabels={{ tableLabel: `Permissions by ${nameHeader.toLowerCase()}` }}
      columnDefinitions={[
        { id: 'name', header: nameHeader, cell: (row) => <b>{row.name}</b>, isRowHeader: true },
        {
          id: 'details',
          header: detailHeader,
          cell: (row) => row.details.map((detail) => <div key={detail}>{detail}</div>),
        },
      ]}
    />
  );
}

function ResourceSummary({ statements }: { statements: RoleStatement[] }) {
  const services = groupByService(statements);
  const [service, setService] = useState(services[0]?.service);
  const access = services.find((item) => item.service === service);
  return (
    <SpaceBetween size="m">
      <Header
        variant="h2"
        description="To view the resources and actions that your function has permission to access, choose a service."
      >
        Resource summary
      </Header>
      {!access ? (
        <Box color="text-body-secondary">This role has no permissions policies.</Box>
      ) : (
        <SpaceBetween size="m">
          <FormField stretch>
            <Select
              selectedOption={{ value: access.service, label: access.label }}
              options={services.map((item) => ({
                value: item.service,
                label: item.label,
                tags: [plural(item.actionCount, 'action'), plural(item.resourceCount, 'resource')],
              }))}
              ariaLabel="Service"
              onChange={({ detail }) => setService(detail.selectedOption.value)}
            />
          </FormField>
          <Tabs
            ariaLabel="Resource summary"
            tabs={[
              {
                id: 'resource',
                label: 'By resource',
                content: (
                  <SummaryTable
                    rows={rowsByResource(access)}
                    nameHeader="Resource"
                    detailHeader="Actions"
                  />
                ),
              },
              {
                id: 'action',
                label: 'By action',
                content: (
                  <SummaryTable
                    rows={rowsByAction(access)}
                    nameHeader="Action"
                    detailHeader="Resources"
                  />
                ),
              },
            ]}
          />
          <Alert type="info">
            Lambda obtained this information from the following policy statements:
            <ul>
              {access.statements.map((statement) => (
                <li key={statementSource(statement)}>{statementSource(statement)}</li>
              ))}
            </ul>
          </Alert>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

function RoleDocumentModal({ role, onDismiss }: { role: ExecutionRole; onDismiss: () => void }) {
  const documents = [
    { title: 'Trust policy', document: role.trustPolicy },
    ...role.policies.map((policy) => ({
      title: `${policy.type === 'managed' ? 'Managed' : 'Inline'} policy ${policy.name}`,
      document: policy.document,
    })),
  ];
  return (
    <Modal
      visible
      size="large"
      header="Role document"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {documents.map(({ title, document }) => (
          <div key={title}>
            <Header variant="h3">{title}</Header>
            <JsonBlock text={formatJsonText(document)} label={title} showCopyButton />
          </div>
        ))}
      </SpaceBetween>
    </Modal>
  );
}

/** Configuration > Permissions, first container: the role and what its policies allow. */
export function ExecutionRoleContainer({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  /** A published version keeps the role it was published with. */
  readOnly?: boolean;
}) {
  const { functionName, role: roleArn } = functionDetail;
  const navigate = useNavigate();
  const query = useExecutionRole(functionName);
  const [isDocumentOpen, setIsDocumentOpen] = useState(false);
  const roleName = roleNameFromArn(roleArn);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh execution role"
                loading={query.isFetching && !query.isPending}
                onClick={() => void query.refetch()}
              />
              <Button disabled={!query.data} onClick={() => setIsDocumentOpen(true)}>
                View role document
              </Button>
              {!readOnly && (
                <Button onClick={() => navigate(lambdaPaths.editBasicSettings(functionName))}>
                  Edit
                </Button>
              )}
            </SpaceBetween>
          }
        >
          Execution role
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'Role name',
              value: <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>,
            },
          ]}
        />
        <QueryState query={query} resourceLabel="execution role">
          {(role) => <ResourceSummary statements={role.statements} />}
        </QueryState>
      </SpaceBetween>
      {isDocumentOpen && query.data && (
        <RoleDocumentModal role={query.data} onDismiss={() => setIsDocumentOpen(false)} />
      )}
    </Container>
  );
}
