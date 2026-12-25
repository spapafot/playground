# Amazon Cognito screen specs

Cognito user pools and identity pools. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/cognito.md` records what is built.

## Captures

The captures are git-ignored: they hold account IDs, ARNs, pool and client IDs, pool and user names, emails, domain prefixes, style IDs and role names. Never copy a value from them into the repo; write `<pool name>`, `<pool id>`, `<client id>` and so on instead. Extract with a small Node script kept outside the repo, never read a capture whole. Cognito pages have no content iframe: the page content is inline in `<main>`, and SingleFile drops optional closing tags such as `</td>`.

- **First set** (saved console pages of 2026-11-20): `01-user-pools`, `02-provisioned-limits`, `05-set-up-application` (the real create wizard, `/cognito/v2/idp/set-up-your-application`), `06-user-pool-overview-denied` (pool side nav plus an access-denied flash). `03` and `04` are identity pools.
- **Identity pool wizard** (saved console pages of 2026-12-24): all five steps, with the messages of a step that is not filled in.
- **`admin/cognito/01-19`** (saved console pages of 2026-11-20, same pool): overview, app clients, resource servers, MCP auth, users, groups, authentication methods, sign-in, sign-up, social and custom providers, extensions, AWS WAF, threat protection, log streaming, domain, managed login, message templates, feature plan, multi-Region replication.
- What rendered and what is only a feature state: threat protection and log streaming are Plus-plan upsells, the feature plan is Essentials, AWS WAF is Inactive and the Multi-Region replication steps are Pending.

Not captured (built from console conventions):

- Every create, edit and detail page: Create user, user details, Create group, group details, Create app client, app client details and its edit pages, Create resource server, Edit resource server, Create import job, Add identity provider and the provider details, Add Lambda trigger, Create Cognito domain, Edit Cognito domain, Create a style, Create terms document, Edit message templates, every Edit page of the Authentication methods, Sign-in and Sign-up sections, Add custom attributes.
- The Rename and Delete user pool dialogs, the Delete dialogs of every list, "View signing certificate".
- The Settings pages Tags and User pool security, the "Hosted UI (classic)" tab of Managed login.
- Option lists that were not in the DOM: the wizard's "Select attributes" multiselect, the Users "Property" select, the Provisioned limits "Choose a category" select.
- Popovers ([New] badges, "Single-Region", "Confirmation status", "Contains at least 1 special character", the feature plan rows).
- Every empty state that is not quoted below, and every page with data where the capture was empty (groups, resource servers, identity providers, Lambda triggers, import jobs, custom attributes).

## Shared chrome

- **Browser title:** the console reads `<page> > <pool name> > User pools > Amazon Cognito > <region> | Cognito | <region>`. Playground builds `<page> | Cognito | us-east-1`; pool pages put the pool id in the page part (`Users | <pool id>`), because route titles cannot wait for the pool name.
- **Breadcrumbs:** "Amazon Cognito" > "User pools" > `<pool name>` > `<page>`. The view-only overview showed the pool id in the third crumb because the pool could not be read; Playground shows the name once loaded and the id until then. The wizard: "Amazon Cognito" > "Set up resources for your application". Provisioned limits: "Amazon Cognito" > "User pools" > "Provisioned limits".
- **Service side nav** (list pages): title "Amazon Cognito", items "User pools", "Identity pools".
- **Pool side nav** (every pool page; only the current item moves):
  - Title "Amazon Cognito".
  - "Current user pool", then a link "View all" (to the list), then a button with `<pool name>` (a pool switcher).
  - "Overview".
  - Section "Applications": "App clients", "Resource servers", "MCP auth".
  - Section "User management": "Users", "Groups".
  - Section "Authentication": "Authentication methods", "Sign-in" [New], "Sign-up", "Social and external providers", "Extensions".
  - Section "Security": "AWS WAF", "Threat protection", "Log streaming".
  - Section "Branding": "Domain", "Managed login" [New], "Message templates".
  - Section "Settings": "Feature plan", "Multi-Region replication" [New], "Point-in-time recovery", "Tags", "User pool security".
  - "Identity pools" at the bottom, outside the sections.
  - [New] is a badge after the link that opens a popover (content not captured).
- **Playground pool nav:** the same order with the left-out items removed: no "MCP auth", no "Multi-Region replication", no "Point-in-time recovery". The pool switcher is shown as the pool name (convention: a link to the overview), not a menu.
- **Flashbar:** the console shows an info item "Introducing Multi-Region replication" / "You can now host a replica of your user pool in a second AWS Region. Multi-Region replication includes DNS failover and automatic sync of your user directory between instances." with "Get started" and "Dismiss" on the list and the overview. Left out (replication is not built).
- **Info links:** "Info" with aria-label `Display more information in the sidebar about the topic: <topic>.`. The console's help panel was empty in every capture; Playground's `InfoLink` opens the service help.
- **Dates:** the list shows relative times ("`<n>` weeks ago", "`<n>` months ago"); the overview shows `November 8, 2026 at 18:46 GMT+2` (local time, 24-hour clock).
- **Edit pages:** the console's Edit and Create buttons are links to full pages (for example `.../security/aws-waf/edit/acl`, `.../branding/domain/cognito/edit/branding`, `.../extensions/lambda/create`), so Playground uses full-page forms with the side nav closed, "Cancel" and "Save changes" (convention).
- **Missing pools** (convention): every pool page shows one "User pool not found" state ("The user pool `<pool id>` does not exist." with "Go to user pools") when the pool does not exist or the ID cannot be a pool ID, with the pool side navigation kept. App client pages show the client name in the breadcrumbs once loaded, as the pool crumb does.

## Playground routes

All under `/cognito`. Static segments come before parameters. `:poolId` is the user pool id.

| Path                                                                                                                   | Page                                                                  | Area           |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------- |
| `/cognito/user-pools`                                                                                                  | User pools list, tab "User pools"                                     | pools          |
| `/cognito/user-pools/provisioned-limits`                                                                               | User pools list, tab "Provisioned limits"                             | pools          |
| `/cognito/set-up-your-application`                                                                                     | Set up resources for your application                                 | pools          |
| `/cognito/user-pools/:poolId/overview`                                                                                 | Overview                                                              | pools          |
| `/cognito/user-pools/:poolId/applications/app-clients[/...]`                                                           | App clients, create, details, edit                                    | applications   |
| `/cognito/user-pools/:poolId/applications/resource-servers[/...]`                                                      | Resource servers, create, edit                                        | applications   |
| `/cognito/user-pools/:poolId/user-management/users[/create, /create-import-job, /details/:userName[/edit-attributes]]` | Users, Create user, Create import job, user details, Edit attributes  | users-groups   |
| `/cognito/user-pools/:poolId/user-management/groups[/create, /details/:groupName[/edit]]`                              | Groups, Create group, group details, Edit group                       | users-groups   |
| `/cognito/user-pools/:poolId/authentication/authentication-methods[/edit/...]`                                         | Authentication methods and its Edit pages                             | authentication |
| `/cognito/user-pools/:poolId/authentication/sign-in[/edit/...]`                                                        | Sign-in and its Edit pages                                            | authentication |
| `/cognito/user-pools/:poolId/authentication/sign-up[/...]`                                                             | Sign-up, its Edit pages, Add custom attributes                        | authentication |
| `/cognito/user-pools/:poolId/authentication/social-and-custom-providers[/add, /details/:providerName[/edit]]`          | Providers, Add identity provider, provider details, Edit              | providers      |
| `/cognito/user-pools/:poolId/authentication/extensions[/lambda/create, /lambda/:trigger/edit]`                         | Extensions, Add / Edit Lambda trigger                                 | providers      |
| `/cognito/user-pools/:poolId/branding/domain[/...]`                                                                    | Domain, Create / Edit Cognito domain                                  | applications   |
| `/cognito/user-pools/:poolId/branding/managed-login[/...]`                                                             | Managed login (tabs), Create a style, Create terms document           | applications   |
| `/cognito/user-pools/:poolId/branding/message-templates[/...]`                                                         | Message templates, Edit                                               | authentication |
| `/cognito/user-pools/:poolId/settings/feature-plan`                                                                    | Feature plan                                                          | pools          |
| `/cognito/user-pools/:poolId/settings/tags`                                                                            | Tags                                                                  | pools          |
| `/cognito/user-pools/:poolId/settings/user-pool-security[/edit/deletion-protection]`, `[/edit/encryption-at-rest]`     | User pool security, Edit deletion protection, Edit encryption at rest | pools          |
| `/cognito/user-pools/:poolId/security/aws-waf[/edit/acl]`                                                              | AWS WAF, Edit AWS WAF                                                 | security       |
| `/cognito/user-pools/:poolId/security/threat-protection[/edit/enforcement-mode]`, `[/edit/risk-responses]`             | Threat protection, Edit enforcement mode, Edit risk responses         | security       |
| `/cognito/user-pools/:poolId/security/log-streaming[/edit/user-activity-logs]`                                         | Log streaming, Edit user activity log export                          | security       |
| `/cognito/user-pools/:poolId/applications/app-clients/:clientId/edit/threat-protection`                                | Edit threat protection                                                | security       |

## User pools list

Capture `cognito/01-user-pools`.

- **Tabs** (tablist "User pools"): "User pools" (selected), "Provisioned limits" with a [New] badge.
- **Info alert** (dismissible): "New from Amazon Verified Permissions! Cognito user group authorization for API Gateway" / "You can now create group-aware authorization policies for your APIs with Amazon Verified Permissions, a fine-grained authorization service for applications." Left out: Verified Permissions is not in Playground.
- **Table** "User pools (`<n>`)" + Info.
  - Actions: refresh icon button (aria-label "Refresh user pools"), "Delete" (disabled until a row is selected), "Create user pool" (primary; goes to the wizard).
  - Description: "View and configure your user pools. User pools are directories of federated and local user profiles. They provide authentication options for your users."
  - Filter placeholder: "Search user pools by name or ID". Pagination and "Preferences".
  - Single selection (radio, "Items selection").
  - Columns, all sortable: "User pool name" (sorted ascending, link to the overview), "User pool ID", "Regions", "Created time", "Last updated time".
  - "Regions" shows "Single-Region" (a popover button in the console). Playground shows "Single-Region" as text: the emulator lists one replica Region per pool.
  - Times are relative ("2 weeks ago").
- **Empty state** (convention): "No user pools" / "You don't have any user pools in this Region." / "Create user pool".
- **Delete** (convention): a typed confirmation, `TypedConfirmationModal`, header "Delete user pool `<pool name>`?", a body naming the pool and its ID, field "To confirm deletion, enter the user pool name in the text input field.". A pool with deletion protection is refused by the emulator ("The user pool cannot be deleted because deletion protection is activated. Deletion protection must be inactivated first."); the modal stays open and shows that error. Success: back to the list with "User pool `<pool name>` deleted.".

## Provisioned limits

Capture `cognito/02-provisioned-limits`.

- Breadcrumbs: Amazon Cognito > User pools > Provisioned limits. Tabs as on the list, "Provisioned limits" selected.
- Info alert: "This is an account-level setting. Changes apply to all user pools in this region."
- H1 "Provisioned limits" + Info.
- Description: "View and manage provisioned API rate limits for your user pools in this region. These limits apply at the account level across all user pools. Provisioning above the free tier can add cost to your bill." + external link "Learn more about API quotas pricing".
- Field "Choose API category" + Info; Select placeholder "Choose a category"; external link "View included operations per category".
- Before a choice: "Select an API category to view its provisioned limit details."
- Category options (convention, from the emulator, which answers 7 categories): "UserAuthentication", "UserCreation", "UserFederation", "UserAccountRecovery", "UserRead", "UserUpdate", "UserResourceRead".
- After a choice (convention): key-value "Provisioned limit" `<n>` requests per second, "Free limit" `<n>` requests per second. Read-only: UpdateProvisionedLimit has open emulator bugs and the console's change flow was not captured.

## Set up resources for your application

Capture `cognito/05-set-up-application`. No side nav. H1 "Set up resources for your application" + Info.

- **H2 "How it works"**, three numbered cards with an illustration each:
  1. "1. Tell us about your application" / "Make a few choices that customize Amazon Cognito authentication to your application architecture and platform."
  2. "2. Create a new Cognito user directory" / "Create a user directory and authentication service in an Amazon Cognito user pool."
  3. "3. Deploy and update your application" / "Get example code and follow our implementation guide. Extend your user pool to support more applications and features."
  - Playground keeps the three cards as text, without the illustrations.
- **H2 "Define your application"**, description "Choose an application type and give it a name."
  - "Application type" + Info, description "Choose the type of application that you're developing. We will show example code for application like yours." Four tiles:
    - "Traditional web application" (selected by default): "An application hosted on a webserver. Uses redirects and separate pages to display information. Examples are Java, Python, nodeJS."
    - "Single-page application (SPA)": "A website with a single URL that updates content based on user interaction. Examples are JavaScript, Angular, React."
    - "Mobile app": "An app built with a mobile SDK. Examples are Android, iOS."
    - "Machine-to-machine application": "Platform-independent server-to-server communications without user interaction. Authorizes API access with OAuth 2.0 scopes."
  - "Name your application" + Info; placeholder "Enter a name"; default "My web app - `<6 random characters>`" (the prefix follows the type, convention: "My SPA app", "My mobile app", "My M2M app"). Constraint: "Names are limited to 128 characters or fewer. Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ - ( )"
- **H2 "Configure options"**, description "You must make a few initial choices about the user pool that supports your application. To change these settings later, you must create a new user pool."
  - "Options for sign-in identifiers" + Info. Description: "Choose sign-in attributes. Usernames can be an email address, phone number, or a user-selected username. When you select only email and phone, users must select either email or phone as their username type. When username is an option, users can sign in with any options you select if they have provided a value for that option." Checkboxes "Email", "Phone number", "Username", none checked. A popover button "Want to set up social, SAML, or OIDC sign-in?" (left out).
  - "Self-registration" + Info. Description: "If you activate user sign-up in your user pool, anyone on the internet can sign up for an account and sign in to your apps. Don't enable self-registration in your user pool until you want to open your app to public sign-up." + "Learn more". Checkbox "Enable self-registration" (checked by default) with description "Display a "Sign up" link on the sign-in page in the hosted UI, and allow the use of public APIs to create new user accounts. When this feature is not enabled, federation and administrative API operations create user profiles."
  - "Required attributes for sign-up" + Info. Description: "Choose any attributes that you want to require users to provide. With username alone, you must set email address or phone number as a required attribute." Multiselect placeholder "Select attributes". Constraint: "Options for sign-in identifiers and required attributes can't be changed after the app has been created." Options (convention, the standard attributes): address, birthdate, email, family_name, gender, given_name, locale, middle_name, name, nickname, phone_number, picture, preferred_username, profile, updated_at, website, zoneinfo.
  - Machine-to-machine hides the three sign-in sections (convention: an M2M client has no users).
- **H2 "Add a return URL - optional"**, description "Choose a return URL. Cognito redirects to this URL after successful sign-in with the managed login pages on your user pool domain. Your application can then process the resulting tokens."
  - "Return URL" + Info; default value "https://". Constraint: "The length of the return URL must be between 1 and 1024 characters. Valid characters are letters, marks, numbers, symbols, and punctuations. Amazon Cognito requires HTTPS over HTTP except for http://localhost, http://127.0.0.1, or http://[::1] for testing purposes only. App return URLs such as myapp://example are also supported. Must not contain a fragment."
  - Hidden for machine-to-machine (convention).
- Buttons "Cancel", "Create user directory".
- **What Playground creates** (convention, mirrors the console; `POST /api/cognito/user-pools/setup`):
  - A user pool named "User pool - `<6 random characters>`" on the Essentials plan, with case-insensitive user names. Email alone, phone alone or both become `UsernameAttributes`; with "Username" the other picked identifiers become `AliasAttributes`. Required attributes become `{ Name, Required: true, Mutable: true }` schema entries. Only email is auto-verified: auto-verifying phone_number needs an SMS configuration. Self-registration off sets `AllowAdminCreateUserOnly`.
  - A prefix domain with managed login (version 2) and a prefix of 12 random hex characters (hex cannot spell the reserved word "cognito").
  - The app client, named after the application. Traditional web gets a secret; SPA and mobile get none. All three get the auth flows `ALLOW_USER_AUTH`, `ALLOW_USER_SRP_AUTH`, `ALLOW_REFRESH_TOKEN_AUTH` and the `COGNITO` provider; with a return URL also OAuth with the `code` flow, scopes `openid`, `email`, `phone` and the URL as callback. Without a return URL (empty or only "https://") the client has no OAuth: the emulator refuses the code flow without a callback URL.
  - Machine-to-machine: the pool gets `AllowAdminCreateUserOnly` and no sign-in options; a resource server named after the application, identifier a slug of the name (`m2m-resource-server` when the name gives none), one scope `read` ("Read access"); the client gets a secret, `ALLOW_REFRESH_TOKEN_AUTH`, the `client_credentials` flow and the scope `<slug>/read`.
  - If any step fails, Playground deletes the pool (which also frees its domain and resource server) and shows the original error.
  - Then Playground opens the new pool's overview with a success flash "User pool `<pool name>` created." (the console opens a quick setup guide, left out).
- Validation (convention): "Choose at least one sign-in identifier." unless machine-to-machine; with "Username" alone, email or phone number must be a required attribute (the console's own rule); names are 1-128 characters of letters, digits, spaces and `+ = , . @ -` (the emulator refuses parentheses, so the constraint text leaves out "( )"); the return URL needs a scheme, no fragment and at most 1024 characters.

## Overview

Capture `admin/cognito/01-user-pool-overview`.

- H1 "Overview: `<pool name>`" + Info. Header actions "Rename", "Delete user pool".
- **H2 "User pool information"** (key-value):
  - "User pool name": `<pool name>`.
  - "User pool ID": `<pool id>` with copy button "Copy User pool ID".
  - "ARN": `<arn>` with "Copy ARN".
  - "Estimated number of users": `<n>`.
  - "OpenID Connect configuration URL": `https://cognito-idp.<region>.amazonaws.com/<pool id>/.well-known/openid-configuration`, external link with "Copy OpenID Connect configuration URL". Playground shows the emulator's own URL, `https://127.0.0.1:9297/<pool id>/.well-known/openid-configuration`, which the emulator serves.
  - "Token signing key URL": `.../<pool id>/.well-known/jwks.json` with "Copy token signing key URL"; the emulator serves it.
  - "Feature plan": link "Essentials" (the plan name, to the Feature plan page).
  - "Created time", "Last updated time": `November 8, 2026 at 18:46 GMT+2`.
  - "Regions": "`<region name>`" "- Primary" "Current Region", then a link "Create a replica user pool". Playground shows "US East (N. Virginia) - Primary"; the replica link is left out.
- **H3 "Recommendations"**, H4 cards. Playground keeps the cards whose link target is built (convention):
  - "Set up your app: `<client name>`" / "Want to set up your application for Amazon Cognito? Our quick setup guides will get you started." / "View quick setup guide". Left out (no quick setup guide).
  - "Apply branding to your managed login pages" / "Now that you have login pages, you can customize logo images and the look and feel of your authentication service." / "View login page" (left out: the emulator's managed login pages are not served on a usable host), "Configure styles" (to Managed login).
  - "Detect risks and protect users" / "Activate threat protection and get runtime analysis of risk factors when users connect to your application." / "Add threat protection". Left out.
  - "Set up passwordless sign-in" / "Support passwordless sign-in to your application with one-time codes from email and SMS messages. Support passkey sign-in with biometric devices and hardware security keys." / "Configure" (to Sign-in).
  - "Set up MFA" / "Improve security for your application with SMS, email, and authenticator-app multi-factor authentication." / "Edit MFA" (to Sign-in).
  - "Add sign-in with social providers" / "Bring in users with credentials from social identity providers like Login with Amazon, Sign in with Apple, Google, Facebook, or from custom providers that federate with SAML and OIDC." / "Manage providers" (to Social and custom providers).
- **Rename** (convention): modal "Rename user pool", field "User pool name", buttons "Cancel", "Save changes". Saves `PoolName` through UpdateUserPool; flash "User pool renamed to `<name>`.".
- **Delete user pool**: as on the list.

## App clients

Capture `admin/cognito/02-app-clients`.

- H1 "App clients and analytics" + Info. No analytics section rendered; left out.
- **Table** H3 "App clients (`<n>`)" + Info. Actions: refresh ("Refresh app clients"), "Delete" (disabled), "Create app client". Description: "Configure an app client. App clients are the user pool authentication resources attached to your app. Select an app client to configure the permitted authentication actions for an app." Filter placeholder "Search app clients by name or ID". Pagination, "Preferences". Single selection. Columns "App client name" (link), "Client ID" (sortable).
- Empty state (convention): "No app clients" / "Create app client".
- Create app client, app client details and its edit pages: not captured. Convention:
  - **Create app client** (`.../app-clients/create`): the wizard's four application type tiles, which preset the client (web: secret and code flow; SPA and mobile: no secret; machine-to-machine: secret and `client_credentials` with a "Custom scopes" multiselect of the pool's resource server scopes, or an info alert linking to Create resource server when there is none), "App client name", "Return URL - optional" (with a URL: code flow, `openid`, `email`, `phone`, COGNITO; without: no OAuth), and an expandable "Advanced app client settings" (auth flow checkboxes, auth session minutes, refresh, access and ID token expiration with a unit, "Enable token revocation", "Prevent user existence errors").
  - **App client details** (`.../app-clients/:clientId`, H1 "App client: `<name>`"): "App client information" with Edit (App client name, Client ID with copy, Client secret masked behind "Show client secret" with copy, authentication flows, authentication flow session duration, refresh, access and ID token expiration with the console defaults when the emulator returns none (60 minutes, 30 days, 3 minutes), token revocation, prevent user existence errors, Created time, Last updated time); "Login pages" with Edit (Allowed callback URLs, Allowed sign-out URLs, Identity providers, OAuth grant types, OpenID Connect scopes); "Client secrets (`<n>`)" when the client has a secret, with "Add client secret" (the new value shows once in a flash; disabled at 2 secrets) and Delete (disabled for the last secret).
  - **Edit pages** `.../edit/app-client-information` and `.../edit/login-pages` save through the read-modify-write helper. The Login pages form enforces AWS's rules that the emulator does not: code and implicit need a callback URL, `client_credentials` cannot be combined with them and needs a secret, `email`, `phone` and `profile` need `openid`.
  - **Attribute read and write permissions** (table on the details page after "Login pages": Attribute, Read, Write; "Edit" opens `.../edit/attribute-permissions` with one row for each standard and custom attribute): required attributes are locked as writable, `email_verified` and `phone_number_verified` are read-only, `sub` and developer-only attributes are not listed. A client without a list has access to everything. An empty list is refused, because Cognito reads it as "every attribute".
  - Left out: analytics. The heading names it, but the console shows no analytics section.

## Resource servers

Capture `admin/cognito/03-resource-servers`.

- H1 "Resource servers".
- **Table** H3 "Resource servers (`<n>`)" + Info. Actions "Edit" (disabled link, aria-label "Edit resource servers"), "Delete" (disabled), "Create resource server". Description: "Configure resource servers. A resource server is a remote server that authorizes access based on OAuth 2.0 scopes in an access token." Filter placeholder "Search resource servers by name or ID". Pagination, no Preferences. Single selection. Columns "Resource server name" (sortable, ascending), "Resource server identifier" (sortable), "Custom scopes".
- Empty state: "No resource servers" + "Create resource server".
- Create and Edit (convention, `.../resource-servers/create`, `.../resource-servers/:identifier/edit` with the identifier URL-encoded): "Resource server name", "Resource server identifier" (read-only on edit; a taken one shows under the field), "Custom scopes" as an attribute editor of "Scope name" and "Description".

## MCP auth (left out)

Capture `admin/cognito/04-mcp-auth`: H1 "MCP auth", "CIMD policies (0)" and "Dynamic client registration settings". The emulator does not implement the CIMD policies. It stores the dynamic client registration settings but serves no registration endpoint, so the page and its nav item are left out.

## Users

Capture `admin/cognito/05-users`.

- H1 "Users" + Info.
- **Table** H2 "Users (`<n>`)" + Info. Actions: refresh ("Refresh users"), "Delete user" (disabled), "Create user". Description: "View, edit, and create users in your user pool. Users that are enabled and confirmed can sign in to your user pool."
  - Filter: label "Property:" with a Select defaulting to "User name", then a search input placeholder "Search users by attribute". Property options (convention, the attributes ListUsers can filter by): "User name", "Email address", "Phone number", "Name", "Given name", "Family name", "Preferred user name", "User ID (Sub)", "Status", "Confirmation status". Text properties search by prefix (`^=`); Status and Confirmation status search for an exact value.
  - Pagination, "Preferences". Single selection.
  - Columns, none sortable: "User name" (link), "Email address", "Email verified" ("Yes"/"No"), "Confirmation status" (header is a popover button; values "Confirmed" in green, "Unconfirmed", "Force change password", "Reset required", "Unknown", convention for all but "Confirmed"), "Status" (status icon, "Enabled" / "Disabled").
- **Table** H2 "Import users (`<n>`)" + Info. Actions: refresh ("Refresh import jobs"), "Start" (disabled), "Stop" (disabled), "Create import job". Description: "View and create user CSV import jobs. Amazon Cognito can import users into this user pool from a specially-formatted CSV file. You can import users with password hashes to allow immediate sign-in without a password reset." Filter placeholder "Search import jobs by job name". Pagination, "Preferences". Single selection. Columns "Job name", "Status", "Imported users", "Skipped users", "Failed users", "CloudWatch logs", "Created time" (sorted descending), "Import user password" (the hashing algorithm). Empty state: "No user import jobs found" + "Create import job".
- Create user, user details and Create import job: not captured (convention). Detail pages sit under `details/` so a user or group named "create" cannot collide with a static segment; names are URL-encoded (user names may contain "/").
  - **Create user** (`.../users/create`): "Invitation message" ("Don't send an invitation" / "Send an email invitation"); "User name" only for pools whose user name is not an email or phone number (those pools use the identifier as the user name); "Email address" and "Phone number", each with "Mark ... as verified"; "Temporary password" ("Generate a password" / "Set a password", checked against the pool's password policy). A taken name shows inline (409). The SMS invitation is left out.
  - **User details** (`.../users/details/:userName`): "User information" (User name, User ID (Sub), Email, Email verified, Phone number, Confirmation status, Status, Created time, Last updated time), "User attributes" with "Edit" (`.../edit-attributes`: an attribute editor over the mutable attributes other than `sub`, true/false selects for booleans, required attributes cannot be removed), "Group memberships" with "Add user to group" and "Remove user from group", "Devices" only when device tracking is on (Device key, Device name, Remembered, Last signed in, Created time; "Remember" / "Do not remember", and "Forget", which asks first), and "User event history" only while threat protection is on (Date and time, Event type, Response, Risk, Challenges, IP address, Device, Location, Feedback; "Mark as valid", "Mark as invalid", 60 events at a time). Header: "Delete user" and an "Actions" menu with "Reset password", "Set password" (with "Permanent"), "Disable user access" / "Enable user access", "Confirm account" (only when unconfirmed), "Sign out of all sessions"; disable, reset and sign-out ask first; "Set password" shows the emulator's refusal (a reused password, for example) inside the dialog. "Reset password" is disabled with the reason unless the user is enabled, CONFIRMED or RESET_REQUIRED, and has a verified email or phone number (the emulator's and AWS's rule).
  - **Create import job** (`.../users/create-import-job`): "Job name", "IAM role" ("Create a new IAM role" with a name, or "Use an existing IAM role"), "Download CSV header", the CSV file (5 MB at most). A new role is created under `/service-role/` with a trust policy for `cognito-idp.amazonaws.com` and the inline policy "CognitoUserImportCloudWatchLogs". The API creates the job, then uploads the CSV to the job's pre-signed URL on the emulator host. "Password hashes - optional": "Import users with password hashes" with "Password hashing algorithm" (Argon2id, bcrypt, PBKDF2 with SHA-256, scrypt); the CSV must then have a `password_hash` column.
  - The import table polls every 2 s while a job is Pending, InProgress or Stopping and refreshes the users when it ends; "CloudWatch logs" links to the stream of a job that has started (`/aws/cognito/userpools/<pool id>/<pool name>`, stream `<job id>/<job name>`), and shows "-" before that; "Import user password" shows the job's hashing algorithm or "-". Stop asks first.
  - The user search runs on the server 300 ms after typing stops.

## Groups

Capture `admin/cognito/06-groups`.

- H1 "Groups" + Info.
- **Table** H2 "Groups (`<n>`)" + Info. Actions "Delete" (disabled), "Create group"; no refresh. Description: "Configure groups and add users. Groups can be used to add permissions to the access token for multiple users." Filter placeholder "Filter groups by name and description". Pagination, "Preferences". Single selection. Columns "Group name" (sortable, ascending, link), "Description", "Precedence", "Created time" (sortable).
- Empty state: "No groups found" + "Create group".
- Info alert "Set up group-based access control with Amazon Verified Permissions" / "With Verified Permissions, you can create policies that authorize access to API Gateway with user pool groups." Left out.
- Create group and group details: not captured (convention). Create group (`.../groups/create`): "Group name", "Description - optional", "IAM role - optional" (IAM roles, with "No IAM role"), "Precedence - optional"; a taken name shows inline (409); then the new group opens. Group details (`.../groups/details/:groupName`): "Group information" (Group name, Description, IAM role ARN, Precedence, Created time, Last updated time) with "Edit" (`.../edit`), "Group members" with "Add user to group" and "Remove user from group", header "Delete group". The emulator cannot remove a role or a precedence once set, so Edit offers "No IAM role" only for a group without one and refuses an emptied precedence with that reason.

## Authentication methods

Capture `admin/cognito/07-authentication-methods`. H1 "Authentication methods" + Info. Each container has "Edit" with aria-label "Edit `<section>`".

- **H2 "Email"** + Info + "Edit" (aria-label "Edit email"). Description: "Configure how your user pool sends email messages to users." Key-value: "Email provider" ("Send email with Cognito" or "Send email with Amazon SES", convention for the second), "SES Region" (`<region>`), "FROM email address", "REPLY-TO email address" ("-" when empty). Playground shows `no-reply@verificationemail.com` as the FROM address for Cognito email, and adds "FROM sender name" and "Configuration set" for SES (convention). Edit (`.../authentication-methods/edit/email`, convention): "Email provider"; for SES "SES Region" (US East (N. Virginia) only), "FROM email address" (the SES identity ARN is built as `arn:aws:ses:us-east-1:<account id>:identity/<address>`: Playground has no SES pages), "FROM sender name - optional", "REPLY-TO email address - optional", "Configuration set - optional"; for Cognito only the REPLY-TO address.
- **H2 "SMS"** + Info + "Edit" (aria-label "Edit SMS configuration"). Description: "Configure how your user pool sends SMS messages to your users. Recipient message and data rates apply." Key-value, "-" when unset: "IAM role ARN", "Origination identity", "SMS sending service", "Configuration set". Playground shows "IAM role ARN", "External ID", "SNS Region" and "SMS sending service"; "Origination identity" and "Configuration set" belong to AWS End User Messaging SMS, which Playground does not configure. Edit (`.../edit/sms`, convention): "IAM role" ("Use an existing IAM role" or "Create a new IAM role" with a name: trust policy for `cognito-idp.amazonaws.com` with the `sts:ExternalId` condition and the inline policy "CognitoSnsPublish", `sns:Publish` on `*`; a new role is deleted again if the save fails), "External ID", "SNS Region" (US East (N. Virginia) only).
  - Warning alert "Configure AWS service dependencies to complete your SMS message setup" / "To send SMS messages from this user pool, you must complete the following additional steps if you haven't already done so." + "Learn more" / "The service links that follow may redirect you to a different AWS Region." Step "Request an AWS End User Messaging SMS spending limit increase" / "To send SMS messages for verification or MFA, you must request a spending limit increase for AWS EUMS." Left out (no real SMS).
- **H2 "Password policy"** + Info + "Edit" (aria-label "Edit password policy"). Description: "Create a password policy to define the length and complexity of the passwords your users can set." Key-value: "Password minimum length" ("8 character(s)"), "Temporary passwords set by administrators expire in" ("7 day(s)"), "Allow reuse of previous passwords" (empty in the capture; convention "Yes" or "Prevent reuse of `<n>` previous passwords"), "Password requirements" (list: "Contains at least 1 number", "Contains at least 1 special character", "Contains at least 1 uppercase letter", "Contains at least 1 lowercase letter").
- **H2 "Passkey"** + Info + "Edit". Description: "Configure sign-in with biometrics, hardware keys, and authenticator apps." Key-value: "User verification" ("Preferred" / "Required"), "Domain for relying party ID" ("Cognito prefix domain" / `<domain prefix>.auth.<region>.amazoncognito.com`; "Custom domain" / its name, convention). Edit (`.../edit/passkey`, convention): "User verification", "Domain for relying party ID" with "Cognito prefix domain" and "Custom domain" (each disabled without such a domain, with a link to the Domain page when the pool has neither) or "Third-party domain" and a "Relying party ID" field. Password policy Edit (`.../edit/password-policy`): minimum length 6-99, the four requirements, temporary password expiry 0-365 days, "Prevent use of previous passwords" with a count of 1-24 (disabled on Lite).

## Sign-in

Capture `admin/cognito/08-sign-in`. H1 "Sign-in" + Info.

- **H2 "Cognito user pool sign-in"** + Info, no Edit. Description: "Users can sign in using their email address, phone number, or user name. User attributes, group memberships, and security settings will be stored and configured in your user pool." Key-value "Cognito user pool sign-in options": "Email" (the username or alias attributes, comma-separated: "User name", "Email", "Phone number", "Preferred user name").
- **H2 "Options for choice-based sign-in"** + Info + "Edit". Description: "With the USER_AUTH sign-in flow, users can choose their primary sign-in factor from a list of options like password, passwordless, and passkey. Choose the types of authentication that you want to allow for users' first authentication prompt." Key-value "Passwordless status" (status icon "Inactive", or "Active", convention), "Available choices" ("Password"; convention "Email message one-time password", "SMS message one-time password", "Passkey").
- **H2 "Multi-factor authentication"** + Info + "Edit". Description: "Configure secure access to your app by enforcing multi-factor authentication (MFA) during the user sign-in process. MFA settings are applied to all app clients." Key-value "MFA enforcement": "No MFA" (convention "Optional MFA", "Require MFA"), plus "MFA methods" when on (convention). Edit (`.../sign-in/edit/mfa`, convention): enforcement, then "Authenticator apps", "SMS message", "Email message" (disabled on Lite). "SMS message" is locked and follows the SMS configuration: in the emulator SMS MFA is on exactly when the pool has an SMS configuration (see "Emulator behaviour").
- **Edit pages of the other Sign-in sections** (convention, `.../sign-in/edit/<section>`): "Options for choice-based sign-in" (Password locked on, as in the console; SMS one-time password needs an SMS configuration and Passkey a relying party, both disabled with a hint otherwise; Lite pools get an info alert and no passwordless options), "Device tracking" ("Don't remember", "Always remember", "User opt-in"; ChallengeRequiredOnNewDevice is kept but not shown), "User account recovery" (checkbox plus "Email only", "SMS only", "Email if available, otherwise SMS", "SMS if available, otherwise email"; off is `admin_only`), "ACR configuration" (Level 1-4 values; empty clears).
- **H2 "Device tracking"** + Info + "Edit". Description: "Choose whether Cognito should store metadata from the devices your app's users have signed in with. Review a user's remembered devices in their user detail page. Users can assign friendly names to remembered devices to assist with MFA." Key-value "Remember user devices": "Don't remember" (convention "Always remember", "User opt-in").
- **H2 "Session tracking"**: left out (not in the emulator's model).
- **H2 "User account recovery"** + Info + "Edit". Description: "Configure how users will recover their account when they forget their password. Recipient message and data rates apply." Key-value "Self-service account recovery": "Enabled", "Recovery message delivery method": "Email only" (convention "Email if available, otherwise SMS", "SMS if available, otherwise email", "SMS only").
- **H2 "ACR configuration"** + "Edit", no Info. Description: "Define custom URI values for each authentication assurance level. These values appear in the acr claim in ID tokens." Key-value "Level 1" "urn:cognito:loa:1" through "Level 4" "urn:cognito:loa:4" (the defaults when the pool has none).

## Sign-up

Capture `admin/cognito/09-sign-up`. H1 "Sign-up" + Info.

- **H2 "Attribute verification and user account confirmation"** + Info + "Edit". Description: "Choose between Cognito-assisted and self-managed user attribute verification and account confirmation. Only verified attributes can be used for sign-in, account recovery, and MFA. A user account must be confirmed either by attribute verification, or user pool administrator confirmation, before a user is allowed to sign in."
  - H3 "Cognito-assisted verification and confirmation": "Allow Cognito to automatically send messages to verify and confirm": "Yes"; "Attributes to verify": "Send email message, verify email address".
  - H3 "Verifying attribute changes": "Keep original attribute value active when an update is pending": "Disabled".
- **H2 "Required attributes"** + Info, no Edit. Description: "View the attributes that are required when a new user is created. When you create a user pool, you can choose required attributes from the set of standard attributes built in to Cognito." Key-value "Required attributes": "email".
- **H2 table "Custom attributes (`<n>`)"** + Info + "Add custom attributes". Description: "Personalize the sign-up experience by adding up to 50 custom attributes. Custom attribute names can't be changed after a user pool has been created." No selection, filter or pagination. Columns "Name" (sortable, ascending), "Type", "Min value/length", "Max value/length", "Mutable". Empty state: "No custom attributes found" + "Add custom attributes".
- **H2 "Self-service sign-up"** + Info + "Edit". Description: "Choose whether new users of your app can register for an account themselves." Key-value "Self-registration": "Enabled" / "Disabled".

## Social and custom providers

Capture `admin/cognito/10-social-and-custom-providers`. The nav and breadcrumb say "Social and external providers"; the H1 says "Social and custom providers" (no Info).

- **Table "Federated identity provider sign-in" (`<n>`)** + Info. Actions: refresh ("Refresh identity providers"), "Delete" (disabled), "Add identity provider", "View signing certificate". Description: "Your app users can sign-in through external social identity providers like Facebook, Google, Amazon, or Apple, and through your on-prem directories via SAML or Open ID Connect." Search placeholder "Search identity providers by name". Pagination, "Preferences". Single selection. Columns "Identity provider", "Identity provider type", "Created time", "Last updated time".
- Empty state: "No identity providers" + "Add identity provider".
- Add identity provider, provider details and edit: not captured (convention). Detail pages sit under `details/` because "add" is a valid provider name.
  - **Add identity provider** (`.../add`): one tile per type ("Google", "Facebook", "Login with Amazon", "Sign in with Apple", "SAML", "OpenID Connect (OIDC)"); social types the pool already has are disabled. Google, Facebook, Login with Amazon: "Client ID", "Client secret", "Authorized scopes" (defaults "profile email openid", "public_profile,email", "profile"). Sign in with Apple: "Services ID", "Team ID", "Key ID", "Private key" (file or paste), scopes "email name". SAML: "Provider name", "Identifiers - optional", "Metadata document source" ("Upload metadata document" as file or paste, or "Enter metadata document endpoint URL"). OIDC: "Provider name", "Client ID", "Client secret", "Authorized scopes", "Identifiers - optional", "Attribute request method" (GET/POST), "Setup method" ("Auto fill through issuer URL" or "Manual input" with the issuer and the four endpoints). Every type has "Map attributes between `<type>` and your user pool" over the pool's mutable attributes except `sub`. A taken SAML or OIDC name shows under "Provider name" (409). Facebook's API version, the SAML sign-out, signing and encryption options are left out (kept on update).
  - **Provider details** (`.../details/:providerName`): "Identity provider information" with every ProviderDetails key (client secret and private key masked), identifiers and times, a "Metadata document" block for SAML, and "Attribute mapping (`<n>`)" including the `username` mapping; Edit and Delete.
  - **Edit** (`.../details/:providerName/edit`): the add form with type and name read-only; the `username` mapping is a read-only row. An issuer-only OIDC provider can change its details only through "Manual input" (the emulator runs discovery on update, see "Emulator behaviour"); the form says so under "Issuer URL".
  - **View signing certificate**: a modal with the certificate as PEM, a copy button, "Download" (`<pool id>.crt`) and "Close".

## Extensions

Capture `admin/cognito/11-extensions`. H1 "Extensions" + Info.

- **Table "Lambda triggers" (`<n>`)** + Info. Actions "Edit" (disabled), "Delete" (disabled), "Add Lambda trigger". Description: "Add and configure Lambda triggers for your user pool. Cognito can invoke Lambda functions in your account to customize authentication actions. Lambda triggers allow you to customize how you register and confirm users, authenticate users, send messages, and generate tokens." No search, no pagination. Single selection. Columns "Lambda triggers", "Attached Lambda function", "Trigger event version".
- Empty state: "No Lambda triggers" + "Add Lambda trigger".
- Trigger names were not in the DOM. Convention, from LambdaConfig: "Pre sign-up", "Pre authentication", "Custom message", "Post authentication", "Post confirmation", "Define auth challenge", "Create auth challenge", "Verify auth challenge response", "Pre token generation", "User migration". Adding the custom sender triggers is left out (they need a KMS key); ones set outside Playground are listed and can be deleted, not edited.
- Playground adds an info alert that the emulator may not invoke every trigger (convention). "Attached Lambda function" links to the Playground function page. "Trigger event version" (convention): "Basic features" (V1_0), "Basic features + access token customization" (V2_0), "Basic features + access token customization for user and machine identities" (V3_0), "-" without a version. "Add Lambda trigger" is disabled once all ten triggers are attached.
- Add and Edit Lambda trigger (convention, `.../extensions/lambda/create`, `.../extensions/lambda/:trigger/edit`): "Trigger type" tiles for the groups "Sign-up", "Authentication", "Custom authentication", "Messaging", "Migration", then the group's triggers (attached ones are not offered on Add); "Assign Lambda function" from the Playground Lambda functions with an external "Create Lambda function" link; "Trigger event version" for Pre token generation (V2 and V3 disabled on Lite). Saving sets PreTokenGeneration and PreTokenGenerationConfig to the same function. The console's lambda:AddPermission grant is not made (the emulator does not need it).

## Security

Section "Security" of the pool navigation: "AWS WAF", "Threat protection", "Log streaming". The Edit pages, and everything that a Plus plan user pool shows, are built without a capture, with the names that the Amazon Cognito developer guide uses.

### AWS WAF

Capture `admin/cognito/12-aws-waf`. H1 "AWS WAF" + Info.

- **Container "WAF settings"** + Info + "Edit" (aria-label "Edit AWS WAF"). Description "Use AWS WAF web ACLs to monitor requests to your user pool." "Status" "Inactive" (grey) or "Active" (green, convention), and then "Web ACL" with its name.
- **Edit AWS WAF** (`.../security/aws-waf/edit/acl`): the checkbox "Use AWS WAF with your user pool" and the select "AWS WAF web ACL" with a refresh button. It lists the regional web ACLs. A web ACL that is associated but not listed stays selected. Playground has no AWS WAF pages, so an empty list names the AWS CLI command that creates a web ACL (`aws wafv2 create-web-acl --scope REGIONAL`). The console's "Create web ACL in AWS WAF" is left out.
- Deleting a user pool takes its web ACL off first, and puts it back when the user pool cannot be deleted.

### Threat protection

Capture `admin/cognito/13-threat-protection`, a user pool without the Plus plan. H1 "Threat protection" + Info.

- **Without the Plus plan:** "Switch to the **Plus plan** to use threat protection!", "This feature is offered in the Plus plan. To access new features, switch your feature plan." + "Learn more" (external), the primary button "Switch to Plus" (the dialog of the Feature plan page) and the link "View plans" (the Feature plan page). Below it the open section "Why should I switch to Plus plan?" in two columns, each with an Info link:
  - "Protect against malicious sign-in attempts" / "Determine if a user's session has unusual behavior that suggests malicious activity. Configure your user pool to automatically respond and secure the user account."
  - "Protect against unsafe passwords" / "Determine if a user's password is on a list of leaked credentials and take action against the risk."
  - "Log and analyze user activity" / "Generate logs, risk ratings, and CloudWatch metrics from user authentication activity in your user pool."
  - "Monitor authentication activities for analysis", with the text of the first one.
  - "Extend your recovery window to 14 days" / "Recover your users, groups, MFA settings, and passkeys for up to 14 days in the past." Left out: the emulator has no point-in-time recovery. The pictures are left out too.
- **With the Plus plan** (convention): an info alert says what the emulator does with these settings. Container "Enforcement mode" + "Edit": "Standard authentication" and "Custom authentication", each "No enforcement", "Audit only" or "Full function". Container "Risk responses" + "Edit" with the groups "Compromised credentials", "Adaptive authentication" and "IP address exceptions".
- **Edit enforcement mode** (`.../edit/enforcement-mode`): one radio group for each. Only the one that changed is sent. "No enforcement" is disabled for custom authentication once that is on, as Cognito has no value for it.
- **Edit risk responses** (`.../edit/risk-responses`):
  - "Compromised credentials configuration": "Cognito defaults" or "Custom" with "Event detection" ("Sign-in", "Sign-up", "Password change") and "Compromised credentials response" ("Block sign-in", "Allow sign-in").
  - "Adaptive authentication configuration": "Cognito defaults" or "Custom" with "Low risk", "Medium risk" and "High risk": "Allow sign-in", "Optional MFA", "Require MFA" or "Block sign-in", and "Notify user". A higher risk cannot have a weaker response than a lower one. With a "Notify user" on: "FROM email address", "FROM sender name - optional", "REPLY-TO email address - optional" and "Email templates" with a custom message for an allowed sign-in, MFA and a blocked sign-in (subject 1 to 140 characters, HTML and plaintext 6 to 20,000 characters).
  - "IP address exceptions": the lists "Always-allow" and "Always-block" in CIDR notation, up to 200 ranges each.
- **App client details** (Plus plan only): the container "Threat protection" + "Edit" shows the app client's own risk responses, or "This app client uses the risk responses of its user pool.". Its Edit page (`.../app-clients/<client id>/edit/threat-protection`) starts with "Use the settings of the user pool" / "Use settings for this app client". The own settings start from the ones of the user pool. At least one of them must be custom, as Cognito keeps no empty configuration.
- **Saves:** an app or a user can change the settings while the form is open. The IP ranges of both sides are merged. Any other setting that the user changed too is refused at first (409): the form then shows the new settings with the user's changes on top and names them, and a second save goes through. Stored settings that the form would not take as new ones do not block a save.

### Log streaming

Capture `admin/cognito/14-log-streaming`, a user pool without the Plus plan: the same offer with "Switch to the **Plus plan** to export user activity logs!".

- **With the Plus plan** (convention): container "Export user activity logs" + "Edit" with "Logging status" "Inactive" or "Active" and the destination, a link to its page for a log group or a bucket.
- **Edit user activity log export** (`.../edit/user-activity-logs`): "Logging status" with the checkbox "Activate user activity log export", and "Logging destination" "CloudWatch log group", "Amazon Data Firehose stream" or "S3 bucket". The log group and the bucket are selects with a refresh button and "Create" (new tab). The stream is an ARN field: Playground has no Amazon Data Firehose pages.
- The logs about messages that could not be delivered (`userNotification`) are not in the console. A save keeps them when another tool has set them.

## Domain

Capture `admin/cognito/15-domain`. H1 "Domain", no Info, no header actions.

- **Container "Cognito domain"** + Info + "Edit" + "Delete". Description: "Configure a service-owned prefix domain for managed login. User pool domains provide service for managed login pages, third-party IdP authentication, and OIDC IdP functions." Key-value "Domain": `https://<domain prefix>.auth.<region>.amazoncognito.com`; "Branding version": "Managed login" (or "Hosted UI (classic)", convention).
  - Without a domain (convention): "-" values and "Create Cognito domain" instead of Edit and Delete.
  - Create Cognito domain (convention, `.../domain/cognito/create`): the prefix with `.auth.us-east-1.amazoncognito.com` beside it and a "Branding version" choice ("Managed login" or "Hosted UI (classic)"); the emulator's refusals (reserved words, taken prefixes) show under the field. Edit (`.../domain/cognito/edit/branding`) changes the branding version. Delete is a typed confirmation of the prefix. Opened by URL on a pool that already has a domain, Create shows "This user pool already has a Cognito domain" and "Go to Domain" instead of the form.
  - The Issuer Edit is its own page (`.../domain/issuer/edit`), saved through the read-modify-write helper.
- **Container "Custom domain"** + Info + "Create domain". Description: "Configure a custom domain for managed login with DNS and TLS-certificate resources that you own. User pool domains provide service for managed login pages, third-party IdP authentication, and OIDC IdP functions." Key-values "Domain" and "Domain status" ("-" without a domain).
  - With a domain (convention): "Edit" and "Delete" instead of "Create domain", and the key-values "Branding version", "ACM certificate" and "Alias target" (the CloudFront name for the DNS alias record).
  - Create custom domain (built without a capture, `.../domain/custom/create`): "Custom domain" (at least two labels; Cognito's own refusal, such as a taken name, shows under the field), "ACM certificate" (the issued certificates of the account) and "Branding version". The success message says to create an alias record that points to the alias target. Opened by URL on a pool that has one, it shows "This user pool already has a custom domain" and "Go to Domain".
  - The status is read again while the domain is "Creating" or "Updating".
  - Edit custom domain (built without a capture, `.../domain/custom/edit`): the certificate and the branding version; the name cannot change. The ARN shows under the list, so a certificate that is no longer in ACM stays visible and is kept. Delete is a typed confirmation of the name.
- **Container "Issuer"** + Info + "Edit". Description (verbatim, with the console's grammar): "Configure the issuer type for your user pool OIDC well-known endpoints. User pools can have a Original or Updated issuer configuration." Key-value "Issuer type": "Original" / "Updated"; "Token signing key URL" with copy button and external link.

## Managed login

Capture `admin/cognito/16-managed-login`. H1 "Managed login" + Info.

- **Tabs** (the tablist's aria-label is "Identity pool details tabs" in the console; Playground uses "Managed login tabs"): "Managed login", "Hosted UI (classic)".
- **Managed login tab:**
  - Expandable "Introducing managed login - new" (collapsed): "Cognito has a newly updated managed login user experience with easy, comprehensive branding customization in the branding editor" and three steps "1. Create a style" / "Create a custom style for an application. Apply the style to a user pool app client.", "2. Customize the style" / "Customize your page branding in the branding editor.", "3. Assign managed login to your user pool domain" / "Configure a user pool domain to use managed login. Display your new customized authentication component to your users." Playground keeps the text, without images.
  - H3 "Managed login settings" + Info: "Customize your built-in sign-up and sign-in pages to your style and branding with an enhanced visual experience and the branding editor. Configure styles and assign them to user pool domains." Key-value "Domains with managed login branding": the domain URL + link "Update version" (to the Edit Cognito domain page).
  - Table "Styles (`<n>`)" + Info. Actions: refresh ("Refresh styles"), "Delete" (disabled), "Create a style". Description: "Create styles, assign them to your app clients, and serve a custom visual experience for your app authentication pages." Search "Search styles by ID, app client name, or app client ID". Pagination, "Preferences". Single selection. Columns "Style ID", "Assigned app client" (link to the app client). The console's style ID links to a branding editor preview; Playground shows plain text (the branding editor is left out).
  - Table "Terms documents - new (`<n>`)" + Info. Actions: refresh ("Refresh terms documents table"), "Delete" (disabled), "Create terms document". Description: "Configure your managed login pages with links to end-user consent documents. Managed login displays links to these documents on the sign-up page of your app client. Each terms document configuration includes descriptive text and the URL of your document." Info alert "All terms documents required" / "To set up managed login to display links to your terms documents, specify one each of the **Terms of use** and **Privacy policy** documents for your app client. If one or fewer terms documents are provided, managed login doesn't display these consent documents in managed login." Search "Search terms documents by ID". Sortable columns "ID", "Title", "Assigned app client" (sorted ascending). Empty state "No terms documents" / "No terms documents to display." / "Create terms document".
- **Hosted UI (classic) tab** (not captured, convention): the CSS customization for all app clients, from Get/SetUICustomization (ClientId `ALL`), "No CSS customization." when empty, with "Edit" (`.../managed-login/hosted-ui/edit`, a code editor in text mode). A second container "Logo" shows the image for all app clients, with "Upload" (a dialog for a PNG or JPEG file of up to 100 KB) and "Remove" (with a confirmation); "No logo." without one. The tab is kept in `?tab=`.
- "Managed login settings" lists the prefix domain and the custom domain when they use managed login (version 2). "Update version" opens the edit page of the only domain, or the Domain page when the pool has both.
- Create a style (convention, `.../managed-login/styles/create`): "App client" select (clients without a style), creates a style with Cognito-provided values.
- Create terms document (convention, `.../managed-login/terms/create`): "App client", "Document type" ("Terms of use" / "Privacy policy"), "Link URL"; source LINK, enforcement NONE. A second document of the same type for a client shows the emulator's TermsExistsException under the type field.

## Message templates

Capture `admin/cognito/17-message-templates`. H1 "Message templates", no Info.

- **Table "Message templates" (3)** + Info + "Edit" (disabled until a row is selected, aria-label "Edit Message templates"). Description: "Customize the messages that Cognito sends to users." No search, no pagination. Single selection. Columns "Message type", "Message delivery".
  - "Verification message": "SMS; Email". "Invitation message": "SMS; Email". "MFA message": "SMS".
- The edit pages were not captured (convention, `.../message-templates/edit/{verification-message,invitation-message,mfa-message}`): Verification message (verification type code or link, email subject, email message, SMS message; both email variants are saved, so switching type keeps the other text), Invitation message (email subject, email message, SMS message; `{username}` and `{####}` required, Cognito's rule, which the emulator does not check), MFA message (SMS message). A new pool has no texts, so the forms start with Cognito's default texts.

## Feature plan

Capture `admin/cognito/18-feature-plan`. H1 "Feature plan", no Info, no header actions.

- H2 "Plan details", a comparison table. Header cell: "Choose a plan with the set of features that fit your applications. Your plan selection applies only to the current user pool." Links "Learn more about pricing" and "AWS pricing calculator" (external). "Other plans" is a popover trigger (Lite is not shown).
- Columns: "Essentials" ("The core set of features for **frictionless** authentication with Amazon Cognito user pools.") and "Plus" ("An enhanced set of user pool features for applications that require more **security** options."). The current plan has the label "Current plan" above its name; the other has a button "Switch to Plus" (convention for the reverse: "Switch to Essentials").
- Feature rows (green check icon, or blank):
  - Both plans: "99.9% availability service level agreement", "40 million users or more", "Sign-in with social, SAML, and OIDC providers", "Sign-in with username and password", "MFA with authenticator apps and SMS one-time codes", "Custom runtime actions with Lambda triggers", "Customize managed login pages with CSS", "Customize managed login pages with a branding editor", "MFA with email one-time codes", "Passwordless sign-in with one-time codes", "Passkey sign-in with biometrics and hardware keys", "Refresh token rotation", "Dynamic client registration", "Step-up authentication and custom ACR level names", "Session tracking", "Client ID metadata documents (CIMD)", "Recover your user pool to an earlier point in time", "Token exchange", "Prevent reuse of recent passwords", "Customize access token scopes and claims at runtime".
  - Plus only: "Protect against unsafe passwords", "Protect against malicious sign-in attempts", "Log and analyze user activity", "Export user activity logs".
  - "Multi-Region replication": "Add-on" in both.
- A Lite pool (convention): neither column says "Current plan"; both show their switch button, and a note "This user pool is on the Lite plan." above the table.
- Switching (convention): a confirmation modal "Switch to `<plan>`?" with "Cancel" and "Switch to `<plan>`". The emulator refuses a downgrade when the pool uses a feature of the higher plan (FeatureUnavailableInTierException); the modal shows the message. Success: "User pool `<name>` switched to the `<plan>` plan.". Playground switches only between Essentials and Plus (as the console offers); the emulator would also accept Lite.

## Multi-Region replication (left out)

Capture `admin/cognito/19-multi-region-replication`: "Introducing multi-Region replication", "Get started" with three "Pending" steps and a Region select. Left out: the emulator runs one Region and refuses a replica without a customer-managed multi-Region KMS key.

## Tags (not captured)

Convention: H1 "Tags", a `TagsTable` "Tags (`<n>`)" with "Manage tags" opening `TagsEditor` (TagResource for new or changed tags, UntagResource for removed keys, on the pool ARN). Flash "Tags for user pool `<name>` updated successfully.".

## User pool security (not captured)

Convention, from the console's links (`.../user-pool-security/edit/encryption-at-rest`):

- Container "Deletion protection" + "Edit" (full page `.../user-pool-security/edit/deletion-protection`, checkbox "Activate deletion protection"): "Deletion protection" "Active" / "Inactive" (UpdateUserPool `DeletionProtection`). Flash "Deletion protection for user pool `<name>` updated.".
- Container "Encryption at rest" + "Edit": "Encryption key type" "AWS owned key" / "Customer managed key", "KMS key ARN". The edit page (`.../user-pool-security/edit/encryption-at-rest`) has the two key types and, for a customer managed key, the shared KMS key field and the expandable "Key policy statement for Cognito". Cognito takes only the ARN of a key, and refuses a key whose policy does not let it use the key.

## Identity pools

The wizard is verbatim from saved console pages of 2026-12-24. All other identity pool pages are built without a capture: the tab names come from the AWS documentation, and their fields and texts are those of the wizard.

### Playground routes

`:identityPoolId` is the identity pool ID and `:providerKey` the login name or ARN of a provider, both URL-encoded.

| Path                                                                                | Page                                                                       |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `/cognito/identity-pools`                                                           | Identity pools list                                                        |
| `/cognito/identity-pools/create`                                                    | Create identity pool                                                       |
| `/cognito/identity-pools/:identityPoolId[?tab=...]`                                 | Identity pool: User access, `identity-browser`, `identity-pool-properties` |
| `/cognito/identity-pools/:identityPoolId/authenticated-access/edit`                 | Edit authenticated access                                                  |
| `/cognito/identity-pools/:identityPoolId/guest-access/edit`                         | Edit guest access                                                          |
| `/cognito/identity-pools/:identityPoolId/providers/add`                             | Add identity provider                                                      |
| `/cognito/identity-pools/:identityPoolId/providers/:providerKey`                    | Identity provider                                                          |
| `/cognito/identity-pools/:identityPoolId/providers/:providerKey/role-settings/edit` | Edit role settings                                                         |
| `/cognito/identity-pools/:identityPoolId/providers/:providerKey/attributes/edit`    | Edit attributes for access control                                         |
| `/cognito/identity-pools/:identityPoolId/identities/:identityId`                    | Identity                                                                   |

### Create identity pool

Breadcrumbs "Amazon Cognito" > "Identity pools" > "Create identity pool". A wizard with "Cancel", "Previous", "Next" and, on the last step, "Create identity pool". The step links read "Configure identity pool trust", "Configure permissions", "Connect identity providers", "Configure properties", "Review and create". Every step title has an "Info" link.

**Configure identity pool trust.** Container "Authentication" / "Choose the sources that your identity pool trusts to generate identities and issue credentials."

- "User access" (Info) / "Configure your identity pool to generate credentials for users authenticated by third parties, and optionally, unauthenticated guests." Two checkboxes side by side:
  - "Authenticated access" / "Issue credentials to authenticated users from trusted identity providers."
  - "Guest access" / "Issue guest-access credentials to anyone with internet access. Use guest access with AWS resources such as public APIs and graphics assets."
- With guest access, a warning: "An identity pool with guest access distributes AWS credentials that authorize access to resources in your AWS account. Your IAM policy for guest users must permit access only to resources that you want to be available to anyone on the internet." "Learn more".
- "Authenticated identity sources" (Info) / "Configure identity providers to be the source of your authenticated identities. Amazon Cognito issues temporary credentials in exchange for tokens or assertions from your providers." Checkboxes in three columns:
  - "Amazon Cognito user pool" / "Issue credentials to users who authenticate through an Amazon Cognito user pool. Your users can sign in to a user pool using the built-in user directory or through a third-party identity provider."
  - "Facebook", "Google", "Apple", "Amazon", "Twitter" / "Exchange AWS credentials for `<provider>` OAuth tokens."
  - "OpenID Connect (OIDC)" / "Exchange AWS credentials for OAuth tokens from a custom OpenIDConnect (OIDC) provider."
  - "SAML" / "Exchange AWS credentials for assertions from a custom SAML provider."
  - "Custom developer provider" / "Issue credentials to users who authenticate with your own developer provider."
- Playground: "Authenticated access" starts checked and the sources show only with it. "Choose at least one identity source" and "Choose authenticated access, guest access or both" are Playground's own messages.

**Configure permissions.** "Each Amazon Cognito identity pool can have a default AWS Identity and Access Management (IAM) role for authenticated and unauthenticated identities. If you don't change the default authenticated role for an identity provider, your users will receive credentials for the authenticated identities role."

- Container "Authenticated role" (Info) / "Configure the default IAM role that your users assume through your identity pool."; container "Guest role" (Info) / "Configure the default IAM role that your anonymous guest users will assume through your identity pool." Only the roles of the chosen access show.
- "IAM permissions" / "To access other AWS services and resources you need an IAM role. Choose a role with the right permissions.": tiles "Create default role", "Use another role".
- Create default role: "A new role will be created with the necessary permissions.", "Role name" (placeholder "Enter role name") / "Maximum 64 characters. Use alphanumeric and +=,.@-\_ characters.", info alert "You're creating an IAM role with initial minimum permissions and a trust relationship with your identity pool. After you create your identity pool, add permissions in the IAM console.", and in the footer "View policy document" / "View the policy document that Amazon Cognito has generated." The policy allows `cognito-identity:GetCredentialsForIdentity` on `*`.
- Use another role: a select "Choose an existing role" with the groups "Cognito can acquire role" and "Additional roles", refresh, "Create new role", and for a chosen role the links "Edit role" and "View role details in IAM".

**Connect identity providers.** "Amazon Cognito issues credentials for SAML assertions and tokens from trusted identity providers (IdPs). When you trust an Amazon Cognito user pool that uses third-party IdPs, you only need to configure trust between your user pool and identity pool." One expandable container per source with "Skip for now". A skipped one reads "`<source>` - skipped" / "Identity provider configuration skipped. This provider won't be available to your app. You can add more identity providers from the User access tab after you create your identity pool." with "Configure". The step is left out for a pool with guest access only.

| Source                   | Description                                                                                                                    | Section                                                                             | Fields                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Amazon Cognito user pool | "Configure your Cognito identity pool to accept users that sign in with a Cognito user pool."                                  | "User pool details" / "Select a user pool ID and app client ID."                    | "User pool ID" ("Enter user pool ID", the list is headed "Select user pool or type the ID of user pool in different region and account"), "App client ID" |
| Google                   | "Configure Google as an identity provider for your identity pool. Registration and creation of an app takes about 10 minutes." | "Register your app with Google", "Set up Google federation with this identity pool" | "Client ID" / "Enter the client ID provided by Google."                                                                                                   |
| OpenID Connect (OIDC)    | "Amazon Cognito identity pools can trust OIDC identity providers that you configure in AWS IAM."                               | "OIDC details"                                                                      | "OIDC identity provider" / "Choose an OIDC identity provider that you want your identity pool to trust.", "Create new provider"                           |
| SAML                     | "Amazon Cognito identity pools can trust SAML identity providers that you configure in AWS IAM."                               | "SAML details"                                                                      | "SAML identity provider" / "Choose a SAML identity provider that you want your identity pool to trust.", "Create new provider"                            |

Not captured, built like Google: Facebook ("App ID"), Apple ("Services ID"), Amazon ("App ID"), Twitter ("Consumer key", "Consumer secret"), and the custom developer provider ("Developer provider name", without role settings and attributes).

- "Role settings" (Info) / "Choose how you want Amazon Cognito to identify the user's role when the service issues session credentials. You can use the default role or choose a role based on user claims."
  - "Role selection": "Use default authenticated role", "Choose role with rules", and for a user pool "Choose role with preferred_role claim in tokens".
  - With rules, "Role assignment" / "When Amazon Cognito assigns a role to your user, it evaluates the rules you enter in order, starting from the top. To reorder your role-assignment rules, remove and re-add rules or adjust the order in a SetIdentityPoolRoles API request." Rows of "Claim", "Operator" ("Equals", "Not Equal", "Starts With", "Contains"), "Value", "Role"; "Claim must be 64 characters or fewer", "Value must be 128 characters or fewer"; "Add another" / "You can add `<n>` more rules" (25 in all).
  - With rules or tokens, "Role resolution": "Use default authenticated role", "Deny request".
- "Attributes for access control" (Info) / "Map claims from your identity provider to principal tags that control access to your AWS resources. Amazon Cognito applies principal tags to your user's temporary session."
  - Info alert "Amazon Cognito can pass attributes for access control session tags to an IAM role only when you permit the action sts:TagSession in the role trust policy." and for a user pool "Attributes for access control settings for Amazon Cognito user pools apply to all app clients that you link from the same user pool. You can apply different user pool attributes for access control settings only to separate user pools."
  - "Claim mapping": "Inactive", "Use default mappings" (username: sub, client: aud, read-only), "Use custom mappings". "Attribute map" with "Tag key" ("Enter a tag key") and "Claim" ("Enter a claim"); "Add another" / "You can add `<n>` more mappings" (50 in all).
- Messages: "User pool ID is required", "App client ID is required", "Client ID is required", "OIDC provider is required", "SAML provider is required", "Enter a value for this required field.", "A tag key is required for session tags.", "A claim is required for session tags."

**Configure properties.**

- "Identity pool name" / "Create a friendly name for your identity pool.": "Name" ("Enter a name") / "Identity pool names are limited to 128 characters or less. Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -".
- "Basic (classic) authentication" (Info) / "Activate the classic authentication flow if your app relies on separate API requests to retrieve an identity token, and then to assume a role using that token. When you activate the classic flow, you can still use the recommended enhanced flow.": "Basic authentication", checkbox "Activate basic flow", and when checked the warning "Basic (classic) authentication replaces identity pool role-based access control. The basic authentication flow delegates the logic of IAM role selection to your application. This can lead to unintended access to resources in your AWS account." "Learn more".
- "Tags (`<n>`) - optional" (Info) / "Tags are key-value pairs you can add to AWS resources to help identify, organize, or search for resources. Choose any tags you want to associate with this identity pool."

**Review and create.** "Step 1: Configure identity pool trust" (container "Authentication": "User access", "Authenticated identity sources"), "Step 2: Configure permissions" (per role "IAM role name", "View policy document"), "Step 3: Connect identity providers", "Step 4: Configure identity pool properties" ("Identity pool name", "Basic (classic) authentication" with "Active" or "Inactive", "Tags"). Each has "Edit". A configured provider was not captured; it shows its details, role settings and claim mapping as key-value pairs.

A create that fails on a later step deletes the pool and the roles that it made.

### Pages without a capture

- **List:** "Identity pools (`<n>`)" with "Identity pool name" and "Identity pool ID", "Delete" (typed name) and "Create identity pool". ListIdentityPools gives only these two values.
- **Identity pool:** "Identity pool overview" (name, ID, ARN) over the tabs. **User access** has the "Identity providers" table ("Delete", "Add identity provider") and the "Authenticated access" and "Guest access" containers. **Identity browser** lists identities 60 at a time ("Load more identities"), and deletes the selected ones. **Identity pool properties** edits the name, basic authentication and tags in dialogs. The "User statistics" tab is left out, because Cognito has no public API for it.
- **Guest access:** "Edit guest access" activates it with the role that is chosen; "Deactivate" keeps the role and the identities.
- **Identity provider:** "Identity provider details", "Role settings" and "Attributes for access control", each with "Edit". The IDs of a user pool, OIDC or SAML provider identify it, so only the app ID of a social provider can change. A custom developer provider cannot be changed or deleted.
- **Saves:** role settings and attributes are one document each. When they changed since the page was opened, the page says so, and a second "Save changes" replaces them. All other saves send only what the user changed.

### Emulator behaviour of identity pools

- Every operation works. Pool names need not be unique. Roles, providers and user pools are not checked when a pool is saved, so a wrong one shows only when a user asks for credentials.
- UpdateIdentityPool replaces everything except the developer provider name and the tags. The developer provider name can never be changed or cleared.
- SetIdentityPoolRoles replaces the roles and all role mappings. A mapping for a provider that the pool does not have is refused, and removing a provider leaves its mapping behind. Playground removes the mappings of a provider first.
- The role mapping of an OIDC provider is keyed by its issuer or its ARN. Playground writes the issuer, which is what a sign-in names, and reads both.
- GetPrincipalTagAttributeMap answers ResourceNotFoundException when nothing is set. There is no delete, so "Inactive" is saved as a mapping without tags.
- Guest identities stay in the list after guest access is turned off. DeleteIdentities ignores IDs that do not exist.

## Saves (Playground behaviour)

- Every edit page and dialog opens with settings that were read after it appeared and sends only what the user changed. A save without a change sends nothing and goes back. What somebody else changed meanwhile stays.
- Lists (callback and sign-out URLs, identity providers, grant types, scopes, authentication flows, custom scopes of a resource server, attribute mapping, provider identifiers, first authentication factors, verified attributes, tags) go with the list that the page was opened with. The API adds and removes only the entries that the user added or removed, so entries that were added elsewhere stay.
- The CSS of the classic hosted UI is one document. When it changed since the page was opened, the page keeps the typed CSS and shows "The CSS changed since you opened this page"; a second "Save changes" replaces the new CSS on purpose.
- A refused save shows above the buttons of a page, inside the dialog, or at the field that it is about.
- App clients can hold the older flows `ADMIN_NO_SRP_AUTH`, `CUSTOM_AUTH_FLOW_ONLY` and `USER_PASSWORD_AUTH`, which the console no longer offers. The edit page shows the ones a client has as extra checkboxes ("An older flow that new app clients do not offer.") and refuses a mix with the `ALLOW_` flows, as Cognito does.
- Custom scopes whose resource server is gone stay selected in the login pages form, under "Other scopes".
- Tags whose key starts with `aws:` are listed above the tags editor and cannot be changed.
- An identity provider keeps the details that the page does not show (for SAML the sign-out, encryption and signing settings). Secrets go to the API only when the user typed a new one.
- A Lambda trigger is saved with its function and event version together. A save from an outdated state is refused, and a second save replaces the trigger.
- A form checks only what the user changed. A stored value that another tool saved and that the form would not take as a new one stays as it is and does not block the save.

## Emulator behaviour (probed 2026-11-20, release 1.0.533)

Probe scripts ran against the running emulator with SDK v3 (`@aws-sdk/client-cognito-identity-provider` 3.1169.0); resources were prefixed `lc-cog-probe-` and deleted.

- **Release 1.0.1111 (probed 2026-12-08):** a new pool reports all four ACR levels with their default names (`urn:cognito:loa:1` to `4`), and AcrConfiguration must be keyed `Level1` to `Level4` (other keys are refused once the map has more than four entries); leaving it out puts every level back to its default. A `DEVELOPER` email configuration needs an Amazon SES identity of the account that exists, is verified (an email address verifies itself 3 s after CreateEmailIdentity) and allows `email.cognito-idp.amazonaws.com` to send in its sending authorization policy: otherwise `InvalidEmailRoleAccessPolicyException` "Cognito is not allowed to use your email identity" or `InvalidParameterException` (not verified). Playground has no SES pages, so its SES option needs an identity set up elsewhere.
- **Updates replace everything.** UpdateUserPool resets every setting the request omits to its default, as AWS does: an update that only renamed a pool put the password policy back to its defaults and cleared device tracking and auto-verified attributes. UpdateUserPoolClient does the same (a name-only update cleared the OAuth flows, callback URLs and auth flows). Playground saves every section through a read-modify-write helper: it reads the pool or client, puts the changed settings in and sends everything back. PoolName, UserPoolTags, UserPoolTier, Policies and DcrConfiguration stay when they are left out of UpdateUserPool. The helper leaves UserPoolTags out, because a tag with an `aws:` key makes the whole update fail (400 InvalidParameterException "Caller is an end user and not allowed to mutate system tags").
- **Pools:** CreateUserPool returns the full pool (Arn, Policies with SignInPolicy `PASSWORD`, DeletionProtection `INACTIVE`, IssuerConfiguration `ORIGINAL`, KeyConfiguration `AWS_OWNED_KEY`, 20 standard schema attributes, UserPoolTier). A new pool is on `ESSENTIALS` unless the request says otherwise. ListUserPools returns `ReplicaRegions: ['us-east-1']`. `PoolName` in UpdateUserPool renames. LastModifiedDate changes on every update. EstimatedNumberOfUsers counts at once. Status and Domain are absent until a domain exists.
- **Deletion protection:** DeleteUserPool on a protected pool answers 400 InvalidParameterException "The user pool cannot be deleted because deletion protection is activated. Deletion protection must be inactivated first."
- **Well-known endpoints:** `https://127.0.0.1:9297/<pool id>/.well-known/openid-configuration` and `/jwks.json` answer 200; the issuer and endpoints in the document use the emulator host.
- **Feature plans:** UserPoolTier switches between LITE, ESSENTIALS and PLUS. The emulator gates features: setting LITE while choice-based sign-in (EMAIL_OTP) is on answers FeatureUnavailableInTierException "The following features need to be disabled for the LITE pricing tier configured: Choice Based Authentication". A PLUS pool with a risk configuration can go back to ESSENTIALS. PasswordHistorySize stayed accepted on LITE.
- **Replica:** CreateUserPoolReplica refuses a pool without a customer-managed KMS key.
- **Threat protection:** needs the PLUS plan. Turning on the standard authentication mode without a mode for custom authentication sets that one to AUDIT. CustomAuthMode has no value for "off" and stays when a request leaves it out. The emulator rates every sign-in as NoRisk and never finds compromised credentials, so the adaptive and the compromised credentials responses are only stored. With the mode ENFORCED, a sign-in from an always-block range is refused (NotAuthorizedException).
- **Risk configuration:** SetRiskConfiguration clears each part that the request leaves out. With only a client ID it clears the app client's settings, and DescribeRiskConfiguration then answers no configuration. Any text passes as an IP range. An SES identity whose policy does not name `cognito-idp.amazonaws.com` is refused (InvalidEmailRoleAccessPolicyException).
- **Log delivery:** the logs do arrive, in a log group (one stream per user pool) or as a gzip file in a bucket. SetLogDeliveryConfiguration replaces the whole list and refuses a log group ARN that ends in `:*`. `userAuthEvents` needs the PLUS plan, `userNotification` takes only a log group.
- **AWS WAF:** a web ACL filters the public operations of the user pools API (ForbiddenException, 403), but not the managed login pages. The association outlives a deleted user pool, and the web ACL can then never be deleted.
- **Encryption at rest:** UpdateUserPool checks the key policy for `kms:DescribeKey` and `kms:Decrypt`, and refuses a key ID, an alias and a key that does not exist. AWS_OWNED_KEY goes back to the default.
- **Provisioned limits:** GetProvisionedLimit needs `LimitDefinition: { LimitClass: 'API_CATEGORY', Attributes: { Category } }`. Seven categories answer, with ProvisionedLimitValue equal to FreeLimitValue: UserAuthentication 120, UserCreation 50, UserFederation 25, UserAccountRecovery 30, UserRead 120, UserUpdate 25, UserResourceRead 50. Others answer "Unknown API_CATEGORY category".
- **App clients:** a client with `AllowedOAuthFlowsUserPoolClient: true` must have AllowedOAuthFlows and AllowedOAuthScopes; `client_credentials` needs a resource server scope. A new client without auth flows gets `ALLOW_REFRESH_TOKEN_AUTH`, `ALLOW_USER_SRP_AUTH`, `ALLOW_CUSTOM_AUTH`. Defaults: RefreshTokenValidity 30 (days), AuthSessionValidity 3 (minutes), EnableTokenRevocation true, PreventUserExistenceErrors `LEGACY`; access and ID token validity are absent (the console's defaults are 60 minutes). OAuth scopes come back sorted. Client secrets: ListUserPoolClientSecrets lists the original secret, AddUserPoolClientSecret adds a second, DeleteUserPoolClientSecret removes one.
- **Resource servers:** create, describe, list, update (replaces the scopes) and delete work; the scope order is kept.
- **Domain:** CreateUserPoolDomain with a prefix and ManagedLoginVersion 1 or 2 works; DescribeUserPoolDomain returns Status `ACTIVE`, a CloudFront distribution and the version at once; UpdateUserPoolDomain switches the version; delete works. A pool can have a custom domain with a `CustomDomainConfig` beside its prefix domain (a second one is refused with "Domain already exists."): its status is `CREATING` or `UPDATING` for some seconds, then `ACTIVE`; the certificate is not checked, UpdateUserPoolDomain needs `CustomDomainConfig` in every request, and a wrong name is refused with the message of the prefix rule. IssuerConfiguration switches between `ORIGINAL` and `UPDATED`.
- **Managed login:** CreateManagedLoginBranding and DescribeManagedLoginBrandingByClient succeed, but the emulator writes CreationDate and LastModifiedDate as epoch seconds with nanoseconds (`1795178101.883623123`), which the SDK's parser rejects ("Epoch timestamps must be expressed as floating point numbers..."). Playground's Cognito client trims those numbers to milliseconds before the SDK parses them. A client without a style answers ResourceNotFoundException. There is no operation that lists styles.
- **Terms and classic UI:** CreateTerms, ListTerms and DeleteTerms work. Set/GetUICustomization with ClientId `ALL` stores the CSS.
- **Users:** AdminCreateUser with an email username returns a UUID user name (`sub`) and status FORCE_CHANGE_PASSWORD; a duplicate answers UsernameExistsException (400; Playground answers 409). Disable, enable, AdminSetUserPassword permanent (CONFIRMED), AdminResetUserPassword (RESET_REQUIRED), update and delete attributes, global sign-out, AdminGetUserAuthFactors and AdminConfirmSignUp work. SignUp is refused with NotAuthorizedException when AllowAdminCreateUserOnly is on. AdminListDevices needs device tracking ("Device tracking not currently enabled for this pool.").
- **User filters:** ListUsers `Filter` works for username, email, phone_number, name, given_name, family_name, preferred_username, sub, `cognito:user_status` and `status`, with `=` and `^=`; matching is case-sensitive; an empty value is a parse error.
- **Groups:** create (duplicate: GroupExistsException), list, update (description, precedence, role), get, membership add/list/remove and delete work; a missing group answers ResourceNotFoundException "Group not found." UpdateGroup keeps RoleArn and Precedence when they are left out (AWS resets them); an empty RoleArn is refused, so a role and a precedence cannot be removed; an empty Description clears it. Group names refuse spaces, precedence is 0 or more, descriptions are at most 2048 characters. Adding a member twice and removing a non-member both succeed; DeleteGroup with members succeeds and removes the memberships.
- **User actions:** AdminResetUserPassword works only for CONFIRMED or RESET_REQUIRED users (FORCE_CHANGE_PASSWORD and UNCONFIRMED: NotAuthorizedException "User password cannot be reset in the current state."; disabled: "User is disabled."; without a verified email or phone: InvalidParameterException "Cannot reset password for the user as there is no registered/verified email or phone_number"), as in AWS. AdminConfirmSignUp on FORCE_CHANGE_PASSWORD answers NotAuthorizedException "User cannot be confirmed. Current status is FORCE_CHANGE_PASSWORD". AdminSetUserPassword with Permanent false keeps FORCE_CHANGE_PASSWORD; a weak password answers InvalidPasswordException.
- **AdminCreateUser details:** in a phone-username pool a user name "+1555..." fills phone_number; DesiredDeliveryMediums EMAIL without an email answers "No email provided but desired delivery medium was EMAIL"; an invalid phone answers "Invalid phone number format."; an invalid email is accepted; user names may contain "/".
- **Filter details:** escaped quotes work (`name ^= "Al \"q\""`); `status` is case-sensitive ("Enabled"); a `custom:` attribute filter answers "Input fails to satisfy the constraints".
- **Import jobs:** GetCSVHeader returns 22 columns. CreateUserImportJob returns a PreSignedUrl on the emulator host (`https://127.0.0.1:9297/user-import-jobs/<pool id>/<job id>`) that accepts a PUT of the CSV. StartUserImportJob checks that the CloudWatch Logs role exists and trusts `cognito-idp.amazonaws.com` (otherwise PreconditionNotMetException), and that a CSV was uploaded. A two-user job went Pending, InProgress, then Succeeded after about 3 s; imported users are RESET_REQUIRED (in an email-username pool they get UUID user names). StopUserImportJob works only while a job is Pending or InProgress (then Stopping, Stopped). A user that already exists counts as Skipped. CreateUserImportJob accepts a missing role ARN and a job name with spaces; StartUserImportJob catches role problems; a role under `/service-role/` works. No `/aws/cognito` log group is written. CreateUserImportJob accepts and returns PasswordHashingAlgorithm (BCRYPT); sign-in with an imported hash was not tested.
- **Email and SMS:** EmailConfiguration `COGNITO_DEFAULT` (with ReplyToEmailAddress) and `DEVELOPER` with any SES identity ARN are accepted (up to release 1.0.553; see the 1.0.1111 bullet above). SmsConfiguration needs an existing IAM role that trusts `cognito-idp.amazonaws.com` with the external ID (InvalidSmsRoleTrustRelationshipException otherwise); the same applies to SMS MFA.
- **MFA and sign-in:** SetUserPoolMfaConfig accepts OFF, OPTIONAL and ON with TOTP, email (even with `COGNITO_DEFAULT` email) and SMS, and WebAuthnConfiguration (relying party ID, user verification). SignInPolicy AllowedFirstAuthFactors accepts PASSWORD, EMAIL_OTP and WEB_AUTHN. AccountRecoverySetting and AcrConfiguration (`{ '1': { AcrValue } }`) are stored; a pool without ACR configuration returns none.
- **SMS MFA follows the SMS configuration:** GetUserPoolMfaConfig reports SmsMfaConfiguration whenever the pool has an SMS configuration, AdminInitiateAuth offers SMS_MFA in MFAS_CAN_SETUP even when only TOTP was enabled, and leaving SmsMfaConfiguration out does not turn SMS MFA off. SetUserPoolMfaConfig's SmsMfaConfiguration writes its role and message onto the pool. UpdateUserPool turns MFA off, so Playground's update helper restores it with a second call. When that call is refused, the helper puts the pool back as it was, MFA included, and reports the refusal (email MFA on a pool that is changed to Lite, for example). ON or OPTIONAL without any method is refused ("SMS MFA, Email MFA, or Software Token MFA must be enabled."). UpdateUserPool with MfaConfiguration ON answers "Cannot turn MFA functionality ON, once the user pool has been created."
- **Choice-based sign-in:** an empty factor list is refused, a list without PASSWORD is accepted (Playground keeps Password, as the console does). SMS_OTP is accepted without an SMS configuration and WEB_AUTHN without passkey settings or a domain. Lite refuses EMAIL_OTP and WEB_AUTHN ("Choice Based Authentication").
- **Lite plan:** email MFA is refused ("...not available for the LITE pricing tier configured: Email MFA"); TOTP MFA, password history, ACR and passkey settings are accepted.
- **WebAuthn:** UserVerification alone is accepted; RelyingPartyId takes any non-empty string; SetUserPoolMfaConfig without WebAuthnConfiguration clears it. The configuration can also hold `FactorConfiguration` (`SINGLE_FACTOR` or `MULTI_FACTOR_WITH_USER_VERIFICATION`), which Playground does not show and keeps on every save.
- **Email configuration:** From is not validated; SourceArn must match the ARN pattern and be at least 20 characters; ReplyToEmailAddress must look like an address; DEVELOPER without SourceArn is accepted. A `COGNITO_DEFAULT` configuration keeps a custom From and a ConfigurationSet.
- **Password policy limits:** MinimumLength 6-99, TemporaryPasswordValidityDays 0-365, PasswordHistorySize 0-24.
- **SMS configuration:** SnsRegion is optional and any Region is accepted; a wrong or missing external ID answers InvalidSmsRoleTrustRelationshipException.
- **Account recovery:** `admin_only` cannot be combined with other mechanisms; duplicate priorities and an empty list are refused; phone recovery is accepted without an SMS configuration; leaving the setting out resets it to email, then phone.
- **Device tracking:** DeviceConfiguration `{}` is stored as both flags false ("Always remember").
- **ACR:** AcrValue must match `[\x21\x23-\x5B\x5D-\x7E]+` and be at most 64 characters; level "5" and duplicate values are accepted; `{}` clears it.
- **Custom attributes:** at most 25 per AddCustomAttributes request (Playground checks the pool total of 50); names at most 20 characters without whitespace; a duplicate answers "Attribute name is not unique"; "custom:x" is stored once, not double-prefixed; constraints are not validated (String MaxLength 2049, min above max, decimal Number limits and limits on Boolean are accepted), so Playground's form validates them. AttributesRequireVerificationBeforeUpdate is not checked against the auto-verified attributes.
- **Message templates:** verification email and SMS messages need `{####}`; the link pattern `\{##...##\}` also matches `{####}` (the form requires real link text); subjects are 1-140 characters, SMS messages at most 140, email messages at least 6; HTML is accepted; SmsAuthenticationMessage needs `{####}` and at least 6 characters; invitation placeholders are not checked. A new pool returns only DefaultEmailOption, with no invitation template and no SmsAuthenticationMessage.
- **Sign-up:** AddCustomAttributes stores `custom:` attributes with their constraints; UserAttributeUpdateSettings and AllowAdminCreateUserOnly are stored.
- **Identity providers:** Google, Facebook, LoginWithAmazon, SignInWithApple, OIDC (with or without explicit endpoints; no discovery request is made) and SAML from a MetadataFile are created; the emulator fills in each social provider's endpoints and a default `username` mapping. A duplicate answers DuplicateProviderException (Playground: 409). Describe, update, delete, GetIdentityProviderByIdentifier and GetSigningCertificate work.
- **Lambda triggers:** LambdaConfig accepts any function ARN, even one that does not exist. PreTokenGenerationConfig V2_0 and V3_0 are accepted on Essentials. CustomEmailSender and CustomSMSSender need a KMS key ID. Configuration only: the emulator's bug reports say several triggers are not invoked. PreTokenGeneration and PreTokenGenerationConfig are stored independently (either alone, or both with different ARNs). Lite refuses V2_0 and V3_0 (FeatureUnavailableInTierException "...Token Customization with Pre-Token Generation Lambda V2_0") and accepts V1_0. A non-ARN value or a missing LambdaVersion answers InvalidParameterException.
- **UpdateIdentityProvider:** a ProviderDetails map replaces every key the user supplied (sending only `client_id` dropped the secret and scopes; social endpoints are filled in again); a sent AttributeMapping replaces the mapping and `username` falls back to the type's default (Google, Apple and OIDC `sub`, Facebook `id`, Amazon `user_id`, SAML none) unless sent; IdpIdentifiers are replaced; members left out keep their values. Playground puts the changed details into the stored ones, keeps the `username` mapping, and leaves members that did not change out of the request.
- **OIDC discovery on update:** UpdateIdentityProvider with OIDC details but not all four endpoints runs discovery on the issuer; an unreachable issuer answers InvalidParameterException whose message is only the issuer host name. Create never runs discovery.
- **Provider names:** pattern `[^_\p{Z}][\p{L}\p{M}\p{S}\p{N}\p{P}][^_\p{Z}]+`, at most 32 characters (so at least 3); "/", unicode and "COGNITO" are accepted; a Facebook-type provider may have another name (AWS requires the type's name, and Playground does too).
- **Provider details validation:** almost none: Google and Facebook without a secret, OIDC without issuer, secret or request method, SAML with non-XML details and duplicate IdpIdentifiers across providers are accepted. SAML MetadataURL is stored without being fetched; IDPSignout, IDPInit, EncryptedResponses and RequestSigningAlgorithm are stored.
- **Signing certificate:** GetSigningCertificate returns bare base64 DER without a PEM header, the same on every call. ListIdentityProviders refuses MaxResults above 60; Describe, Update and Delete of a missing provider answer ResourceNotFoundException.
- **Devices:** a device is listed only after the app confirmed it (ConfirmDevice). `dev:device_remembered_status` in its attributes says whether it is remembered. AdminUpdateDeviceStatus on an unknown device answers ResourceNotFoundException; AdminForgetDevice on one succeeds.
- **User events:** AdminListUserAuthEvents is refused (UserPoolAddOnNotEnabledException) until threat protection is on, and then lists each sign-in, newest first, with the IP address that the app sent. The risk is "NoRisk", or "Block" for an address in a blocked range. AdminUpdateAuthEventFeedback stores the feedback.
- **Password hashes:** CreateUserImportJob stores PasswordHashingAlgorithm and GetCSVHeader has a `password_hash` column, but the hash is not kept: the imported users are RESET_REQUIRED.
- **Import logs:** an import job writes one line for each row of the CSV to CloudWatch Logs.
- **Errors:** not-found answers are 400 with ResourceNotFoundException or UserNotFoundException (Playground maps both to 404).
- **Names and URLs:** PoolName, ClientName and resource server names must match `[\w\s+=,.@-]+` (at most 128 characters), so parentheses are refused although the console's constraint lists them. A resource server identifier allows no spaces. The code flow without CallbackURLs is refused (InvalidOAuthFlowException "CallbackUrls can not be empty when code flow or implicit flow is selected"); an `http://` callback other than localhost is refused, `http://localhost:3000` and `myapp://example` are accepted.
- **Auto-verification:** auto-verifying phone_number needs an SMS configuration ("SMS configuration is required when phone_number is selected for auto verification"); phone_number as a user name or alias works without one. A schema entry with only `{ Name, Required }` for a standard attribute is accepted and filled in.
- **Domains:** a prefix containing "cognito" is refused ("Domain cannot contain reserved word: cognito"), a prefix another pool uses is refused ("Domain already exists."), a prefix starting with a digit is accepted. DeleteUserPool on a pool with a domain succeeds and frees the domain (AWS requires deleting the domain first).
- **Tags:** TagResource, ListTagsForResource and UntagResource work; empty values are allowed; UserPoolTags in DescribeUserPool mirrors them; untagging a missing key and empty lists succeed; CreateUserPool with UserPoolTags works. Playground saves only the tags that the user added, changed or removed.
- **Lists:** ListUserPools refuses MaxResults above 60; NextToken paging works.
- **App client attribute permissions:** GetUser and the ID token hold only readable attributes, and UpdateUserAttributes refuses one that is not writable (NotAuthorizedException). SignUp does not check them. The emulator accepts what AWS refuses: a write list without a required attribute, or with `email_verified`.
- **App client rules:** `client_credentials` together with code or implicit is refused (InvalidOAuthFlowException). The emulator accepts what AWS refuses: `client_credentials` without a secret, an unknown name in SupportedIdentityProviders, the `phone` scope without `openid`; Playground's forms enforce AWS's rules. Access and ID tokens under 5 minutes or a refresh token over 3650 days answer "Invalid range for token validity."; AuthSessionValidity over 15 is refused. TokenValidityUnits are stored. ReadAttributes, WriteAttributes, AnalyticsConfiguration and RefreshTokenRotation are stored too, and an update that leaves them out clears them. A default redirect URI has to be one of the callback URLs, so Playground clears it when its callback URL is removed. The flows `ADMIN_NO_SRP_AUTH`, `CUSTOM_AUTH_FLOW_ONLY` and `USER_PASSWORD_AUTH` are accepted, but not together with `ALLOW_` flows. `ExplicitAuthFlows: []` on create stays empty. Create answers the scopes in request order, Describe sorts them.
- **Client secrets:** at most 2 (LimitExceededException "Client secrets cannot exceed limit of 2 secrets."); deleting the last one is refused ("Cannot delete the only client secret."); after the original is deleted, DescribeUserPoolClient's ClientSecret is the remaining one; AddUserPoolClientSecret also gives a client without a secret one.
- **Terms:** TermsName must be `terms-of-use` or `privacy-policy`; one document per name per client (TermsExistsException, Playground: 409); Links is required and http links are accepted; DescribeTerms checks the UUID format; ListTerms carries no ClientId or Links.
- **Styles:** a second style for a client answers ManagedLoginBrandingExistsException (Playground: 409); deleting an app client deletes its style; deleting a missing style answers ResourceNotFoundException.
- **UI customization:** GetUICustomization without any answers an empty object; class names are not checked; an empty CSS is stored as "". SetUICustomization needs a domain (400 "A domain must be associated with this user pool."), and the CSS and the logo each stay when they are left out. An empty `ImageFile` removes the logo. The logo is served at an address of the emulator (`ImageUrl`), which a browser does not trust, so the API passes the image on. The emulator's own sign-in pages use neither the CSS nor the logo.
- **Domain details:** without ManagedLoginVersion a domain gets version 1; "aws" is also a reserved word; a second domain on the same pool is refused; DescribeUserPoolDomain of a missing domain answers an empty DomainDescription; deleting a missing domain answers InvalidParameterException "No such domain or user pool exists.".
- **Resource server details:** a duplicate identifier answers InvalidParameterException "... already exists in user pool ..." (400, not a conflict name); ScopeDescription is required; a server without scopes is allowed.
