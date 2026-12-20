import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  toSelectorRows,
  toSelectors,
  tooManySelectors,
  validateSelectorRows,
  type SelectorRow,
} from './otel-enrichment-form';
import { useSetOTelEnrichment } from './telemetry-queries';
import type { OTelEnrichment } from './telemetry-types';

interface SelectorEditorProps {
  label: string;
  description: string;
  rows: SelectorRow[];
  errors: (string | null)[];
  onChange: (rows: SelectorRow[]) => void;
}

function SelectorEditor({ label, description, rows, errors, onChange }: SelectorEditorProps) {
  return (
    <FormField label={label} description={description} stretch>
      <AttributeEditor<SelectorRow>
        items={rows}
        addButtonText="Add namespace"
        removeButtonText="Remove"
        empty="No namespaces."
        onAddButtonClick={() => onChange([...rows, { namespace: '', metricNames: '' }])}
        onRemoveButtonClick={({ detail }) =>
          onChange(rows.filter((_, index) => index !== detail.itemIndex))
        }
        definition={[
          {
            label: 'Namespace',
            control: (row, index) => (
              <Input
                value={row.namespace}
                placeholder="AWS/EC2"
                ariaLabel={`${label} namespace ${index + 1}`}
                onChange={({ detail }) =>
                  onChange(
                    rows.map((item, at) =>
                      at === index ? { ...item, namespace: detail.value } : item,
                    ),
                  )
                }
              />
            ),
            errorText: (_row, index) => errors[index] ?? undefined,
          },
          {
            label: 'Metric names - optional',
            control: (row, index) => (
              <Input
                value={row.metricNames}
                placeholder="CPUUtilization, NetworkIn"
                ariaLabel={`${label} metric names ${index + 1}`}
                onChange={({ detail }) =>
                  onChange(
                    rows.map((item, at) =>
                      at === index ? { ...item, metricNames: detail.value } : item,
                    ),
                  )
                }
              />
            ),
          },
        ]}
      />
    </FormField>
  );
}

interface OTelEnrichmentModalProps {
  current: OTelEnrichment;
  onDismiss: () => void;
}

/** Turns OTel enrichment on, or changes its settings while it runs. */
export function OTelEnrichmentModal({ current, onDismiss }: OTelEnrichmentModalProps) {
  const isRunning = current.status === 'Running';
  const setEnrichment = useSetOTelEnrichment();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [enableTagEnrichment, setEnableTagEnrichment] = useState(
    isRunning ? current.enableTagEnrichment : true,
  );
  const [include, setInclude] = useState(() => toSelectorRows(current.includeFilters));
  const [exclude, setExclude] = useState(() => toSelectorRows(current.excludeFilters));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const includeErrors = hasSubmitted ? validateSelectorRows(include) : [];
  const excludeErrors = hasSubmitted ? validateSelectorRows(exclude) : [];
  const countError = hasSubmitted ? tooManySelectors(include, exclude) : null;

  function save(): void {
    setHasSubmitted(true);
    const rowErrors = [...validateSelectorRows(include), ...validateSelectorRows(exclude)];
    if (rowErrors.some((error) => error !== null) || tooManySelectors(include, exclude)) return;
    setEnrichment.mutate(
      {
        running: true,
        enableTagEnrichment,
        includeFilters: toSelectors(include),
        excludeFilters: toSelectors(exclude),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: isRunning ? 'OTel enrichment was updated.' : 'OTel enrichment was turned on.',
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to turn on OTel enrichment'),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header={isRunning ? 'Edit OTel enrichment' : 'Turn on OTel enrichment'}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setEnrichment.isPending} onClick={save}>
              {isRunning ? 'Save changes' : 'Turn on'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={enableTagEnrichment}
          onChange={({ detail }) => setEnableTagEnrichment(detail.checked)}
          description="Adds the resource's tags to its metrics as labels. Without it, metrics get the resource ARN only."
        >
          Include resource tag labels
        </Checkbox>
        <SelectorEditor
          label="Include namespaces - optional"
          description="Only these namespaces are enriched. Without any, every supported namespace is."
          rows={include}
          errors={includeErrors}
          onChange={setInclude}
        />
        <SelectorEditor
          label="Exclude namespaces - optional"
          description="These namespaces and metrics are never enriched, even when included above."
          rows={exclude}
          errors={excludeErrors}
          onChange={setExclude}
        />
        {countError !== null && <Box color="text-status-error">{countError}</Box>}
      </SpaceBetween>
    </Modal>
  );
}
