import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import type { ResponseBody } from '../waf-types';
import type { ActionDraft, ActionErrors, HeaderDraft } from './action-draft';
import { ACTION_LABELS } from './action-draft';

const NO_BODY = { value: '', label: 'None' };

interface CustomActionFieldsProps {
  draft: ActionDraft;
  /** Undefined until the first try to save. */
  errors: ActionErrors | undefined;
  /** The custom response bodies of the web ACL or rule group. */
  responseBodies: Readonly<Record<string, ResponseBody>>;
  onChange: (draft: ActionDraft) => void;
}

/** The own response of a block, or the headers that the other actions add to the request. */
export function CustomActionFields({
  draft,
  errors,
  responseBodies,
  onChange,
}: CustomActionFieldsProps) {
  const isBlock = draft.type === 'Block';
  const bodyOptions = [
    NO_BODY,
    ...Object.keys(responseBodies)
      .sort()
      .map((name) => ({ value: name, label: name })),
  ];
  const change = (changes: Partial<ActionDraft>) => onChange({ ...draft, ...changes });

  function changeHeader(changedIndex: number, changes: Partial<HeaderDraft>): void {
    change({
      headers: draft.headers.map((header, index) =>
        index === changedIndex ? { ...header, ...changes } : header,
      ),
    });
  }

  return (
    <SpaceBetween size="m">
      <Box color="text-body-secondary" fontSize="body-s">
        {isBlock
          ? 'With the Block action, you can send a custom response to the web request.'
          : `With the ${ACTION_LABELS[draft.type]} action, you can add headers to the web request.`}
      </Box>
      <Checkbox
        checked={draft.isCustomized}
        onChange={({ detail }) => change({ isCustomized: detail.checked })}
      >
        Enable
      </Checkbox>
      {draft.isCustomized && isBlock && (
        <SpaceBetween size="m">
          <FormField
            label="Response code"
            constraintText="An HTTP status code from 200 to 599."
            errorText={errors?.responseCode}
          >
            <Input
              value={draft.responseCode}
              inputMode="numeric"
              onChange={({ detail }) => change({ responseCode: detail.value })}
            />
          </FormField>
          <FormField
            label="Response body"
            description="One of the custom response bodies. Create them in their own panel first."
          >
            <Select
              selectedOption={
                bodyOptions.find(({ value }) => value === draft.responseBody) ?? {
                  value: draft.responseBody,
                  label: draft.responseBody,
                }
              }
              options={bodyOptions}
              onChange={({ detail }) => change({ responseBody: detail.selectedOption.value ?? '' })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {draft.isCustomized && (
        <FieldGroup
          label={isBlock ? 'Response headers' : 'Request headers'}
          description={
            isBlock
              ? undefined
              : 'AWS WAF puts x-amzn-waf- in front of the names, so that they do not replace a header of the client.'
          }
          errorText={errors?.headers}
        >
          <AttributeEditor
            items={draft.headers}
            empty="No headers"
            addButtonText="Add header"
            removeButtonText="Remove"
            definition={[
              {
                label: 'Name',
                control: ({ name }, index) => (
                  <Input
                    value={name}
                    ariaLabel={`Header name ${index + 1}`}
                    onChange={({ detail }) => changeHeader(index, { name: detail.value })}
                  />
                ),
                errorText: (_header, index) => errors?.headerNames[index],
              },
              {
                label: 'Value',
                control: ({ value }, index) => (
                  <Input
                    value={value}
                    ariaLabel={`Header value ${index + 1}`}
                    onChange={({ detail }) => changeHeader(index, { value: detail.value })}
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              change({ headers: [...draft.headers, { name: '', value: '' }] })
            }
            onRemoveButtonClick={({ detail }) =>
              change({
                headers: draft.headers.filter((_header, index) => index !== detail.itemIndex),
              })
            }
          />
        </FieldGroup>
      )}
    </SpaceBetween>
  );
}
