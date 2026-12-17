import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../config';
import { BucketConfigurationTable } from '../../components/BucketConfigurationTable';
import { EditSettingButton } from '../../components/EditSettingButton';
import { EnabledStatus } from '../../components/EnabledStatus';
import { SettingContainer } from '../../components/SettingContainer';
import { s3Paths } from '../../s3-paths';
import type { Section } from '../../s3-types';
import { managementApi } from '../management-api';
import type { LifecycleConfiguration, LifecycleRule } from '../management-types';
import { RuleStatusMenu } from '../RuleStatusMenu';
import {
  describeCurrentActions,
  describeLifecycleFilter,
  describeNoncurrentActions,
} from './lifecycle-summary';
import { formatTransitionSize, TRANSITION_SIZE_LABEL } from './transition-minimum-size';

const CONFIGURATION_DESCRIPTION =
  'To manage your objects so that they are stored cost effectively throughout their lifecycle, ' +
  'configure their lifecycle. A lifecycle configuration is a set of rules that define actions ' +
  'that Amazon S3 applies to a group of objects. The emulator keeps the rules and reports when ' +
  'an object expires, but carries none of the actions out.';
const RULES_DESCRIPTION =
  "Use lifecycle rules to define actions you want Amazon S3 to take during an object's lifetime " +
  'such as transitioning objects to another storage class, archiving them, or deleting them ' +
  'after a specified period of time.';
const DATE_ACTION = 'On a fixed date';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<LifecycleRule>[] = [
  { id: 'name', header: 'Lifecycle rule name', cell: (rule) => rule.name, isRowHeader: true },
  { id: 'status', header: 'Status', cell: (rule) => <EnabledStatus enabled={rule.enabled} /> },
  {
    id: 'scope',
    header: 'Scope',
    cell: (rule) =>
      describeLifecycleFilter(rule.filter).map((line) => <div key={line}>{line}</div>),
  },
  {
    id: 'currentActions',
    header: 'Current version actions',
    cell: (rule) => (rule.usesDates ? DATE_ACTION : (describeCurrentActions(rule) ?? EMPTY_VALUE)),
  },
  {
    id: 'noncurrentActions',
    header: 'Noncurrent versions actions',
    cell: (rule) => describeNoncurrentActions(rule) ?? EMPTY_VALUE,
  },
  {
    id: 'deleteMarkers',
    header: 'Expired object delete markers',
    cell: (rule) => (rule.deletesExpiredDeleteMarkers ? 'Delete' : EMPTY_VALUE),
  },
  {
    id: 'incompleteUploads',
    header: 'Incomplete multipart uploads',
    cell: (rule) => (rule.abortIncompleteUploadsDays === null ? EMPTY_VALUE : 'Delete'),
  },
];

interface LifecycleSectionProps {
  bucketName: string;
  section: Section<LifecycleConfiguration>;
}

export function LifecycleSection({ bucketName, section }: LifecycleSectionProps) {
  const hasRules = section.status === 'ok' && section.value.rules.length > 0;
  return (
    <SpaceBetween size="l">
      <SettingContainer
        title="Lifecycle configuration"
        description={CONFIGURATION_DESCRIPTION}
        section={section}
        actions={
          // S3 keeps the default with the rules, so there is nothing to edit without one
          hasRules && (
            <EditSettingButton
              bucketName={bucketName}
              settingId="transitionsize"
              settingName={TRANSITION_SIZE_LABEL}
            />
          )
        }
      >
        {({ transitionMinimumSize }) => (
          <KeyValuePairs
            items={[
              { label: TRANSITION_SIZE_LABEL, value: formatTransitionSize(transitionMinimumSize) },
            ]}
          />
        )}
      </SettingContainer>
      {section.status === 'ok' && (
        <BucketConfigurationTable
          bucketName={bucketName}
          title="Lifecycle rules"
          description={RULES_DESCRIPTION}
          section={{ status: 'ok', value: section.value.rules }}
          itemLabel="lifecycle rule"
          getName={(rule) => rule.name}
          columnDefinitions={COLUMN_DEFINITIONS}
          createLabel="Create lifecycle rule"
          createPath={s3Paths.createConfiguration(bucketName, 'lifecycle')}
          editPath={(name) => s3Paths.editConfiguration(bucketName, 'lifecycle', name)}
          deleteItems={(names) => managementApi.deleteRules(bucketName, 'lifecycle-rules', names)}
          selectionActions={(selectedRules) => (
            <RuleStatusMenu
              bucketName={bucketName}
              kind="lifecycle-rules"
              selectedRules={selectedRules}
            />
          )}
          empty={{
            title: 'No lifecycle rules',
            description: 'There are no lifecycle rules for this bucket.',
          }}
        />
      )}
    </SpaceBetween>
  );
}
