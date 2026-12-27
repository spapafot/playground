# AWS KMS screen specs

AWS Key Management Service (Wave 4): customer managed keys and AWS managed keys. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/kms.md` records what is built.

## Captures

The captures are git-ignored: they hold the account ID, key IDs, key ARNs, key material IDs and IAM user and role names. Never copy a value from them into the repo; write `<account id>`, `<key id>` and `<key material id>` instead. Extract with a small Node script kept outside the repo, never read a capture whole. KMS pages have no content iframe: the page content is inline in `<main>`, the side nav and breadcrumbs sit in the outer document.

All are saved console pages of 2026-11-21. Nothing was created: the create wizard was left with Cancel, and the customer managed key list stayed empty.

| File                                         | Screen                                                                     | Console URL (hash)                                      |
| -------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `14-customer-managed-keys.html`              | Customer managed keys list, empty                                          | `#/kms/keys`                                            |
| `15-aws-managed-keys.html`                   | AWS managed keys list: `aws/sns`, `aws/lightsail`, `aws/lambda`, `aws/ebs` | `#/kms/defaultKeys`                                     |
| `16-keys-shared-with-me.html`                | Keys shared with me, empty                                                 | `#/kms/sharedKeys`                                      |
| `17-external-key-stores.html`                | External key stores, empty                                                 | `#/kms/custom-key-stores/external`                      |
| `18-cloudhsm-key-stores.html`                | AWS CloudHSM key stores, empty                                             | `#/kms/custom-key-stores/cloudhsm`                      |
| `19-create-key-step1.html`                   | Create key step 1, advanced options collapsed                              | `#/kms/keys/create`                                     |
| `20-create-key-step1-advanced.html`          | Step 1 with Advanced options open                                          | the same URL: the step is page state                    |
| `21-create-key-step1-asymmetric.html`        | Step 1 with Asymmetric selected                                            | the same URL                                            |
| `22-create-key-step2-labels.html`            | Step 2 Add labels                                                          | the same URL                                            |
| `23-create-key-step3-admin-permissions.html` | Step 3 Define key administrative permissions, nothing selected             | the same URL                                            |
| `24-create-key-step4-usage-permissions.html` | Step 4 Define key usage permissions, nothing selected                      | the same URL                                            |
| `25-create-key-step5-policy.html`            | Step 5 Edit key policy, Preview mode                                       | the same URL                                            |
| `26-create-key-step6-review.html`            | Step 6 Review, alias typed, nothing else set                               | the same URL                                            |
| `27-aws-managed-key-policy.html`             | `aws/sns` detail, Key policy tab                                           | `#/kms/defaultKeys/<key id>`                            |
| `28-aws-managed-key-cryptographic.html`      | `aws/sns` detail, Cryptographic configuration tab                          | `#/kms/defaultKeys/<key id>/cryptographicConfiguration` |

**Built without a capture** (from console conventions and AWS's "Default key policy" documentation):

- The customer managed key page. It reuses the `aws/sns` layout (General configuration and the two captured tabs) and adds the Tags, Key rotation and Aliases tabs and "Key actions".
- The items of "Key actions" on the list and on the key page, and the Disable, Schedule key deletion and Delete alias dialogs, Create alias, Edit key policy, Edit tags and Edit automatic key rotation.
- The key administrator and key user statements of the generated key policy (the captures have none selected): the statement bodies come from AWS's documentation, the Sids from the console's step 3 and 4 texts.
- Every empty state other than the customer managed key list's, the populated customer managed key list, and the AWS managed key list's Status values other than "Enabled".
- The not-found state of the key page.

## Scope

**Built:** the customer managed keys list with Key actions, the create key wizard (symmetric, asymmetric and HMAC keys, imported key material, step 5 Edit mode), the customer managed key page with its tabs and actions (public key, key material, grants, the default key policy view), the AWS managed keys list and the view-only AWS managed key page.

**Left out:**

| Console area                                                       | Why                                                                                                                                                                          |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keys shared with me                                                | Lists keys other accounts share through AWS RAM; the emulator runs one account                                                                                               |
| Custom key stores (AWS CloudHSM key stores, External key stores)   | `DeleteCustomKeyStore` is a stub (501), so a store can be created but never removed, and nothing backs a store: there is no CloudHSM cluster and no external key store proxy |
| Create key: ML-DSA key specs                                       | The emulator creates ML-DSA keys but answers 501 to `GetPublicKey` and `Sign` with them, so they could not be used                                                           |
| Create key: SM2 key spec                                           | China Regions only                                                                                                                                                           |
| Create key: AWS CloudHSM key store, External key store origins     | Need a custom key store                                                                                                                                                      |
| Imported key material for Ed25519 and ML-KEM keys                  | Playground wraps the material itself and supports symmetric, HMAC, RSA and NIST or SECG ECC key material                                                                     |
| Create key: Multi-Region key                                       | `CreateKey` and `ReplicateKey` work, but the replica lives in another Region, and Playground is fixed to us-east-1                                                           |
| Create key step 4: "Other AWS accounts", "Add another AWS account" | One account per emulator                                                                                                                                                     |
| The "Introducing the new Create key experience" flash              | It offers "use the old experience", which Playground does not have                                                                                                           |

Single-option radio groups keep the console's layout and labels: step 1 shows Regionality with only the option Playground supports (see "Create key").

## Shared chrome

- **Browser title:** the console reads `<page> | Key Management Service | <region>`, for example "Customer managed keys | Key Management Service | <region>", "Create key - Step 1 | ..." and "`<key id>` - Key policy | ...". Playground builds `<page> | Key Management Service | us-east-1`. The create page is "Create key": the step is wizard state, not part of the route.
- **Breadcrumbs:** "KMS" > "Customer managed keys" (or "AWS managed keys"), then "Key ID: `<key id>`" on a key page and "Create key" on the wizard (convention). "KMS" links to the customer managed key list, the console's own KMS landing page not being built.
- **Side nav** (captured): title "Key Management Service (KMS)". Items "AWS managed keys", "Customer managed keys", "Keys shared with me" with a "New" badge, then the section "Custom key stores" with "AWS CloudHSM key stores" and "External key stores". Playground shows "AWS managed keys" and "Customer managed keys".

## Playground routes

| Route                     | Page                                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/kms`                    | Redirects to `/kms/keys`                                                                                                                                                                                           |
| `/kms/keys`               | Customer managed keys list                                                                                                                                                                                         |
| `/kms/keys/create`        | Create key (registered before `:keyId`, opens with the side nav closed)                                                                                                                                            |
| `/kms/keys/:keyId`        | Customer managed key; `?tab=keyPolicy` (default), `cryptographicConfiguration`, `publicKey`, `keyMaterial`, `tags`, `keyRotation`, `aliases`, `grants` (each key has the tabs listed under "Customer managed key") |
| `/kms/defaultKeys`        | AWS managed keys list                                                                                                                                                                                              |
| `/kms/defaultKeys/:keyId` | AWS managed key; `?tab=keyPolicy` (default), `cryptographicConfiguration`                                                                                                                                          |

The console keeps the tab in the path (`/kms/defaultKeys/<key id>/cryptographicConfiguration`); Playground keeps it in `?tab=`, as the other services do. A key opened under the other list, or with a tab its page does not have, is moved (history replaced) to its own manager's route and a tab it has, so the breadcrumbs, the active side nav item and the document title match the page.

## Customer managed keys list

- **Header:** "Customer managed keys" with the counter "(0)". No "Info" link.
- **Actions, in order:** "Key actions" (dropdown), "Create key" (primary). Playground adds the refresh icon button first, as on every list (convention).
  - Selection is multiple (checkboxes; aria label "0 keys selected" on the header checkbox).
  - "Key actions" items (convention): "Enable", "Disable", "Schedule key deletion", "Cancel key deletion". Each is enabled when every selected key allows it: Enable for Disabled keys, Disable for Enabled keys, Schedule key deletion for Enabled or Disabled keys, Cancel key deletion for keys pending deletion.
- **Filter:** property filter, placeholder "Filter keys by properties or tags". Playground filters by the columns (tags are not loaded with the list).
- **Pagination** and the preferences cog on the right (the capture shows "Page 1 of 0").
- **Columns:** "Aliases", "Key ID", "Status", "Key type", "Key spec" (with an info link "Information about key spec types, opens in a new tab"), "Key usage".
  - Aliases: the alias names without `alias/`, linked to the key; "-" for a key without an alias. Key ID: linked to the key when there is no alias (convention), with a copy button "Copy key ID `<key id>`" as on the AWS managed list.
  - Status: "Enabled", "Disabled", "Pending deletion", "Pending import", "Pending replica deletion", "Unavailable", "Creating", "Updating" (convention, from the `KeyState` values).
  - Key type: "Symmetric" for `SYMMETRIC_DEFAULT` and the `HMAC_*` specs, "Asymmetric" otherwise.
  - Key spec: the raw spec (`SYMMETRIC_DEFAULT`). Key usage: "Encrypt and decrypt", "Sign and verify", "Generate and verify MAC", "Key agreement", "Encapsulate and decapsulate".
- **Empty state (captured):** bold "Empty Resources", then "No resources to display". No button.

### Key actions dialogs (convention)

- **Disable:** modal "Disable key" ("Disable keys" for several). "Disabling a KMS key prevents it from being used in cryptographic operations. You can enable it again at any time." The selected key IDs are listed. Checkbox "Confirm that you want to disable this key." ("these keys"); "Disable key" (primary) stays disabled until it is checked.
- **Enable:** no dialog; green flash "Enabled `<key id>`." ("Enabled `<n>` keys.").
- **Schedule key deletion:** modal "Schedule key deletion". Warning: "After the waiting period ends, AWS KMS deletes the KMS key and all data encrypted under it becomes unrecoverable. While the key is pending deletion, it can't be used in cryptographic operations." Field "Waiting period (in days)", default 30, constraint "Enter a whole number of days from 7 to 30." (shown as the error instead while the value breaks it) Checkbox "Confirm that you want to schedule this key for deletion after a `<n>` day waiting period." ("these keys"). Primary "Schedule deletion". Flash "Key `<key id>` is scheduled for deletion on `<date>`."
- **Cancel key deletion:** no dialog; flash "Canceled the deletion of `<key id>`. The key is disabled: enable it to use it again."
- Several keys: the calls run one after another; a failure stops the rest, closes the dialog and shows "Stopped at `<key id>`: `<error>` Changed before it: `<key ids>`." (or "No key was changed.").

## AWS managed keys list

- **Header:** "AWS managed keys" with the counter "(4)". No actions; Playground adds the refresh icon button (convention).
- **Filter:** property filter, placeholder "Filter keys by properties or tags". Pagination; no selection.
- **Columns:** "Aliases" (the alias without `alias/`, linked to the key page: `aws/sns`), "Key ID" (with a copy button, aria label "Copy key ID `<key id>`"), "Status" ("Enabled").
- **Empty state (convention):** the customer managed list's "Empty Resources", "No resources to display".

## Create key

A Cloudscape `Wizard` with six steps, captured. Step navigation labels: "Step 1" "Configure key", "Step 2" "Add labels", "Step 3" "- optional" "Define key administrative permissions", "Step 4" "- optional" "Define key usage permissions", "Step 5" "- optional" "Edit key policy", "Step 6" "Review". Footer: "Cancel", "Previous", "Next"; from step 2 also "Skip to Review"; "Finish" on step 6. Cancel returns to the customer managed key list.

### Step 1 Configure key

Two containers and an expandable container, under the wizard's own "Configure key" heading (no container repeats it):

- Container **"Key type"** with "Help me choose" (external link) next to the heading. Tiles, two to a row:
  - "Symmetric", "A single key used for encrypting and decrypting data or generating and verifying HMAC codes" (selected).
  - "Asymmetric", "A public and private key pair used for encrypting and decrypting data, signing and verifying messages, or deriving shared secrets".
- Container **"Key usage"** with "Help me choose". Tiles:
  - "Encrypt and decrypt", "Use the key only to encrypt and decrypt data." (selected).
  - "Generate and verify MAC", "Use the key only to generate and verify hash-based message authentication codes (HMAC)."
  - With Asymmetric the options are "Encrypt and decrypt" ("Key pairs for public key encryption."), "Sign and verify" ("Key pairs for digital signing. Uses the private key for signing and the public key for verification."), "Key agreement" ("Key pairs for deriving shared secrets."), "Encapsulate and decapsulate" ("Key pairs for encapsulating/decapsulating shared secrets."), none selected. Next without a usage shows "Choose a key usage." under the tiles.
- Container **"Key spec"** with "Help me choose" (built without a capture), shown when the usage has more than one spec: a radio group of the spec names, the first selected when the usage is chosen. "Generate and verify MAC": `HMAC_224`, `HMAC_256`, `HMAC_384`, `HMAC_512`. Asymmetric "Encrypt and decrypt": `RSA_2048`, `RSA_3072`, `RSA_4096`. "Sign and verify": the RSA specs, `ECC_NIST_P256`, `ECC_NIST_P384`, `ECC_NIST_P521`, `ECC_SECG_P256K1`, `ECC_NIST_EDWARDS25519`. "Key agreement": the three NIST curves. "Encapsulate and decapsulate": `ML_KEM_512`, `ML_KEM_768`, `ML_KEM_1024`. ML-DSA and SM2 are left out (see "Scope").
- **"Advanced options"** (expandable container, collapsed):
  - **"Key material origin"**, "Key material origin is a KMS key property that represents the source of the key material when creating the KMS key." with "Help me choose" at the end of the description. Tiles, two to a row: "KMS - recommended" ("recommended" in italics) ("AWS KMS creates and manages the key material for the KMS key.", selected); "External (Import Key material)" ("You create and import the key material for the KMS key."); "AWS CloudHSM key store" ("AWS KMS creates the key material in the AWS CloudHSM cluster of your AWS CloudHSM key store.") and "External key store" ("The key material for the KMS key is in an external key manager outside of AWS."), both left out. With Asymmetric only KMS and External remain. External is disabled for Ed25519 and ML-KEM specs.
  - **External** (built without a capture) shows a warning alert: "When you use imported key material, you remain responsible for the key material while allowing AWS KMS to use a copy of it. The key cannot be used until you import its key material." with "Learn more", and the checkbox "I understand the security, availability, and durability implications of using an imported key." Next without it shows "Confirm that you understand the implications of using imported key material." under the origin.
  - **"Regionality"**, "Create your KMS key in a single AWS Region (default) or create a KMS key that you can replicate into multiple AWS Regions." with "Help me choose". Radio group: "Single-Region key" ("Never allow this key to be replicated into other Regions", selected); "Multi-Region key" ("Allow this key to be replicated into other Regions", left out).

### Step 2 Add labels

Three containers under the wizard's "Add labels" heading:

- Container **"Alias"**, description "You can change the alias at any time.", "Learn more" on the right of the header. Field "Alias", a full-width input, placeholder "Display name for the key". Required. Playground checks (convention): 1-250 characters of letters, numbers and `/_-`, not starting with `aws/` or `alias/` (KMS adds `alias/`, so a typed one would be doubled); the messages are "Enter an alias.", "Use 250 characters or fewer.", "Use only letters, numbers, slashes (/), underscores (_) and dashes (-).", "Alias names that begin with aws/ are reserved for AWS managed keys.", "Enter the alias without "alias/". KMS adds it." A name already taken is refused on Finish with the API's 409 and shown under the field.
- Container **"Description"** "- optional" (small italics), description "You can change the description at any time.". Field "Description", a full-width textarea, placeholder "Description of the key".
- Container **"Tags"** "- optional", then the text "You can use tags to categorize and identify your KMS keys and help you track your AWS costs. When you add tags to AWS resources, AWS generates a cost allocation report for each tag." with "Learn more". Empty text "This key has no tags.", button "Add tag", "You can add up to 50 more tags." (the count goes down as tags are added; the key page's Edit tags uses the same text). Playground refuses keys that start with `aws:` ("Tag keys can't start with aws:.", convention), as the emulator does.

### Step 3 Define key administrative permissions

- **"Key administrators"** table with counter "(43)": "Select the IAM users and roles authorized to manage this key via the KMS API. These administrators will be added to the key policy under the statement identifier (Sid) 'Allow administration of the key'. Modifying this Sid might impact the console's ability to update the administrator statement in the key policy." with "Learn more".
  - Text filter "Search Key administrators", pagination (10 per page), multi-select ("`<name>` is not selected").
  - Columns "Name", "Path", "Type" ("User" or "Role"), each sortable. The Sids in the description are in code font. Users come first, then roles, each by name (as captured). Playground reads them from `/api/iam/users` and `/api/iam/roles`.
- **"Key deletion"**: checkbox "Allow key administrators to delete this key." (checked).

### Step 4 Define key usage permissions

- **"Key users"** table, the same layout: "Select the IAM users and roles authorized to use this key in cryptographic operations. These users will be added to the key policy under the statement identifiers (Sid) 'Allow use of the key' and 'Allow attachment of persistent resources'. Modifying these Sids might impact the console's ability to update the user statements in the key policy." Filter "Search Key users".
- "Other AWS accounts" with "Add another AWS account": left out.

### Step 5 Edit key policy

- Container **"Key policy"** with a "Preview" / "Edit" segmented control (aria label "View mode") and the description "Review the key policy statements for this key. To manually update this policy, select Edit. Modifying the statement identifiers (Sid) assigned in the previous steps might affect how the console displays updates to that statement."
- **Edit** (built without a capture): the JSON editor (aria label "Key policy") holds the policy, with the note "Changing the key administrators or key users in steps 3 and 4 replaces your edits with the generated policy." The edited policy is sent as written. Next or Finish with text that is not a JSON object stays on step 5 with "The policy is not valid JSON." or "The policy must be a JSON object." under the editor; more than 32768 characters is "The key policy must be 32768 characters or fewer.".
- The preview with nothing selected (captured):

```json
{
  "Id": "key-consolepolicy-3",
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "Enable IAM User Permissions",
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::<account id>:root"
      },
      "Action": "kms:*",
      "Resource": "*"
    }
  ]
}
```

- **With administrators** (built without a capture; actions from AWS's "Default key policy" documentation, Sid from the console's step 3 text): a statement `"Sid": "Allow administration of the key"`, `"Principal": {"AWS": [<ARNs>]}` (a single ARN as a plain string), `"Action"`: `kms:Create*`, `kms:Describe*`, `kms:Enable*`, `kms:List*`, `kms:Put*`, `kms:Update*`, `kms:Revoke*`, `kms:Disable*`, `kms:Get*`, `kms:Delete*`, `kms:TagResource`, `kms:UntagResource`, `kms:ScheduleKeyDeletion`, `kms:CancelKeyDeletion`, `kms:RotateKeyOnDemand`, `"Resource": "*"`. With "Allow key administrators to delete this key." cleared, `kms:ScheduleKeyDeletion` and `kms:CancelKeyDeletion` are left out.
- **With users:** `"Sid": "Allow use of the key"` with `kms:Encrypt`, `kms:Decrypt`, `kms:ReEncrypt*`, `kms:GenerateDataKey*`, `kms:DescribeKey`; and `"Sid": "Allow attachment of persistent resources"` with `kms:CreateGrant`, `kms:ListGrants`, `kms:RevokeGrant` and `"Condition": {"Bool": {"kms:GrantIsForAWSResource": true}}`. Both `"Resource": "*"`.
- The policy is indented with 2 spaces, as captured, and sent to `CreateKey` as written. The console shows it in a read-only code editor with line numbers; Playground uses `JsonBlock` (no line numbers), as on every other policy page. The key page re-indents the emulator's stored policy the same way.

### Step 6 Review

Containers, each with "Edit" that goes back to its step:

- **"Key configuration":** "Key type" "Symmetric", "Key spec" "SYMMETRIC_DEFAULT", "Key usage" "Encrypt and decrypt", "Origin" "AWS KMS", "Regionality" "Single-Region key" (captured on the default path; the other choices show their own values, "Asymmetric", "Sign and verify", "External"), then the info alert "You cannot change the key configuration after the key is created."
- **"Alias and description":** "Alias" (the typed alias), "Description" ("-" when empty).
- **"Tags":** a table "Key", "Value"; empty "No data" / "No tags to display".
- **"Key administrators":** "The following are IAM users and roles added to the key policy under 'Allow administration of the key'. If you modified this Sid, or added administrators under a different Sid, they will not be included in this list." Table "Name", "ARN", "Type", "Path"; empty "No key administrators selected."
- **"Key users":** "The following are IAM users and roles added to the key policy under 'Allow use of the key' and 'Allow attachment of persistent resources'. If you modified these Sids, or added users under a different Sid, they will not be included in this list." The same table; empty "No key users selected."
- **"Key policy":** the policy preview, "Review the key policy for this key. Select Edit to make changes."
- **Finish** creates the key (`CreateKey` with the key spec, usage, origin, description, tags and policy, then `CreateAlias`) and opens its page with the flash "Your AWS KMS key was created with alias `<alias>` and key ID `<key id>`." (convention). A key with imported key material opens on its Key material tab, and the flash adds "Import its key material to use it."

## Key page

### AWS managed key (captured)

- **Title:** the key ID. No actions.
- **Info alert:** "This AWS managed key is created, managed and used on your behalf by an AWS service. You have permission to view the AWS managed keys in your account and audit their use in AWS CloudTrail logs. However, you cannot change any properties of AWS managed keys, rotate them, change their key policies, or schedule them for deletion." with "Learn more".
- **"General configuration"** container, three columns:
  1. "Alias" (`aws/sns`), "ARN" (with a copy button "Copy ARN for key ID `<key id>`"), "Current key material ID" (`<key material id>`).
  2. "Status" ("Enabled"), "Description" ("Default key that protects my SNS data when no other key is defined").
  3. "Creation date" ("Nov 14, 2026 13:25 GMT+2"), "Last used" ("No record since key creation"), "Regionality" ("Single Region").
- **Tabs:** "Key policy", "Cryptographic configuration".
  - **Key policy:** container "Key policy" with the policy in a read-only code view with line numbers. The `aws/sns` policy has three statements: "Allow access through SNS for all principals in the account that are authorized to use SNS", "Allow direct access to key metadata to the account", "Allow SNS to decrypt archived messages". Playground shows the emulator's policy in `JsonBlock`.
  - **Cryptographic configuration:** container "Cryptographic configuration": "Key Type" ("Symmetric"), "Origin" ("AWS KMS"), "Key Spec" (with the key spec info link; "SYMMETRIC_DEFAULT"), "Key Usage" ("Encrypt and decrypt"). The labels are title case in the console and kept so.

### Customer managed key (built without a capture)

- **Title:** the key ID. Header action "Key actions" (dropdown): "Enable" or "Disable", "Schedule key deletion" or "Cancel key deletion", with the list's dialogs.
- **"General configuration":** the AWS managed layout, with "Edit" (aria label "Edit description") in the container header. Aliases are comma separated, "-" without one. A key pending deletion adds "Scheduled deletion date" under Regionality, and its Status reads "Pending deletion".
  - **Edit description:** modal "Edit description" with the textarea "Description - optional" (placeholder "Description of the key", constraint "Up to 8192 characters. Clear it to remove the description.") and "Save changes"; flash "Updated the description of `<key id>`." Clearing the field removes the description.
- **Tabs:** "Key policy", "Cryptographic configuration", "Public key" (asymmetric keys), "Key material" (keys with imported key material), "Tags", "Key rotation" (symmetric encryption keys with KMS key material, the only keys KMS rotates itself), "Aliases", "Grants".
  - **Key policy:** a policy the create wizard could have written (the root statement and the administrator and user statements under their Sids, nothing else) opens in the **default view**: the embedded tables "Key administrators" ("The IAM users and roles that can administer this key through the KMS API.") and "Key users" ("The IAM users and roles that can use this key in cryptographic operations."), each with "Name", "Path", "Type", multi-select and "Remove" / "Add" (aria labels "Remove key administrators", "Add key users" and so on); between them "Key deletion" with the checkbox "Allow key administrators to delete this key." while the policy names administrators. "Add" opens "Add key administrators" or "Add key users" with the step 3 table ("Add"). Each change rewrites the policy at once with the same Id and shows "Updated the key policy of `<key id>`." The header has "Switch to policy view". Any other policy shows the **policy view** only: the JSON, "Edit", and "Switch to default view" when the default view can show it. "Edit key policy" is a modal with the JSON editor (aria label "Key policy") and "Save changes". Playground checks the JSON first; the emulator refuses a policy that would lock the caller out ("The new key policy will not allow you to update the key policy in the future."), and the error shows in the modal.
  - **Cryptographic configuration:** as captured. Asymmetric and HMAC keys add their algorithm lists, one per line, under "Encryption Algorithms", "Signing Algorithms", "MAC Algorithms", "Key Agreement Algorithms" or "Encapsulation Algorithms".
  - **Public key:** container "Public key", "Share the public key with anyone who verifies signatures, encrypts data or derives shared secrets with this key outside of AWS KMS.", with "Download" (`<key id>`.pem). The PEM sits in `JsonBlock` with a copy button. When the emulator cannot answer, the tab shows "Not supported by the emulator". On a key pending deletion, which KMS refuses `GetPublicKey`, it asks for nothing and shows the info alert "Public key not available", "AWS KMS doesn't return the public key of a key that is pending deletion. Cancel key deletion to see and download it.", with Download disabled.
  - **Key material:** for a key with imported key material. The info alert "Pending import", "This key cannot be used until you import its key material." shows while the key has none.
    - Symmetric keys: table "Key material" with the counter, "The key material imported into this key, and the rotations between them.", single selection of imported material, actions "Delete key material", "Rotate now" (enabled while new key material is pending rotation) and "Import key material" (primary). Columns "Key material ID", "Description", "Key material state" ("Current", "Not current", "Pending rotation"), "Import state" ("Imported", "Pending import"), "Expiration" ("Does not expire" or the date), "Rotation date". Empty "No key material", "Import key material to use this key."
    - Asymmetric and HMAC keys hold one key material: container "Key material" with "Import state" and "Expiration", and "Delete key material" / "Import key material".
    - **Import key material** modal: the info alert "Choose the plaintext key material. Playground encrypts it with a wrapping public key and an import token from AWS KMS before it imports it, the step the console has you do with OpenSSL."; "Import type" ("Reimport key material" / "New key material", symmetric keys that hold key material); "Key material" file upload ("Choose file"), constraint by spec (32 bytes for symmetric keys, at least the HMAC size, or the private key in PEM or DER); "Key material description - optional" (symmetric keys, up to 256 letters, numbers, spaces and `: / _ . -`); "Expiration option" "Key material does not expire" / "Key material expires", then "Expiration date" (date and time in UTC, within 365 days). The API's refusal (wrong size, wrong curve, different material) shows in the modal. Flash "Imported the key material of `<key id>`." or "Imported new key material. Rotate the key to make it current."
    - **Delete key material** modal: the consequence ("The key becomes unusable and its status becomes Pending import. To use it again, import the same key material." for the current material), the key material ID, and the checkbox "Confirm that you want to delete this key material." before "Delete key material". **Rotate now** opens "Rotate key material now".
  - **Grants** (the console shows no grants; the table follows `ListGrants`): table "Grants" with the counter, "Grants give principals permission to use this key in the operations they name.", single selection, "Retire", "Revoke" and "Create grant" (primary, enabled keys only, as KMS refuses grants on a disabled key). Columns "Grant ID", "Name", "Grantee principal", "Retiring principal", "Operations", "Constraints" ("Encryption context equals: key=value" / "Encryption context subset: ..."), "Creation date". Empty "No grants", "This key has no grants."
    - **Create grant** modal: "Grantee principal" (an ARN typed or picked from Playground's IAM users and roles and the account root; "Enter the grantee principal.", "Enter the ARN of an IAM user, an IAM role or an AWS account."), "Operations" (multiselect of the operations KMS allows for the key's usage; "Choose at least one operation."), "Retiring principal - optional", "Grant name - optional" (up to 256 of `a-zA-Z0-9:/_-`), and for symmetric encryption keys "Encryption context constraints - optional" ("No constraints", "Encryption context equals", "Encryption context subset" with key and value rows). Flash "Created the grant `<grant id>`."
    - **Retire grant** and **Revoke grant** confirm with the grant ID; flash "Retired the grant `<grant id>`." or "Revoked the grant `<grant id>`."
  - **Tags:** `TagsTable` "Tags" with "Edit" (modal "Edit tags", `TagsEditor`, "Save changes").
  - **Key rotation:**
    - Container "Automatic key rotation" with "Edit": "Key rotation" ("Enabled" / "Disabled"), "Rotation period" ("365 days"), "Next rotation date" ("-" when off). The modal "Edit automatic key rotation" has the checkbox "Automatically rotate this KMS key" and "Rotation period (in days)" (90-2560, default 365, constraint "Enter a whole number of days from 90 to 2560."). KMS changes the rotation of an enabled key only, so on a Disabled key Edit and Rotate now are disabled under the info alert "KMS rotates the key material of enabled keys only. Enable the key to change its rotation." A refusal shows inside the Edit and Rotate now dialogs.
    - Container "On-demand key rotation" with "Rotate now": "Rotate the key material of this key now, whether or not automatic rotation is on." "Rotate now" opens a confirm modal "Rotate key material now" ("Rotate now").
    - Table "Key rotations" with the counter: "Rotation date", "Rotation type" ("Automatic" / "On-demand"), "Key material ID", "Key material state" ("Current" / "Not current"). Empty: "No key rotations", "This key's key material has not been rotated."
  - **Aliases:** table "Aliases" with counter, single selection, actions "Delete" and "Create alias" (primary). Columns "Alias name", "Alias ARN" (copy button). Create alias is a modal with the step 2 alias field and rules; Delete asks "Delete alias `<alias>`?" ("The alias is deleted. The key is not affected.").
- **Changes made elsewhere (convention, DESIGN.md "Saves and changes made elsewhere"):** the policy and the rotation go out with the state that the page showed. When it changed since, nothing is saved: "Edit key policy" keeps the typed JSON under "The key policy changed since you opened this page" with the stored policy, the "Add key ..." dialogs keep the selection, "Edit automatic key rotation" says what is stored now, and a second save goes through. The one-click changes of the default view (Remove, the deletion checkbox) show a red flash: nothing was saved, the tab now shows the current policy, and the user can try again. "Edit tags" saves only the tags that the user changed and lists the tags of AWS services for reading only. A save without a change closes the dialog and sends nothing.
- **A key pending deletion** refuses every change in the emulator, so the Edit buttons, Create alias, Rotate now, the default view's Add and Remove, the key material and grant actions are disabled while the key is pending deletion, with Cancel key deletion as the only action.
- **Not found (convention):** "Key not found", "The key `<key id>` does not exist in this Region.", "Go to Customer managed keys".

## Emulator behaviour

Release 1.0.553 (commit `d587c76`, 2026-11-21). An operation is a stub when its `src/ops/<op>.rs` holds `//! SCAFFOLDED, NOT IMPLEMENTED:`; it answers 501 `NotImplemented`, which Playground maps to `UNSUPPORTED`.

### Source scan (2026-11-21)

- The crate is `services/service-com-amazonaws-kms-trentservice`: 54 operations, 2 stubs, **DeleteCustomKeyStore** and **DeriveSharedSecret**. `CreateCustomKeyStore` is implemented (stores start `DISCONNECTED`), so a store could be created and never deleted; the probe created none.
- **KMS evaluates permissions** (`src/state/authorization.rs`): a request needs the key policy, the caller's IAM policies or a grant. Playground signs with the emulator's own account credential, which the root statement "Enable IAM User Permissions" (`arn:aws:iam::000000000000:root`, `kms:*`) allows. `PutKeyPolicy` and `CreateKey` run the policy lockout safety check, so the root statement cannot be removed by mistake.
- **AWS managed keys are read-only:** every call that changes a key (state, rotation, policy, description, tags, multi-Region) is refused for a key whose `KeyManager` is `AWS` with `AccessDeniedException` (400), before anything changes. Playground relies on that and shows no actions on these keys. The probe wrote nothing to them, because RDS depends on `aws/rds`; `kms.live.test.ts` makes `aws/sns` with an encrypted topic and checks the refusal with a tag change, which answers `AccessDeniedException` and leaves the tags unchanged.

### Probe (2026-11-21)

Probe resources were named `lc-kms-probe-*`. The aliases were deleted; the keys were scheduled for deletion with the 7-day minimum and stay listed as Pending deletion until the emulator restarts.

- **Before the probe:** 7 keys: `aws/rds` and `aws/secretsmanager` (AWS managed, Enabled) and five customer managed keys from the RDS and Secrets Manager work (two Enabled, three Pending deletion). `ListAliases` lists only aliases in use: an AWS managed alias appears after a service first uses it, so the captured `aws/sns`, `aws/lambda`, `aws/ebs` and `aws/lightsail` are absent. `DescribeKey alias/aws/rds` creates that key on first use (RDS spec).
- **Errors:** the emulator answers every KMS error with HTTP 400: `NotFoundException` (unknown key ID, malformed ID "Invalid keyId 'not-a-key'", unknown alias; Playground answers 404), `AlreadyExistsException` (alias taken; Playground answers 409), `KMSInvalidStateException` (Playground answers 409), `NotAuthorizedException` ("The alias name for a customer managed CMK cannot begin with alias/aws/."), `ValidationException` (alias without `alias/`, characters outside `^[a-zA-Z0-9:/_-]+$`, rotation period outside 90-2560), `TagException` ("Tags beginning with aws: are reserved"), `MalformedPolicyDocumentException`, `DisabledException`. `ScheduleKeyDeletion` with 6 or 31 days and `PutKeyPolicy` with invalid JSON answer the bare message "UnknownError", so Playground checks the waiting period and the JSON itself first.
- **CreateKey:** the default is symmetric, `ENCRYPT_DECRYPT`, `AWS_KMS`, single-Region, with `CurrentKeyMaterialId`. Without a policy the key gets `"Id" : "key-default-1"` with the root statement only. A given policy is stored re-formatted (Jackson style: `"Key" : value`, 2 spaces, one-item arrays as `[ {`), with its member order kept. Principals are not checked: an ARN of a role that does not exist is accepted.
- **Aliases:** `CreateAlias`, `UpdateAlias`, `DeleteAlias` and `ListAliases` with `KeyId` work; alias names can hold `/`; one key can have several aliases. Deleting a missing alias is `NotFoundException`.
- **Tags:** `TagResource`, `UntagResource` and `ListResourceTags` work; `ListResourceTags` and `ListKeyRotations` refuse an alias as the key ID (`InvalidArnException` "Key Aliases are not supported for this operation."), so Playground always passes key IDs.
- **Policies:** `GetKeyPolicy` without a name answers `"default"`; `ListKeyPolicies` lists only `default`.
- **State:** `DisableKey` and `EnableKey` work and are idempotent; `Encrypt` on a disabled key is `DisabledException`. `ScheduleKeyDeletion` takes 7-30 days (default 30), answers `DeletionDate` and `KeyState: PendingDeletion`; the key stays in `ListKeys`. A key pending deletion refuses `EnableKey`, `DisableKey`, `TagResource`, `PutKeyPolicy`, `EnableKeyRotation`, `CreateAlias` and a second `ScheduleKeyDeletion` (`KMSInvalidStateException` "... is pending deletion."). `CancelKeyDeletion` leaves the key `Disabled`, as AWS does; on a key not pending deletion it is `KMSInvalidStateException`. A Disabled key refuses `EnableKeyRotation`, `DisableKeyRotation` and `RotateKeyOnDemand` (`DisabledException` "... is disabled.", 400, seen by the verifier and in the source) but takes tag, policy and alias changes.
- **Rotation:** a new key has rotation off. `EnableKeyRotation` takes `RotationPeriodInDays` 90-2560; without it the period goes back to 365, so Playground always sends the period. `GetKeyRotationStatus` answers the period and `NextRotationDate` (one period after the key's creation). `RotateKeyOnDemand` works with rotation on or off and **runs in the background**: `GetKeyRotationStatus` answers `OnDemandRotationStartDate` while it runs, and within about 1.5 s the date goes away and an `ON_DEMAND` entry appears in `ListKeyRotations` (`KeyMaterialId`, `KeyMaterialState` `CURRENT` / `NON_CURRENT`, `RotationDate`). A second call while one runs is accepted and adds no entry. The Key rotation tab polls every second while a rotation is in progress. `DescribeKey`'s `CurrentKeyMaterialId` follows an on-demand rotation since release 1.0.1407; it kept the old material before, although `ListKeyRotations` marked the new one current. No automatic rotation happens within a session.
- **Last used:** `GetKeyLastUsage` takes a key ID or ARN, not an alias. It answers `TrackingStartDate` and `KeyCreationDate`, but `KeyLastUsage` stays empty after `Encrypt`, `Decrypt` and `GenerateDataKey`, so "Last used" always reads "No record since key creation".
- **AWS managed keys:** since release 1.0.1407 they have the description of the service (such as "Default key that protects my SNS data when no other key is defined") and its policy (such as `auto-s3-1` with "Allow access through S3 for all principals in the account that are authorized to use S3"). Before, the description was empty and the policy the root-only default (`"Id" : "key-default-1"`). ListKeys and ListAliases show such a key only after a request named its alias, for example DescribeKey with `alias/aws/ebs`, or a service used it.
- **Paging:** `ListKeys` and `ListAliases` page with `Limit` and `Marker`.
- **Recorded only (left out):** `MultiRegion: true` gives an `mrk-` key; `ReplicateKey` to us-west-2 creates the replica in the emulator's us-west-2 state (`Creating`). `DescribeCustomKeyStores` answers an empty list.

### Probe (2026-12-18)

Probe keys were named `lc-kms-probe` and scheduled for deletion with the 7-day minimum.

- **Source scan:** one stub is left, `DeleteCustomKeyStore`; `DeriveSharedSecret`, `Encapsulate` and `Decapsulate` are implemented.
- **Key specs:** `CreateKey` takes every spec and usage pair AWS allows and refuses the others with `ValidationException` "KeyUsage X is not compatible with KeySpec Y". `DescribeKey` lists the key's algorithms. `GetPublicKey` answers DER for RSA, ECC, Ed25519 and ML-KEM keys (the API turns it into PEM), but 501 for ML-DSA keys, and `Sign` with ML-DSA or SM2 is 501. Sign and verify, RSA encryption, MAC, ECDH and ML-KEM encapsulation work.
- **Rotation:** asymmetric, HMAC and imported keys refuse `EnableKeyRotation` (`UnsupportedOperationException` "UnknownError"), and asymmetric and HMAC keys refuse `RotateKeyOnDemand`, so their pages have no Key rotation tab.
- **Import:** an `EXTERNAL` key starts `PendingImport` and refuses `DisableKey` ("... is pending import."). `GetParametersForImport` answers an `RSA_4096` wrapping key for `RSAES_OAEP_SHA_256` and `RSA_AES_KEY_WRAP_SHA_256`; the API wraps the user's material with it (`node:crypto`, AES key wrap with padding for private keys) and checks the material's size or curve first with plain messages. `ImportKeyMaterial` checks `ValidTo` (future, at most 365 days) and the material expires for real: the key goes back to `PendingImport`. `NEW_KEY_MATERIAL` on a symmetric key adds material `PENDING_ROTATION`, which `RotateKeyOnDemand` makes current within about a second; asymmetric keys refuse it. `ListKeyRotations` with `IncludeKeyMaterial: ALL_KEY_MATERIAL` lists the materials with their import state, expiration and description (a key never imported lists one `PENDING_IMPORT` row without an ID, which it calls `NON_CURRENT`, so Playground shows its state as "-"). After a rotation the earlier material loses its description and `ExpirationModel` in the list; Playground shows its expiration as "Not reported by the emulator". On an asymmetric imported key it is refused, so that tab shows `DescribeKey`'s expiration. `DeleteImportedKeyMaterial` takes a key material ID; deleting the current material turns the key `PendingImport`.
- **Description:** `UpdateKeyDescription` with `""` clears the description; over 8192 characters is a `ValidationException`.
- **Grants:** principals must be ARNs (service principals are `InvalidArnException`) and are not checked to exist. The operations are checked against the key usage; the allowed ones are `CreateGrant`, `DescribeKey`, `RetireGrant` plus, by key: symmetric encryption `Decrypt`, `Encrypt`, `GenerateDataKey*`, `ReEncryptFrom`, `ReEncryptTo`; asymmetric encryption `Decrypt`, `Encrypt`, `GetPublicKey`, `ReEncrypt*`; signing `GetPublicKey`, `Sign`, `Verify`; HMAC `GenerateMac`, `VerifyMac`; key agreement `DeriveSharedSecret`, `GetPublicKey`; ML-KEM `Decapsulate`, `Encapsulate`, `GetPublicKey`. An empty operation list is accepted (AWS requires one), so Playground checks it. Encryption context constraints are accepted on every key type; the console form offers them on symmetric encryption keys, where they apply. A repeated name answers the same grant ID. `CreateGrant` on a disabled key is `DisabledException`. `RetireGrant` needs the key ARN with the grant ID (a bare key ID is `NotFoundException` "Invalid arn"). A key pending deletion lists its grants but refuses `RevokeGrant`.
