import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../components/network-select-status';
import { ec2Paths } from '../ec2-paths';
import { InstanceTypeFinderModal } from '../instance-types/InstanceTypeFinderModal';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import {
  chosenValue,
  placeholderOf,
  selectedOptionOf,
  withDontInclude,
  type LaunchSectionProps,
} from './launch-fields';
import { offeredInstanceTypes, toInstanceTypeOption } from './instance-type-options';

interface InstanceTypeSectionProps extends LaunchSectionProps {
  instanceTypes: {
    data: readonly InstanceTypeSummary[] | undefined;
    isPending: boolean;
    error: ApiError | null;
    refetch: () => unknown;
  };
  /** The AMI's architecture; null when no AMI is chosen. */
  architecture: string | null;
  /** Why the type of the link that opened the form is not chosen. */
  problem?: string | null;
}

/** "Instance type": about 1,400 options, so the select filters and scrolls virtually. */
export function InstanceTypeSection({
  mode,
  draft,
  onChange,
  errors,
  instanceTypes,
  architecture,
  problem = null,
}: InstanceTypeSectionProps) {
  const [allGenerations, setAllGenerations] = useState(false);
  const [isFinding, setIsFinding] = useState(false);
  const offered = offeredInstanceTypes(instanceTypes.data ?? [], {
    architecture,
    allGenerations,
    selected: draft.instanceType,
  });
  const options = withDontInclude(mode, offered.map(toInstanceTypeOption));

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={
            // Inline, because a block would go below the heading
            <>
              <InfoLink topic="Instance type" />
              <Box
                variant="span"
                color="text-body-secondary"
                padding={{ horizontal: 'xxs' }}
                fontSize="body-s"
              >
                |
              </Box>
              <Link variant="info" onFollow={() => setIsFinding(true)}>
                Get advice
              </Link>
            </>
          }
        >
          Instance type
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Instance type"
          controlId="launch-instance-type"
          errorText={problem ?? errors.instanceType}
          stretch
        >
          <Select
            controlId="launch-instance-type"
            triggerVariant="option"
            filteringType="auto"
            filteringPlaceholder="Find instance types"
            virtualScroll
            placeholder={placeholderOf(mode)}
            empty="No instance types found"
            options={options}
            selectedOption={selectedOptionOf(options, draft.instanceType)}
            invalid={Boolean(problem ?? errors.instanceType)}
            onChange={({ detail }) =>
              onChange({ instanceType: chosenValue(detail.selectedOption) })
            }
            {...lookupStatusProps(instanceTypes, 'Loading instance types')}
          />
        </FormField>
        <SpaceBetween direction="horizontal" size="l" alignItems="center">
          <Toggle
            checked={allGenerations}
            onChange={({ detail }) => setAllGenerations(detail.checked)}
          >
            All generations
          </Toggle>
          <Link href={ec2Paths.instanceTypes} external>
            Compare instance types
          </Link>
          <Box variant="span" color="text-body-secondary">
            Additional costs apply for AMIs with pre-installed software. {NO_BILLING_TEXT}
          </Box>
        </SpaceBetween>
      </SpaceBetween>
      {isFinding && (
        <InstanceTypeFinderModal
          architecture={architecture}
          chooseLabel="Select instance type"
          onChoose={(instanceType) => {
            onChange({ instanceType });
            setIsFinding(false);
          }}
          onDismiss={() => setIsFinding(false)}
        />
      )}
    </Container>
  );
}
