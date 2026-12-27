import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  ALLOWED_METHOD_OPTIONS,
  CACHED_METHOD_OPTIONS,
  type CacheSettingsDraft,
  type CachingDraft,
  type CachingDraftErrors,
  FORWARD_OPTIONS,
  FORWARDABLE_HEADERS,
} from '../distribution-cache-model';
import type { CacheBehavior, ForwardOption } from '../networking-types';

const PATH_BEHAVIOR_OPTIONS: { value: CacheBehavior; label: string }[] = [
  { value: 'cache', label: 'Cache' },
  { value: 'dont-cache', label: "Don't cache" },
];
const MAX_PER_PATH_ROWS = 50;

interface CachingFieldsProps {
  draft: CachingDraft;
  onChange: (draft: CachingDraft) => void;
  /** Null until the form is submitted. */
  errors: CachingDraftErrors | null;
}

interface TtlFieldProps {
  label: string;
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

function TtlField({ label, value, errorText, onChange }: TtlFieldProps) {
  return (
    <FormField label={label} errorText={errorText}>
      <Input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
        ariaLabel={label}
      />
    </FormField>
  );
}

function SettingsFields({
  settings,
  onChange,
  errors,
}: {
  settings: CacheSettingsDraft;
  onChange: (settings: CacheSettingsDraft) => void;
  errors: CachingDraftErrors | null;
}) {
  const change = (patch: Partial<CacheSettingsDraft>) => onChange({ ...settings, ...patch });
  const forwardOption = (value: ForwardOption) =>
    FORWARD_OPTIONS.find((option) => option.value === value) ?? null;

  return (
    <SpaceBetween size="l">
      <ColumnLayout columns={3}>
        <TtlField
          label="Default TTL (seconds)"
          value={settings.defaultTtl}
          errorText={errors?.defaultTtl}
          onChange={(defaultTtl) => change({ defaultTtl })}
        />
        <TtlField
          label="Minimum TTL (seconds)"
          value={settings.minimumTtl}
          errorText={errors?.minimumTtl}
          onChange={(minimumTtl) => change({ minimumTtl })}
        />
        <TtlField
          label="Maximum TTL (seconds)"
          value={settings.maximumTtl}
          errorText={errors?.maximumTtl}
          onChange={(maximumTtl) => change({ maximumTtl })}
        />
      </ColumnLayout>
      <ColumnLayout columns={2}>
        <FormField label="Allowed HTTP methods">
          <Select
            selectedOption={
              ALLOWED_METHOD_OPTIONS.find((option) => option.value === settings.allowedMethods) ??
              null
            }
            onChange={({ detail }) =>
              change({ allowedMethods: detail.selectedOption.value ?? 'GET,HEAD' })
            }
            options={ALLOWED_METHOD_OPTIONS.map((option) => ({ ...option }))}
            ariaLabel="Allowed HTTP methods"
          />
        </FormField>
        <FormField label="Cached HTTP methods">
          <Select
            selectedOption={
              CACHED_METHOD_OPTIONS.find((option) => option.value === settings.cachedMethods) ??
              null
            }
            onChange={({ detail }) =>
              change({ cachedMethods: detail.selectedOption.value ?? 'GET,HEAD' })
            }
            options={CACHED_METHOD_OPTIONS.map((option) => ({ ...option }))}
            ariaLabel="Cached HTTP methods"
          />
        </FormField>
      </ColumnLayout>
      <ColumnLayout columns={2}>
        <FormField label="Forward cookies">
          <Select
            selectedOption={forwardOption(settings.cookies)}
            onChange={({ detail }) =>
              change({ cookies: (detail.selectedOption.value ?? 'none') as ForwardOption })
            }
            options={[...FORWARD_OPTIONS]}
            ariaLabel="Forward cookies"
          />
        </FormField>
        {settings.cookies === 'allow-list' && (
          <FormField
            label="Cookie names"
            constraintText="Separate names with commas."
            errorText={errors?.cookieNames}
          >
            <Input
              value={settings.cookieNames}
              onChange={({ detail }) => change({ cookieNames: detail.value })}
              placeholder="session, cart"
              ariaLabel="Cookie names"
            />
          </FormField>
        )}
      </ColumnLayout>
      <ColumnLayout columns={2}>
        <FormField label="Forward headers">
          <Select
            selectedOption={forwardOption(settings.headers)}
            onChange={({ detail }) =>
              change({ headers: (detail.selectedOption.value ?? 'none') as ForwardOption })
            }
            options={[...FORWARD_OPTIONS]}
            ariaLabel="Forward headers"
          />
        </FormField>
        {settings.headers === 'allow-list' && (
          <FormField label="Headers" errorText={errors?.headerNames}>
            <Multiselect
              selectedOptions={settings.headerNames.map((header) => ({
                value: header,
                label: header,
              }))}
              onChange={({ detail }) =>
                change({
                  headerNames: detail.selectedOptions
                    .map((option) => option.value ?? '')
                    .filter(Boolean),
                })
              }
              options={FORWARDABLE_HEADERS.map((header) => ({ value: header, label: header }))}
              placeholder="Choose headers"
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              ariaLabel="Headers"
            />
          </FormField>
        )}
      </ColumnLayout>
      <ColumnLayout columns={2}>
        <FormField label="Query strings">
          <Checkbox
            checked={settings.forwardQueryStrings}
            onChange={({ detail }) => change({ forwardQueryStrings: detail.checked })}
          >
            Forward query strings
          </Checkbox>
        </FormField>
        {settings.forwardQueryStrings && (
          <FormField
            label="Query string names - optional"
            constraintText="Separate names with commas. Leave empty to forward every query string."
          >
            <Input
              value={settings.queryStringNames}
              onChange={({ detail }) => change({ queryStringNames: detail.value })}
              placeholder="page, sort"
              ariaLabel="Query string names"
            />
          </FormField>
        )}
      </ColumnLayout>
    </SpaceBetween>
  );
}

/**
 * The cache settings and the directory and file overrides of a distribution (built without a
 * capture), shared by the create form and the Caching tab.
 */
export function CachingFields({ draft, onChange, errors }: CachingFieldsProps) {
  return (
    <SpaceBetween size="l">
      <ExpandableSection headerText="Cache settings" variant="footer">
        <SettingsFields
          settings={draft.settings}
          onChange={(settings) => onChange({ ...draft, settings })}
          errors={errors}
        />
      </ExpandableSection>
      <FormField
        label="Directory and file overrides - optional"
        description="Cache or don't cache a folder (images/*), a file (index.html) or a file type (*.css), whatever the default behavior is."
        stretch
      >
        <AttributeEditor
          items={draft.perPath}
          onAddButtonClick={() =>
            onChange({ ...draft, perPath: [...draft.perPath, { path: '', behavior: 'cache' }] })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              ...draft,
              perPath: draft.perPath.filter((_row, index) => index !== detail.itemIndex),
            })
          }
          addButtonText="Add override"
          removeButtonText="Remove"
          disableAddButton={draft.perPath.length >= MAX_PER_PATH_ROWS}
          empty="No overrides."
          definition={[
            {
              label: 'Path',
              errorText: (_row, index) => errors?.perPath[index] ?? null,
              control: (row, index) => (
                <Input
                  value={row.path}
                  onChange={({ detail }) =>
                    onChange({
                      ...draft,
                      perPath: draft.perPath.map((current, currentIndex) =>
                        currentIndex === index ? { ...current, path: detail.value } : current,
                      ),
                    })
                  }
                  placeholder="images/*"
                  ariaLabel={`Path ${index + 1}`}
                />
              ),
            },
            {
              label: 'Behavior',
              control: (row, index) => (
                <Select
                  selectedOption={
                    PATH_BEHAVIOR_OPTIONS.find((option) => option.value === row.behavior) ?? null
                  }
                  onChange={({ detail }) =>
                    onChange({
                      ...draft,
                      perPath: draft.perPath.map((current, currentIndex) =>
                        currentIndex === index
                          ? {
                              ...current,
                              behavior: (detail.selectedOption.value ?? 'cache') as CacheBehavior,
                            }
                          : current,
                      ),
                    })
                  }
                  options={PATH_BEHAVIOR_OPTIONS}
                  ariaLabel={`Behavior ${index + 1}`}
                />
              ),
            },
          ]}
        />
      </FormField>
    </SpaceBetween>
  );
}
