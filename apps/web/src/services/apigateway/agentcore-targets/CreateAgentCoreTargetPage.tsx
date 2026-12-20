import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { ApiStageFields } from '../usage-plans/ApiStageSelects';
import {
  createInitialValues,
  hasFormErrors,
  type TargetFormValues,
  toCreateInput,
  validateTargetForm,
} from './agentcore-target-model';
import {
  useAgentCoreGateways,
  useAgentCoreTargets,
  useCreateAgentCoreTarget,
} from './agentcore-targets-queries';
import { ToolFiltersEditor } from './ToolFiltersEditor';

// Linked by path only, so this service does not import the AgentCore pages
const AGENTCORE_GATEWAYS_PATH = '/bedrock-agentcore/gateways';

/** Built without a capture: adds a REST API stage to an AgentCore gateway as a target. */
export function CreateAgentCoreTargetPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const gateways = useAgentCoreGateways();
  const targets = useAgentCoreTargets();
  const createTarget = useCreateAgentCoreTarget();
  const [values, setValues] = useState<TargetFormValues>(createInitialValues);
  const [showErrors, setShowErrors] = useState(false);
  const takenNames = (targets.data ?? [])
    .filter((target) => target.gatewayId === values.gatewayId)
    .map((target) => target.name);
  const errors = validateTargetForm(values, takenNames);
  const shownErrors = showErrors ? errors : { filterRows: [] };
  const gatewayOptions = (gateways.data ?? []).map((gateway) => ({
    value: gateway.id,
    label: gateway.name,
    description: gateway.id,
  }));

  function change(changes: Partial<TargetFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    setShowErrors(true);
    if (hasFormErrors(errors)) return;
    const input = toCreateInput(values);
    createTarget.mutate(input, {
      onSuccess: (target) => {
        notify({ type: 'success', content: `Successfully created target ${target.name}.` });
        navigate(apigatewayPaths.agentCoreTargets);
      },
      onError: (error) => reportError(error, `Failed to create target ${input.name}`),
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Form
        header={
          <Header
            variant="h1"
            description="An AgentCore gateway offers the stage's methods to agents as MCP tools."
          >
            Create AgentCore target
          </Header>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              formAction="none"
              variant="link"
              onClick={() => navigate(apigatewayPaths.agentCoreTargets)}
            >
              Cancel
            </Button>
            <Button variant="primary" loading={createTarget.isPending}>
              Create target
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          {gateways.data?.length === 0 && (
            <Alert type="info" header="No AgentCore gateways">
              Create a gateway in{' '}
              <RouterLink href={AGENTCORE_GATEWAYS_PATH}>Bedrock AgentCore</RouterLink> first.
            </Alert>
          )}
          <Container header={<Header variant="h2">Target details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Gateway" errorText={shownErrors.gatewayId}>
                <Select
                  selectedOption={
                    gatewayOptions.find((option) => option.value === values.gatewayId) ?? null
                  }
                  options={gatewayOptions}
                  placeholder="Choose a gateway"
                  statusType={gateways.isPending ? 'loading' : 'finished'}
                  empty="No gateways"
                  onChange={({ detail }) =>
                    change({ gatewayId: detail.selectedOption.value ?? null })
                  }
                />
              </FormField>
              <FormField
                label="Target name"
                constraintText="Letters and numbers, with single hyphens between them."
                errorText={shownErrors.name}
              >
                <Input
                  value={values.name}
                  placeholder="pets-tools"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <span>
                    Description <i>- optional</i>
                  </span>
                }
                errorText={shownErrors.description}
              >
                <Input
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" description="The gateway calls the stage with its own role.">
                REST API stage
              </Header>
            }
          >
            <ApiStageFields
              apiId={values.restApiId}
              stage={values.stage}
              apiError={shownErrors.restApiId}
              stageError={shownErrors.stage}
              onChange={({ apiId, stage }) => change({ restApiId: apiId, stage })}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Each filter offers the methods of matching paths as tools. A path ending in /* matches everything under it."
              >
                Tool filters
              </Header>
            }
          >
            <SpaceBetween size="s">
              {shownErrors.toolFilters && <Alert type="error">{shownErrors.toolFilters}</Alert>}
              <ToolFiltersEditor
                filters={values.toolFilters}
                errors={shownErrors.filterRows}
                onChange={(toolFilters) => change({ toolFilters })}
              />
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
