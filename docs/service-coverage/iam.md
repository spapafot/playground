# IAM

This file is the IAM part of the service coverage. Read this file when working on IAM. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when IAM changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Playground has the dashboard counters, roles, policies, users and user groups. Roles have the create wizard, Permissions, Trust relationships with Edit trust policy, Tags and delete. Policies (AWS and customer managed) have JSON create and edit, Entities attached, versions and tags. Users have the create wizard, groups, tags and access keys with the .csv download. All of this sits under the console's "Access Management" nav section. Missing: everything outside that section, creating inline policies, editing summaries, and the Last Accessed tabs.

| Console area                                                             | Kind    | Playground   | Emulator | Notes                                                                                                                             |
| ------------------------------------------------------------------------ | ------- | ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                                                                | Nav     | Partial      | Works    | GetAccountSummary counters and Account ID only; no Identity providers counter, What's new, Tools                                  |
| Search IAM                                                               | Nav     | Missing      | -        | Side nav search box                                                                                                               |
| Roles                                                                    | Nav     | Built        | Works    | Under "Access Management"                                                                                                         |
| Policies                                                                 | Nav     | Built        | Works    | Under "Access Management"                                                                                                         |
| IAM users                                                                | Nav     | Built        | Works    | Under "Access Management"                                                                                                         |
| IAM user groups                                                          | Nav     | Built        | Works    | Under "Access Management"                                                                                                         |
| Identity providers                                                       | Nav     | Missing      | Probe    | Also blocks Web identity and SAML trusted entities in Create role                                                                 |
| Account settings                                                         | Nav     | Missing      | Probe    | Not captured                                                                                                                      |
| Root access management                                                   | Nav     | Missing      | Probe    | Not captured                                                                                                                      |
| Temporary delegation requests                                            | Nav     | Missing      | Probe    | Not captured                                                                                                                      |
| Access Analyzer (Resource analysis, Unused access, Analyzer settings)    | Nav     | Missing      | Probe    | Separate service, not in 1.1a                                                                                                     |
| Policy simulator                                                         | Nav     | Missing      | Probe    | The emulator does not evaluate policies like AWS; results may be meaningless                                                      |
| Credential report                                                        | Nav     | Missing      | Probe    | Activity is never recorded, so most columns would be empty                                                                        |
| Multi-account access (4 items)                                           | Nav     | Out of scope | Probe    | One account per emulator                                                                                                          |
| Related consoles (IAM Identity Center, Organizations)                    | Nav     | Missing      | -        | External links                                                                                                                    |
| "Global" in page titles                                                  | Setting | Partial      | -        | Titles end in "us-east-1"; the shell cannot override the region per service                                                       |
| Roles list                                                               | Page    | Built        | Works    | Last activity always "-" (RoleLastUsed never set)                                                                                 |
| Delete role(s)                                                           | Action  | Built        | Works    | The API detaches policies, deletes inline policies and instance profiles first                                                    |
| Create role step 1                                                       | Action  | Partial      | Works    | AWS service (4 services), AWS account, Custom trust policy; no Web identity, SAML                                                 |
| Create role steps 2-3                                                    | Action  | Built        | Works    | Managed policies, name, description, tags                                                                                         |
| Create inline policy (role step 2; Add permissions on role, user, group) | Action  | Missing      | Works    | API `PUT .../inline-policies/:name` exists and is live-tested; no UI                                                              |
| Permissions boundary (create pages, Permissions tabs)                    | Setting | Missing      | Probe    | Policies are not enforced, so mostly cosmetic                                                                                     |
| Roles Anywhere                                                           | Page    | Out of scope | -        | Marketing container for a separate service                                                                                        |
| Role Summary - Edit role summary                                         | Action  | Missing      | Probe    | API `PATCH /roles/:name` (UpdateRole) exists, no UI, not live-tested                                                              |
| Role - Permissions tab                                                   | Tab     | Built        | Works    | Remove, Add permissions > Attach policies; inline shown as "Customer inline"                                                      |
| Simulate (role, user, group)                                             | Action  | Missing      | Probe    | Opens the Policy simulator                                                                                                        |
| Generate policy based on CloudTrail events                               | Action  | Missing      | Probe    | CloudTrail not in 1.1a                                                                                                            |
| Role - Trust relationships, Edit trust policy                            | Tab     | Built        | Works    | JSON editor only; no statement side panel, no access checks                                                                       |
| Role - Tags                                                              | Tab     | Built        | Works    | Manage tags modal                                                                                                                 |
| Role - Revoke sessions                                                   | Tab     | Missing      | Partial  | Adds an inline deny policy; PutRolePolicy works but is not enforced                                                               |
| Last Accessed / Access Advisor (role, policy, user, group)               | Tab     | Missing      | Probe    | Activity is never recorded, so the data would likely be empty                                                                     |
| Policies list                                                            | Page    | Built        | Works    | Filter by Type, Delete, Create policy                                                                                             |
| Policies Actions menu (Attach, Detach, Set as permissions boundary)      | Action  | Missing      | Works    | Attach/detach already used elsewhere; boundary probe                                                                              |
| Create policy (JSON)                                                     | Action  | Built        | Works    | Characters remaining, error count, review step with tags                                                                          |
| Policy editor Visual mode, policy Summary view                           | Setting | Missing      | -        | Console-only; Visual shown disabled                                                                                               |
| Policy - Permissions tab                                                 | Tab     | Built        | Works    | JSON with Copy and Edit                                                                                                           |
| Policy - Edit (new version)                                              | Action  | Built        | Works    | At most 5 versions                                                                                                                |
| Policy - Entities attached                                               | Tab     | Partial      | Works    | Attach, Detach; "Attached as a permissions boundary" table missing                                                                |
| Policy - Tags                                                            | Tab     | Built        | Works    | Customer managed only                                                                                                             |
| Policy - Policy versions                                                 | Tab     | Built        | Works    | Set as default, Delete                                                                                                            |
| Delete policy                                                            | Action  | Built        | Works    | Detaches it and deletes other versions first                                                                                      |
| Users list                                                               | Page    | Built        | Works    | 14 columns; MFA, password and console columns always "-"                                                                          |
| Create user wizard                                                       | Action  | Partial      | Works    | Groups, policies, tags; no console access, no "Copy permissions"                                                                  |
| User - Permissions tab                                                   | Tab     | Built        | Works    | Includes group-inherited policies                                                                                                 |
| User - Groups tab                                                        | Tab     | Built        | Works    | Remove, Add user to groups page                                                                                                   |
| User - Tags                                                              | Tab     | Built        | Works    | Manage tags modal                                                                                                                 |
| Security credentials - Access keys, Create access key                    | Tab     | Built        | Works    | Max 2 keys; the `emulator` user and signing key are protected                                                                     |
| Security credentials - Console sign-in                                   | Tab     | Missing      | Probe    | GetLoginProfile answers 404 without a password; create not probed                                                                 |
| Security credentials - MFA                                               | Tab     | Missing      | Works    | ListMFADevices and the virtual MFA device operations implemented in 1.0.1111 (source)                                             |
| Security credentials - API keys, SSH keys, HTTPS Git, Keyspaces, X.509   | Tab     | Missing      | Works    | List calls answer empty; SSH key, service-specific credential and signing certificate operations implemented in 1.0.1111 (source) |
| Delete user(s)                                                           | Action  | Built        | Works    | Removes keys, groups, policies first                                                                                              |
| User groups list                                                         | Page    | Built        | Works    | Permissions "Defined" / "Not defined"                                                                                             |
| Create user group                                                        | Action  | Built        | Works    | Name, users, policies                                                                                                             |
| Group - Users tab                                                        | Tab     | Built        | Works    | Remove, Add users page                                                                                                            |
| Group - Permissions tab                                                  | Tab     | Built        | Works    | Remove, Attach policies                                                                                                           |
| Group - Edit group summary                                               | Action  | Missing      | Probe    | UpdateGroup not probed                                                                                                            |
| Delete user group(s)                                                     | Action  | Built        | Works    | Typed confirmation                                                                                                                |

**Top improvements**

1. Create inline policies on roles, users and groups (and Create role step 2) - the backend route exists and PutRolePolicy is live-tested; reuse the JSON policy editor (effort S, emulator: Works)
2. Edit role summary (description, maximum session duration) - backend `PATCH /roles/:name` already exists (effort S, emulator: Probe)
3. Policies list Actions (Attach, Detach) - reuse the Entities attached attach modal (effort S, emulator: Works)
4. Identity providers, then Web identity and SAML trusted entities in Create role - needed for OIDC roles once Cognito lands (effort M, emulator: Probe)
5. "Global" in IAM page titles - a small shell option, visible on every IAM page (effort S, emulator: -)
6. Account settings (password policy) and the Console sign-in container (login profiles) (effort M, emulator: Probe)
7. Edit group summary (rename) (effort S, emulator: Probe)
