import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../components/JsonBlock';
import { LOG_FIELDS, toLogFormat, TRANSIT_GATEWAY_LOG_FIELDS } from './flow-log-fields';
import { defaultLogFields, type FlowLogDraft } from './flow-log-form';

const DEFAULT_FORMAT = 'default';
const CUSTOM_FORMAT = 'custom';
const TOKEN_LIMIT = 8;
const FIELDS_CONTROL_ID = 'flow-log-fields';

interface LogRecordFormatContainerProps {
  draft: FlowLogDraft;
  isTransitGateway: boolean;
  errorText?: string;
  onChange: (changes: Partial<FlowLogDraft>) => void;
}

/** "Log record format": the default fields, or a choice of them in the order they are picked. */
export function LogRecordFormatContainer({
  draft,
  isTransitGateway,
  errorText,
  onChange,
}: LogRecordFormatContainerProps) {
  const { isCustomFormat, fields } = draft;
  const allFields = isTransitGateway ? TRANSIT_GATEWAY_LOG_FIELDS : LOG_FIELDS;
  return (
    <Container
      header={
        <Header variant="h2" description="The fields of each flow log record.">
          Log record format
        </Header>
      }
    >
      <SpaceBetween size="l">
        <RadioGroup
          ariaLabel="Log record format"
          value={isCustomFormat ? CUSTOM_FORMAT : DEFAULT_FORMAT}
          items={[
            { value: DEFAULT_FORMAT, label: 'AWS default format' },
            { value: CUSTOM_FORMAT, label: 'Custom format' },
          ]}
          onChange={({ detail }) => onChange({ isCustomFormat: detail.value === CUSTOM_FORMAT })}
        />
        {isCustomFormat && (
          <FormField
            label="Log fields"
            description="The records have the fields in the order you choose them."
            controlId={FIELDS_CONTROL_ID}
            errorText={errorText}
          >
            <Multiselect
              controlId={FIELDS_CONTROL_ID}
              placeholder="Select log fields"
              filteringType="auto"
              tokenLimit={TOKEN_LIMIT}
              i18nStrings={{ tokenLimitShowMore: 'Show more', tokenLimitShowFewer: 'Show fewer' }}
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              options={allFields.map((field) => ({ value: field, label: field }))}
              selectedOptions={fields.map((field) => ({ value: field, label: field }))}
              onChange={({ detail }) =>
                onChange({
                  fields: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
        )}
        <FormField label="Format preview">
          <JsonBlock
            text={toLogFormat(isCustomFormat ? fields : defaultLogFields(isTransitGateway))}
            label="Format preview"
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
