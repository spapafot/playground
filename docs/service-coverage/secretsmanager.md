# Secrets Manager

This file is the Secrets Manager part of the service coverage. Read this file when working on Secrets Manager. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when Secrets Manager changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Built in Wave 4 (2026-11-21) from the captures `2026-11-21/secretsmanager/01-13` and a probe of release 1.0.553 (`docs/screens/secretsmanager.md` "Emulator behaviour"). The emulator implements all 23 operations (all 26 in release 1.0.1111, source). Playground covers the secrets list, the store wizard and the secret page. The secret page was not captured (the account had no secrets), so it is built from console conventions. Secrets that RDS creates for a managed master password are listed like any other, with the actions RDS owns disabled.

| Console area                                           | Kind    | Playground   | Emulator | Notes                                                                                                                                                                    |
| ------------------------------------------------------ | ------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Secrets                                                | Nav     | Built        | Works    | The console's only side nav item                                                                                                                                         |
| Secrets list                                           | Page    | Built        | Works    | Captured columns, filter placeholder and empty state; "Last updated", sorting, pagination and page size                                                                  |
| List - Show secrets scheduled for deletion             | Setting | Built        | Works    | A preference (built without a capture): adds `IncludePlannedDeletion` and a "Deleted on (UTC)" column                                                                    |
| List - Create - Store a new secret                     | Action  | Built        | Works    | The "Create" dropdown's items were not captured                                                                                                                          |
| List - Create - Cross-account replica                  | Action  | Out of scope | Works    | AssociateCrossAccountReplica and DisassociateCrossAccountReplica implemented in 1.0.1111 (source) (now implemented; left out by decision: the emulator runs one account) |
| List - Recommended actions                             | Action  | Out of scope | -        | Reads Security Hub findings                                                                                                                                              |
| Store - Credentials for Amazon RDS database            | Page    | Built        | Works    | Database table from DescribeDBInstances; choosing one is optional (deviation); host is the dialable `127.0.0.1` the RDS pages show                                       |
| Store - Credentials for Amazon DocumentDB database     | Page    | Built        | Works    | Table of DB clusters with engine `docdb` (CreateDBCluster `docdb` works); `engine: "mongo"`, `ssl: true`                                                                 |
| Store - Credentials for Amazon Redshift data warehouse | Page    | Partial      | Works    | User name, password and key only: the Data warehouse table needs the Redshift and Redshift Serverless SDKs (decided 2026-11-21); both list calls answer, empty           |
| Store - Credentials for other database                 | Page    | Built        | Works    | Engine, server address, database name, port                                                                                                                              |
| Store - Other type of secret                           | Page    | Built        | Works    | Key/value rows and Plaintext with "View as JSON"; the value type select offers "String" only, as captured                                                                |
| Store - Managed external secret                        | Page    | Out of scope | Partial  | CreateSecret accepts any `Type` string with no partner list or rotation, and the capture shows only 6 of 26 partners without their ids                                   |
| Store - Encryption key                                 | Setting | Built        | Works    | aws/secretsmanager plus enabled symmetric customer managed keys (ListAliases, ListKeys, DescribeKey)                                                                     |
| Store - Add new key                                    | Action  | Out of scope | -        | Opens the KMS console, which Playground does not have                                                                                                                    |
| Store - Secret name and description                    | Setting | Built        | Works    | The console's name rule and 250-character description limit (the emulator allows more)                                                                                   |
| Store - Tags                                           | Setting | Built        | Works    | `aws:` keys refused                                                                                                                                                      |
| Store - Resource permissions                           | Setting | Partial      | Works    | JSON editor checked with ValidateResourcePolicy; the "Edit statement" panel and the Access Analyzer counters are left out (decided 2026-11-21)                           |
| Store - Replicate secret                               | Setting | Built        | Partial  | Replicas are stored records that turn InSync; no second Region runs, which the page says                                                                                 |
| Store - Configure rotation                             | Setting | Partial      | Works    | Schedule builder in hours and days, schedule expression, window, rotate immediately, function picker. Weeks and Months units and the rotation strategy were not captured |
| Store - Review                                         | Page    | Built        | -        | The "Sample code" container is left out                                                                                                                                  |
| Secret page - Secret details and Actions               | Page    | Built        | Works    | Built without a capture: Edit description, Edit encryption key, Delete secret                                                                                            |
| Secret page - Secret value                             | Tab     | Built        | Works    | Nothing is fetched until "Retrieve secret value"; Key/value and Plaintext views; Edit (PutSecretValue); never cached                                                     |
| Secret page - Resource permissions                     | Tab     | Partial      | Works    | Edit and Delete; same editor limits as the wizard                                                                                                                        |
| Secret page - Schedule deletion and Cancel deletion    | Action  | Built        | Works    | Waiting period 7 to 30 days; RestoreSecret                                                                                                                               |
| Secret page - Delete immediately                       | Action  | Out of scope | Works    | `ForceDeleteWithoutRecovery` is not in the console; the API route supports it for tests                                                                                  |
| Rotation tab                                           | Tab     | Built        | Works    | Edit rotation (RotateSecret or CancelRotateSecret) and Rotate secret immediately; the emulator runs the function's four steps                                            |
| Versions tab                                           | Tab     | Built        | Works    | Read-only, deprecated versions included                                                                                                                                  |
| Versions - Move staging labels                         | Action  | Out of scope | Works    | UpdateSecretVersionStage works, but the console has no page for it                                                                                                       |
| Replication tab                                        | Tab     | Built        | Partial  | Add Region and Remove replicas; records only                                                                                                                             |
| Replication - Promote replica to standalone secret     | Action  | Out of scope | Partial  | Runs in the replica's Region; StopReplicationToReplica refuses a primary secret                                                                                          |
| Tags tab                                               | Tab     | Built        | Works    | Edit tags keeps the reserved `aws:` tags                                                                                                                                 |
| Managed secrets (owned by RDS)                         | Setting | Built        | Works    | Listed; the emulator refuses UpdateSecret, PutSecretValue, rotation changes and DeleteSecret, so those actions are disabled with the reason                              |

**Top improvements**

1. Redshift Data warehouse table - add `@aws-sdk/client-redshift` and `client-redshift-serverless` once Playground has a Redshift console, or users create clusters by CLI (effort S, emulator: Works)
2. Resource policy "Edit statement" panel and the Security / Errors / Warnings / Suggestions counters through IAM Access Analyzer ValidatePolicy (probed: it works without a resource type) (effort M, emulator: Works)
3. Rotation strategy for database secrets (single user, alternating users with a `masterarn`) and the Weeks and Months schedule units - capture them first (effort M, emulator: Works)
4. Capture the secret page, its dialogs and the "Create" dropdown with a real secret, then match labels (effort S, emulator: -)
5. Fidelity differences the 2026-11-21 verifier found and left open: step 3 puts "Rotation schedule" in its own container with the two options as tiles and "Create function" as a link under the select; the encryption key picker is a wide filterable input in the console; "Credentials for other database" uses engine tiles with MariaDB chosen and puts address, name and port on one row; Replicate secret starts with one empty Region row; the review shows one value per row; "optional" is grey, not italic (a Playground-wide convention) (effort S, emulator: -)
6. Add the `secretsmanager.amazonaws.com` invoke permission when a rotation function is chosen, as API Gateway, EventBridge and SNS do for their targets. Until then the function's Configuration > Permissions page adds it by hand (cross-service, effort S, emulator: Works)
