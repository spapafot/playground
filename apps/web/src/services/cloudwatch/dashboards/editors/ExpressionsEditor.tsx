import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { describeMetric } from '../../metrics/metrics-model';
import type { ExpressionDraft, MetricWidgetDraft } from '../widget-builders';
import { nextExpressionId, type ExpressionErrors } from './metric-widget-draft';

const EXPRESSIONS_DESCRIPTION =
  "Metric math (m1 * 100 / m2), SEARCH('{AWS/Lambda,FunctionName} Errors', 'Sum', 300) or a " +
  'Metrics Insights query (SELECT AVG(Duration) FROM SCHEMA("AWS/Lambda", FunctionName)).';

interface ExpressionsEditorProps {
  draft: MetricWidgetDraft;
  errors: readonly ExpressionErrors[];
  onChange: (expressions: ExpressionDraft[]) => void;
}

/** Rows of metric math, SEARCH() or Metrics Insights SQL, each with its own id and label. */
export function ExpressionsEditor({ draft, errors, onChange }: ExpressionsEditorProps) {
  const update = (index: number, change: Partial<ExpressionDraft>) =>
    onChange(
      draft.expressions.map((expression, itemIndex) =>
        itemIndex === index ? { ...expression, ...change } : expression,
      ),
    );

  return (
    <SpaceBetween size="s">
      <Header variant="h3" description={EXPRESSIONS_DESCRIPTION}>
        Expressions
      </Header>
      {draft.rows.length > 0 && (
        <Box variant="small" color="text-body-secondary">
          {`Metric ids: ${draft.rows.map((row) => `${row.id} = ${describeMetric(row.metric)}`).join('; ')}`}
        </Box>
      )}
      <AttributeEditor
        items={draft.expressions}
        addButtonText="Add expression"
        removeButtonText="Remove"
        empty="No expressions."
        onAddButtonClick={() =>
          onChange([
            ...draft.expressions,
            { id: nextExpressionId(draft), expression: '', label: '' },
          ])
        }
        onRemoveButtonClick={({ detail }) =>
          onChange(draft.expressions.filter((_, index) => index !== detail.itemIndex))
        }
        gridLayout={[{ rows: [[1, 4, 2]] }]}
        definition={[
          {
            label: 'Id',
            control: (expression, index) => (
              <Input
                value={expression.id}
                ariaLabel={`Id of expression ${index + 1}`}
                onChange={({ detail }) => update(index, { id: detail.value })}
              />
            ),
            errorText: (_, index) => errors[index]?.id,
          },
          {
            label: 'Expression',
            control: (expression, index) => (
              <Input
                value={expression.expression}
                ariaLabel={`Expression ${index + 1}`}
                placeholder="m1 + m2"
                onChange={({ detail }) => update(index, { expression: detail.value })}
              />
            ),
            errorText: (_, index) => errors[index]?.expression,
          },
          {
            label: 'Label',
            control: (expression, index) => (
              <Input
                value={expression.label}
                ariaLabel={`Label of expression ${index + 1}`}
                onChange={({ detail }) => update(index, { label: detail.value })}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}
