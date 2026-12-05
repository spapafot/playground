import {
  CreateLaunchTemplateCommand,
  CreateLaunchTemplateVersionCommand,
  DeleteLaunchTemplateCommand,
  DeleteLaunchTemplateVersionsCommand,
  DescribeLaunchTemplatesCommand,
  type EC2Client,
  type LaunchTemplate,
  type LaunchTemplateVersion,
  ModifyLaunchTemplateCommand,
  type RequestLaunchTemplateData,
  paginateDescribeLaunchTemplateVersions,
  paginateDescribeLaunchTemplates,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toIsoTime, toTags } from '../ec2-mappers.js';
import {
  authorizeWizardRules,
  createWizardSecurityGroup,
  rollBackSecurityGroup,
  type WizardSecurityGroupInput,
} from '../launch/launch-security-group.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';
import {
  type LaunchSettingsInput,
  type LaunchTemplateData,
  toLaunchTemplateData,
  toRequestLaunchTemplateData,
} from './launch-settings.js';

const HTTP_BAD_REQUEST = 400;
const EMPTY_DATA_MESSAGE = 'Include at least one setting in the launch template.';

export interface LaunchTemplateSummary {
  launchTemplateId: string;
  launchTemplateName: string;
  defaultVersionNumber: number | null;
  latestVersionNumber: number | null;
  createTime: string | null;
  /** The IAM principal ARN that created the template. */
  createdBy: string | null;
  tags: Ec2Tag[];
}

export interface LaunchTemplateVersionSummary {
  launchTemplateId: string;
  launchTemplateName: string;
  versionNumber: number;
  versionDescription: string | null;
  defaultVersion: boolean;
  createTime: string | null;
  createdBy: string | null;
  data: LaunchTemplateData;
}

export interface LaunchTemplateDetail extends LaunchTemplateSummary {
  /** Newest first, as DescribeLaunchTemplateVersions answers. */
  versions: LaunchTemplateVersionSummary[];
}

export interface CreateLaunchTemplateInput {
  launchTemplateName: string;
  versionDescription?: string;
  data: LaunchSettingsInput;
  tags: Ec2Tag[];
  createSecurityGroup?: WizardSecurityGroupInput;
}

export interface CreateLaunchTemplateVersionInput {
  versionDescription?: string;
  /** The version whose settings the new one starts from; the given data overrides them. */
  sourceVersion?: string;
  data: LaunchSettingsInput;
  createSecurityGroup?: WizardSecurityGroupInput;
}

export function toLaunchTemplateSummary(template: LaunchTemplate): LaunchTemplateSummary {
  return {
    launchTemplateId: template.LaunchTemplateId ?? '',
    launchTemplateName: template.LaunchTemplateName ?? '',
    defaultVersionNumber: template.DefaultVersionNumber ?? null,
    latestVersionNumber: template.LatestVersionNumber ?? null,
    createTime: toIsoTime(template.CreateTime),
    createdBy: template.CreatedBy ?? null,
    tags: toTags(template.Tags),
  };
}

export function toLaunchTemplateVersionSummary(
  version: LaunchTemplateVersion,
): LaunchTemplateVersionSummary {
  return {
    launchTemplateId: version.LaunchTemplateId ?? '',
    launchTemplateName: version.LaunchTemplateName ?? '',
    versionNumber: version.VersionNumber ?? 0,
    versionDescription: version.VersionDescription || null,
    defaultVersion: version.DefaultVersion ?? false,
    createTime: toIsoTime(version.CreateTime),
    createdBy: version.CreatedBy ?? null,
    data: toLaunchTemplateData(version.LaunchTemplateData),
  };
}

function withGroup(settings: LaunchSettingsInput, groupId: string | null): LaunchSettingsInput {
  if (!groupId) return settings;
  return { ...settings, securityGroupIds: [...(settings.securityGroupIds ?? []), groupId] };
}

/** The emulator answers MalformedInput to empty data; this says what to do instead. */
function requireSettings(data: RequestLaunchTemplateData): RequestLaunchTemplateData {
  if (Object.keys(data).length === 0) {
    throw ec2Error('MalformedInput', EMPTY_DATA_MESSAGE, HTTP_BAD_REQUEST);
  }
  return data;
}

export function createLaunchTemplatesService(getClient: () => EC2Client) {
  /**
   * Creates the "launch-wizard" group a form asked for, runs the create call with its ID, and
   * deletes the group again when the call fails.
   */
  async function withWizardGroup<Result>(
    request: WizardSecurityGroupInput | undefined,
    create: (groupId: string | null) => Promise<Result>,
  ): Promise<Result> {
    if (!request) return create(null);
    const client = getClient();
    const groupId = await createWizardSecurityGroup(client, request);
    try {
      await authorizeWizardRules(client, request, groupId);
      return await create(groupId);
    } catch (error) {
      await rollBackSecurityGroup(client, groupId);
      throw error;
    }
  }

  async function findLaunchTemplate(launchTemplateId: string): Promise<LaunchTemplate> {
    // An unknown ID answers InvalidLaunchTemplateId.NotFound, which maps to 404
    const response = await getClient().send(
      new DescribeLaunchTemplatesCommand({ LaunchTemplateIds: [launchTemplateId] }),
    );
    const template = response.LaunchTemplates?.[0];
    if (!template) {
      throw ec2Error(
        'InvalidLaunchTemplateId.NotFound',
        `The launch template ${launchTemplateId} does not exist.`,
        HTTP_BAD_REQUEST,
      );
    }
    return template;
  }

  async function listVersions(launchTemplateId: string): Promise<LaunchTemplateVersion[]> {
    const versions: LaunchTemplateVersion[] = [];
    const pages = paginateDescribeLaunchTemplateVersions(
      { client: getClient() },
      { LaunchTemplateId: launchTemplateId },
    );
    for await (const page of pages) {
      versions.push(...(page.LaunchTemplateVersions ?? []));
    }
    return versions.sort((a, b) => (b.VersionNumber ?? 0) - (a.VersionNumber ?? 0));
  }

  return {
    async listLaunchTemplates(): Promise<LaunchTemplateSummary[]> {
      const templates: LaunchTemplateSummary[] = [];
      for await (const page of paginateDescribeLaunchTemplates({ client: getClient() }, {})) {
        templates.push(...(page.LaunchTemplates ?? []).map(toLaunchTemplateSummary));
      }
      return templates;
    },

    async getLaunchTemplate(launchTemplateId: string): Promise<LaunchTemplateDetail> {
      const [template, versions] = await Promise.all([
        findLaunchTemplate(launchTemplateId),
        listVersions(launchTemplateId),
      ]);
      return {
        ...toLaunchTemplateSummary(template),
        versions: versions.map(toLaunchTemplateVersionSummary),
      };
    },

    async createLaunchTemplate(input: CreateLaunchTemplateInput): Promise<LaunchTemplateSummary> {
      return withWizardGroup(input.createSecurityGroup, async (groupId) => {
        const response = await getClient().send(
          new CreateLaunchTemplateCommand({
            LaunchTemplateName: input.launchTemplateName,
            VersionDescription: input.versionDescription || undefined,
            LaunchTemplateData: requireSettings(
              toRequestLaunchTemplateData(withGroup(input.data, groupId)),
            ),
            TagSpecifications: toTagSpecifications('launch-template', input.tags),
          }),
        );
        return toLaunchTemplateSummary(response.LaunchTemplate ?? {});
      });
    },

    async createLaunchTemplateVersion(
      launchTemplateId: string,
      input: CreateLaunchTemplateVersionInput,
    ): Promise<LaunchTemplateVersionSummary> {
      return withWizardGroup(input.createSecurityGroup, async (groupId) => {
        const response = await getClient().send(
          new CreateLaunchTemplateVersionCommand({
            LaunchTemplateId: launchTemplateId,
            VersionDescription: input.versionDescription || undefined,
            SourceVersion: input.sourceVersion,
            LaunchTemplateData: requireSettings(
              toRequestLaunchTemplateData(withGroup(input.data, groupId)),
            ),
          }),
        );
        return toLaunchTemplateVersionSummary(response.LaunchTemplateVersion ?? {});
      });
    },

    async setDefaultVersion(launchTemplateId: string, versionNumber: number): Promise<void> {
      await getClient().send(
        new ModifyLaunchTemplateCommand({
          LaunchTemplateId: launchTemplateId,
          DefaultVersion: String(versionNumber),
        }),
      );
    },

    async deleteLaunchTemplateVersion(
      launchTemplateId: string,
      versionNumber: number,
    ): Promise<void> {
      const response = await getClient().send(
        new DeleteLaunchTemplateVersionsCommand({
          LaunchTemplateId: launchTemplateId,
          Versions: [String(versionNumber)],
        }),
      );
      // EC2 reports a refused version in the answer instead of failing the call
      const refused = response.UnsuccessfullyDeletedLaunchTemplateVersions?.[0];
      if (refused) {
        throw ec2Error(
          refused.ResponseError?.Code ?? 'InvalidParameterValue',
          refused.ResponseError?.Message ?? `Version ${versionNumber} could not be deleted.`,
          HTTP_BAD_REQUEST,
        );
      }
    },

    async deleteLaunchTemplate(launchTemplateId: string): Promise<void> {
      await getClient().send(
        new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }),
      );
    },
  };
}

export type LaunchTemplatesService = ReturnType<typeof createLaunchTemplatesService>;
