// The containers area's DTOs, matching apps/api/src/services/lightsail/containers.
import type { LightsailLocation, LightsailTag, LightsailTagInput } from '../lightsail-types';

export type ContainerPowerName = 'nano' | 'micro' | 'small' | 'medium' | 'large' | 'xlarge';
export type ContainerProtocol = 'HTTP' | 'HTTPS' | 'TCP' | 'UDP';

export interface ContainerServiceStateDetail {
  /** For example CREATING_DEPLOYMENT; set only while PENDING, DEPLOYING or UPDATING. */
  code: string | null;
  message: string | null;
}

export interface ContainerServiceDomains {
  certificateName: string;
  domainNames: string[];
}

export interface ContainerServiceSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  /** Region-wide: the zone is "all". */
  location: LightsailLocation;
  /** nano, micro, small, medium, large or xlarge. */
  power: string | null;
  powerId: string | null;
  scale: number;
  /** PENDING, READY, DEPLOYING, RUNNING, UPDATING, DELETING or DISABLED. */
  state: string;
  stateDetail: ContainerServiceStateDetail | null;
  isDisabled: boolean;
  url: string | null;
  publicDomainNames: ContainerServiceDomains[];
  currentDeploymentVersion: number | null;
  tags: LightsailTag[];
}

export interface ContainerHealthCheck {
  path: string | null;
  successCodes: string | null;
  healthyThreshold: number | null;
  unhealthyThreshold: number | null;
  timeoutSeconds: number | null;
  intervalSeconds: number | null;
}

export interface ContainerPublicEndpoint {
  containerName: string;
  containerPort: number;
  healthCheck: ContainerHealthCheck | null;
}

export interface ContainerPort {
  port: number;
  protocol: string;
}

export interface ContainerEnvironmentVariable {
  key: string;
  value: string;
}

export interface DeploymentContainer {
  containerName: string;
  image: string;
  command: string[];
  environment: ContainerEnvironmentVariable[];
  ports: ContainerPort[];
}

export interface ContainerDeployment {
  version: number;
  /** ACTIVATING, ACTIVE, INACTIVE or FAILED. */
  state: string;
  containers: DeploymentContainer[];
  publicEndpoint: ContainerPublicEndpoint | null;
  createdAt: string | null;
}

export interface ContainerServiceDetail extends ContainerServiceSummary {
  privateDomainName: string | null;
  principalArn: string | null;
  currentDeployment: ContainerDeployment | null;
  nextDeployment: ContainerDeployment | null;
}

export interface ContainerInput {
  image: string;
  command: string[];
  environment: Record<string, string>;
  /** Port number -> protocol. */
  ports: Record<string, ContainerProtocol>;
}

export interface HealthCheckInput {
  path?: string;
  successCodes?: string;
  healthyThreshold?: number;
  unhealthyThreshold?: number;
  timeoutSeconds?: number;
  intervalSeconds?: number;
}

export interface PublicEndpointInput {
  containerName: string;
  containerPort: number;
  healthCheck?: HealthCheckInput;
}

export interface DeploymentInput {
  /** Container name -> container. */
  containers: Record<string, ContainerInput>;
  publicEndpoint?: PublicEndpointInput;
}

export interface CreateDeploymentInput extends DeploymentInput {
  /** The version that the form started from, null for the first deployment. */
  loadedVersion: number | null;
}

export interface CreateContainerServiceInput {
  serviceName: string;
  power: ContainerPowerName;
  scale: number;
  tags: LightsailTagInput[];
  deployment?: DeploymentInput;
}

/** One custom domain and the attached certificate that serves it. */
export interface DomainAssignment {
  certificateName: string;
  domainName: string;
}

export interface UpdateContainerServiceInput {
  power?: ContainerPowerName;
  scale?: number;
  isDisabled?: boolean;
  /** The capacity that the form was opened with. */
  loaded?: Pick<ContainerServiceDetail, 'power' | 'scale'>;
}
