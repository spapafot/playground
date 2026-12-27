import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../../components/JsonEditor';
import { LambdaFunctionField } from '../../../../components/LambdaFunctionField';
import { nodeTypeLabel } from '../flow-format';
import { ConditionFields } from './ConditionFields';
import { type NodeFieldsProps, withConfiguration } from './node-fields';
import { INPUT_NODE_TYPE, NODE_TYPE_FORMS } from './node-types';
import { NodeInputs, NodeOutputs } from './NodePorts';
import { PromptFields } from './PromptFields';

const CODE_EDITOR_HEIGHT_PX = 160;

/** Null for a type that has inputs and outputs only. */
function renderConfiguration({ node, errorOf, onChange }: NodeFieldsProps) {
  switch (node.type) {
    case 'Prompt':
      return <PromptFields node={node} errorOf={errorOf} onChange={onChange} />;
    case 'Condition':
      return <ConditionFields node={node} errorOf={errorOf} onChange={onChange} />;
    case 'LambdaFunction': {
      const { lambdaArn = '' } = (node.configuration?.lambdaFunction ?? {}) as {
        lambdaArn?: string;
      };
      return (
        <LambdaFunctionField
          value={lambdaArn}
          description="Choose a function or enter its ARN."
          placeholder="Enter function ARN"
          errorText={errorOf(node.key, 'lambdaArn')}
          onChange={(value) =>
            onChange((current) =>
              withConfiguration(current, 'lambdaFunction', { lambdaArn: value }),
            )
          }
        />
      );
    }
    case 'InlineCode': {
      const { code = '' } = (node.configuration?.inlineCode ?? {}) as { code?: string };
      return (
        <FormField
          stretch
          label="Code"
          description="Python 3. The code finds each input in a variable of the same name."
        >
          <JsonEditor
            value={code}
            language="python"
            height={CODE_EDITOR_HEIGHT_PX}
            ariaLabel={`Code of ${node.name}`}
            errorText={errorOf(node.key, 'code')}
            onChange={(value) =>
              onChange((current) => withConfiguration(current, 'inlineCode', { code: value }))
            }
          />
        </FormField>
      );
    }
    default:
      return null;
  }
}

/** Everything about one node. Types that the emulator cannot run keep all but their name. */
export function NodeFields({ node, errorOf, onChange }: NodeFieldsProps) {
  const form = NODE_TYPE_FORMS[node.type];
  const nameError = errorOf(node.key, 'name') ?? errorOf(node.key, 'type');
  return (
    <SpaceBetween size="l">
      {form && <Box color="text-body-secondary">{form.description}</Box>}
      <FormField label="Node name" errorText={nameError}>
        <Input
          value={node.name}
          onChange={({ detail }) => onChange((current) => ({ ...current, name: detail.value }))}
        />
      </FormField>
      {form && renderConfiguration({ node, errorOf, onChange })}
      {form && node.type !== INPUT_NODE_TYPE && (
        <NodeInputs node={node} errorOf={errorOf} onChange={onChange} />
      )}
      {form && node.outputs && node.outputs.length > 0 && (
        <NodeOutputs node={node} onChange={onChange} />
      )}
      {!form && (
        <Alert type="info">
          {`The emulator stores nodes of the type ${nodeTypeLabel(node.type)} but cannot run them, so a test of this flow fails. Edit the settings of this node in the JSON view.`}
        </Alert>
      )}
    </SpaceBetween>
  );
}
