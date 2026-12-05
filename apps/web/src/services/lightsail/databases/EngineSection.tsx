import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import type { DatabaseBlueprint } from '../lightsail-types';
import { defaultBlueprintId } from './create-database-form';
import {
  DATABASE_ENGINES,
  ENGINE_DESCRIPTIONS,
  engineLabel,
  type DatabaseEngine,
} from './databases-format';

const TITLE = 'Pick your database';

interface EngineSectionProps {
  blueprints: readonly DatabaseBlueprint[];
  engine: DatabaseEngine;
  blueprintId: string | null;
  onChange: (engine: DatabaseEngine, blueprintId: string | null) => void;
  errorText?: string;
}

/**
 * "Pick your database": one tile per engine the emulator offers. The console puts a version
 * select inside each tile; here one select under the tiles picks the chosen engine's version.
 */
export function EngineSection({
  blueprints,
  engine,
  blueprintId,
  onChange,
  errorText,
}: EngineSectionProps) {
  const engines = DATABASE_ENGINES.filter((candidate) =>
    blueprints.some((blueprint) => blueprint.engine === candidate),
  );
  const versions = blueprints.filter((blueprint) => blueprint.engine === engine);
  const selected = versions.find((blueprint) => blueprint.blueprintId === blueprintId) ?? null;
  const versionOptions = versions.map((blueprint) => ({
    value: blueprint.blueprintId,
    label: blueprint.engineVersion,
    description: blueprint.engineVersionDescription ?? undefined,
  }));

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Tiles
          ariaLabel="Database engine"
          value={engine}
          onChange={({ detail }) => {
            const nextEngine = detail.value as DatabaseEngine;
            onChange(nextEngine, defaultBlueprintId(blueprints, nextEngine));
          }}
          columns={2}
          items={engines.map((candidate) => ({
            value: candidate,
            label: engineLabel(candidate),
          }))}
        />
        <FormField label={`${engineLabel(engine)} version`} errorText={errorText}>
          <Select
            selectedOption={versionOptions.find((option) => option.value === blueprintId) ?? null}
            onChange={({ detail }) => onChange(engine, detail.selectedOption.value ?? null)}
            options={versionOptions}
            placeholder="Choose a version"
          />
        </FormField>
        {selected && (
          <SpaceBetween size="xs">
            <Box variant="h3">{`${engineLabel(engine)} ${selected.engineVersion}`}</Box>
            <Box variant="p">{ENGINE_DESCRIPTIONS[engine]}</Box>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}
