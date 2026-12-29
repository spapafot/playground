import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../components/InfoLink';
import { useVersions } from '../stepfunctions-queries';
import { type AliasErrors, ALIAS_NAME_RULE, type AliasValues, secondWeight } from './alias-values';

const ROUTE_COLUMNS = 2;

interface VersionFieldProps {
  stateMachineName: string;
  label: string;
  value: string | null;
  onChange: (version: string) => void;
  errorText?: string;
}

function VersionField({ stateMachineName, label, value, onChange, errorText }: VersionFieldProps) {
  const versions = useVersions(stateMachineName);
  return (
    <FormField label="Version" errorText={errorText}>
      <Select
        ariaLabel={label}
        placeholder="Choose a version"
        selectedOption={value === null ? null : { value, label: value }}
        options={(versions.data ?? []).map(({ version, description }) => ({
          value: version,
          label: version,
          description: description || undefined,
        }))}
        statusType={versions.isPending ? 'loading' : versions.error ? 'error' : 'finished'}
        loadingText="Loading versions"
        errorText="The versions could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => {
          if (versions.error) void versions.refetch();
        }}
        empty="No versions. Publish one first."
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

interface AliasFieldsProps {
  stateMachineName: string;
  values: AliasValues;
  onChange: (changes: Partial<AliasValues>) => void;
  isNew: boolean;
  /** Empty until the form was submitted. */
  errors: AliasErrors;
}

/** Built without a capture, with the labels of the AWS guide. */
export function AliasFields({
  stateMachineName,
  values,
  onChange,
  isNew,
  errors,
}: AliasFieldsProps) {
  const rest = secondWeight(values.weight);
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Details</Header>}>
        <SpaceBetween size="l">
          <FormField label="Alias name" constraintText={ALIAS_NAME_RULE} errorText={errors.name}>
            <Input
              value={values.name}
              disabled={!isNew}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            errorText={errors.description}
          >
            <Textarea
              value={values.description}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Routing configuration" />}>
            Routing configuration
          </Header>
        }
      >
        <SpaceBetween size="l">
          <ColumnLayout columns={ROUTE_COLUMNS}>
            <VersionField
              stateMachineName={stateMachineName}
              label="First version"
              value={values.version}
              errorText={errors.version}
              onChange={(version) => onChange({ version })}
            />
            {values.isSplit && (
              <FormField label="Traffic percentage" errorText={errors.weight}>
                <Input
                  value={values.weight}
                  inputMode="numeric"
                  ariaLabel="Traffic percentage of the first version"
                  onChange={({ detail }) => onChange({ weight: detail.value })}
                />
              </FormField>
            )}
          </ColumnLayout>
          <Checkbox
            checked={values.isSplit}
            onChange={({ detail }) => onChange({ isSplit: detail.checked })}
          >
            Split traffic between two versions
          </Checkbox>
          {values.isSplit && (
            <ColumnLayout columns={ROUTE_COLUMNS}>
              <VersionField
                stateMachineName={stateMachineName}
                label="Second version"
                value={values.secondVersion}
                errorText={errors.secondVersion}
                onChange={(secondVersion) => onChange({ secondVersion })}
              />
              <FormField
                label="Traffic percentage"
                constraintText="The rest of the traffic, so that both add up to 100."
              >
                <Input
                  value={rest === null ? '' : String(rest)}
                  readOnly
                  ariaLabel="Traffic percentage of the second version"
                />
              </FormField>
            </ColumnLayout>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
