# IAM screen specs

Extracted on 2026-11-14 from two sets of saved console pages of 2026-11-14 (01-11 and a later set 01-22). Labels are verbatim from the real console. Text marked "(convention)" was not in the captures and comes from console conventions or the IAM API, so it is not verbatim.

Not captured (build from console conventions):

- Roles: Create role step 1 after a service is chosen (use case radios) and the panels of the other trusted entity types (including the Custom trust policy editor), the step 3 permissions summary with policies, the "Add permissions" items, the "Attach policies" page, Edit role summary, Manage tags.
- Policies: every "Filter by Type" / "Filter by Entity type" option list, Create policy step 2 "Review and create", the Tags tab, the Delete policy dialog, editing a policy (new version), the "Attach" picker of the Entities attached tab, a Customer managed row in the Policies list.
- Users: the Access keys container with a key present (per-key layout, Actions, Deactivate / Activate / Delete), Create access key step 1 after a tile is picked and step 3 "Retrieve access keys", Create user step 2 "Attach policies directly", the "Add user to groups" page, Manage tags.
- User groups: the "Add users" and "Attach policies" pages, the Delete user group dialog, Edit group summary.
- Every empty state.

Capture limitations, not features: the first set shows "Access denied" (flash on the role page, StatusIndicator cells in the Users and User groups lists). The Description cells of the policy tables are empty in every capture.

## Shared chrome

- Console browser titles read `<page> | IAM | Global` (IAM is a global service; the region selector shows "Global"). Playground titles read the same. Seen pages: `Dashboard`, `Roles`, `Create role`, `<role name>`, `Edit trust policy`, `Policies`, `Create policy`, `<policy name>`, `IAM users`, `Create user`, `<user name>`, `Create access key`, `IAM user groups`, `Create user group`, `<group name>`. Dialogs keep the page title.
- Breadcrumb root "IAM". Every crumb but the last is a link.
  - IAM > Dashboard.
  - IAM > Roles [> `<role name>` [> Edit trust policy]] [> Create role].
  - IAM > Policies [> `<policy name>`] [> Create policy].
  - IAM > IAM users [> `<user name>` [> Create access key]] [> Create user].
  - IAM > IAM user groups [> `<group name>`] [> Create user group].
- Console side nav, verbatim, in order:
  - Title "Identity and Access Management (IAM)" (h2, two lines), then a search input, aria-label "Search IAM", placeholder "Search IAM".
  - "Dashboard".
  - Expandable section "Access Management" (expanded): "Roles", "Policies", "IAM users", "IAM user groups", "Identity providers", "Account settings", "Root access management", "Temporary delegation requests". Roles and Policies come before IAM users and IAM user groups.
  - Expandable section "Access reports" (expanded): "Access Analyzer" with indented children "Resource analysis", "Unused access", "Analyzer settings"; then "Policy simulator", "Credential report".
  - Expandable section "Multi-account access" (expanded): "Account access manager", "Organization activity", "Service control policies", "Resource control policies".
  - Divider, small italic h4 "Related consoles": "IAM Identity Center", "AWS Organizations" (external).
- Playground side nav: the title "Identity and Access Management (IAM)", the "Search IAM" box, "Dashboard", then the expandable section "Access Management" (expanded) with "Roles", "Policies", "IAM users", "IAM user groups", "Identity providers", "Account settings", then "Access reports" (expanded) with "Access Analyzer" (an expandable link group whose own link, `/iam/access-analyzer`, opens "Resource analysis", with "Resource analysis" and "Analyzer settings"; no "Unused access"), "Policy simulator" and "Credential report".
- Search IAM (built without a capture): an autosuggest under the side nav title on every IAM page, aria-label and placeholder "Search IAM". It loads the roles, policies (AWS managed ones too), users, user groups and identity providers once something is typed, and lists the ones whose names contain the text, case ignored, names that start with it first. Groups "Roles", "Policies", "Users", "User groups", "Identity providers", each with its count, "(`<n>`)", or "(first 5 of `<n>`)" when it shows only the first 5. Choosing one opens its page and clears the box. "Loading IAM resources" while loading, "No matching IAM resources" when nothing matches. The console also finds policy actions and account tasks: left out.
- Active item in blue bold: "Dashboard", "Roles", "Policies", "IAM users" or "IAM user groups", following the page.
- The side nav is open on the dashboard, list and detail pages and on Create user group; closed on the wizards (Create role, Create policy, Create user, Create access key) and on Edit trust policy.
- Page header pattern: h1 + "Info" link on list and detail pages and most wizard steps. Lists: h1 with grey counter "(n)" and the description under it. Detail pages: h1 = resource name, actions on the right, no description.
- Tables: text filter placeholder "Search", numbered pagination, preferences cog, refresh icon button left of the actions. Most tables are multi selection (checkboxes). Policy rows have an expand toggle (preview of the policy JSON) and, for AWS managed policies, an orange cube icon before the name (left out: not in the official AWS icon package).
- Dates: details use `August 08, 2026, 16:53 (UTC+03:00)` (month name, 2-digit day, 24h, offset, no seconds); lists use relative times such as `3 months ago`, `96 days ago`.
- Changes made elsewhere (convention, DESIGN.md "Saves and changes made elsewhere"), on every form of IAM:
  - A trust policy and the criteria of an archive rule are replaced as a whole. When one changed since the form was opened, nothing is saved, the form keeps what was typed and a warning "<setting> changed since you opened this page" stands above the buttons, for a policy with "Stored policy" below it. A second save goes through.
  - Edit policy compares the default version: a new default version is refused when another version became the default since.
  - Edit role summary, the password policy and the thumbprints save only what the user changed. Password expiration, its days and the administrator reset count as one, and the warning names the stored values that the next save replaces. The last thumbprint is never removed, also when another one was removed elsewhere.
  - Tags are saved one by one. "Manage tags" lists the tags of AWS services for reading only.
  - A save without a change sends nothing and goes back or closes the dialog.

### Playground routes

| Page                     | Path                                          |
| ------------------------ | --------------------------------------------- |
| Dashboard                | `/iam/dashboard`                              |
| Roles / Create role      | `/iam/roles`, `/iam/roles/create`             |
| Role                     | `/iam/roles/<encoded role name>`              |
| Edit trust policy        | `/iam/roles/<encoded role name>/trust-policy` |
| Attach policies (role)   | `/iam/roles/<encoded role name>/attach`       |
| Policies / Create policy | `/iam/policies`, `/iam/policies/create`       |
| Policy                   | `/iam/policies/<encoded policy ARN>`          |
| Edit policy              | `/iam/policies/<encoded policy ARN>/edit`     |
| Users / Create user      | `/iam/users`, `/iam/users/create`             |
| User                     | `/iam/users/<encoded user name>`              |
| Create access key        | `/iam/users/<encoded user name>/access-key`   |
| Add user to groups       | `/iam/users/<encoded user name>/groups`       |
| Attach policies (user)   | `/iam/users/<encoded user name>/attach`       |
| User groups / Create     | `/iam/groups`, `/iam/groups/create`           |
| User group               | `/iam/groups/<encoded group name>`            |
| Add users (group)        | `/iam/groups/<encoded group name>/users`      |
| Attach policies (group)  | `/iam/groups/<encoded group name>/attach`     |
| Identity providers       | `/iam/identity-providers`                     |
| Add an Identity provider | `/iam/identity-providers/create`              |
| Identity provider        | `/iam/identity-providers/<encoded ARN>`       |
| Account settings         | `/iam/account-settings`                       |
| Edit password policy     | `/iam/account-settings/password-policy`       |

Other services link to `/iam/roles/<encodeURIComponent(roleName)>` (Lambda execution roles) and rely on `GET /api/iam/roles` returning `{ roles: [{ roleName, arn, path, description, createDate, ... }] }`.

## Dashboard

- Breadcrumbs: IAM > Dashboard. h1 "IAM Dashboard" + Info, refresh icon button at the far right of the header (aria "Refresh IAM resources data").
- Two columns, about 2/3 and 1/3.
- Left, container h2 "IAM resources" with its own refresh icon button (aria "Refresh IAM resources data"), description "Resources in this AWS Account". Five counters in one row, separated by vertical dividers, label above, big number below as a link: "User groups", "Users", "Roles", "Policies", "Identity providers". The Policies counter counts customer managed policies only (it read 11 while the Policies list counter read 1616).
- Left, container h2 "What's new" (external icon) + link "View all", description "Updates for features in IAM", bullet list of announcement links with grey relative dates, "more" expander.
- Right, container h2 "AWS Account": "Account ID" (copy icon, aria "Copy Account ID") `<account id>`; "Account Alias" with link "Create"; "Sign-in URL for IAM users in this account" (copy icon, aria "Copy Sign-in URL") `https://<account id>.signin.aws.amazon.com/console`.
- Right, container h2 "Tools" (external icon): link "Policy simulator" + "The simulator evaluates the policies that you choose and determines the effective permissions for each of the actions that you specify."
- Right, container h2 "Additional information" (external icon): links "Security best practices in IAM", "IAM documentation", "Videos, blog posts, and additional resources".
- Playground keeps: the "IAM resources" counters (from GetAccountSummary), "AWS Account" with Account ID and Account Alias, "Tools" (the link opens Playground's Policy simulator, without the external icon) and "Additional information" (external links to the AWS documentation). Leaves out What's new (AWS's news feed) and the Sign-in URL (it points at the AWS sign-in page, which does not reach the emulator).
- Account Alias (built without a capture): the alias with inline links "Edit" and "Delete" (aria "Edit account alias", "Delete account alias"), or "Create" (aria "Create account alias"). Create and Edit open a modal "Create alias for AWS account `<account id>`" / "Edit alias for AWS account `<account id>`" with "Preferred alias" (constraint "Use 3 to 63 lowercase letters, numbers and hyphens.") and primary "Create alias" / "Save changes"; flash "Account alias `<alias>` saved.". Delete asks "Delete account alias?" (primary "Delete"), flash "Account alias `<alias>` deleted.". The alias is checked before sending: length, characters, a hyphen at either end, two hyphens in a row.

## Identity providers (built without a capture)

- Side nav "Identity providers" under "Access Management", after "IAM user groups". Breadcrumbs IAM > Identity providers [> `<provider>`] [> Add provider]. Dashboard counter "Identity providers" (GetAccountSummary `Providers`).
- List: h1 "Identity providers (`<n>`)" + Info, description "Use an identity provider (IdP) to manage your user identities outside of AWS, and give them permissions to use AWS resources in your account.", search "Find identity providers", columns "Provider" (link; SAML name or OIDC URL without https://) | "Type" ("SAML" / "OpenID Connect") | "Creation time". Single selection; "Delete" (shared typed-confirmation dialog, flash "Identity provider `<name>` was deleted.") and primary "Add provider". Empty: "No identity providers".
- Add provider (page, side nav closed): h1 "Add an Identity provider", container "Configure provider" with tiles "Provider type": "SAML" / "OpenID Connect" (descriptions from the console's tiles). SAML: "Provider name" ("Enter a meaningful name to identify this provider.", "Maximum 128 characters. Use alphanumeric or '.\_-' characters."), "Metadata document" ("This document is issued by your IdP.", file upload "Choose file"). OpenID Connect: "Provider URL" (placeholder "https://"), "Audience". Container "Add tags - optional" with the tag editor. Primary "Add provider", flash "Identity provider `<name>` added.", then the provider page. A taken name or a refused URL shows on its field.
- Provider page: h1 name, "Delete". "Summary": Provider, Provider type, Creation time, ARN (copy).
  - SAML: "Metadata" (Valid until, Size; "Download metadata" saves `<name>-metadata.xml`, "Replace metadata" opens a file upload modal). "SAML encryption": "Assertion encryption mode" with "Edit" (radios "Allowed" / "Required"; Required is disabled until the provider has a private key), table "Private keys (`<n>`)" (Key ID | Added) with "Remove" (disabled for the last key while Required) and "Add private key" (PEM file, at most 2).
  - OpenID Connect: table "Audiences (`<n>`)" with "Remove audience" (not the last one) and "Add audience"; table "Thumbprints (`<n>`)" with "Manage" (up to 5 rows of 40 hexadecimal characters).
  - "Tags (`<n>`)" with "Manage tags", as on roles.

## Account settings (built without a capture)

- Side nav "Account settings" under "Access Management", after "IAM user groups". Breadcrumbs IAM > Account settings. h1 "Account settings" + Info.
- Container h2 "Password policy", action "Edit" (aria "Edit password policy"). Without a policy: "This AWS account uses the following default password policy:" and the bullets "Minimum password length is 8 characters", "Include a minimum of three of the following mix of character types: uppercase, lowercase, numbers, and non-alphanumeric character symbols", "Must not be identical to your AWS account name or email address". With a policy: "This AWS account uses the following custom password policy:" and one bullet per rule: "Minimum password length is `<n>` characters", "Require at least one uppercase letter from the Latin alphabet (A-Z)", "... lowercase letter ... (a-z)", "Require at least one number", "Require at least one non-alphanumeric character (! @ # $ % ^ & \* ( ) \_ + - = [ ] { } | ')", "Password expires in `<n>` day(s)" or "Never expire password", "Password expiration requires administrator reset", "Allow users to change their own password", "Remember last `<n>` password(s) and prevent reuse".
- Edit password policy (page, side nav closed): h1 "Edit password policy", container "Password policy" with tiles "IAM default" ("Apply default password requirements.") / "Custom" ("Apply customized password requirements."). Custom shows "Password minimum length" ("Enforce a minimum length of characters.", "Needs to be between 6 and 128."), "Password strength" (four checkboxes, the rule texts above), "Other requirements": "Turn on password expiration" (then "Expire passwords in day(s)", 1 to 1095), "Password expiration requires administrator reset" (only with expiration), "Allow users to change their own password", "Prevent password reuse" (then "Remember password(s)", 1 to 24). Footer "Cancel" / primary "Save changes", flash "Password policy updated.". IAM default deletes the policy.
- Container h2 "Security Token Service (STS)", sub-heading "Session tokens from the STS endpoints" with "Edit" (aria "Edit global endpoint") and "Global endpoint": "Valid only in AWS Regions enabled by default" or "Valid in all AWS Regions". Edit opens "Edit global endpoint session tokens" with the two options as radios, primary "Save changes", flash "Global endpoint session tokens updated.". The console's Regional endpoints table is left out: the emulator serves one Region.

## Roles

- Breadcrumbs: IAM > Roles. Full-page table, h1 "Roles" with counter "(33)" + Info.
- Description: "An IAM role is an identity you can create that has specific permissions with credentials that are valid for short durations. Roles can be assumed by entities that you trust."
- Actions in order: refresh icon button (aria "Refresh roles"), "Delete" (normal, disabled without a selection), primary "Create role".
- Text filter "Search" only (no type filter), pagination, preferences.
- Multi-selection (checkboxes, select-all in the header).
- Columns: Role name (default sort, ascending) | Trusted entities | Last activity.
  - Role name: link to the role page.
  - Trusted entities, one line per principal type:
    - `AWS Service: <service>`, where `<service>` is the service principal without `.amazonaws.com` (`lambda`, `email.cognito-idp`, `ops.apigateway`).
    - Service-linked roles append ` (Service-Linked Role)`; "Service-Linked Role" is a popover trigger (dotted underline) inside the brackets.
    - `Account: <account id>`.
    - `Identity Provider: arn:aws:iam::<account id>:saml-provider/<provider name>`.
  - Last activity: "-" when never used (every row in the capture); otherwise a relative time (convention, the role page shows "3 months ago").
- Below the table, container "Roles Anywhere" + Info + "Manage" with three marketing columns (left out).
- Empty state (convention): bold "No roles to display", normal button "Create role".
- Delete with several roles selected (convention): one dialog listing every selected role, confirmation "delete".
- Playground keeps the table; leaves out "Roles Anywhere".

## Create role

- Breadcrumbs: IAM > Roles > Create role. Side nav closed. Wizard with the left step list: "Step 1" "Select trusted entity", "Step 2" "Add permissions", "Step 3" "Name, review, and create". Later steps are disabled until reached.
- Footers: step 1 "Cancel" (link), primary "Next". Step 2 "Cancel" (link), "Previous" (normal), primary "Next". Step 3 "Cancel" (link), "Previous" (normal), primary "Create role".

### Step 1: Select trusted entity (+ Info)

- Container h2 "Trusted entity type": tiles, 3 columns (two rows), "AWS service" selected on load. Label, description, value:

| Tile                | Description                                                                                                                      | Value               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| AWS service         | "Allow AWS services like EC2, Lambda, or others to perform actions in this account."                                             | AWS_SERVICE         |
| AWS account         | "Allow entities in other AWS accounts belonging to you or a 3rd party to perform actions in this account."                       | AWS_ACCOUNT         |
| Web identity        | "Allows users federated by the specified external web identity provider to assume this role to perform actions in this account." | WEB_IDENTITY        |
| SAML 2.0 federation | "Allow users federated with SAML 2.0 from a corporate directory to perform actions in this account."                             | SAML_FEDERATION     |
| Custom trust policy | "Create a custom trust policy to enable others to perform actions in this account."                                              | CUSTOM_TRUST_POLICY |

- AWS service: container h2 "Use case", description "Allow an AWS service like EC2, Lambda, or others to perform actions in this account." FormField "Service or use case", Select, placeholder "Choose a service or use case" (italic grey).
- After a service is chosen (convention): a radio group of use cases appears under the Select; for Lambda the single use case is "Lambda" with "Allows Lambda functions to call AWS services on your behalf." (that text is verbatim: step 3 prefills the role Description with it).
- AWS account (convention): radios "This account (`<account id>`)" / "Another AWS account" (with "Account ID" input), checkboxes "Require external ID", "Require MFA".
- Custom trust policy (convention): container "Custom trust policy" with the policy editor (as in Edit trust policy) prefilled with `{"Version": "2012-10-17", "Statement": [{"Sid": "Statement1", "Effect": "Allow", "Principal": {}, "Action": "sts:AssumeRole"}]}`.
- Playground keeps all five tiles. AWS service offers the services Playground covers that assume roles (Amplify, API Gateway, Bedrock, Bedrock AgentCore, EC2, Elastic Container Service (use case "Elastic Container Service Task"), EventBridge, Lambda, RDS ("RDS - Enhanced Monitoring"), S3 ("S3 Batch Operations"), SNS); Custom trust policy covers any other principal.
- Web identity (built without a capture): container h2 "Web identity" with the tile's description. "Identity provider" Select (link "Add an identity provider" next to it) with the groups "Built-in providers" ("Amazon Cognito", "Login with Amazon", "Facebook", "Google") and "OpenID Connect providers in this account". A built-in provider asks for "Identity pool ID" (Cognito), "Application ID" (Amazon, Facebook) or "Audience" (Google) in an input; an OpenID Connect provider offers its audiences in an "Audience" Select. The trust policy allows `sts:AssumeRoleWithWebIdentity` for the Federated principal (the provider ARN, or `cognito-identity.amazonaws.com`, `www.amazon.com`, `graph.facebook.com`, `accounts.google.com`) with `StringEquals` on `<provider>:aud` (`:app_id` for Amazon and Facebook).
- SAML 2.0 federation (built without a capture): container h2 "SAML 2.0 federation". "SAML 2.0-based provider" Select of the account's SAML providers (with "Add an identity provider"), "Access to AWS" radios "Allow programmatic access only" / "Allow programmatic and AWS Management Console access" (default). Console access adds `StringEquals` `SAML:aud` = `https://signin.aws.amazon.com/saml`; programmatic access asks for "Attribute" (SAML:aud, SAML:edupersonaffiliation, SAML:edupersonorgdn, SAML:edupersonprincipalname, SAML:iss, SAML:namequalifier, SAML:sub, SAML:sub_type) and "Value". The action is `sts:AssumeRoleWithSAML`.

### Step 2: Add permissions (+ Info)

- Tiles, 2 columns: "Use existing policy" (selected) - "Attach an existing managed policy to the role." / "Create inline policy" - "Create a new policy that will be attached directly to the role." The inline branch (built without a capture) shows the "Policy editor" container of Create policy and a container "Inline policy details" with "Policy name" ("Enter a meaningful name to identify this policy.", "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters."). The review lists it as Type "Customer inline", Attached as "Permissions policy". If IAM refuses the policy, Playground deletes the new role again.
- Container table h2 "Permissions policies" with counter "(1244)" + Info, refresh icon button (aria "Refresh policies"), no other actions. Description "Choose one or more policies to attach to your new role."
- Text filter "Search", FormField "Filter by Type" Select, default "All types" (options not captured; convention: "All types", "AWS managed", "Customer managed", "AWS managed - job function"). Pagination, preferences.
- Multi-selection (checkboxes). Columns: Policy name (default sort, ascending; header has an external-link icon, the link opens the policy in a new tab) | Type | Description.
  - Row: checkbox, expand toggle, policy icon, policy name link.
  - Type: "AWS managed", "AWS managed - job function", "Customer managed" (convention).
- The list is shorter than the Policies list (1244 vs 1616): service-linked role policies (path `/aws-service-role/`, for example "AccessAnalyzerServiceRolePolicy") are not offered.
- Container-variant expandable section "Set permissions boundary - _optional_", collapsed: "Set a permissions boundary to control the maximum permissions this role can have. This is not a common setting but can be used to delegate permission management to others." + "Learn more about permission boundaries", radios "Create role without a permissions boundary" (selected) / "Use a permissions boundary to control the maximum role permissions". Playground keeps the text and the radios (not the "Learn more" link) and shows the single-selection "Permissions policies" table once the second radio is chosen.
- "Next" is enabled with no policy selected.

### Step 3: Name, review, and create

- h1 "Name, review, and create", no Info.
- Container "Role details":

| Field       | Description                                      | Control                                                                       | Constraint                                                          |
| ----------- | ------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Role name   | "Enter a meaningful name to identify this role." | Input, empty, no placeholder                                                  | "Maximum 64 characters. Use alphanumeric and '+=,.@-_' characters." |
| Description | "Add a short explanation for this role."         | Textarea (resizable), prefilled with the use case text, or empty (convention) | see below                                                           |

- Description constraint, verbatim: `` Maximum 1000 characters. Use letters (A-Z and a-z), numbers (0-9), tabs, new lines, or any of the following characters: _+=,. @-/\[{}]!#$%^*():;"'` ``
- Neither field is marked optional; Description has no "- optional" suffix.
- h2 "Step 1: Select trusted entities" with normal button "Edit" (aria "Edit trust policy", goes back to step 1). Under it a container h3 "Trust policy" with a read-only code view (line numbers, grey background, 4-space indent). The generated Lambda trust policy, verbatim:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["sts:AssumeRole"],
      "Principal": {
        "Service": ["lambda.amazonaws.com"]
      }
    }
  ]
}
```

- h2 "Step 2: Add permissions" with "Edit" (aria "Edit permissions"). With nothing selected: bold centred "No permissions added". With policies (convention): table "Permissions policy summary", columns Policy name | Type | Attached as ("Permissions policy").
- h2 "Step 3: Add tags", then container h3 "Add tags" + Info, description "Tags are key-value pairs that you can add to AWS resources to help identify, organize, or search for resources." Tag editor with no rows: "No tags associated with the resource.", normal button "Add new tag", hint "You can add up to 50 more tags." Row fields (convention): "Key", "Value - optional", "Remove".
- On success (convention): go to the Roles list with a green flash "Role `<role name>` created."
- A role whose trust policy names `ec2.amazonaws.com` also gets an instance profile with the name and path of the role, as the console does for the EC2 use case. When a profile with that name exists already, the create fails with IAM's message under Role name and the new role is deleted again.
- `?service=<use case>` opens the wizard with that service chosen (convention). EC2's "Create new IAM profile" uses `?service=ec2`.

## Role details

- Breadcrumbs: IAM > Roles > `<role name>`. h1 = role name + Info. Header actions: "Delete" only (normal).
- Container h2 "Summary", action "Edit" (normal, aria "Edit role summary for `<role name>`"). Key-value pairs, 2 columns, row by row:

| Label                    | Value                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Creation date            | `August 08, 2026, 16:53 (UTC+03:00)`                                                                          |
| ARN                      | `arn:aws:iam::<account id>:role/<role name>`, copy icon before the text (aria "Copy ARN")                     |
| Last activity            | green success icon + "3 months ago" as a popover trigger (dotted underline); "-" when never used (convention) |
| Maximum session duration | "1 hour"                                                                                                      |
| Instance profile ARN     | (convention) one pair per instance profile that holds the role; left out without one                          |

- Edit role summary (built without a capture): a dialog "Edit role summary" with "Description" (textarea, "Add a short explanation for this role.", "Maximum 1000 characters."; empty clears it) and "Maximum session duration" (Select "1 hour", "2 hours", "4 hours", "8 hours", "12 hours", "Custom duration"; custom asks for "Duration in seconds", "From 3600 to 43200 seconds (1 to 12 hours)."). Primary "Save changes", flash "Role `<role name>` updated.".
- Tabs in order: "Permissions", "Trust relationships", "Tags (2)" (counter), "Last Accessed", "Revoke sessions".
- Revoke sessions tab (built without a capture): container "Revoke active sessions" with the action "Revoke active sessions" and two paragraphs (what revoking does; that Playground adds the inline policy `AWSRevokeOlderSessions`, as the console does). The dialog "Revoke active sessions?" needs the checkbox "I acknowledge that I am revoking all active sessions for this role." before its primary "Revoke active sessions"; flash "Active sessions of `<role name>` revoked.". The policy denies `*` on `*` with `DateLessThan` `aws:TokenIssueTime` = the time of the request. The tab keeps the console's text (sessions issued later keep their permissions), although the emulator also denies later sessions while the policy exists (see "Emulator behaviour").

### Permissions tab

- Container table h2 "Permissions policies" with counter "(1)" + Info. Description "You can attach up to 20 managed policies."
- Actions in order: refresh icon button (aria "Refresh policies"), "Simulate" (external icon, opens the Policy simulator), "Remove" (disabled without a selection), "Add permissions" (dropdown button, normal).
- "Add permissions" items (convention): "Attach policies", "Create inline policy".
- "Create inline policy" (built without a capture, the same for users and user groups): a page with the side nav closed and the breadcrumb "Create inline policy", the two steps of Create policy: "Specify permissions" (the policy editor) and "Review and create" ("Policy details" with "Policy name" only, and "Permissions defined in this policy" with "Edit"). Primary "Create policy", flash "Policy `<policy name>` created.", back to the Permissions tab. A name the role, user or group already uses fails on the name field ("`<name>` already has an inline policy named `<policy>`."), since IAM would replace that policy without asking.
- Text filter "Search", FormField "Filter by Type", Select "All types". Pagination, preferences. Multi-selection (checkboxes).
- Columns: Policy name (default sort, ascending; external-link icon in the header) | Type | Attached entities.
  - Policy name: expand toggle, policy icon, link.
  - Type: "AWS managed" (seen); "Customer managed", "Customer inline" (convention).
  - Attached entities: a number as a popover trigger ("8").
- Container-variant expandable section "Permissions boundary (not set)", collapsed ("(not set)" in grey). Contents: "Set a permissions boundary to control the maximum permissions this role can have. This is not a common setting but can be used to delegate permission management to others." + "Learn more about permission boundaries" + "Set permissions boundary".
- With a boundary (built without a capture): "Permissions boundary (set)" with "Policy name" (link) and "Type", and the actions "Remove boundary" (dialog "Remove permissions boundary?", flash "Permissions boundary removed from `<name>`.") and "Change boundary". The same section sits on the user Permissions tab.
- "Set permissions boundary" / "Change boundary" open a page (built without a capture, side nav closed, breadcrumb "Set permissions boundary"): h1 "Set permissions boundary for `<name>`", a single-selection "Permissions policies" table, primary "Set boundary" (disabled until another policy is chosen), flash "Permissions boundary set for `<name>`.", back to the Permissions tab.
- Expandable section "Generate policy based on CloudTrail events" (expanded) with "Generate policy" and "No requests to generate a policy in the past 7 days." Left out.
- Playground keeps the table with "Simulate", "Remove" and "Add permissions", and the boundary section; leaves out the CloudTrail section. "Simulate" opens the Policy simulator in the same tab with the role chosen, so it has no external icon.

### Trust relationships tab

- Container h2 "Trusted entities", no Info, action "Edit trust policy" (normal). Description "Entities that can assume this role under specified conditions."
- Read-only code view of the stored trust policy as is (key order and string-vs-array kept): line numbers, grey background, 4-space indent, no copy button. Captured example:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

### Tags tab

- Container table h2 "Tags" with counter "(2)" + Info, action "Manage tags" (normal). Description "Tags are key-value pairs that you can add to AWS resources to help identify, organize, or search for resources."
- Columns: Key | Value. No selection, no filter, no pagination.
- Empty state (convention): "No tags associated with the resource."
- "Manage tags" (convention): a page with the tag editor of Create role step 3 and "Save changes".

## Edit trust policy

- Breadcrumbs: IAM > Roles > `<role name>` > Edit trust policy. Side nav closed. h1 "Edit trust policy", no Info, no description.
- One container, no header, holding the policy editor:
  - Left: code editor, line numbers with fold arrows, current-line highlight, prefilled with the stored trust policy. Bottom-right status bar "7:15" (line:column, a button) and "JSON". Icon button (aria "Open action palette (F1)") top right of the editor. Under the editor, normal button "+ Add new statement".
  - Right: statement editor side panel (note only): "Edit statement" + "Remove" (aria "Remove the current statement - 1"), "Add actions for STS" with search "Search actions", checkbox "All actions (sts:*)", groups "Read" (4) and "Read or write" (10) of STS action checkboxes each with "Info" ("AssumeRole" checked), "Add a principal" + "Add", "Add a condition - _optional_" + "Add".
  - Bottom bar: disabled tabs "Security: 0", "Errors: 0", "Warnings: 0", "Suggestions: 0" (validation counters) on the left; buttons "Check for new access", "Preview external access" on the right.
  - Footer inside the container: "Cancel" (normal, bordered), primary "Update policy".
- Playground keeps: the code editor (Cloudscape code editor, JSON), the "Errors" count from JSON parsing, "Cancel", "Update policy". Leaves out the side panel, "Add new statement", "Check for new access", "Preview external access".

## Delete role dialog

- Opened by "Delete" on the role page (and on the Roles list with one role selected, convention). Modal, close "X" (aria "Close modal").
- Header: "Delete `<role name>`?"
- Body, verbatim, the role name in bold: "Delete **`<role name>`** permanently? This will also delete all its inline policies and any attached instance profiles."
- Playground's text names the instance profile instead of "any attached instance profiles" (convention): "This will also delete all its inline policies and the instance profile `<name>`." A role without a profile: "This will also delete all its inline policies."
- Warnings in the dialog (convention): "Instances use the instance profile `<name>`: `<id> (<name>)`. Without it, their applications lose the permissions of the role." and "The role `<role name>` cannot be deleted, because it is in an instance profile with another name: `<name>`. Remove the role from it with the AWS CLI or an SDK first."
- Of the instance profiles, only the one with the role's own name is deleted. As in the console, a role in a profile with another name cannot be deleted: "The role `<role name>` is in the instance profile `<name>`. Remove the role from it with the AWS CLI or an SDK first. Nothing was deleted."
- Bordered table: Role name | Last activity, one row: `<role name>` | "96 days ago" (relative, in days; "-" when never used, convention).
- Small grey note: "Note: Recent activity usually appears within 4 hours. Data is stored for a maximum of 365 days, depending when your region began supporting this feature." + "Learn more" (external).
- "This action cannot be undone."
- Divider, then "To confirm deletion, enter the role name in the text input field." with a text input, placeholder = the role name (italic grey), no label.
- Footer: "Cancel" (link), "Delete" (primary, disabled until the input equals the role name).
- On success (convention): back to the Roles list with a green flash "Role `<role name>` deleted."
- Playground: same dialog; the emulator must detach managed policies and delete inline policies first (DeleteRole fails with DeleteConflict otherwise, convention).

## Policies

- Breadcrumbs: IAM > Policies. Full-page table, h1 "Policies" with counter "(1616)" + Info. The counter includes every AWS managed policy.
- Description: "A policy is an object in AWS that defines permissions."
- Actions in order: refresh icon button (aria "Refresh policies"), "Actions" (dropdown, disabled without a selection), "Delete" (disabled without a selection), primary "Create policy".
- "Actions" items (convention): "Attach", "Detach", "Set as permissions boundary".
- Text filter "Search", FormField "Filter by Type", Select default "All types". Options not captured (convention): "All types", "AWS managed", "Customer managed", "AWS managed - job function". Pagination ("1 ... 81"), preferences.
- Single selection (radio, header cell "Select data for").
- Columns: Policy name (default sort, ascending) | Type | Used as | Description.
  - Policy name: expand toggle (preview), policy icon, link to the policy page (same tab, no external icon).
  - Type: "AWS managed", "AWS managed - job function", "Customer managed".
  - Used as: "None" or "Permissions policy (4)" (count of attachments). Convention: "Permissions boundary (n)", or both comma-separated.
  - Description: policy description, truncated (empty in the captures).
- Empty state (convention, a filter with no match): bold "No matches", "We can't find a match.", "Clear filters".
- Playground keeps the table with "Actions", "Delete" and "Create policy". "Actions" (built without a capture) opens a dialog for the selected policy: "Attach" (header "Attach `<policy>`", the roles, users and groups it is not attached to, primary "Attach policy"), "Detach" ("Detach `<policy>`", the entities it is attached to, primary "Detach policy") and "Set as permissions boundary" ("Set `<policy>` as a permissions boundary", the roles and users it does not bound yet, primary "Set boundary"). Flashes: "Attached `<policy>` to `<names>`.", "Detached `<policy>` from `<names>`.", "Set `<policy>` as the permissions boundary of `<names>`."; each failure gets its own error flash.

## Create policy

- Breadcrumbs: IAM > Policies > Create policy. Side nav closed. Wizard steps: "Step 1" "Specify permissions", "Step 2" "Review and create" (disabled until reached).
- Step 1 footer: "Cancel" (link), primary "Next".

### Step 1: Specify permissions (+ Info)

- Description: "Add permissions by selecting services, actions, resources, and conditions. Build permission statements using the JSON editor."
- Container h2 "Policy editor". Header actions: segmented control "Visual" | "JSON" ("Visual" selected on load), "Actions" (dropdown, items not captured), icon button (aria "Expand Policy Editor to fill viewport").
- Visual (captured on load only): h3 "Select a service", "Specify what actions can be performed on specific resources in a service.", FormField "Service" Select "Choose a service", "Select a service to add to this policy", button "Add more permissions".
- JSON: same editor as Edit trust policy. Line numbers with fold arrows, status bar "7:15" and "JSON", button "+ Add new statement" under the editor. Default document, verbatim (indented with tabs; the cursor starts inside the `Action` array, which is line 7 column 15):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "Statement1",
      "Effect": "Allow",
      "Action": [],
      "Resource": []
    }
  ]
}
```

- Lines 7 and 8 carry "Suggestion" gutter markers (empty Action and Resource).
- Side panel (note only, left out): "Edit statement", "Statement1" + "Remove", "Add actions" with "Choose a service" search (placeholder "Search services") and an "Available" service list, "Add a resource" + "Add" (disabled), "Add a condition - _optional_" + "Add" (disabled).
- Under the editor: "6042 of 6144 characters remaining". The count ignores whitespace (the default document has 102 non-whitespace characters).
- Bottom bar: disabled tabs "Security: 0", "Errors: 0", "Warnings: 0", and button "Suggestions: 2".
- Playground keeps the Visual / JSON control (Visual on load), the default document, the characters-remaining line and the "Errors" count in JSON.
- Visual (built without a capture past the first screen): one expandable container per statement, header "`<service>` (`<Allow|Deny>`)" or "Statement `<n>`" before a service is chosen, with "Remove". Fields: "Effect" radios "Allow" / "Deny"; "Service" Select ("Choose a service", "Specify the service the statement applies to.", filtered by typing); then "Actions allowed" / "Actions denied" ("Specify actions from the service to be allowed."), the checkbox "All `<service>` actions (`<prefix>`:\*)" or a multiselect "Choose actions" grouped by access level ("List", "Read", "Write", "Permissions management", "Tagging"); "Resources" radios "Specific" ("Name the resources by ARN.", an "ARN" list with "Add ARN") / "All"; "Request conditions - _optional_" ("Separate several values with commas.") with "Condition key", "Operator" and "Value" rows and "Add condition". Under the statements, "Add more permissions". The JSON document is what is saved, and a change in the form writes only the element that was edited: the order of the keys, single values, numbers, booleans, `Id` and `Sid` stay as they are.
- A condition or ARN row that is not complete is not written yet. The JSON keeps the last complete conditions or resources meanwhile, and a line under the rows says so. Next is refused with an error at the field: "Enter a condition key.", "Enter a value, or remove the condition.", "Enter an ARN, or remove the row." and, already before Next, "Another condition has this operator and key already. Enter all values there, or change this one.", because a policy can hold only one condition per operator and key. The editor says "Statement `<n>`: complete or remove the rows with an error.". Only "Remove" takes a condition out. An empty value that is stored that way stays.
- A statement the visual editor cannot show (NotAction, NotResource, Principal, action wildcards such as `s3:Get*`, actions of several services, nested condition values, condition values with a comma or with a space at their start or end) stays as it is, shown read-only: "The visual editor does not show this statement, because `<reason>`. Edit it in JSON." A document that is not valid JSON shows the warning "The visual editor needs a valid policy" in Visual. A document that has the same key twice in one object, such as two `StringEquals` in a condition, shows "The visual editor does not show this policy" with the key, because writing it again would keep only the last one. JSON shows such a document as it is stored, without a new layout.
- Next stays on step 1 while a statement names no actions or no resources (IAM refuses it with "Policy statement must contain actions." or "Policy statement must contain resources."). In Visual the statement's fields say "Choose a service.", "Choose at least one action." or "Add an ARN, or choose All." and the editor "Statement `<n>`: choose a service." / "Statement `<n>`: choose at least one action." / "Statement `<n>`: add an ARN, or choose All."; in JSON "Statement `<n>` has no actions. Add an Action or NotAction element." or "Statement `<n>` has no resources. Add a Resource or NotResource element.". The same check runs in Create inline policy, Edit policy and the Create role inline policy.
- The page holds the Visual / JSON choice, so it survives the review step and a failed create. A failed create shows a red flash "Failed to create policy" with IAM's message, and a refused document also shows the message in the editor. When a retry succeeds, its success flash replaces the failure flash (Create role, Create user, Create user group and the policy forms do the same).

### Step 2: Review and create (not captured, convention)

- h1 "Review and create" + Info, description "Review the permissions, specify details, and tags."
- Container "Policy details":
  - "Policy name", description "Enter a meaningful name to identify this policy.", input, placeholder "Enter a policy name", constraint "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters."
  - "Description - _optional_", description "Add a short explanation for this policy.", textarea, constraint "Maximum 1,000 characters. Use alphanumeric and '+=,.@-_' characters."
- Container table "Permissions defined in this policy" + Info, action "Edit" (back to step 1). Columns: Allow (n of m services) | Access level | Resource | Request condition. Playground shows the policy summary below (also in the Create inline policy and Edit policy reviews).
- Container "Add tags - _optional_" + Info, the tag editor of Create role step 3.
- Footer: "Cancel" (link), "Previous", primary "Create policy". On success: Policies list with a green flash "Policy `<policy name>` created."

## Policy details

- Breadcrumbs: IAM > Policies > `<policy name>`. h1 = policy name + Info.
- Header actions in order: "Edit" (normal, aria "Edit policy permissions"), "Delete" (normal). AWS managed policies (convention): no Edit or Delete.
- Container h2 "Policy details", no actions. Key-value pairs, 4 columns with vertical dividers:

| Label         | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| Type          | "Customer managed" (or "AWS managed", "AWS managed - job function")                  |
| Creation time | `January 28, 2026, 21:45 (UTC+02:00)`                                                |
| Edited time   | `May 09, 2026, 17:26 (UTC+03:00)` (the policy's UpdateDate, convention)              |
| ARN           | `arn:aws:iam::<account id>:policy/<policy name>`, copy icon (aria "Copy ARN"), wraps |

- Tabs in order: "Permissions", "Entities attached", "Tags", "Policy versions (2)" (counter), "Last Accessed". Playground keeps all five.

### Permissions tab

- Container h2 "Permissions defined in this policy" + Info. Actions in order: "Copy" (normal, copy icon), "Edit" (normal, aria "Edit policy permissions"), segmented control "Summary" | "JSON" (the capture had JSON selected; Summary is the console default, convention).
- Description, verbatim, no final period: "Permissions defined in this policy document specify which actions are allowed or denied. To define permissions for an IAM identity (user, user group, or role), attach a policy to it"
- JSON: read-only code view of the default version, line numbers, grey background, 4-space indent, syntax colours.
- Summary (convention, built without a capture): an embedded table per effect, h3 "Allow (`<n>` of `<m>` services)" (and "Deny (...)" when the policy denies), columns Service | Access level | Resource | Request condition. Access level reads "Full access", or "Full: `<levels>`" and "Limited: `<levels>`" on separate lines; "All services" for `*`, "All actions except `<actions>`" for NotAction, "Unknown actions: `<names>`" for names the service does not have, and the prefix with the action names for a service Playground does not know. Resource reads "All resources" or the ARNs; Request condition "None" or "`<key>` `<operator>` `<values>`" lines. `m` is the number of services the editor knows.
- "Edit" opens the policy editor of Create policy step 1 prefilled; saving creates a new default version (convention).
- Playground keeps "Copy", "Edit" and the "Summary" | "JSON" control (Summary on load).

### Entities attached tab

- Container table h2 "Attached as a permissions policy" with counter "(2)", no Info. Actions: "Attach" (normal), "Detach" (disabled without a selection).
- Description: "To grant permissions to an entity, attach a permissions policy to it."
- Text filter "Search", FormField "Filter by Entity type", Select "All types". Pagination, preferences. Multi-selection (checkboxes).
- Columns: Entity name (default sort, ascending) | Entity type. Entity name is plain text in the capture (no link). Entity type values: "IAM Users", "Roles" (seen); "IAM user groups" (convention).
- Second container table h2 "Attached as a permissions boundary (0)", actions "Remove boundary" (disabled), "Set boundary", "Change" (disabled), description "Use this policy as a permissions boundary to control the maximum permissions that an entity can have. This is an advanced feature used to delegate permissions management to others.", same filter and columns, empty state "Policy not set as a permissions boundary for any entity." + normal button "Set this policy as a permissions boundary". Playground (built without a capture for the dialogs): "Set boundary" and the empty-state button open the "Set as permissions boundary" dialog of the Policies list; "Remove boundary" confirms with "Remove permissions boundary?" (flash "Removed the permissions boundary of `<names>`."); "Change" opens "Change permissions boundary" with a single-selection policy table and primary "Change boundary" (flash "Changed the permissions boundary of `<names>` to `<policy>`.").
- Empty state of the first table (convention): "No entities attached." Hint: "Attach" opens a picker of roles, users and groups (convention).

### Tags tab (not captured)

- Same as the role Tags tab (convention): table "Tags" with Key | Value, "Manage tags".

### Policy versions tab

- Container table h2 "Versions of this policy" with counter "(2)" + Info. Actions: "Set as default" (disabled without a selection), "Delete" (disabled without a selection).
- Description: "Each time you update a policy, you create a new version. You can have up to 5 versions of a customer managed policy."
- No text filter. Pagination, preferences. Multi-selection checkboxes; the default version's checkbox is disabled.
- Columns: Policy version | Creation time (default sort, descending).
  - Policy version: expand toggle (preview of that version's JSON), plain text "Version 2", then a blue badge "Default" on the default version.
  - Creation time: relative, "6 months ago".
- "Set as default" applies to one non-default version; "Delete" to non-default versions (convention).

## Users

- Breadcrumbs: IAM > IAM users.
- Full-page table. Header h1 "IAM users" with counter "(9)" + Info.
- Description: "An IAM user is an identity with long-term credentials that is used to interact with AWS in an account."
- Actions in order: refresh icon button (aria "Refresh users list"), "Delete user" (normal, disabled without a selection), primary "Create user".
- Filter placeholder "Search", pagination, preferences.
- Columns, all visible by default, in order: User name | Path | Groups | Last activity | MFA | Password age | Console last sign-in | Access key ID | Active key age | Access key last used | ARN | Creation time | Console access | Signing certs. Default sort: User name ascending. The table scrolls horizontally at 1440 px.

| Column               | Cell format                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| User name            | link to the user page                                                                                                                       |
| Path                 | "/"                                                                                                                                         |
| Groups               | count; "0" plain, "1" and up a popover trigger (dotted underline) listing the groups (popover content convention)                           |
| Last activity        | "-", or warning StatusIndicator "`<n>` days ago" as a popover trigger                                                                       |
| MFA                  | "-" or "Virtual (1)"                                                                                                                        |
| Password age         | "-" or warning "`<n>` days"                                                                                                                 |
| Console last sign-in | "-" or warning "`<n>` days ago"                                                                                                             |
| Access key ID        | "-" or "Active - `<access key id>`", truncated with an ellipsis. Inactive key "Inactive - `<access key id>`", two keys stacked (convention) |
| Active key age       | "-" or "`<n>` days" with StatusIndicator: success (green) at 53 days, warning from 129 days up (threshold 90 days, convention)              |
| Access key last used | "-" without a key; otherwise (convention) "`<n>` days ago" like Last activity, "-" when never used                                          |
| ARN                  | plain text `arn:aws:iam::<account id>:user/<user name>`, no copy                                                                            |
| Creation time        | relative time                                                                                                                               |
| Console access       | "Disabled" / "Enabled"                                                                                                                      |
| Signing certs        | "-"                                                                                                                                         |

- Empty state (convention): bold "No resources", "No users to display.", normal button "Create user".
- Playground keeps every column. MFA shows "Virtual (`<n>`)", Console access "Enabled" for a user with a console password, Signing certs "Active (`<n>`)" / "Inactive (`<n>`)" (convention). Password age and Console last sign-in always show "-".

## Create user

- Breadcrumbs: IAM > IAM users > Create user. Wizard, side nav closed.
- Left nav steps: "Step 1" "Specify user details", "Step 2" "Set permissions", "Step 3" "Review and create". Steps ahead of the current one are disabled.
- Footer per step: step 1 link "Cancel", primary "Next"; step 2 link "Cancel", normal "Previous", primary "Next"; step 3 link "Cancel", normal "Previous", primary "Create user".

### Step 1: Specify user details

- h1 "Specify user details", no description, no Info. One Container "User details":
  - FormField "User name": input, empty, no placeholder. Constraint: "The user name can have up to 64 characters. Valid characters: A-Z, a-z, 0-9, and + = , . @ _ - (hyphen)"
  - Checkbox, unchecked: "Provide user access to the AWS Management Console - _optional_", description "In addition to console access, users with SignInLocalDevelopmentAccess permissions can use the same console credentials for programmatic access without the need for access keys."
  - Info Alert: "If you are creating programmatic access through access keys or service-specific credentials for AWS CodeCommit or Amazon Keyspaces, you can generate them after you create this IAM user." + "Learn more" (external).
- With the box checked (built without a capture): "Console password" radios "Autogenerated password" ("You can view the password after you create the user.", default) / "Custom password" ("Enter a custom password for the user.", then a password input "Custom password" whose constraint lists the account's password policy, or IAM's default: "Must be at least 8 characters long. Must include at least three of the following mix of character types: uppercase letters (A-Z), lowercase letters (a-z), numbers (0-9), and symbols ! @ # $ % ^ & * ( ) _ + - = [ ] { } | '"), and the checkbox "Users must create a new password at next sign-in - Recommended" (checked, description "Users automatically get the IAMUserChangePassword policy to allow them to change their own password."). "Next" checks a custom password against those rules; a password IAM refuses brings the user back to step 1 with the message on the field.
- Playground leaves out the Identity Center user type question; the info alert stays.

### Step 2: Set permissions

- h1 "Set permissions", description "Add user to an existing group or create a new one. Using groups is a best-practice way to manage user's permissions by job functions." + "Learn more" (external).
- Container "Permissions options": Tiles, 3 columns, "Add user to group" selected on load (values in brackets):
  - "Add user to group" [addUserToGroup] - "Add user to an existing group, or create a new group. We recommend using groups to manage user permissions by job function."
  - "Copy permissions" [copyPermissions] - "Copy all group memberships, attached managed policies, and inline policies from an existing user."
  - "Attach policies directly" [attachPoliciesDirectly] - "Attach a managed policy directly to a user. As a best practice, we recommend attaching policies to a group instead. Then, add the user to the appropriate group."
- "Add user to group": container table "User groups" with counter "(1)", no description, no Info. Actions: refresh (aria "Refresh user groups"), normal "Create group". Filter "Search", pagination, preferences.
  - Columns: Group name (default sort, ascending) | Users | Attached policies | Created.
  - Group name: link. Users: count. Attached policies: policy name links. Created: `<YYYY-MM-DD> (<relative>)`, e.g. "2026-01-15 (10 months ago)".
  - Empty state (convention): "No resources", "No user groups to display.", "Create group".
- "Attach policies directly" (convention, not captured): container table "Permissions policies" with counter, description "Choose one or more policies to attach to your new user.", refresh, normal "Create policy" (external). Filter "Search" + "Filter by Type" Select "All types". Columns: Policy name | Type | Attached entities. Reuse the Create user group policies table.
- "Copy permissions" (convention): a "Users" table of existing users (User name | Groups | Last activity | Creation time), single selection, description "Choose the user whose group memberships, attached managed policies, and inline policies the new user gets." "Next" asks "Choose a user to copy permissions from." until one is chosen. The review lists the copied groups ("Permissions group") and the user's own managed and inline policies ("Permissions policy").
- Container-variant expandable section "Set permissions boundary - _optional_", collapsed. Content: "Set a permissions boundary to control the maximum permissions for this user. Use this advanced feature used to delegate permission management to others." + "Learn more", checkbox "Use a permissions boundary to control the maximum permissions", description "You can select one of the existing permissions policies to define the boundary." Playground shows a single-selection "Permissions policies" table once the box is checked; "Next" asks "Choose a policy to use as the permissions boundary." until one is chosen. The review lists it with Used as "Permissions boundary". Create role step 2 has its own wording and radio buttons (see there), and its review lists the boundary with Attached as "Permissions boundary".
- Playground keeps the three options and the permissions boundary section.

### Step 3: Review and create

- h1 "Review and create", description "Review your choices. After you create the user, you can view and download the autogenerated password, if enabled."
- Container "User details", KeyValuePairs 3 columns: "User name" = `<user name>` | "Console password type" = "None" | "Require password reset" = "No".
- Container table "Permissions summary": no counter, no filter, pagination only. Columns: Name (external-link icon) | Type | Used as. Empty: "No resources". With a group (convention): Name = group name, Type "Group", Used as "Permissions group"; with a policy: Type "AWS managed" / "Customer managed", Used as "Permissions policy".
- Container "Tags - _optional_", description "Tags are key-value pairs you can add to AWS resources to help identify, organize, or search for resources. Choose any tags you want to associate with this user." AttributeEditor, no rows: "No tags associated with the resource.", normal "Add new tag", hint "You can add up to 50 more tags." Row fields (convention): "Key", "Value - _optional_", "Remove".
- Playground keeps all three containers. "Console password type" is "None", "Autogenerated" or "Custom password"; "Require password reset" "Yes" or "No" (convention).
- If a step after CreateUser fails (a group, a policy, the copy or the password), Playground deletes the new user again.

### Retrieve password (built without a capture)

- After Create user with console access, the wizard is replaced by h1 "Retrieve password" + Info: success alert "User created successfully" ("You can view and download the user's password below. This is the last time this password will be available. ..."), container "Console sign-in details" with "User name" (copy) and "Console password" (masked "****************" with copy and "Show" / "Hide"). Actions: "Download .csv file" (`<user name>_credentials.csv`, columns "User name,Password"), primary "Return to users list". The console's sign-in URL and "Email sign-in instructions" are left out: the emulator has no console to sign in to.

## User details

- Breadcrumbs: IAM > IAM users > `<user name>`.
- Header h1 = user name + Info. Actions: one normal button "Delete".
- Container "Summary", KeyValuePairs 3 columns, read column by column:

| Column | Label                | Value                                                                                                                  |
| ------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1      | ARN                  | `arn:aws:iam::<account id>:user/<user name>`, inline copy icon before the text (aria "Copy ARN")                       |
| 1      | Created              | detail date                                                                                                            |
| 2      | Console access       | "Disabled", or "Enabled" with a console password (convention)                                                          |
| 2      | Last console sign-in | "-"                                                                                                                    |
| 3      | Access key 1         | without a key: link "Create access key" (opens Create access key). With a key (convention): `<access key id> - Active` |

- A second key adds "Access key 2" under it (convention).
- Tabs in order: Permissions, Groups, Tags, Security credentials, Last Accessed. Playground keeps all five.

### Permissions tab

- Container table "Permissions policies" with counter "(1)", no Info.
- Description: "Permissions are defined by policies attached to the user directly or through groups."
- Actions in order: refresh (aria "Refresh policies"), "Simulate" (normal, external-link icon), "Remove" (normal, disabled without a selection), "Add permissions" (normal button dropdown).
- "Add permissions" items (convention): "Attach policies", "Create inline policy".
- Filter "Search", then FormField "Filter by Type" Select, default "All types". Options (convention): "All types", "AWS managed", "AWS managed - job function", "Customer managed", "Inline".
- Columns: Policy name (default sort, ascending, external-link icon) | Type | Attached via.
  - Policy name: expand toggle + link. Type: "Customer managed", "AWS managed", "AWS managed - job function", "Inline" (convention for the last).
  - Attached via: "Directly"; through a group (convention): "Group `<group name>`" with the group name as a link.
- Below, two container-variant expandable sections:
  - "Permissions boundary (not set)" ("(not set)" grey), collapsed. Content: "Set a permissions boundary to control the maximum permissions for this user. Use this advanced feature used to delegate permission management to others." + link "Learn more about permission boundaries" + normal "Set permissions boundary".
  - "Generate policy based on CloudTrail events", expanded. Content: "You can generate a new policy based on the access activity for this user, then customize, create, and attach it to this role. AWS uses your CloudTrail events to identify the services and actions used and generate a policy." + "Learn more", normal "Generate policy", small text "No requests to generate a policy in the past 7 days."
- Playground keeps the table, Simulate (opens the Policy simulator with the user chosen), Remove, Add permissions and Permissions boundary; leaves out Generate policy.

### Groups tab

- Container table "User groups membership", no counter, no Info, no filter, no pagination.
- Actions: "Remove" (normal, disabled without a selection), "Add user to groups" (normal).
- Description: "A user group is a collection of IAM users. Use groups to specify permissions for a collection of users. A user can be a member of up to 10 groups at a time."
- Columns: Group name (default sort, ascending) | Attached policies (external-link icon). Group name links to the group, Attached policies lists policy links (convention).
- Empty: bold "No resources", "This user does not belong to any groups." (select-all checkbox disabled).
- "Add user to groups" page (convention): h1 "Add user to groups", table "User groups (`<n>`)" with the group columns of Create user step 2, footer "Cancel" / primary "Add user to group(s)".

### Tags tab

- Container "Tags" + Info, no counter. Description: "Tags are key-value pairs that you can add to AWS resources to help identify, organize, or search for resources."
- Table columns: Key (sortable) | Value.
- Empty: "No tags associated with the resource" (no full stop), normal "Add new tag", small text "You can add 50 more tags." There is no "Manage tags" button in the empty state.
- With tags (convention): header "Tags (`<n>`)" with normal "Manage tags", which opens an AttributeEditor ("Key", "Value - _optional_", "Remove", "Add new tag") with "Cancel" / primary "Save changes".

### Security credentials tab

Containers in order. Playground keeps all eight (built without a capture except the empty states below).

| #   | Header (with counter)                                       | Actions                                                       | Description                                                                                                                                                                                                                 | Empty text                                                                             | Playground |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------- |
| 1   | Console sign-in                                             | "Enable console access"                                       | - (KeyValuePairs "Console sign-in link" = `https://<account id>.signin.aws.amazon.com/console` with copy, "Console password" = "Not enabled")                                                                               | -                                                                                      | kept       |
| 2   | Multi-factor authentication (MFA) (0)                       | "Remove" (disabled), "Resync" (disabled), "Assign MFA device" | "Use MFA to increase the security of your AWS environment. Signing in with MFA requires an authentication code from an MFA device. Each user can have a maximum of 8 MFA devices assigned." + "Learn more"                  | "No MFA devices. Assign an MFA device to improve the security of your AWS environment" | kept       |
| 3   | Access keys (0)                                             | "Create access key"                                           | "Use access keys to send programmatic calls to AWS from the AWS CLI, AWS Tools for PowerShell, AWS SDKs, or direct AWS API calls. You can have a maximum of two access keys (active or inactive) at a time." + "Learn more" | see below                                                                              | kept       |
| 4   | API keys (0)                                                | "Actions" (disabled), "Generate API Key"                      | "API keys grant access to specific AWS services. You can have a maximum of two API keys per service (active, inactive, or expired) at a time." + "Learn more"                                                               | "No API keys"                                                                          | kept       |
| 5   | SSH public keys for AWS CodeCommit (0)                      | "Actions" (disabled), "Upload SSH public key"                 | "Use SSH public keys to authenticate access to AWS CodeCommit repositories. You can have a maximum of five SSH public keys (active or inactive) at a time." + "Learn more"                                                  | "No SSH public keys"                                                                   | kept       |
| 6   | HTTPS Git credentials for AWS CodeCommit (0)                | "Actions" (disabled), "Generate credentials"                  | "Generate a user name and password you can use to authenticate HTTPS connections to AWS CodeCommit repositories. You can have a maximum of 2 sets of credentials (active or inactive) at a time." + "Learn more"            | "No credentials"                                                                       | kept       |
| 7   | Credentials for Amazon Keyspaces (for Apache Cassandra) (0) | "Actions" (disabled), "Generate credentials"                  | "Generate a user name and password you can use to authenticate to Amazon Keyspaces. You can have a maximum of two sets of credentials (active or inactive) at a time." + "Learn more"                                       | "No credentials"                                                                       | kept       |
| 8   | X.509 Signing certificates (0)                              | "Actions" (disabled), "Upload", "Create X.509 certificate"    | "Use X.509 certificates to make secure SOAP-protocol requests to some AWS services. You can have a maximum of two X.509 certificates (active or inactive) at a time." + "Learn more"                                        | "No X.509 certificates"                                                                | kept       |

- All action buttons are normal variant. Tables 2, 4-8 repeat their create button under the empty text.
- Console sign-in (built without a capture): KeyValuePairs "Console password" "Not enabled" / "Enabled", and with a password "Console access enabled" (date) and "Password reset required" "Yes" / "No". The sign-in link is left out. The header button "Enable console access" opens a modal of the same name with the Create user password fields ("User must create a new password at next sign-in"); with a password it reads "Manage console access": radios "Console access" "Enable" / "Disable" ("The user can no longer sign in to the console."), and "Keep existing password" before the two password radios; primary "Apply". A new password shows once in the modal "Console sign-in details" (info alert, "User name", "Console password", "Download .csv file", primary "Close"). Flashes "Console access for `<user name>` saved." / "... disabled.".
- MFA (built without a capture): columns Type ("Virtual") | Identifier (serial number ARN) | Created on; single selection. "Remove" asks "Remove MFA device?" (primary "Remove") and deactivates and deletes the device; "Resync" asks for "MFA code 1" and "MFA code 2" (primary "Resync"). "Assign MFA device" opens its page, disabled at 8 devices.
- Tables 4 to 8 (built without a capture): single selection; "Actions" (aria "Actions for `<table title>`") holds "Activate" or "Deactivate", then "Delete" ("Delete `<id>`?", primary "Delete"), plus "Show SSH key" (SSH keys, a modal with the key) and "Reset password" (HTTPS Git and Keyspaces, "Reset password?"). The create button is disabled at the maximum.
  - API keys: columns API key ID | Service ("Amazon Bedrock") | Expiration (date, or "Never") | Created | Status. "Generate API key" opens a modal with "API key expiration" (1, 5, 30 (default), 90 or 365 days, "Never expires").
  - SSH public keys: SSH key ID | Uploaded | Status; "Upload SSH public key" takes the key in a text area ("Paste the public key in ssh-rsa or PEM format. The key must have at least 2048 bits.").
  - HTTPS Git and Keyspaces: User name | Credential ID | Created | Status; "Generate credentials" creates them at once.
  - X.509: Certificate ID | Uploaded | Status; "Upload" takes a PEM certificate ("Certificate body"). The field takes exactly one PEM certificate with nothing else; Playground sends its re-encoding (see "Emulator behaviour"). "Create X.509 certificate" is left out.
  - A generated password or API key shows once in a modal ("Credentials generated" / "API key generated") with "Download .csv file" and primary "Close".

## Assign MFA device (built without a capture)

- Breadcrumbs: IAM > IAM users > `<user name>` > Assign MFA device. Wizard, side nav closed, two steps.
- Step 1 "Select MFA device": container "MFA device name" with "Device name" ("Enter a meaningful name to identify this device.", constraint "Maximum 64 characters. Use alphanumeric and '+ = , . @ - _' characters."), container "MFA device" with the one tile "Authenticator app". "Next" creates the device; a taken name shows on the field.
- Step 2 "Set up device": container "Authenticator app" with three numbered instructions, inline links "Show QR code" / "Show secret key", and "MFA code 1" / "MFA code 2". Primary "Add MFA", flash "MFA device `<name>` assigned.", back to Security credentials. Codes IAM refuses show on "MFA code 2".
- Cancel, or going back to step 1, deletes the device that was not assigned.
- Passkeys, security keys and hardware TOTP tokens are left out.

#### Access keys

- Header h2 "Access keys" with counter "(0)", no Info. Action: normal "Create access key".
- Description as in the table above, "Learn more" is an external link.
- Empty state (captured): no table and no column headers; centred grey text "No access keys. As a best practice, avoid using long-term credentials like access keys. Instead, use tools which provide short term credentials." + "Learn more" (external), then normal "Create access key".
- With keys (convention, not captured): one bordered sub-container per key inside "Access keys (`<n>`)":
  - Header = `<access key id>`, with a normal "Actions" button dropdown: "Deactivate" (active key) or "Activate" (inactive key), then "Delete".
  - KeyValuePairs: "Description" (the description tag value or "-"), "Status" (StatusIndicator success "Active" / stopped "Inactive"), "Last used" ("Never" or relative time), "Created" (relative, e.g. "today", "`<n>` days ago"), "Last used region" ("N/A"), "Last used service" ("N/A").
  - "Create access key" is disabled once the user has two keys.
- Delete access key (convention): modal "Delete `<access key id>`?" requiring the key to be deactivated first, with an input to type the access key ID; buttons "Cancel" / primary "Delete".
- Deactivate (convention): modal "Deactivate `<access key id>`?" with "Cancel" / primary "Deactivate". Activate needs no confirmation.

## Create access key

- Breadcrumbs: IAM > IAM users > `<user name>` > Create access key. Wizard, side nav closed.
- Left nav: "Step 1" "Access key best practices & alternatives", "Step 2 - _optional_" "Set description tag", "Step 3" "Retrieve access keys".

### Step 1: Access key best practices & alternatives

- h1 "Access key best practices & alternatives" + Info. Description: "Avoid using long-term credentials like access keys to improve your security. Consider the following use cases and alternatives."
- One Container with FormField "Use case": Tiles, 1 column (about half the container width), none selected on load (values in brackets):
  - "Command Line Interface (CLI)" [CLI] - "You plan to use this access key to enable the AWS CLI to access your AWS account."
  - "Local code" [LOCAL_CODE] - "You plan to use this access key to enable application code in a local development environment to access your AWS account."
  - "Application running on an AWS compute service" [APP_ON_AWS] - "You plan to use this access key to enable application code running on an AWS compute service like Amazon EC2, Amazon ECS, or AWS Lambda to access your AWS account."
  - "Third-party service" [THIRD_PARTY_SERVICE] - "You plan to use this access key to enable access for a third-party application or service that monitors or manages your AWS resources."
  - "Application running outside AWS" [APP_OUTSIDE_AWS] - "You plan to use this access key to authenticate workloads running in your data center or other infrastructure outside of AWS that needs to access your AWS resources."
  - "Other" [OTHER] - "Your use case is not listed here."
- After a pick (convention): an info alert "Alternative recommended" naming the recommended alternative for that use case (no alert for "Other"), then a "Confirmation" checkbox "I understand the above recommendation and want to proceed to create an access key." "Next" errors until a tile is picked and the box is checked.
- Footer: link "Cancel", primary "Next".

### Step 2: Set description tag - optional

- h1 "Set description tag - _optional_" + Info. Description: "The description for this access key will be attached to this user as a tag and shown alongside the access key."
- One Container, FormField "Description tag value", description "Describe the purpose of this access key and where it will be used. A good description will help you rotate this access key confidently later." Input, empty, no placeholder, half width. Constraint: "Maximum 256 characters. Allowed characters are letters, numbers, spaces representable in UTF-8, and: _ . : / = + - @"
- Footer: link "Cancel", normal "Previous", primary "Create access key".
- The description is stored as a user tag whose key is the access key ID (convention, how the console does it).

### Step 3: Retrieve access keys (convention, not captured)

- h1 "Retrieve access keys" + Info. Success alert "Access key created" - "This is the only time that the secret access key can be viewed or downloaded. You cannot recover it later. However, you can create a new access key any time."
- Container "Access key", table with columns "Access key" | "Secret access key": the key ID with a copy icon; the secret masked as "****************" with a copy icon and a "Show" / "Hide" toggle link.
- Container "Access key best practices" with a bullet list ("Never store your access key in plain text, in a code repository, or in code.", "Disable or delete access key when no longer needed.", "Enable least-privilege permissions.", "Rotate access keys regularly.").
- Footer: normal "Download .csv file" (file `<user name>_accessKeys.csv`, columns "Access key ID,Secret access key"), primary "Done" (back to the user page, Security credentials tab). Steps 1 and 2 are disabled in the left nav here.

## Delete user dialog

- Modal, opened from "Delete" on the user page (and "Delete user" on the list). Header "Delete `<user name>`?", close X.
- Body, in order:
  1. "Delete **`<user name>`** permanently? This will also delete all its user data, security credentials and inline policies." (user name bold). There is no separate list of deleted items and no warning alert.
  2. A bordered table, columns User name | Last activity; one row per user, Last activity "-" when none.
  3. Small grey text: "Note: Recent activity usually appears within 4 hours. Data is stored for a maximum of 365 days, depending when your region began supporting this feature." + "Learn more" (external).
  4. "To avoid accidental deletions, we ask you to provide additional written consent."
  5. FormField label: `To confirm this deletion, type "confirm".` Input, placeholder "confirm" (italic).
- Footer: normal "Cancel", primary "Delete user", disabled until the input equals "confirm".
- On delete, Playground must first remove the user's access keys, group memberships, attached and inline policies and tags (the API refuses DeleteUser otherwise), then go to the Users list with a green flash (convention).

## User groups

- Breadcrumbs: IAM > IAM user groups.
- Full-page table. Header h1 "IAM user groups" with counter "(1)" + Info.
- Description: "A user group is a collection of IAM users. Use groups to specify permissions for a collection of users."
- Actions in order: refresh (aria "Refresh user groups"), "Delete" (normal, disabled without a selection), primary "Create group".
- Filter "Search", pagination, preferences.
- Columns: Group name (default sort, ascending) | Users | Permissions | Creation time.
  - Group name: link. Users: count (view-only capture shows "Access denied"). Permissions: success StatusIndicator "Defined"; without policies (convention) warning "Not defined". Creation time: relative.
- Empty state (convention): bold "No resources", "No user groups to display.", normal "Create group".

## Create user group

- Breadcrumbs: IAM > IAM user groups > Create user group. Plain Form (not a wizard), side nav open.
- Header h1 "Create user group", no description, no Info.
- Sections in order:
  1. Container "Name the group": FormField "User group name", description "Enter a meaningful name to identify this group." Input, empty, no placeholder. Constraint: "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters."
  2. Container table "Add users to the group - _Optional_" (capital O) with counter "(9)" + Info. Action: refresh (aria "Refresh displayed list of users"). Description: "An IAM user is an entity that you create in AWS to represent the person or application that uses it to interact with AWS." Filter "Search", pagination, preferences. Columns: User name (default sort, ascending) | Groups | Last activity | Creation time, formats as on the Users list.
  3. Container table "Attach permissions policies - _Optional_" with counter "(1244)" + Info. Action: refresh (aria "Refresh policies"). Description: "You can attach up to 10 policies to this user group. All the users in this group will have permissions that are defined in the selected policies." Filter "Search" + FormField "Filter by Type" Select "All types". Pagination, 20 rows per page, preferences. Columns: Policy name (default sort, ascending) | Type | Used as | Description.
     - Type: "AWS managed", "AWS managed - job function", "Customer managed". Used as: "None" or "Permissions policy (`<n>`)". Description: the policy description (off-screen at 1440 px, values not captured).
- Footer: normal "Cancel", primary "Create user group".
- Playground keeps all three sections.

## User group details

- Breadcrumbs: IAM > IAM user groups > `<group name>`.
- Header h1 = group name + Info. Actions: one normal button "Delete".
- Container "Summary" with a normal "Edit" button in its header (aria "Edit group summary for `<group name>`"). KeyValuePairs, 3 columns: "User group name" = `<group name>` | "Creation time" = detail date | "ARN" = `arn:aws:iam::<account id>:group/<group name>` with inline copy icon (aria "Copy ARN").
- Tabs in order: "Users (1)" (counter in the tab label, grey), "Permissions", "Access Advisor". Playground keeps all three.
- Edit user group (built without a capture): "Edit" opens a modal "Edit user group" with "User group name" (description "Members and policies stay with the group under its new name.", the Create user group constraint) and primary "Save changes", disabled while the name is unchanged. Flash "User group `<new name>` updated.", then the page of the renamed group. A taken name shows the IAM message on the field.
- Delete user group (convention): modal "Delete `<group name>`?", text saying the group's users are removed from it and its policies detached, a confirmation input (type the group name), "Cancel" / primary "Delete".

### Users tab

- Container table "Users in this group" with counter "(1)", no Info.
- Actions in order: refresh (aria "Refresh displayed list of users"), "Remove" (normal, disabled without a selection), "Add users" (normal).
- Description: "An IAM user is an entity that you create in AWS to represent the person or application that uses it to interact with AWS."
- Filter "Search", pagination, preferences.
- Columns: User name (external-link icon) | Groups | Last activity | Creation time. Groups: count. Last activity: "None" here (not "-"). Creation time: relative.
- Empty state (convention): "No resources", "No users in this group.", normal "Add users".
- "Add users" page (convention): h1 "Add users to `<group name>`", table "Other users (`<n>`)" with the same columns minus users already in the group, footer "Cancel" / primary "Add users".

### Permissions tab

- Container table "Permissions policies" with counter "(1)" + Info.
- Actions in order: refresh (aria "Refresh policies"), "Simulate" (normal, external-link icon), "Remove" (normal, disabled without a selection), "Add permissions" (normal button dropdown).
- "Add permissions" items (convention): "Attach policies", "Create inline policy".
- Description: "You can attach up to 10 managed policies."
- Filter "Search" + FormField "Filter by Type" Select "All types" (options as on the user Permissions tab, convention).
- Columns: Policy name (default sort, ascending, external-link icon) | Type | Attached entities. Policy name: expand toggle + link. Type: "Customer managed" etc. Attached entities: count as a popover trigger.
- Empty state (convention): "No resources", "No permissions policies attached.", "Add permissions".
- "Attach policies" page (convention): h1 "Attach permission policies to `<group name>`", table "Other permissions policies (`<n>`)" with the Create user group policies columns, footer "Cancel" / primary "Attach policies".
- Playground keeps the table, Simulate (opens the Policy simulator with the group chosen), Remove and Add permissions.

## Policy simulator (built without a capture)

The console opens the simulator as a separate application in a new tab. Playground builds it as an IAM page in Cloudscape.

- Breadcrumbs: IAM > Policy simulator. h1 "Policy simulator", description "The simulator evaluates the policies that you choose and determines the effective permissions for each of the actions that you specify."
- Container h2 "Policies": radios "Policy source" "Existing user, user group, or role" ("Simulate the policies that apply to an identity.", default) / "Custom policy" ("Simulate a policy document that is not attached to anything.").
  - Existing: Select "Identity" ("The simulation uses every policy that applies to the identity: its own policies, the policies of its groups, and its permissions boundary.") with option groups "Users", "User groups", "Roles" (name, ARN as description), filter "Find identities", placeholder "Choose a user, user group, or role". "Simulate" on a role, user or group opens the page with it chosen (`?identity=<arn>`).
  - Custom: JSON editors "Identity-based policy" and "Permissions boundary - optional".
- Container h2 "Actions and resources": Textarea "Actions" ("One action per line, in the form service:action."), Textarea "Resources - optional" ("One ARN per line. Without resources, each action is simulated for all resources (*).").
- Container h2 "Context keys - optional" (description "Values for the condition keys the policies use, such as aws:SourceIp. A condition whose key has no value does not match."), header button "Find context keys" adds a row for each condition key the policies use. Rows: "Key", "Type" (string, stringList, numeric, numericList, boolean, booleanList, date, dateList, ip, ipList, binary, binaryList), "Values" (list types: "Separate values with commas."); "Add context key", "Remove".
- Form actions: "Clear", primary "Run simulation". Errors: "Choose a user, user group, or role.", "Enter at least one action.", "`<entry>` is not an action. Use the form service:action, for example s3:GetObject.", "Enter a context key.", "Enter a value.", the JSON syntax message on an editor.
- Table h2 "Results (`<n>`)", description of the three decisions, filter "Find results". Columns: Action | Resource | Decision (success "Allowed", error "Explicitly denied", stopped "Implicitly denied") | Matched policies | Permissions boundary ("Allows" / "Does not allow" / "-") | Missing context values. One row per action and resource. Empty: "No results", "Run a simulation to see whether each action is allowed.".
- Resource-based policies, the resource owner and caller ARN, and service control policies are left out.

## Credential report (built without a capture)

- Breadcrumbs: IAM > Credential report. h1 "Credential report" + Info.
- One container: "Download a report that lists all your account's users and the status of their various credentials, including passwords, access keys, MFA devices, and signing certificates. After a report is created, it is stored for up to four hours, and each download until then returns the same report.", then after a download "Report generated `<date and time>`", and the primary button "Download credentials report". The file is `status_reports_<generated time>.csv`.
- Playground generates the report and waits for it before the download starts; a report that is not ready after about ten seconds shows "Failed to download the credential report".

## Last Accessed and Access Advisor tabs (built without a capture)

- The "Last Accessed" tab of a role, user and policy, and the "Access Advisor" tab of a user group. Opening it starts a service last accessed report in IAM and shows it when it is complete.
- Table h2 "Allowed services (`<n>`)" + Info, description "Last accessed information shows the services that this `<role|user|user group|policy>` can access and when those services were last accessed. Review this data to remove unused permissions.", refresh icon button (aria "Refresh last accessed information").
- Filter row: "Find services", and "Filter by last accessed" Select: "All services", "Accessed in the tracking period", "Not accessed in the tracking period".
- Columns: Service (default sort) | Policies granting permissions (roles, users and groups only: managed policies link to their page, inline policies are plain names) | Last accessed (relative time, or "Not accessed in the tracking period").
- Empty: "No services", "No policy of this `<entity>` allows access to a service.".
- The console's per-service action details (S3, EC2, IAM, Lambda actions) and the tracking period alert are left out.

## Access Analyzer (built without a capture)

- Resource analysis: breadcrumbs IAM > Resource analysis. Without an analyzer with external access analysis (zone of trust account or organization), an empty state "No analyzer with external access analysis" with "Create analyzer". Otherwise the full-page table "Findings (`<n>`)" + Info, description "Each finding is a resource in your zone of trust that a principal outside it can use.", filter row "Find findings", Select "Analyzer" (external access analyzers only, the first one by default, kept in `?analyzer=`) and the segmented control "Active" (default) / "Archived" / "Resolved" / "All" (kept in `?status=`). Columns: Finding ID (link) | Resource | Resource type | External principal ("AWS: `<account>`", "AWS: All principals (\*)") | Actions | Shared through | Updated | Status (Active warning, Archived stopped, Resolved success). Empty "No findings".
- Finding page: h1 the finding ID, header button "Rescan" (analyzes the resource again; flash "The resource of finding `<id>` was analyzed again."). Container "Finding details": Resource (copy) | Resource type | Resource owner account | External principal | Condition | Actions | Shared through | Public access | Status | Analyzer (link) | Created | Updated | Last analyzed | Error. A missing finding shows "Finding not found".
- Analyzer settings: breadcrumbs IAM > Analyzer settings. Table "Analyzers (`<n>`)" + Info with every analyzer of the account, any type: Name (link) | Analysis ("External access", "Internal access", "Unused access") | Zone of trust ("Current account" / "Current organization") | Status | Created. Single selection; "Delete" (typed "delete", "Its findings and archive rules are deleted with it.") and primary "Create analyzer". Empty "No analyzers".
- Create analyzer (side nav closed): h1 "Create analyzer", container "Analyzer details" with "Name" (default `ExternalAccess-ConsoleAnalyzer-<8 hex>`, "Start with a letter. Use letters, numbers, periods, hyphens and underscores, up to 255 characters.") and radios "Zone of trust" "Current account" (default) / "Current organization"; container "Tags - optional" with the tag editor. Primary "Create analyzer", flash "Analyzer `<name>` created.", then its page. A taken name shows on the field.
- Analyzer page: h1 the name, header buttons "Delete" and, for external access analyzers, "View findings". Container "Analyzer details": Analysis | Zone of trust | Status | ARN | Created | Last resource analyzed | Last analyzed. Tabs "Archive rules" (external access analyzers only) and "Tags" (the IAM Tags tab with "Manage tags").
- Archive rules tab: table "Archive rules (`<n>`)" + Info, description "Archive rules archive the active findings that match their criteria when they are applied.", columns Rule name | Criteria (one line each, such as "AWS account equals 111122223333 or 444455556666", "Error exists: false") | Last updated. Single selection; "Apply rule" (flash "Archive rule `<name>` applied. Active findings that match it are archived."), "Edit", "Delete" (typed "delete", "Findings it archived stay archived."), "Create archive rule".
- Create archive rule / Edit archive rule `<name>` (side nav closed): container "Rule details" with "Rule name" (create only), container "Criteria" (description "Separate several values with commas: a finding matches when it has any of them. For Public access and exists, enter true or false.") with an attribute editor: "Property" Select (Resource type, Resource, Resource owner account, Public access, AWS account, Federated user, Canonical user, Error), "Operator" (equals, does not equal, contains, exists), "Value"; "Add criterion" (up to 20), "Remove". Footer "Cancel", "Create rule" / "Save rule", primary "Create and archive active findings" / "Save and archive active findings". Flash "Archive rule `<name>` created." or "saved.", plus " Active findings that match it are archived." when archiving.

## Playground build notes (deviations and screens built without a capture)

- Tables use the shared 10-row page size. Policy rows have no expand toggle (JSON preview) and no policy icon. The Users list gives its 14 columns fixed initial widths so the table scrolls sideways, as in the console.
- Read-only policy JSON (trust policy, policy Permissions, wizard reviews) uses the shared `JsonBlock`: 4-space indent, no line numbers or syntax colours.
- The JSON policy editor is the shared code editor: its status bar carries the line/column and error counts; the JSON syntax error shows under it; managed policies show "`<n>` of 6144 characters remaining" right-aligned under it.
- Create role, step 1: the "Service or use case" Select offers API Gateway, EC2, EventBridge and Lambda. Only the Lambda use case text is verbatim; the other three follow its wording (convention). "AWS account" offers "This account (000000000000)" / "Another AWS account" with "Account ID" (12 digits). The generated trust policy uses arrays for Action and Service, as the console's.
- Role Summary shows "Description" when the role has one, since Edit summary is left out.
- Permissions tabs (role, user, group): "Remove" opens a confirmation ("Remove `<policy>`?" / "Remove policies?"). Inline policies are listed as "Customer inline" with plain-text names and can be removed; creating inline policies is not built. A user's policies inherited from a group show "Group `<group name>`" in "Attached via" and cannot be removed from the user. "Add permissions" has one item, "Attach policies", which opens a page: h1 "Attach permission policies to `<name>`", table "Other permissions policies (`<n>`)" (Policy name | Type | Used as | Description, already attached policies left out), footer "Cancel" / primary "Add permissions", success flash "Policy was successfully attached to role." (or user / user group).
- "Manage tags" (role, user, policy) is a modal with the tag editor and "Cancel" / primary "Save changes", flash "Tags saved successfully.".
- Policy details: the "Copy" button copies the pretty-printed JSON; "Edit" opens a two-step wizard "Modify permissions in `<policy name>`" / "Review and save" with the checkbox "Set this new version as the default." (checked); saving creates a policy version (primary "Save changes"). The Tags tab is shown for customer managed policies only. "Attach" on Entities attached opens a modal "Attach `<policy name>`" with a multi-select "IAM entities" table (users, groups and roles that do not have the policy) and primary "Attach policy"; "Detach" asks "Detach policy?". Policy versions: "Set as default" needs exactly one non-default version; "Delete" asks "Delete policy versions?". The default version's checkbox is disabled; AWS managed policies cannot change versions.
- Delete policy (modal): "Delete `<policy name>`?", text that the policy is detached from every user, user group and role and all its versions are deleted, typed confirmation with the policy name. AWS managed policies cannot be deleted (Delete stays disabled).
- Delete user group (modal): "Delete `<group name>`?" (or "Delete `<n>` user groups?"), typed confirmation with the group name (or "delete" for several).
- Delete role / Delete user with several rows selected: one dialog listing all of them ("Delete `<n>` roles?" with "delete", "Delete `<n>` users?" with "confirm"). The dialogs use the shared typed-confirmation modal, so "Cancel" is a link button where the Delete user capture has a normal button.
- Access keys with keys: one bordered container per key, header = access key ID with an "Actions" dropdown ("Deactivate" or "Activate", "Delete"), pairs Description / Status / Last used ("Never") / Created / Last used region / Last used service ("N/A" from the emulator). "Delete" is disabled with the reason "Deactivate the access key before you delete it." while the key is active, then asks for the key ID. "Deactivate" asks "Deactivate `<access key id>`?". "Create access key" is disabled at two keys. The description is kept as a user tag keyed by the access key ID, as the console does, and that tag is removed with the key.
- Create access key, step 3 "Retrieve access keys" replaces the wizard once the key exists (the shared wizard always offers "Previous"): success alert, "Access key" table (Access key with copy | Secret access key masked "\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*" with copy and a "Show" / "Hide" toggle), "Access key best practices" bullets, footer "Download .csv file" (`<user name>_accessKeys.csv`) and primary "Done". The secret lives only in the page's memory. On step 2 the wizard's next button reads "Create access key". Step 1's "Alternative recommended" texts are conventions.
- "Add user to groups" (user Groups tab) and "Add users" (group Users tab) are pages with the group table of Create user step 2 / the user table of Create user group, minus current memberships.

## Identity Playground signs with

Playground signs every emulator request as one IAM identity: the `emulator` user, which GetCallerIdentity names. A permissions boundary, a Deny policy or a detached grant on that user would also deny the request that undoes it, and Playground would stay cut off until the emulator is recreated. So that identity, and everything that grants it permissions, is read-only in Playground:

- The user: attach and detach policies, put and delete inline policies, set and remove the permissions boundary, add to and remove from groups (also as a member of a new group), delete. Its access key stays protected as before (no delete, no deactivate).
- The user groups it belongs to: attach and detach policies, put and delete inline policies, delete.
- The customer managed policies attached to it or to its groups, and its boundary policy: Edit (create a version), Set as default, Delete.

The API refuses these requests with 409 and "Playground signs its requests as this user, so it can't change its permissions." (for a group: "... as a member of this user group, so it can't change the group's permissions."; for a policy: "... as a user this policy applies to, so it can't change the policy."). The pages show the matching buttons disabled with the same reason, and the pickers (Attach / Detach / Set as permissions boundary, Add users, Create user group) list these entities disabled with the reason under the name, not hidden.

Service-linked roles (path `/aws-service-role/`) are treated the same way with AWS's reason ("This service-linked role is only modifiable by AWS."): their policies, boundary, trust policy, Revoke sessions and Delete are disabled. Edit summary and tags stay available, as AWS allows them.

## Left out of Playground

- Side nav: the search results for policy actions and account tasks, "Root access management", "Temporary delegation requests", "Unused access" under Access Analyzer, "Multi-account access", "Related consoles".
- Dashboard: What's new, Sign-in URL.
- Access Analyzer: internal access and unused access findings, archiving or reactivating a finding by hand, finding recommendations, access previews, the analyzed resources list, Create analyzer for internal or unused access.
- Account settings: the Regional STS endpoints table.
- Roles: "Roles Anywhere". Role: Generate policy based on CloudTrail events.
- Policy editor: the statement side panel of JSON mode, "Add new statement", Security / Warnings / Suggestions, "Check for new access", "Preview external access", the expand-to-viewport button, the "Actions" menu. In Visual: the ARN builder per resource type, condition key suggestions and the qualifiers "For any value" / "For all values" as separate fields.
- Policy summary: the drill-down into a service's actions.
- User details: Generate policy on Permissions; the console sign-in link, "Create X.509 certificate", passkeys and hardware MFA devices.
- Policy icons (not in the official AWS icon package), the help panel, the AWS assistant drawer, CloudShell, the "Access denied" cells of the first capture set.

## Emulator behaviour (probed 2026-11-14)

Checked against the running emulator with the SDK; Playground is built around these. The emulator does not evaluate IAM policies the way AWS does: attaching or removing permissions changes what IAM reports, not what other services allow.

- Nothing Playground uses returns 501. `GetLoginProfile` answers NoSuchEntity 404 for a user without a password.
- 63 AWS managed policies ship, with documents (for example `AWSLambdaBasicExecutionRole` allows `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`). Paths: `/`, `/service-role/`, `/aws-service-role/` (service-linked role policies, not offered in the attach pickers), `/job-function/` (7 policies, shown as "AWS managed - job function") and `/root-task/`. AWS managed policies have no descriptions, and `ListPolicyVersions` returns only their default version. Deleting one fails InvalidInput 400.
- `ListPolicies` leaves `Description` out, as AWS does, so Playground calls `GetPolicy` for each customer managed policy. `AttachmentCount` follows attach and detach for AWS and customer managed policies, so "Used as" and "Attached entities" are real.
- Policy documents (trust policies, policy versions, inline policies) come back URL-encoded, as in AWS; the API decodes them and keeps the stored text as is.
- `ListRoles` returns Description and MaxSessionDuration but no tags; `GetRole` adds the tags. `RoleLastUsed` is never set, so "Last activity" is always "-".
- Names: invalid characters fail ValidationError 400 ("The specified value for roleName is invalid. It must contain only alphanumeric characters and/or the following: +=,.@_-"); an existing name fails EntityAlreadyExists 409 ("Role with name `<name>` already exists.", "A policy called `<name>` already exists. Duplicate names are not allowed.").
- Documents: invalid JSON fails MalformedPolicyDocument 400 ("This policy contains invalid Json" for trust policies, "Syntax errors in policy." for policies). The console's default policy document (empty `Action`) fails "Policy statement must contain actions."; a trust policy with an empty `Principal` is accepted.
- `DeleteRole`, `DeleteUser` and `DeleteGroup` fail DeleteConflict 409 while policies, access keys or members remain ("Cannot delete entity, must detach all policies first.", "must delete access keys first", "must remove users from group first"). The console cleans these up as part of the delete, and so does the Playground API: detach managed policies, delete inline policies, remove instance profiles (roles), delete access keys and leave groups (users), remove members (groups).
- `DeletePolicy` fails DeleteConflict while the policy is attached or has non-default versions; the API detaches it from every entity and deletes the other versions first, like the console's Delete policy.
- Policy versions: at most 5 (LimitExceeded 409 "A managed policy can have up to 5 versions. Before you create a new version, you must delete an existing version."); deleting the default version fails DeleteConflict 409.
- Access keys: at most 2 per user (LimitExceeded 409 "Cannot exceed quota for AccessKeysPerUser: 2"). New keys start Active; IDs start with "EMULATOR". `GetAccessKeyLastUsed` answers Region and ServiceName "N/A" and never a date.
- The user `emulator` (created 1970-01-01) owns the access key the Playground API signs every emulator request with. Deleting that key, deactivating it or deleting the user would cut Playground off from the emulator, so the API refuses those three requests with 409 `ProtectedCredentialsException`.
- `GetAccountSummary` works: Users (including `emulator`), Groups, Roles and Policies (customer managed only), which is what the dashboard counters show.
- Unlike most services, IAM deletes and detaches of missing entities fail NoSuchEntity 404 ("The role with name `<name>` cannot be found.", "Policy `<arn>` was not found.").

## Emulator behaviour (probed 2026-12-18)

- Account alias: `CreateAccountAlias` replaces the alias the account had (an account has one). A name outside 3 to 63 lowercase letters, digits and hyphens fails ValidationError 400; deleting a missing alias fails NoSuchEntity 404.
- Password policy: `GetAccountPasswordPolicy` answers NoSuchEntity 404 without a policy. `UpdateAccountPasswordPolicy` resets every setting it is not given (an empty call leaves a minimum length of 6 and everything off). Limits: minimum length 6 to 128, MaxPasswordAge up to 1095, PasswordReusePrevention up to 24 (ValidationError 400). `ExpirePasswords` is true when MaxPasswordAge is set.
- STS: `SetSecurityTokenServicePreferences` works; `GetAccountSummary` reports the choice as GlobalEndpointTokenVersion 1 or 2.
- SAML providers: `CreateSAMLProvider` refuses metadata under 1000 characters or that is not SAML metadata (InvalidInput 400 "Invalid SAML metadata document"); a taken name fails EntityAlreadyExists 409. `UpdateSAMLProvider` replaces the metadata, sets AssertionEncryptionMode and adds or removes private keys (at most 2, LimitExceeded 409). Required fails InvalidInput 400 ("no private key is present") until a key exists. The emulator does not check that a private key is a key (Playground does), and it lets the last key go while Required.
- OpenID Connect providers: the emulator works out a thumbprint itself when none is given. An http URL fails InvalidInput 400; a taken URL fails EntityAlreadyExists 409. Audiences (client IDs) and thumbprints can be changed; `UpdateOpenIDConnectProvider` is a stub (501) up to release 1.0.1341. `ListOpenIDConnectProviders` answers ARNs only.
- `GetAccountSummary` counts SAML and OpenID Connect providers under `Providers`.
- Root access management: `ListOrganizationsFeatures` fails OrganizationNotFoundException and `EnableOrganizationsRootCredentialsManagement` / `EnableOrganizationsRootSessions` are stubs (501), so the page is left out.
- Temporary delegation requests: `CreateDelegationRequest` (RequestorWorkflowId of at least 5 characters), `GetDelegationRequest`, `AssociateDelegationRequest`, `AcceptDelegationRequest`, `RejectDelegationRequest` and `UpdateDelegationRequest` work, but a request never gets an owner, so `ListDelegationRequests` always answers an empty list. The page is left out.
- Generate policy based on CloudTrail events: Access Analyzer `StartPolicyGeneration` needs an existing trail. The job ends as SUCCEEDED, but its policy has no statement, also for a role whose calls are in the trail, so the action is left out.
- Organizations `ListPolicies` (service and resource control policies) is a stub (501).
- Permissions boundaries: `PutRolePermissionsBoundary`, `PutUserPermissionsBoundary` and their deletes work, as does `PermissionsBoundary` on `CreateRole` and `CreateUser`; a missing policy fails NoSuchEntity 404. The emulator enforces them: a user with an allow-all inline policy and a boundary that allows only SQS is denied IAM calls. `ListEntitiesForPolicy` lists both kinds of use without `PolicyUsageFilter`; Playground asks for `PermissionsPolicy` or `PermissionsBoundary`. `DeletePolicy` refuses a policy still used as a boundary, so Playground removes the boundaries first.
- `UpdateRole` changes the description (an empty one clears it) and the maximum session duration.
- Service-linked roles (`AWSServiceRoleForSupport`, `AWSServiceRoleForTrustedAdvisor`): attach and detach, put and delete inline policies, put and delete a permissions boundary and `UpdateAssumeRolePolicy` fail UnmodifiableEntity 400 ("Cannot perform the operation on the protected role '`<name>`' - this role is only modifiable by AWS"); `UpdateRole` (description) and tags work. The Playground API refuses the first group itself (409, same text) and also `DeleteRole`.
- Revoke sessions: the `AWSRevokeOlderSessions` inline policy denies the role's sessions, and since release 1.0.1407 sessions started after the cut-off work, as in AWS. Earlier releases denied them too (even with a cut-off in the year 2000), until the policy was deleted.
- `UpdateGroup` renames a group (members and policies move with it) and changes its path; a taken name fails EntityAlreadyExists 409.
- `PutRolePolicy` with a malformed document fails MalformedPolicyDocument 400 after `CreateRole` has made the role, so Playground deletes the role again.
- Console passwords: `CreateLoginProfile` and `UpdateLoginProfile` check the account's password policy (PasswordPolicyViolation 400), but without one they accept any password, even one character; Playground checks IAM's default rules itself. A second `CreateLoginProfile` fails EntityAlreadyExists 409.
- Virtual MFA: `CreateVirtualMFADevice` answers the base32 secret and a PNG QR code; a taken name fails EntityAlreadyExists 409. `EnableMFADevice` needs two consecutive codes (the same code twice fails InvalidAuthenticationCode 403). `DeleteVirtualMFADevice` refuses an assigned device (DeleteConflict 409). `DeleteUser` succeeds while an MFA device is assigned and leaves the device "in use" for good, so Playground removes the devices first.
- `DeleteUser` refuses a user with signing certificates (DeleteConflict 409); login profiles, SSH keys and service-specific credentials do not block it. Playground removes all of them first.
- `UploadSigningCertificate` with a truncated PEM body makes the emulator spin at full CPU and stop answering. So no key or certificate text reaches the emulator as typed: every PEM field (X.509 signing certificates, SAML private keys, PEM SSH public keys) must hold exactly one PEM block with only whitespace around it; the API parses it with Node (`X509Certificate`, `createPrivateKey`, `createPublicKey`) and sends Node's re-encoding. SAML private keys go as PKCS#8, and a certificate or an encrypted key is refused. An ssh-rsa, ssh-ed25519 or ecdsa line is decoded, checked and sent rebuilt without its comment. The forms check the same shape first and show the message on the field. Uploading the same certificate twice answers the existing certificate.
- `GetSSHPublicKey` answers the key without its trailing comment. An invalid key fails UnrecognizedPublicKeyEncoding 400, a duplicate DuplicateSSHPublicKey 400.
- Service-specific credentials: CodeCommit, Keyspaces and Bedrock work (two per service, LimitExceeded 409 for a third); other services fail. Bedrock credentials take `CredentialAgeDays` and answer an `ExpirationDate`, an alias and a secret instead of a user name and password.
- Policy simulator: `SimulatePrincipalPolicy` and `SimulateCustomPolicy` evaluate identity policies (a user's group policies too), permissions boundaries and conditions with context values, and list the missing context values. An action with a wildcard, such as `sqs:*`, comes back implicitly denied. Matched statements name the policy (`AmazonSQSFullAccess`, or `user_<name>_<policy>` for an inline policy) with the source type "IAM Policy" instead of AWS's values. With several resources, the action's own decision and resource name are placeholders; the per-resource results hold the decisions. A missing identity fails NoSuchEntity 404, a malformed custom policy InvalidInput 400.
- Credential report: `GenerateCredentialReport` answers STARTED, then INPROGRESS; `GetCredentialReport` fails CredentialReportNotReady (404) until the report is ready, about two seconds later. As in AWS, a report is kept for four hours: within that time `GenerateCredentialReport` answers COMPLETE and the same report comes back, without users created since. The root account line reads `not_supported` for its password columns, and the activity columns stay `N/A` because the emulator records no sign-ins or key use.
- Service last accessed: `GenerateServiceLastAccessedDetails` works for users, groups, roles and policies; the job completes about three seconds later and lists every service the policies allow (`ServiceName`, `ServiceNamespace`, `TotalAuthenticatedEntities` 0) without `LastAuthenticated`, since the emulator records no activity. `ListPoliciesGrantingServiceAccess` answers the managed and inline policies per namespace. A missing entity fails NoSuchEntity 404.
- Access Analyzer: `CreateAnalyzer` works for every type (ACCOUNT, ORGANIZATION, ACCOUNT_INTERNAL_ACCESS, ACCOUNT_UNUSED_ACCESS and so on); a taken name fails ConflictException 409. `ListFindings` and `GetFinding` work for ACCOUNT and ORGANIZATION analyzers, for example a role that trusts another account or a queue whose policy allows `*`, and fail ValidationException "Unsupported operation" for internal and unused access analyzers. `ListFindingsV2`, `GetFindingV2`, `GetFindingsStatistics`, `UpdateFindings`, `ListAnalyzedResources`, `ListAccessPreviews` and the finding recommendation operations are stubs (501). A finding turns RESOLVED once its resource is gone and the resource is scanned again (`StartResourceScan`).
- Archive rules: create, get, update, delete and `ApplyArchiveRule` work, and applying archives the active findings that match. A rule does not archive findings that appear later. Unknown filter keys are accepted, so Playground offers a fixed list. Deleting a missing rule answers success.
