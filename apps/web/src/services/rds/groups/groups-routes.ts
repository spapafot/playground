import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, name } from '../rds-route-helpers';
import type { ServiceRoute } from '../../types';

const SubnetGroupsPage = lazy(async () => ({
  default: (await import('./subnet-groups/SubnetGroupsPage')).SubnetGroupsPage,
}));
const CreateSubnetGroupPage = lazy(async () => ({
  default: (await import('./subnet-groups/CreateSubnetGroupPage')).CreateSubnetGroupPage,
}));
const SubnetGroupDetailsPage = lazy(async () => ({
  default: (await import('./subnet-groups/SubnetGroupDetailsPage')).SubnetGroupDetailsPage,
}));
const EditSubnetGroupPage = lazy(async () => ({
  default: (await import('./subnet-groups/EditSubnetGroupPage')).EditSubnetGroupPage,
}));
const ParameterGroupsPage = lazy(async () => ({
  default: (await import('./parameter-groups/ParameterGroupsPage')).ParameterGroupsPage,
}));
const CreateParameterGroupPage = lazy(async () => ({
  default: (await import('./parameter-groups/CreateParameterGroupPage')).CreateParameterGroupPage,
}));
const CompareParameterGroupsPage = lazy(async () => ({
  default: (await import('./parameter-groups/CompareParameterGroupsPage'))
    .CompareParameterGroupsPage,
}));
const InstanceParameterGroupDetailsPage = lazy(async () => ({
  default: (await import('./parameter-groups/ParameterGroupDetailsPage'))
    .InstanceParameterGroupDetailsPage,
}));
const ClusterParameterGroupDetailsPage = lazy(async () => ({
  default: (await import('./parameter-groups/ParameterGroupDetailsPage'))
    .ClusterParameterGroupDetailsPage,
}));
const EditInstanceParameterGroupPage = lazy(async () => ({
  default: (await import('./parameter-groups/EditParametersPage')).EditInstanceParameterGroupPage,
}));
const EditClusterParameterGroupPage = lazy(async () => ({
  default: (await import('./parameter-groups/EditParametersPage')).EditClusterParameterGroupPage,
}));
const OptionGroupsPage = lazy(async () => ({
  default: (await import('./option-groups/OptionGroupsPage')).OptionGroupsPage,
}));
const CreateOptionGroupPage = lazy(async () => ({
  default: (await import('./option-groups/CreateOptionGroupPage')).CreateOptionGroupPage,
}));
const OptionGroupDetailsPage = lazy(async () => ({
  default: (await import('./option-groups/OptionGroupDetailsPage')).OptionGroupDetailsPage,
}));

const AddOptionPage = lazy(async () => ({
  default: (await import('./option-groups/AddOptionPage')).AddOptionPage,
}));
const ModifyOptionPage = lazy(async () => ({
  default: (await import('./option-groups/ModifyOptionPage')).ModifyOptionPage,
}));

const SUBNET_GROUPS = crumb('Subnet groups', rdsPaths.subnetGroups);
const PARAMETER_GROUPS = crumb('Parameter groups', rdsPaths.parameterGroups);
const OPTION_GROUPS = crumb('Option groups', rdsPaths.optionGroups);

/** The groups area's pages; static segments before params within each list. */
export const groupsRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.subnetGroups,
    component: SubnetGroupsPage,
    pageTitle: () => 'Subnet Groups',
    breadcrumbs: () => [SUBNET_GROUPS],
  },
  {
    path: rdsPaths.createSubnetGroup,
    component: CreateSubnetGroupPage,
    pageTitle: () => 'Create DB subnet group',
    breadcrumbs: () => [SUBNET_GROUPS, crumb('Create DB subnet group', rdsPaths.createSubnetGroup)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.subnetGroupPattern,
    component: SubnetGroupDetailsPage,
    pageTitle: (params) => `${name(params)} | Subnet Groups`,
    breadcrumbs: (params) => [
      SUBNET_GROUPS,
      crumb(name(params), rdsPaths.subnetGroup(name(params))),
    ],
  },
  {
    path: rdsPaths.editSubnetGroupPattern,
    component: EditSubnetGroupPage,
    pageTitle: () => 'Edit DB subnet group',
    breadcrumbs: (params) => [
      SUBNET_GROUPS,
      crumb(name(params), rdsPaths.subnetGroup(name(params))),
      crumb('Edit', rdsPaths.editSubnetGroup(name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.parameterGroups,
    component: ParameterGroupsPage,
    pageTitle: () => 'Parameter Groups',
    breadcrumbs: () => [PARAMETER_GROUPS],
  },
  {
    path: rdsPaths.createParameterGroup,
    component: CreateParameterGroupPage,
    pageTitle: () => 'Create Parameter Group',
    breadcrumbs: () => [
      PARAMETER_GROUPS,
      crumb('Create parameter group', rdsPaths.createParameterGroup),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.compareParameterGroupsPattern,
    component: CompareParameterGroupsPage,
    pageTitle: () => 'Compare Parameter Groups',
    breadcrumbs: () => [
      PARAMETER_GROUPS,
      crumb('Compare parameter groups', rdsPaths.compareParameterGroupsPattern),
    ],
  },
  {
    path: rdsPaths.instanceParameterGroupPattern,
    component: InstanceParameterGroupDetailsPage,
    pageTitle: (params) => `${name(params)} | Parameter Groups`,
    breadcrumbs: (params) => [
      PARAMETER_GROUPS,
      crumb(name(params), rdsPaths.parameterGroup('instance', name(params))),
    ],
  },
  {
    path: rdsPaths.clusterParameterGroupPattern,
    component: ClusterParameterGroupDetailsPage,
    pageTitle: (params) => `${name(params)} | Parameter Groups`,
    breadcrumbs: (params) => [
      PARAMETER_GROUPS,
      crumb(name(params), rdsPaths.parameterGroup('cluster', name(params))),
    ],
  },
  {
    path: rdsPaths.editInstanceParameterGroupPattern,
    component: EditInstanceParameterGroupPage,
    pageTitle: () => 'Edit parameter group',
    breadcrumbs: (params) => [
      PARAMETER_GROUPS,
      crumb(name(params), rdsPaths.parameterGroup('instance', name(params))),
      crumb('Edit', rdsPaths.editParameterGroup('instance', name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.editClusterParameterGroupPattern,
    component: EditClusterParameterGroupPage,
    pageTitle: () => 'Edit parameter group',
    breadcrumbs: (params) => [
      PARAMETER_GROUPS,
      crumb(name(params), rdsPaths.parameterGroup('cluster', name(params))),
      crumb('Edit', rdsPaths.editParameterGroup('cluster', name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.optionGroups,
    component: OptionGroupsPage,
    pageTitle: () => 'Option Groups',
    breadcrumbs: () => [OPTION_GROUPS],
  },
  {
    path: rdsPaths.createOptionGroup,
    component: CreateOptionGroupPage,
    pageTitle: () => 'Create option group',
    breadcrumbs: () => [OPTION_GROUPS, crumb('Create option group', rdsPaths.createOptionGroup)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.optionGroupPattern,
    component: OptionGroupDetailsPage,
    pageTitle: (params) => `${name(params)} | Option Groups`,
    breadcrumbs: (params) => [
      OPTION_GROUPS,
      crumb(name(params), rdsPaths.optionGroup(name(params))),
    ],
  },
  {
    path: rdsPaths.addOptionPattern,
    component: AddOptionPage,
    pageTitle: () => 'Add option',
    breadcrumbs: (params) => [
      OPTION_GROUPS,
      crumb(name(params), rdsPaths.optionGroup(name(params))),
      crumb('Add option', rdsPaths.addOption(name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.modifyOptionPattern,
    component: ModifyOptionPage,
    pageTitle: () => 'Modify option',
    breadcrumbs: (params) => [
      OPTION_GROUPS,
      crumb(name(params), rdsPaths.optionGroup(name(params))),
      crumb('Modify option', rdsPaths.modifyOption(name(params), params.option ?? '')),
    ],
    closesNavigation: true,
  },
];
