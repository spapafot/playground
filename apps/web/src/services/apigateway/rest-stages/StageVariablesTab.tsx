import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { apigatewayPaths } from '../apigateway-paths';
import type { RestStageDetail } from './rest-stages-types';
import { toVariableRows, type VariableRow } from './stage-form-model';

/** Built without a capture: the stage's variables, which mapping templates read. */
export function StageVariablesTab({ apiId, stage }: { apiId: string; stage: RestStageDetail }) {
  const navigate = useNavigate();
  const rows = toVariableRows(stage.variables);
  const editButton = (
    <Button onClick={() => navigate(apigatewayPaths.restStageVariables(apiId, stage.name))}>
      Manage variables
    </Button>
  );

  return (
    <Table<VariableRow>
      items={rows}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: 'Stage variables' }}
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (row) => row.name, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (row) => row.value },
      ]}
      header={
        <Header
          counter={`(${rows.length})`}
          description="Mapping templates and integration URIs read them as $stageVariables.<name>."
          actions={editButton}
        >
          Stage variables
        </Header>
      }
      empty={
        <EmptyState
          title="No stage variables"
          description="Add variables to pass stage-specific values to the integrations."
        />
      }
    />
  );
}
