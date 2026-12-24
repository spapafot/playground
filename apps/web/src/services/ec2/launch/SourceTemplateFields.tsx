import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../components/network-select-status';
import {
  useLaunchTemplate,
  useLaunchTemplates,
} from '../launch-templates/launch-templates-queries';
import type { LaunchTemplateDetail } from '../launch-templates/launch-templates-types';

export interface SourceTemplateSelection {
  launchTemplateId: string | null;
  /** A version number; the template's default when it is chosen. */
  version: string | null;
}

interface SourceTemplateFieldsProps {
  value: SourceTemplateSelection;
  onChange: (value: SourceTemplateSelection) => void;
  templateLabel: string;
  /** Create version: the template is given, only its version is chosen. */
  hideTemplateSelect?: boolean;
  templateError?: string;
  versionError?: string;
}

export function versionLabel(versionNumber: number, isDefault: boolean): string {
  return isDefault ? `${versionNumber} (Default)` : String(versionNumber);
}

export function versionOptions(template: LaunchTemplateDetail | undefined): SelectProps.Option[] {
  return (template?.versions ?? []).map((version) => ({
    value: String(version.versionNumber),
    label: versionLabel(version.versionNumber, version.defaultVersion),
    description: version.versionDescription ?? undefined,
  }));
}

/** The template and version selects that fill a form from an existing template version. */
export function SourceTemplateFields({
  value,
  onChange,
  templateLabel,
  hideTemplateSelect = false,
  templateError,
  versionError,
}: SourceTemplateFieldsProps) {
  const templates = useLaunchTemplates();
  const template = useLaunchTemplate(value.launchTemplateId ?? '');
  const templateOptions = (templates.data ?? []).map((item) => ({
    value: item.launchTemplateId,
    label: item.launchTemplateName,
    tags: [item.launchTemplateId],
  }));
  const versions = versionOptions(template.data);

  return (
    <SpaceBetween size="l">
      {!hideTemplateSelect && (
        <FormField
          label={templateLabel}
          info={<InfoLink topic={templateLabel} />}
          controlId="source-template"
          errorText={templateError}
          secondaryControl={
            <Button
              iconName="refresh"
              ariaLabel="Refresh launch template name"
              formAction="none"
              onClick={() => void templates.refetch()}
            />
          }
        >
          <Select
            controlId="source-template"
            placeholder="Select a launch template"
            filteringType="auto"
            empty="No launch templates found"
            options={templateOptions}
            invalid={Boolean(templateError)}
            selectedOption={
              templateOptions.find((option) => option.value === value.launchTemplateId) ?? null
            }
            onChange={({ detail }) =>
              onChange({ launchTemplateId: detail.selectedOption.value ?? null, version: null })
            }
            {...lookupStatusProps(templates, 'Loading launch templates')}
          />
        </FormField>
      )}
      {value.launchTemplateId && (
        <FormField
          label="Source template version"
          controlId="source-template-version"
          errorText={versionError}
        >
          <Select
            controlId="source-template-version"
            placeholder="Select a version"
            options={versions}
            invalid={Boolean(versionError)}
            selectedOption={versions.find((option) => option.value === value.version) ?? null}
            onChange={({ detail }) =>
              onChange({ ...value, version: detail.selectedOption.value ?? null })
            }
            {...lookupStatusProps(template, 'Loading versions')}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
