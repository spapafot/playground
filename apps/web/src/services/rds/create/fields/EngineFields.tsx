import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { isAuroraEngine, SERVED_ENGINES } from '../../rds-format';
import { useEngineVersions } from '../../rds-queries';
import type { ServedEngine } from '../../rds-types';
import { ENGINE_TYPE_LABELS, engineVersionOption } from '../create-format';
import {
  type CreationMethod,
  type DatabaseForm,
  engineDefaults,
  type Template,
  templateDefaults,
} from '../database-form';
import type { FieldProps } from './field-props';

/** "Engine options": the engine tiles of the engines the emulator serves. */
export function EngineOptionsSection({ form, update }: FieldProps) {
  return (
    <Container header={<Header variant="h2">Engine options</Header>}>
      <SpaceBetween size="l">
        <FormField label="Engine type" info={<InfoLink topic="Engine type" />} stretch>
          <Tiles
            ariaLabel="Engine type"
            value={form.engine}
            columns={4}
            items={SERVED_ENGINES.map((engine) => ({
              value: engine,
              label: ENGINE_TYPE_LABELS[engine],
            }))}
            onChange={({ detail }) =>
              update(engineDefaults(detail.value as ServedEngine, form.template))
            }
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

export function CreationMethodSection({ form, update }: FieldProps) {
  return (
    <Container header={<Header variant="h2">Choose a database creation method</Header>}>
      <Tiles
        ariaLabel="Choose a database creation method"
        value={form.creationMethod}
        items={[
          {
            value: 'full',
            label: 'Full configuration',
            description:
              'You set all of the configuration options, including ones for availability, security, backups, and maintenance.',
          },
          {
            value: 'easy',
            label: 'Easy create',
            description:
              'Use recommended best-practice configurations. Some configuration options can be changed after the database is created.',
          },
        ]}
        onChange={({ detail }) => update({ creationMethod: detail.value as CreationMethod })}
      />
    </Container>
  );
}

export function TemplatesSection({ form, update }: FieldProps) {
  const items = [
    {
      value: 'production',
      label: 'Production',
      description: 'Use defaults for high availability and fast, consistent performance.',
    },
    {
      value: 'dev-test',
      label: 'Dev/Test',
      description:
        'This instance is intended for development use outside of a production environment.',
    },
  ];
  if (!isAuroraEngine(form.engine)) {
    items.push({
      value: 'sandbox',
      label: 'Sandbox',
      description:
        'To develop new applications, test existing applications, or gain hands-on experience with Amazon RDS.',
    });
  }
  return (
    <Container
      header={
        <Header variant="h2" description="Choose a sample template to meet your use case.">
          Templates
        </Header>
      }
    >
      <Tiles
        ariaLabel="Templates"
        value={form.template}
        items={items}
        onChange={({ detail }) => update(templateDefaults(form.engine, detail.value as Template))}
      />
    </Container>
  );
}

interface EngineVersionFieldProps extends FieldProps {
  /** The stored settings on a Modify page: its groups come back with its major version. */
  opened?: DatabaseForm;
  /** Modify offers the current version and later ones only. */
  minimumVersion?: string;
  /** Migrate offers only these versions. */
  offered?: readonly string[];
  label?: string;
  description?: string;
}

function compareVersions(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true });
}

/** Picks the engine's default version once the list loads while none is chosen. */
export function useDefaultEngineVersion({ form, update }: Pick<FieldProps, 'form' | 'update'>) {
  const versions = useEngineVersions(form.engine);
  const defaultVersion =
    versions.data?.find((version) => version.isDefault) ?? versions.data?.at(-1);

  useEffect(() => {
    if (form.engineVersion === '' && defaultVersion) {
      update({ engineVersion: defaultVersion.version });
    }
  }, [form.engineVersion, defaultVersion, update]);
  return versions;
}

/** "Engine version": the emulator's versions of the engine, the default tagged. */
export function EngineVersionField({
  form,
  update,
  opened,
  minimumVersion,
  offered,
  label = 'Engine version',
  description,
}: EngineVersionFieldProps) {
  const versions = useDefaultEngineVersion({ form, update });
  const listed = (versions.data ?? []).filter(
    ({ version }) =>
      (!minimumVersion || compareVersions(version, minimumVersion) >= 0) &&
      (!offered || offered.includes(version)),
  );
  const options = listed.map(engineVersionOption);

  const aurora = isAuroraEngine(form.engine);
  return (
    <FormField
      label={label}
      controlId="rds-engine-version"
      info={aurora ? undefined : <InfoLink topic="Engine version" />}
      description={
        description ??
        (aurora
          ? 'View the engine versions based on your selected database and cluster scalability type.'
          : 'View the engine versions that support the following database features.')
      }
    >
      <Select
        controlId="rds-engine-version"
        filteringType="auto"
        options={options}
        selectedOption={options.find((option) => option.value === form.engineVersion) ?? null}
        placeholder="Choose an engine version"
        empty="No engine versions found"
        onChange={({ detail }) => {
          const next = detail.selectedOption.value ?? '';
          const familyOf = (value: string) =>
            versions.data?.find((version) => version.version === value)?.parameterGroupFamily;
          // The groups belong to the version's family and major version
          if (familyOf(next) === familyOf(form.engineVersion)) {
            update({ engineVersion: next });
            return;
          }
          const isBack = opened && familyOf(next) === familyOf(opened.engineVersion);
          update({
            engineVersion: next,
            parameterGroupName: isBack ? opened.parameterGroupName : '',
            clusterParameterGroupName: isBack ? opened.clusterParameterGroupName : '',
            optionGroupName: isBack ? opened.optionGroupName : '',
          });
        }}
        {...lookupStatusProps(versions, 'Loading engine versions')}
      />
    </FormField>
  );
}
