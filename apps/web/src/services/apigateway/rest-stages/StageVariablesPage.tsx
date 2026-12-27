import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { apigatewayPaths } from '../apigateway-paths';
import { mapChanges } from '../map-changes';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useUpdateStageVariables } from './rest-stages-queries';
import {
  hasRowErrors,
  toVariableRows,
  toVariables,
  validateVariableRows,
  type VariableRow,
} from './stage-form-model';
import { STAGE_TABS } from './stage-tabs';
import { type LoadedStage, StageLoader } from './StageLoader';
import { VariableRowsEditor } from './VariableRowsEditor';

function StageVariablesForm({ apiId, stage }: LoadedStage) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-stages-stage-variables-form');
  const update = useUpdateStageVariables(apiId, stage.name);
  const [rows, setRows] = useState<VariableRow[]>(() => toVariableRows(stage.variables));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateVariableRows(rows);
  const backHref = apigatewayPaths.restStage(apiId, stage.name, STAGE_TABS.variables);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasRowErrors(errors)) return;
    const changes = mapChanges(stage.variables, toVariables(rows));
    if (!changes) {
      navigate(backHref);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated the variables of stage ${stage.name}.`);
        navigate(backHref);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update the stage variables'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Manage stage variables</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(backHref)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description={`Variables of stage ${stage.name}. Mapping templates and integration URIs read them as $stageVariables.<name>.`}
            >
              Stage variables
            </Header>
          }
        >
          <VariableRowsEditor
            rows={rows}
            errors={hasSubmitted ? errors : []}
            onChange={setRows}
            addLabel="Add stage variable"
            empty="No stage variables."
          />
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the console edits stage variables in place on the tab. */
export function StageVariablesPage() {
  return <StageLoader>{(loaded) => <StageVariablesForm {...loaded} />}</StageLoader>;
}
