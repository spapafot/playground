import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { MetricGroup } from '../evaluation-options';

interface MetricGroupFieldsProps {
  group: MetricGroup;
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  /** A checkbox that chooses the whole group, instead of a plain heading. */
  hasGroupCheckboxes?: boolean;
}

function MetricGroupFields({
  group,
  selected,
  onChange,
  hasGroupCheckboxes = false,
}: MetricGroupFieldsProps) {
  const names = group.metrics.map(({ value }) => value);
  const chosenCount = names.filter((name) => selected.includes(name)).length;

  function toggle(changedNames: readonly string[], isChecked: boolean): void {
    const others = selected.filter((name) => !changedNames.includes(name));
    onChange(isChecked ? [...others, ...changedNames] : others);
  }

  const metrics = (
    <ColumnLayout columns={2}>
      {group.metrics.map(({ value, label, description }) => (
        <Checkbox
          key={value}
          checked={selected.includes(value)}
          description={description}
          onChange={({ detail }) => toggle([value], detail.checked)}
        >
          {label}
        </Checkbox>
      ))}
    </ColumnLayout>
  );
  if (!hasGroupCheckboxes) {
    return (
      <SpaceBetween size="s">
        <Header
          variant="h3"
          counter={`(${chosenCount}/${names.length})`}
          description={group.description}
        >
          {group.title}
        </Header>
        {metrics}
      </SpaceBetween>
    );
  }
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={chosenCount === names.length}
        indeterminate={chosenCount > 0 && chosenCount < names.length}
        description={group.description}
        onChange={({ detail }) => toggle(names, detail.checked)}
      >
        <Box variant="span" fontWeight="bold">
          {group.title}
        </Box>{' '}
        <Box variant="span" color="text-body-secondary">
          ({chosenCount}/{names.length})
        </Box>
      </Checkbox>
      <Box padding={{ left: 'xl' }}>{metrics}</Box>
    </SpaceBetween>
  );
}

interface MetricsContainerProps extends Omit<MetricGroupFieldsProps, 'group'> {
  groups: readonly MetricGroup[];
  description: string;
  errorText?: string;
}

/** The built-in metrics that an evaluator model computes, in their groups. */
export function MetricsContainer({
  groups,
  description,
  selected,
  errorText,
  onChange,
  hasGroupCheckboxes,
}: MetricsContainerProps) {
  const metricCount = groups.reduce((sum, { metrics }) => sum + metrics.length, 0);
  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${selected.length}/${metricCount})`}
          description={description}
        >
          Metrics
        </Header>
      }
    >
      <SpaceBetween size="l">
        {errorText && <Alert type="error">{errorText}</Alert>}
        {groups.map((group) => (
          <MetricGroupFields
            key={group.title}
            group={group}
            selected={selected}
            onChange={onChange}
            hasGroupCheckboxes={hasGroupCheckboxes}
          />
        ))}
      </SpaceBetween>
    </Container>
  );
}
