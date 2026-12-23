import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import {
  createTargetTrackingDraft,
  hasErrors,
  toTargetTrackingInput,
  usedByApplicationLoadBalancer,
  validateTargetTracking,
  type TargetTrackingDraft,
} from './asg-forms';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import {
  useAutoScalingGroup,
  useGroupMutation,
  useScalingPolicies,
  useTargetGroupOptions,
} from './auto-scaling-groups-queries';
import type { ScalingPolicyInput } from './auto-scaling-groups-types';
import { TargetTrackingFields } from './TargetTrackingFields';

// Simple and step scaling need CloudWatch alarms, which the emulator does not create
const TARGET_TRACKING_OPTION = { value: 'TargetTrackingScaling', label: 'Target tracking scaling' };

export function CreateScalingPolicyPage() {
  const { autoScalingGroupName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const group = useAutoScalingGroup(autoScalingGroupName);
  const policies = useScalingPolicies(autoScalingGroupName);
  const targetGroups = useTargetGroupOptions();
  const createPolicy = useGroupMutation((input: ScalingPolicyInput) =>
    autoScalingGroupsApi.createPolicy(autoScalingGroupName, input),
  );
  const [draft, setDraft] = useState<TargetTrackingDraft>(createTargetTrackingDraft);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const groupPath = ec2Paths.autoScalingGroup(autoScalingGroupName);

  if (group.isPending) return <LoadingState text="Loading Auto Scaling group" />;
  if (group.error) {
    return isNotFound(group.error) ? (
      <NotFoundState
        title="Auto Scaling group not found"
        message={`The Auto Scaling group ${autoScalingGroupName} does not exist.`}
        backHref={ec2Paths.autoScalingGroups}
        backText="Go to Auto Scaling groups"
      />
    ) : (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="Auto Scaling group"
        onRetry={() => void group.refetch()}
      />
    );
  }

  const attached = new Set(group.data.targetGroupArns);
  const eligibleTargetGroups = (targetGroups.data ?? []).filter(
    (targetGroup) =>
      attached.has(targetGroup.targetGroupArn) && usedByApplicationLoadBalancer(targetGroup),
  );
  const existingNames = (policies.data ?? []).map((policy) => policy.policyName);
  const errors = validateTargetTracking(draft, existingNames);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    const input = toTargetTrackingInput(draft);
    createPolicy.mutate(input, {
      onSuccess: (policy) => {
        notify({
          type: 'success',
          content: `Successfully created scaling policy ${policy.policyName}.`,
        });
        navigate(groupPath);
      },
      onError: (error) => reportError(error, `Failed to create scaling policy ${input.policyName}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create dynamic scaling policy" />}>
            Create dynamic scaling policy
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createPolicy.isPending}
            onCancel={() => navigate(groupPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Dynamic scaling policy</Header>}>
          <SpaceBetween size="l">
            <FormField label="Policy type">
              <Select
                onChange={() => undefined}
                options={[TARGET_TRACKING_OPTION]}
                selectedOption={TARGET_TRACKING_OPTION}
              />
            </FormField>
            <TargetTrackingFields
              draft={draft}
              errors={isSubmitted ? errors : {}}
              targetGroups={eligibleTargetGroups}
              onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
