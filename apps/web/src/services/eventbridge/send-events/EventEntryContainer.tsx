import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import type { EventEntryDraft, EventEntryErrors } from './send-events-model';

const DETAIL_EDITOR_HEIGHT_PX = 200;

interface EventEntryContainerProps {
  entry: EventEntryDraft;
  entryNumber: number;
  errors: EventEntryErrors;
  eventBusNames: string[];
  isLoadingEventBuses: boolean;
  canRemove: boolean;
  onChange: (changes: Partial<EventEntryDraft>) => void;
  onRemove: () => void;
}

function toOption(eventBusName: string): SelectProps.Option {
  return { label: eventBusName, value: eventBusName };
}

export function EventEntryContainer({
  entry,
  entryNumber,
  errors,
  eventBusNames,
  isLoadingEventBuses,
  canRemove,
  onChange,
  onRemove,
}: EventEntryContainerProps) {
  // The chosen bus stays selectable while the list is loading or after it was deleted
  const optionNames = eventBusNames.includes(entry.eventBusName)
    ? eventBusNames
    : [entry.eventBusName, ...eventBusNames].filter(Boolean);

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            canRemove && (
              <Button
                formAction="none"
                ariaLabel={`Remove event entry ${entryNumber}`}
                onClick={onRemove}
              >
                Remove
              </Button>
            )
          }
        >
          Event entry {entryNumber}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Event bus" errorText={errors.eventBusName}>
          <Select
            selectedOption={entry.eventBusName ? toOption(entry.eventBusName) : null}
            options={optionNames.map(toOption)}
            statusType={isLoadingEventBuses ? 'loading' : 'finished'}
            loadingText="Loading event buses"
            placeholder="Choose an event bus"
            ariaLabel={`Event bus ${entryNumber}`}
            onChange={({ detail }) => onChange({ eventBusName: detail.selectedOption.value ?? '' })}
          />
        </FormField>
        <FormField
          label="Event source"
          constraintText={'The source of the event. It can\'t start with "aws.".'}
          errorText={errors.source}
        >
          <Input
            value={entry.source}
            placeholder="my.application"
            ariaLabel={`Event source ${entryNumber}`}
            ariaRequired
            onChange={({ detail }) => onChange({ source: detail.value })}
          />
        </FormField>
        <FormField
          label="Detail type"
          constraintText="A free-form string that identifies the kind of event."
          errorText={errors.detailType}
        >
          <Input
            value={entry.detailType}
            placeholder="MyDetailType"
            ariaLabel={`Detail type ${entryNumber}`}
            ariaRequired
            onChange={({ detail }) => onChange({ detailType: detail.value })}
          />
        </FormField>
        <FormField label="Event detail" constraintText="A JSON object with the event data." stretch>
          <JsonEditor
            value={entry.detail}
            ariaLabel={`Event detail ${entryNumber}`}
            height={DETAIL_EDITOR_HEIGHT_PX}
            errorText={errors.detail}
            onChange={(detail) => onChange({ detail })}
          />
        </FormField>
        <FormField
          label={
            <>
              Resources - <i>optional</i>
            </>
          }
          description="ARNs of the resources the event concerns."
          stretch
        >
          <AttributeEditor
            items={entry.resources}
            addButtonText="Add resource"
            removeButtonText="Remove"
            empty="No resources"
            definition={[
              {
                label: 'Resource ARN',
                control: (resource, index) => (
                  <Input
                    value={resource}
                    placeholder="arn:aws:..."
                    ariaLabel={`Resource ARN ${index + 1} of event entry ${entryNumber}`}
                    onChange={({ detail }) =>
                      onChange({
                        resources: entry.resources.map((current, resourceIndex) =>
                          resourceIndex === index ? detail.value : current,
                        ),
                      })
                    }
                  />
                ),
                errorText: (_resource, index) => errors.resources[index],
              },
            ]}
            onAddButtonClick={() => onChange({ resources: [...entry.resources, ''] })}
            onRemoveButtonClick={({ detail }) =>
              onChange({
                resources: entry.resources.filter((_resource, index) => index !== detail.itemIndex),
              })
            }
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
