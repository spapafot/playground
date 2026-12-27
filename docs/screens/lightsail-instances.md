# Amazon Lightsail instances (area spec)

The instances area of the Lightsail console: the Instances page, Create an instance, the instance page and SSH keys, plus the static IP and instance snapshot API the networking and snapshots areas build on. `lightsail.md` holds the shared chrome, the captured screens (Instances empty state, Create an instance) and the emulator probe; this file holds what was built without a capture, the API and the facts found while building. Labels marked "(convention)" are Playground's.

## Routes

| Route                           | Page                                                           |
| ------------------------------- | -------------------------------------------------------------- |
| `/lightsail/instances`          | Instances (cards; captured empty state)                        |
| `/lightsail/instances/create`   | Create an instance; `?snapshot=<name>` creates from a snapshot |
| `/lightsail/instances/:name`    | Instance page, tab in `?tab=` (default `connect`)              |
| `/lightsail/instances/ssh-keys` | SSH keys                                                       |

## API routes (`/api/lightsail`)

| Method and path                                            | Emulator operations                                                                                                   | Answer                                                                                                                                                                           |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /instances`                                           | GetInstances                                                                                                          | `{ instances }` (InstanceSummary)                                                                                                                                                |
| `POST /instances`                                          | GetBlueprints, GetBundles, CreateInstances or GetInstanceSnapshot + CreateInstancesFromSnapshot, GetInstance per name | 201 `{ instances }`                                                                                                                                                              |
| `GET /instances/:name`                                     | GetInstance                                                                                                           | `{ instance }` (summary + `ports`, `addOns`, `monthlyTransferInGb`, `disks` with the system disk first, `ipAddressType`, `supportCode`)                                          |
| `DELETE /instances/:name`                                  | DeleteInstance (`?forceDeleteAddOns=true` optional)                                                                   | 204                                                                                                                                                                              |
| `POST /instances/:name/start`, `/stop`, `/reboot`          | StartInstance, StopInstance, RebootInstance                                                                           | 204; reboot while stopped is 409                                                                                                                                                 |
| `GET /instances/:name/access-details`                      | GetInstanceAccessDetails (`ssh`)                                                                                      | `{ accessDetails }`: IP, IPv6, user name, protocol, host key algorithm and SHA-1 / SHA-256 fingerprints. The temporary private key, certificate and password are never returned. |
| `GET /instances/:name/ports`                               | GetInstancePortStates                                                                                                 | `{ ports }` with `state`                                                                                                                                                         |
| `PUT /instances/:name/ports`                               | PutInstancePublicPorts (replaces every rule)                                                                          | 204                                                                                                                                                                              |
| `PUT /instances/:name/ip-address-type`                     | GetInstance, GetBlueprints (for `ipv6`), SetIpAddressType with `acceptBundleUpdate` to and from `ipv6`                | 204; body `{ ipAddressType, loaded? }`; 409 when the type is not the loaded one                                                                                                  |
| `GET /instances/:name/operations`                          | GetOperationsForResource                                                                                              | `{ operations }`, newest first                                                                                                                                                   |
| `GET /instances/:name/auto-snapshots`                      | GetAutoSnapshots                                                                                                      | `{ autoSnapshots }`                                                                                                                                                              |
| `PUT /instances/:name/auto-snapshot`                       | EnableAddOn / DisableAddOn (AutoSnapshot); GetInstance or GetDisk when `loaded` is given                              | 204; body `{ enabled, snapshotTimeOfDay?, loaded? }`; 409 when the setting is not the loaded one                                                                                 |
| `DELETE /instances/:name/auto-snapshots/:date`             | DeleteAutoSnapshot                                                                                                    | 204                                                                                                                                                                              |
| `POST /instances/:name/auto-snapshots/:date/keep`          | CopySnapshot                                                                                                          | 204; body `{ snapshotName }`                                                                                                                                                     |
| `/disks/:name/auto-snapshot...`                            | The same four routes for a disk                                                                                       | -                                                                                                                                                                                |
| `POST /instances/:name/snapshots`                          | CreateInstanceSnapshot, GetInstanceSnapshot                                                                           | 201 `{ instanceSnapshot }`                                                                                                                                                       |
| `GET /key-pairs`                                           | GetKeyPairs (`includeDefaultKeyPair`)                                                                                 | `{ keyPairs }` with `isDefault`                                                                                                                                                  |
| `POST /key-pairs`                                          | CreateKeyPair                                                                                                         | 201 `{ keyPair, privateKey }` (PEM, once)                                                                                                                                        |
| `POST /key-pairs/import`                                   | ImportKeyPair, GetKeyPair                                                                                             | 201 `{ keyPair }`                                                                                                                                                                |
| `POST /key-pairs/default`                                  | DownloadDefaultKeyPair, GetKeyPair                                                                                    | `{ keyPair, privateKey }`                                                                                                                                                        |
| `DELETE /key-pairs/:name`                                  | DeleteKeyPair (GetKeyPair for the default key's `expectedFingerprint`)                                                | 204                                                                                                                                                                              |
| `GET /static-ips`, `GET /static-ips/:name`                 | GetStaticIps, GetStaticIp                                                                                             | `{ staticIps }`, `{ staticIp }`                                                                                                                                                  |
| `POST /static-ips`                                         | AllocateStaticIp, GetStaticIp                                                                                         | 201 `{ staticIp }`                                                                                                                                                               |
| `POST /static-ips/:name/attach`                            | AttachStaticIp, body `{ instanceName }`                                                                               | 204                                                                                                                                                                              |
| `POST /static-ips/:name/detach`                            | DetachStaticIp                                                                                                        | 204                                                                                                                                                                              |
| `DELETE /static-ips/:name`                                 | GetStaticIp, ReleaseStaticIp                                                                                          | 204; 409 while attached (convention)                                                                                                                                             |
| `GET /instance-snapshots`, `GET /instance-snapshots/:name` | GetInstanceSnapshots, GetInstanceSnapshot                                                                             | `{ instanceSnapshots }`, `{ instanceSnapshot }`                                                                                                                                  |
| `DELETE /instance-snapshots/:name`                         | DeleteInstanceSnapshot                                                                                                | 204                                                                                                                                                                              |

Checks Playground makes that the emulator does not (400 `InvalidInputException`):

- The bundle must support the blueprint's platform and have `power` >= the blueprint's `minPower`.
- An IPv6-only bundle (`publicIpv4AddressCount` 0) needs a blueprint that AWS lists as compatible. The create call then sends `ipAddressType: ipv6`, because the emulator otherwise adds a public IPv4 address.
- From a snapshot: the same check against the snapshot's `fromBlueprintId`, and the bundle's disk must be at least the snapshot's `sizeInGb` (AWS's rule).
- Names follow `resourceNameSchema` (2 to 255 letters, digits, `_` and `-`, starting and ending with a letter or digit); 1 to 20 unique instance names; launch script at most 16,384 characters; snapshot time `HH:00`.
- Firewall rules: protocol `tcp`, `udp`, `all`, `icmp` or `icmpv6`; tcp / udp ports 0 to 65535, low to high; ICMP type and code -1 to 255; IPv4 / IPv6 address or CIDR sources; ICMP takes IPv4 sources only and ICMPv6 IPv6 only; at least one source; the alias `lightsail-connect` is kept as is.
- Import: an ssh-rsa key only, pasted as an OpenSSH line (`ssh-rsa AAAA... comment`) or the base64 key; the API sends the base64 part and checks that it decodes to an `ssh-rsa` key.

## Instances (built without a capture, with instances)

- Header: the greeting h1 and the filter (`lightsail.md`), plus the primary "Create instance" on the right once there are instances.
- One Cloudscape card per instance: the name (link to the instance page) with an icon actions menu "Actions for <name>", then the blueprint name, "<RAM> RAM, <n> vCPUs, <disk> SSD", the location ("Virginia, Zone A (us-east-1a)"), the state and "Public IPv4: <ip>" / "IPv6: <ip>".
- Menu: Connect (instance page, Connect tab), Manage, Stop (Start when stopped), Reboot (running only), Delete (modal "Delete <name>?", "Deleting <name> is permanent and cannot be undone." and what deleting removes).
- Flash messages: "Starting <name>.", "Stopping <name>.", "Rebooting <name>.", "Deleted the instance <name>."
- The filter matches the name, location, blueprint name, "instance" and tags ("key: value"); "No matches" / "No instances match the filter." with "Clear filter".
- The list polls every second while an instance is pending, stopping or shutting down.

## Create an instance

Built from the capture (`lightsail.md`). Built without a capture:

- Platform tiles show "<n> blueprints" from the emulator catalog above the console's description; the blueprint tile shows the name and version; "<blueprint> details" shows the description.
- Sizes: label "$<price>" and "USD per month", description "<RAM> Memory · <n> vCPUs Processing · <disk> SSD Storage · <transfer> Transfer". Disabled sizes read "Not available for selected blueprint" (below `minPower`) or "Not available for selected snapshot" (disk smaller than the snapshot, convention). The cheapest available size is chosen by default and again when the choice becomes unavailable. "Sort by" options: Price per month, Memory, Processing, Storage, Transfer.
- Default name: the blueprint name with characters names refuse replaced by `_`, then `-1` ("Ubuntu 24 04" gives `Ubuntu_24_04-1`, as the console's `Amazon_Linux_2023-1`). Several instances: a trailing number counts up (`web-1`, `web-2`), otherwise `-1`, `-2` is appended; the constraint text lists them ("Creates web-1 and web-2."). Errors: "Enter an instance name.", "Use 2 to 255 characters.", "Use letters, numbers, underscores and hyphens; start and end with a letter or number.", "An instance named <name> already exists.", "Enter a number from 1 to 20."
- "Enable Automatic Snapshots" sends the add-on without a time (the emulator picks 06:00); the time is changed on the Snapshots tab.
- Launch script: "Add launch script" reveals a textarea (aria-label "Launch script") with "Remove".
- SSH key: select "Default SSH key" (description `LightsailDefaultKeyPair`, sends no key pair) plus the account's key pairs; "Manage SSH keys" links to `/lightsail/instances/ssh-keys`; "Create custom key" and "Upload key" open the SSH keys modals and select the new key.
- Success: back to Instances with "Created the instance <name>." or "Created <n> instances: <names>." API errors show in the form's error text.
- `?snapshot=<name>`: the image section becomes "Instance snapshot" (Snapshot name, Created from, Blueprint, Size, Created); zone, size, name and tags stay, and the plan type, network type and size start on the plan of the source; a pending snapshot shows an info alert "The snapshot is still being created. You can create an instance from it once it is available." and disables "Create instance"; a missing snapshot shows "Snapshot not found" with "View snapshots".

## Instance page (built without a capture)

- Header: h1 the name, description "<blueprint> · <RAM> RAM, <n> vCPUs, <disk> SSD", actions "Stop" (or "Start" when stopped) and "Reboot" (running only); both disabled while the instance changes state. The page polls while the state is transitional.
- Summary container: State, Location, Public IPv4 address, Private IPv4 address, IPv6 address, Plan ("$5 USD per month"), Created.
- Not found: "Instance not found", "The instance <name> does not exist. It may have been deleted." with "View instances". Errors: ResourceErrorAlert with Retry.
- Tabs: Connect, Networking, Storage, Snapshots, Tags, History, Delete. The console's Metrics tab goes between Connect and Networking; the monitoring area adds it (marked in `InstancePage.tsx`).

### Connect

- Info alert "No SSH server in the emulator": addresses are in 198.18.0.0/15 and no SSH server runs.
- Container "Connect using your own SSH client", "Use your own compatible SSH client to connect to your instance using the following credentials.": Public IPv4 address, IPv6 address, User name (copyable), SSH key (with "Manage SSH keys"), Protocol, Example command `ssh -i <key file> <user>@<ip>` (the default key's file is `LightsailDefaultKey-us-east-1.pem`, others `<name>.pem`), and a "Host key fingerprints" table (Algorithm, SHA-256 fingerprint, SHA-1 fingerprint). No browser SSH.

### Networking

- "IPv4 networking": Public IPv4 address, Static IP (link to the static IP page or "Not attached"), Private IPv4 address; header action "Attach static IP" or "Detach static IP".
- "Attach static IP" modal: radio "Attach an existing static IP" (select of unattached static IPs; disabled with "Every static IP is attached.") or "Create a new static IP" ("Static IP name", default `StaticIp-1`); button "Attach". Flash "Attached the static IP <ip> to <instance>."
- "Detach <ip>?": "<instance> gets a new public IPv4 address. The static IP <ip> is kept, and you can attach it again."; flash "Detached the static IP <ip> from <instance>."
- "IPv4 Firewall (<n>)" and "IPv6 Firewall (<n>)" tables: Application, Protocol, Port or range / Code, Restricted to ("Any IPv4 address", "Any IPv6 address", "Lightsail browser SSH/RDP" for the alias, or the CIDR blocks); actions Delete, Edit, Add rule. One API rule shows in both tables when it has both kinds of sources; the call replaces the whole firewall, so a save sends every rule with those that the dialog was opened with, and the API applies only the sources that the user added or removed. A rule with its sources is one unit: when an edited rule was changed or deleted elsewhere, the save is refused (409), the modal names the stored rule, and saving again writes the rule as the modal shows it. It joins rows with the same protocol and ports. An instance without an IPv6 or IPv4 address has only the other table. While rules for the missing address are stored, an info alert says so: "IPv6 firewall rules are still stored" / "They have no effect, as the instance has no public IPv6 address. The next change to the IPv4 firewall deletes them." An open rule modal stays with its error when the refused save finds that the instance lost its address and the table goes away.
- "Add rule" / "Edit rule" modal: Application (Custom, All protocols, All TCP, All UDP, SSH, HTTP, HTTPS, RDP, MySQL/Aurora, PostgreSQL, DNS (UDP), DNS (TCP), and Ping (ICMP) or Ping (ICMPv6) per table); Custom adds Protocol (TCP / UDP) and "Port or range"; a stored ICMP rule without a preset is an entry of its own, such as "ICMP: Type 3, code 4"; checkbox "Restrict to IP address" with "Source IP addresses" (one per line). A refused save stays in the modal, and a save without a change closes it. Flash "Saved the <IPv4|IPv6> firewall of <instance>." / "Deleted the <application> rule of <instance>."
- "IPv6 networking": the switch of a load balancer (`lightsail-networking.md`), here for `ipv4` and `dualstack`, with the IPv6 address under it. While it is on, the switch says what turning it off does: "Turning it off removes the IPv6 address, so DNS records and distributions that use it no longer reach the instance. Turning it on again gives another address." Flash "Turned off IPv6 networking for <instance>." An IPv6-only instance can't switch it off, and "Attach static IP" is disabled for it ("An IPv6-only instance has no public IPv4 address, so it can have no static IP.").

### Change networking type (`/lightsail/instances/:name/networking-type`)

Reached from "Networking type" in the summary, link "Change networking type". The steps and buttons are those of the AWS docs, the layout is a console wizard:

1. "Select networking type": the current type ("The current networking type is <type>."), tiles "Dual-stack" and "IPv6-only" with the texts of the create form; the current type and an impossible one are disabled. The reasons are those of the create form; "Next" then says "This instance has no other networking type."
2. "Review resources": Static IP address, Load balancer ("The instance stays attached to <load balancers>."), and a refresh button. With a static IP, a change to IPv6-only stops here: "A static IP is attached" and "Detach the static IP <ip> first."; "Next" reads the resources again, so a detach in another tab counts. For a change to IPv6-only the warning "These use the IPv4 address that is removed" lists the distributions that have the instance as an IPv4-only origin and the DNS records that hold one of its IPv4 addresses. A dual-stack origin is not listed: the IPv6 address stays.
3. "Confirm changes": Networking type ("Dual-stack to IPv6-only"), Pricing, Resource changes, and "The emulator keeps the plan" with the price that AWS would change to; button "Confirm changes". Flash "Changed the networking type of <instance> to <type>."

When the type was changed elsewhere (409), nothing is saved and the wizard starts again at the first step with the current type.

### Storage

- "System disk": Disk path, Size ("40 GB SSD"), State.
- "Attached disks (<n>)": Name (link to the disk page), Size, Disk path, State; actions Detach, Create disk (link to `/lightsail/storage/disks/create`), Attach disk. Detach on a running instance shows the emulator's 409 message in a red flash ("Failed to detach <disk>").
- "Attach disk" modal: Disk (unattached, available, in the instance's zone) and the Disk path Playground picks: the first free of `/dev/xvdf` to `/dev/xvdp`, then `/dev/xvdb` to `/dev/xvde`.

### Snapshots

- "Automatic snapshots": toggle "Automatic snapshots are on/off"; when on, "Snapshot time" (00:00 UTC to 23:00 UTC). Flash "Automatic snapshots of <instance> run daily at <HH:00> UTC." / "Turned off automatic snapshots of <instance>." A Windows instance can't turn them on ("Automatic snapshots are not available for Windows instances."), as on AWS; the emulator would allow it. A new time or turning them on is refused (409) when the setting was changed elsewhere, because one call sets both; the page then shows the new setting.
- "Automatic snapshot history (<n>)" ("Lightsail stores the latest seven. Keep one to use it for longer, or to create from it."): Date, Created, Status; "Delete snapshot" (modal "Delete the automatic snapshot of <date>?", flash "Deleted the automatic snapshot of <date>.") and "Keep snapshot" (modal, "Snapshot name" default `<instance>-<date>`, with the instance name cut when both are longer than 255 characters; flash "Creating the snapshot <name>."), which copies it to a manual snapshot. For a snapshot that is gone by now both dialogs say "The automatic snapshot of <date> no longer exists." (Playground's check) and the row leaves the table. The labels come from the AWS docs. AWS also creates an instance from an automatic snapshot directly; here you keep it first.
- "Manual snapshots (<n>)": this instance's snapshots: Name, Created, Size, State; actions Delete (modal), "Create new instance" (available snapshots only, to `?snapshot=`), "Create snapshot" (modal "Snapshot name", default `<instance>-<epoch ms>`; flash "Creating the snapshot <name>."). Polls while a snapshot is pending.

### Tags, History, Delete

- Tags: the shared ResourceTagsTab.
- History: "History (<n>)", "The changes made to this instance, newest first."; Operation ("Put instance public ports"), Status, Time; Refresh.
- Delete: the shared DeleteResourceTab ("Delete instance"), text "Deleting an instance removes it permanently. Its attached disks and static IP are detached and kept. Its automatic snapshots are deleted, its manual snapshots are kept."; after the delete, back to Instances with "Deleted the instance <name>."

## SSH keys (built without a capture)

- Table "SSH keys (<n>)", description "Key pairs let you connect to your instances with your own SSH client. Lightsail keeps only the public key."; columns Name ("LightsailDefaultKeyPair (default)"), Fingerprint, Created; single selection.
- Actions: Refresh, Delete (modal "Delete <name>?"), "Download default key" (creates the default key on first use, downloads `LightsailDefaultKey-us-east-1.pem`), "Upload key", "Create key" (primary). Empty: "No SSH keys" / "Create or upload a key pair to connect to your instances."
- "Create custom key" modal: "Key pair name"; "Create key pair" creates it, downloads `<name>.pem` at once and says so in the flash ("... Keep it safe: it can't be downloaded again.").
- "Upload key" modal: "Key pair name", "Public key" (textarea, "ssh-rsa AAAA... user@host"); "Upload". A key that is not ssh-rsa is refused in the form.

## Emulator behaviour found while building (2026-11-21, release 1.0.553)

- `CreateKeyPair` and `DownloadDefaultKeyPair` answer `privateKeyBase64` as **PEM text** ("-----BEGIN RSA PRIVATE KEY-----"), not base64; `publicKeyBase64` is the base64 key of an OpenSSH line. Playground decodes base64 only when the text is not PEM.
- `ImportKeyPair` accepts the base64 key and also a whole OpenSSH line; it refuses base64 of the line.
- `CreateInstances` without `keyPairName` sets `sshKeyName` `LightsailDefaultKeyPair` although GetKeyPairs does not list it until DownloadDefaultKeyPair; a **nonexistent `keyPairName` is accepted** and stored.
- `CreateInstancesFromSnapshot` refuses a **pending** snapshot (OperationFailureException, 409): "The instance snapshot <name> is pending: an instance can be restored only from a snapshot that is available." It keeps the snapshot's blueprint and takes the new zone, bundle, key pair, tags and add-ons.
- `GetOperationsForResource` answers an empty list for a missing resource (no 404). Static IP attach / detach and snapshot creation are listed under the static IP and the snapshot, not the instance.
- `EnableAddOn` on an enabled add-on changes `snapshotTimeOfDay` but leaves `nextSnapshotTimeOfDay` at the old time; without a time it uses 06:00.
- A stopped instance keeps a public IP (AWS releases it); the IP changes again on start. Reboot is refused while stopping as well as stopped.
- Delete answers at once: the instance is gone on the next GetInstance (no shutting-down state seen). Its manual snapshots stay.
- `SetIpAddressType` changes the addresses of an instance at once and keeps its firewall rules, bundle and price. To and from `ipv6` it needs `acceptBundleUpdate`. A change to `ipv6` with a static IP attached is refused; an attached load balancer stays attached. `PutInstancePublicPorts` then refuses every source of the address that the instance no longer has ("a rule cannot admit an address family the instance does not have"), so a firewall save leaves the stored ones out.
- An instance keeps its IPv6 address between dual-stack and IPv6-only. It gets another IPv4 address when it comes back from IPv6-only, and another IPv6 address when it comes back from IPv4-only.
- The emulator accepts any bundle with any `ipAddressType`. With an IPv6-only bundle and no type it creates a dual-stack instance.
- A static IP is Region-wide (`availabilityZone` `all`) also while attached.
- `GetInstancePortStates` lists rules sorted by port; `networking.ports` adds `accessFrom` ("Anywhere (0.0.0.0/0)", "Custom"). ICMP rules use `fromPort` as the type and `toPort` as the code (`-1` for all).
