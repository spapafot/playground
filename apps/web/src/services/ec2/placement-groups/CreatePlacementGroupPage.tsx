import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { lookupStatusProps } from '../components/network-select-status';
import { ec2Paths } from '../ec2-paths';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useCreatePlacementGroup, usePlacementGroups } from './placement-groups-queries';
import type { PlacementStrategy } from './placement-group-types';

const MAX_NAME_LENGTH = 255;
const ASCII_PATTERN = /^[\x20-\x7e]*$/;
const MAX_PARTITIONS = 7;
const DEFAULT_PARTITIONS = 2;

const PARTITION_OPTIONS: SelectProps.Option[] = Array.from(
  { length: MAX_PARTITIONS },
  (_, index) => ({
    value: String(index + 1),
    label: String(index + 1),
  }),
);

const SPREAD_LEVEL_OPTIONS: SelectProps.Option[] = [{ value: 'rack', label: 'Rack' }];

const NO_PARENT_OPTION: SelectProps.Option = { value: '', label: 'None' };

const STRATEGIES = [
  {
    value: 'cluster',
    label: 'Cluster',
    description:
      'Packs instances close together inside an Availability Zone for low-latency, high-throughput node-to-node communication.',
  },
  {
    value: 'spread',
    label: 'Spread',
    description:
      'Strictly places a small group of instances across distinct underlying hardware to reduce correlated failures.',
  },
  {
    value: 'partition',
    label: 'Partition',
    description:
      'Spreads instances across logical partitions so that groups in one partition do not share hardware with groups in different partitions.',
  },
  {
    value: 'precision-time',
    label: 'Precision Time',
    description:
      'Places instances on supported hardware with direct access to high-precision time sources in AWS infrastructure.',
  },
];

function validateName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a name.';
  if (trimmed.length > MAX_NAME_LENGTH) return 'Names can have up to 255 characters.';
  if (!ASCII_PATTERN.test(trimmed)) return 'Names can include only ASCII characters.';
  return undefined;
}

export function CreatePlacementGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGroup = useCreatePlacementGroup();
  const [groupName, setGroupName] = useState('');
  const [strategy, setStrategy] = useState<PlacementStrategy | null>(null);
  const [partitionCount, setPartitionCount] = useState(DEFAULT_PARTITIONS);
  const [parentGroupId, setParentGroupId] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const groups = usePlacementGroups();
  const parentOptions: SelectProps.Option[] = [
    NO_PARENT_OPTION,
    ...(groups.data ?? [])
      .filter((group) => group.strategy === 'precision-time')
      .map((group) => ({
        value: group.groupId,
        label: group.groupName,
        description: group.groupId,
      })),
  ];
  const nameError = validateName(groupName);
  const strategyError = strategy ? undefined : 'Choose a placement strategy.';
  const tagErrors = validateEc2Tags(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || !strategy || tagErrors.some(Boolean)) return;
    const name = groupName.trim();
    createGroup.mutate(
      {
        groupName: name,
        strategy,
        spreadLevel: strategy === 'spread' ? 'rack' : undefined,
        partitionCount: strategy === 'partition' ? partitionCount : undefined,
        parentGroupId: strategy === 'cluster' && parentGroupId ? parentGroupId : undefined,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created placement group ${name}` });
          navigate(ec2Paths.placementGroups);
        },
        onError: (error) => reportError(error, 'Failed to create placement group'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create placement group" />}>
            Create placement group
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create group"
            isSubmitting={createGroup.isPending}
            onCancel={() => navigate(ec2Paths.placementGroups)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Placement group settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                controlId="placement-group-name"
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  controlId="placement-group-name"
                  value={groupName}
                  onChange={({ detail }) => setGroupName(detail.value)}
                />
              </FormField>
              <FormField
                label="Placement strategy"
                description="Determines how the instances are placed on the underlying hardware."
                errorText={hasSubmitted ? strategyError : undefined}
              >
                <RadioGroup
                  ariaLabel="Placement strategy"
                  value={strategy}
                  items={STRATEGIES}
                  onChange={({ detail }) => setStrategy(detail.value as PlacementStrategy)}
                />
              </FormField>
              {strategy === 'cluster' && (
                <FormField
                  label={
                    <>
                      Parent placement group - <i>optional</i>
                    </>
                  }
                  description="A precision time placement group, so that the instances launch on precision time capable hardware."
                  controlId="placement-group-parent"
                >
                  <Select
                    controlId="placement-group-parent"
                    options={parentOptions}
                    selectedOption={
                      parentOptions.find((option) => option.value === parentGroupId) ??
                      NO_PARENT_OPTION
                    }
                    onChange={({ detail }) => setParentGroupId(detail.selectedOption.value ?? '')}
                    {...lookupStatusProps(groups, 'Loading placement groups')}
                  />
                </FormField>
              )}
              {strategy === 'spread' && (
                <FormField label="Spread level" controlId="placement-group-spread-level">
                  <Select
                    controlId="placement-group-spread-level"
                    options={SPREAD_LEVEL_OPTIONS}
                    selectedOption={SPREAD_LEVEL_OPTIONS[0] ?? null}
                    onChange={() => undefined}
                  />
                </FormField>
              )}
              {strategy === 'partition' && (
                <FormField label="Number of partitions" controlId="placement-group-partitions">
                  <Select
                    controlId="placement-group-partitions"
                    options={PARTITION_OPTIONS}
                    selectedOption={
                      PARTITION_OPTIONS.find((option) => option.value === String(partitionCount)) ??
                      null
                    }
                    onChange={({ detail }) =>
                      setPartitionCount(Number(detail.selectedOption.value))
                    }
                  />
                </FormField>
              )}
              {/* The console keeps the tags inside the settings container */}
              <FormField
                label={
                  <>
                    Tags - <i>optional</i>
                  </>
                }
              >
                <TagsEditor
                  tags={tags}
                  keyErrors={hasSubmitted ? tagErrors : {}}
                  additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
                  onChange={setTags}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
