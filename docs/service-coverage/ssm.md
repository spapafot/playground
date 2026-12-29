# Parameter Store

Playground covers Parameter Store, the part of AWS Systems Manager that holds configuration values and encrypted parameters.

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                            | Kind    | Playground    | Emulator | Notes                                                                                                                      |
| ------------------------------------------------------- | ------- | ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Parameter Store                                         | Nav     | Built         | Works    | The only side nav item                                                                                                     |
| Other parts of Systems Manager                          | Nav     | Out of scope  | Partial  | Fleet Manager, Run Command, Automation, Patch Manager and the rest                                                         |
| My parameters                                           | Tab     | Built         | Works    | -                                                                                                                          |
| My parameters - Filter                                  | Setting | Built         | Works    | Name, tier, path (one-level and recursive), type, tag key, KeyID and data type; Parameter Store does the filtering         |
| My parameters - View details, Edit and Create parameter | Action  | Built         | Works    | -                                                                                                                          |
| My parameters - Delete                                  | Action  | Built         | Works    | Several parameters at once                                                                                                 |
| My parameters - Higher throughput banner                | Setting | Not supported | Partial  | The emulator limits no requests, so there is nothing to scale                                                              |
| Public parameters                                       | Tab     | Built         | Works    | Read only, by service                                                                                                      |
| Settings                                                | Tab     | Built         | Partial  | Shows the default tier and the throughput                                                                                  |
| Settings - Default tier                                 | Setting | Built         | Partial  | Create parameter starts with it; the emulator stores the setting and gives every parameter without a tier the standard one |
| Settings - Intelligent-Tiering                          | Setting | Not supported | Partial  | The emulator stores the choice and does not choose a tier; shown when another client has stored it                         |
| Settings - Parameter throughput                         | Setting | Built         | Partial  | Stored only; the emulator limits no requests                                                                               |
| Create parameter                                        | Page    | Built         | Works    | -                                                                                                                          |
| Create - Name                                           | Setting | Built         | Works    | Suggests the folders of the existing names                                                                                 |
| Create - Tier                                           | Setting | Built         | Works    | Standard and Advanced                                                                                                      |
| Create - Type                                           | Setting | Built         | Works    | String, StringList and SecureString                                                                                        |
| Create - Data type                                      | Setting | Built         | Partial  | The data types that AWS has for each type; the form checks URL and JSON values, which the emulator accepts unchecked       |
| Create - Data type aws:ssm:integration                  | Setting | Out of scope  | Works    | Belongs to the integrations of Automation                                                                                  |
| Create - Unknown AMI in an aws:ec2:image parameter      | Setting | Built         | Works    | The emulator drops the parameter after its answer; the form says so                                                        |
| Create - KMS key                                        | Setting | Built         | Works    | The default key or a customer managed key of the account                                                                   |
| Create - KMS key of another account                     | Setting | Out of scope  | -        | One account per emulator                                                                                                   |
| Create - Allowed pattern                                | Setting | Built         | Works    | -                                                                                                                          |
| Create - Parameter expiration                           | Setting | Built         | Works    | Absolute or relative time; the emulator deletes the parameter at that time                                                 |
| Create - Notification policies                          | Setting | Built         | Works    | Events before the expiration, or without a change                                                                          |
| Create - Tags                                           | Setting | Built         | Works    | -                                                                                                                          |
| Edit parameter                                          | Page    | Built         | Works    | Makes a new version; says so when the parameter changed since the form was opened                                          |
| Parameter page                                          | Page    | Built         | Works    | With Edit and Delete                                                                                                       |
| Overview                                                | Tab     | Built         | Works    | With the KMS key, the allowed pattern and the policies                                                                     |
| Overview - Show decrypted value                         | Action  | Built         | Works    | The value is read only then, and not kept after the page is left                                                           |
| History                                                 | Tab     | Built         | Works    | Every version with its labels, without the values                                                                          |
| History - Manage labels                                 | Action  | Built         | Works    | Attach, move and remove                                                                                                    |
| Tags                                                    | Tab     | Built         | Works    | -                                                                                                                          |
| Tags - Manage tags                                      | Action  | Built         | Works    | -                                                                                                                          |
| Sharing                                                 | Tab     | Out of scope  | -        | One account per emulator                                                                                                   |
