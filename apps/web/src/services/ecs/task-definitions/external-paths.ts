/** Pages of other Playground services that the task definition pages link to. */
export const externalPaths = {
  iamRole: (roleName: string) => `/iam/roles/${encodeURIComponent(roleName)}`,
  iamCreateRole: '/iam/roles/create',
};
