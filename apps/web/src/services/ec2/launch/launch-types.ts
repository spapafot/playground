/** Mirrors of the DTOs of /api/ec2/launch (apps/api/src/services/ec2/launch/launch-service.ts). */
import type {
  LaunchSettingsInput,
  WizardSecurityGroupInput,
} from '../launch-templates/launch-templates-types';

export interface LaunchInput {
  count: number;
  /** All the settings, or only the overrides when launching from a template. */
  settings: LaunchSettingsInput;
  launchTemplate?: { launchTemplateId: string; version: string };
  /**
   * "No preference": the API picks a default subnet in a zone that offers the type, or in the
   * zone of the reserved capacity.
   */
  pickSubnet?: { vpcId: string; instanceType?: string; availabilityZone?: string };
  createSecurityGroup?: WizardSecurityGroupInput;
}

export type LaunchStepStatus = 'succeeded' | 'skipped';

export interface LaunchStep {
  name: string;
  status: LaunchStepStatus;
}

export interface LaunchResult {
  instanceIds: string[];
  securityGroupId: string | null;
  steps: LaunchStep[];
}

/** The EC2 requests a launch would send, PascalCase as the AWS CLI's --cli-input-json takes. */
export interface LaunchPreview {
  createSecurityGroup: Record<string, unknown> | null;
  authorizeSecurityGroupIngress: Record<string, unknown> | null;
  runInstances: Record<string, unknown>;
}
