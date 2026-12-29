# Amazon VPC virtual private network

Customer gateways, virtual private gateways and Site-to-Site VPN connections, with the route propagation of the route tables. The side nav section is "Virtual private network (VPN)". All of it is built without a capture, from console conventions and the AWS documentation. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

## Customer gateways

- **List:** H1 "Customer gateways", columns Name, Customer gateway ID, State, BGP ASN, IP address, Type, Device, Certificate ARN. Actions: "Manage tags", "Delete customer gateway". A deleted gateway stays in the list with the state "Deleted" and takes no action.
- **Create:** "Name - optional", "BGP ASN" (65000 at first), "IP address", "Certificate ARN - optional", "Device - optional".
  - The ASN is a whole number from 1 to 4294967294. The IP address is an IPv4 or IPv6 address and may stay empty with a certificate. A private address works; 0.0.0.0/8, 127.0.0.0/8, 169.254.0.0/16, everything from 224.0.0.0, ::, ::1, fe80::/10 and ff00::/8 do not. An IPv6 address is saved in its short spelling, because EC2 compares the text to find a gateway with the same settings.
  - Messages: "Enter a whole number from 1 to 4294967294.", "Enter an IP address such as 203.0.113.10, or a certificate ARN below.", "Enter the address of a device, not a loopback, link-local, multicast or reserved address.", "Enter the ARN of an ACM certificate.", "Enter up to 255 characters."
- **Details:** Customer gateway ID, State, Type, IP address, BGP ASN, Device, Certificate ARN. Tabs "Site-to-Site VPN connections" (with the column "Target gateway", a virtual private gateway or a transit gateway) and "Tags". Certificate ARNs link to their pages in ACM.
- The delete is refused while a VPN connection uses the gateway; the message names the connection.

## Virtual private gateways

- **List:** H1 "Virtual private gateways", columns Name, Virtual private gateway ID, State, Type, VPC, Attachment state, Amazon side ASN. Actions: "Attach to VPC" (only while detached), "Detach from VPC" (only while attached), "Manage tags", "Delete virtual private gateway" (only while detached).
- **Create:** "Name - optional", "Autonomous System Number (ASN)" with "Amazon default ASN" and "Custom ASN". A custom one has the field "Enter custom ASN", from 64512 to 65534 or from 4200000000 to 4294967294.
- **Attach to VPC** (`/attach`): "Available VPCs" lists the VPCs without a virtual private gateway. Message: "Select a VPC."
- **Detach from VPC:** a dialog that says that the routes through the gateway stop working and that its route propagation ends.
- **Details:** Virtual private gateway ID, State, Type, VPC, Attachment state, Amazon side ASN. Tabs "Site-to-Site VPN connections" and "Tags".
- **From a VPC:** Actions > Attach > "Virtual private gateway" opens "Attach virtual private gateway", which lists the detached gateways. It is disabled in the form when the VPC already has one.

## Route propagation

- Route tables: the action "Edit route propagation" and the details tab "Route propagation" with the columns Virtual private gateway and Propagation ("Yes" or "No"), and the button "Edit route propagation".
- **Edit route propagation:** one checkbox "Enable" for the virtual private gateway of the VPC, and one for each gateway that left the VPC while its propagation stayed on. Without a gateway the page says "This VPC has no virtual private gateway." with a link to the list.

## Site-to-Site VPN connections

- **List:** H1 "Site-to-Site VPN connections", columns Name, VPN ID, State, Virtual private gateway, Transit gateway, Customer gateway, Customer gateway address, Routing, Type. Actions: "Download configuration", "Edit static routes" (only with static routing on a virtual private gateway), "Modify VPN connection options", "Modify VPN tunnel options", "Modify VPN tunnel certificate", "Manage tags", "Delete VPN connection".
- **Create VPN connection:**
  - "Name - optional", "Target gateway type" ("Virtual private gateway", "Transit gateway"), the gateway of that type, "Customer gateway" ("Existing", "New"). "Existing" has "Customer gateway ID"; "New" has the fields of Create customer gateway. A new customer gateway is deleted again when the connection fails.
  - "Routing options": "Dynamic (requires BGP)", "Static". Static shows "Static IP prefixes", one CIDR block per row, with "Add static route" and "Remove". With a transit gateway it shows none, because the static routes are in the transit gateway route table.
  - Only with a transit gateway: "Tunnel inside IP version" ("IPv4", "IPv6"), "Outside IP address type" ("Public IPv4" at first, "IPv6"), "Tunnel bandwidth" ("Standard" at first, up to 1.25 Gbps for each tunnel, and "Large", up to 5 Gbps) and the checkbox "Enable acceleration".
  - The outside addresses and the address of the customer gateway are of the same family, and an IPv6 address needs a transit gateway. The API checks both before it creates anything.
  - Left out: "Pre-shared key storage" (the emulator takes only "Standard", not "Secrets Manager"), the outside type "Private IPv4" (it needs Direct Connect), and the target gateway types "Site-to-Site VPN Concentrator" and "Not associated".
  - "Local IPv4 network CIDR - optional", "Remote IPv4 network CIDR - optional", both `0.0.0.0/0` when empty.
  - "Tunnel 1 options - optional" and "Tunnel 2 options - optional", closed until opened or until a field inside has an error. The fields are the ones of "Tunnel options" below, filled with the defaults of EC2.
  - One connection per pair of gateways: a second one is refused with the ID of the first.
- **Tunnel options:** "Inside IPv4 CIDR for tunnel `<n>`" and "Pre-shared key for tunnel `<n>`" (AWS chooses an empty one), the lists "Phase 1 / Phase 2 encryption algorithms", "Phase 1 / Phase 2 integrity algorithms", "Phase 1 / Phase 2 DH group numbers" and "IKE versions", the numbers "Phase 1 lifetime (seconds)", "Phase 2 lifetime (seconds)", "Rekey margin time (seconds)", "Rekey fuzz (percentage)", "Replay window size (packets)" and "DPD timeout (seconds)", then "DPD timeout action", "Startup action" and "Tunnel endpoint lifecycle" ("Turn on").
  - "Tunnel activity log" and "Tunnel BGP log", each with "Enable". An enabled log asks for an "Amazon CloudWatch log group" and an "Output format" (json, text).
  - The inside block is a /30 of `169.254.0.0/16` without the seven blocks AWS keeps, and different for both tunnels. A connection with IPv6 inside its tunnels has a /126 of `fd00::/8`.
  - An inside block that another tunnel has is refused after the submit, with the message at its field: "Another VPN tunnel has this block. The tunnels of deleted connections keep their blocks. Enter another one."
  - A pre-shared key has 8 to 64 letters, digits, periods and underscores and does not start with 0. The field hides it until "Show pre-shared key" is chosen.
  - Each list needs a value. The phase 2 lifetime is less than the phase 1 lifetime, and the rekey margin is up to half of the phase 2 lifetime.
- **Modify VPN tunnel options:** "VPN tunnel outside IP address" selects the tunnel, then its options show with the saved values. Only the changed ones are saved: EC2 keeps the others. An empty inside block or pre-shared key keeps the current one.
- **Modify VPN tunnel certificate:** a dialog with the same tunnel picker and the button "Modify certificate". It gives the AWS side of the tunnel a new certificate, and is disabled while the tunnels use pre-shared keys.
- **Modify VPN connection options:** both network CIDRs, and "Tunnel bandwidth" for a connection to a transit gateway.
- **Edit static routes:** the prefixes of the connection, saved together. A connection with dynamic routing or with a transit gateway shows "This connection has no static routes of its own" and the reason instead.
- **Details:** VPN ID, State, Virtual private gateway, Transit gateway, Customer gateway, Customer gateway address, Routing, Type, Local IPv4 network CIDR, Remote IPv4 network CIDR, Tunnel inside IP version, Outside IP address type, Tunnel bandwidth, Acceleration enabled, Category.
  - "Tunnel details": the table "Tunnel state" with Tunnel number, Outside IP address, Inside CIDR, Status, Last status change, Certificate ARN, Details. Below it one closed section per tunnel, "Tunnel `<n>` options", with every option. The pre-shared key is hidden until "Show".
  - "Static routes" (static routing only): IP prefixes, Source, State, with "Edit static routes".
  - "Tags".
- **Download configuration** saves the XML file of the connection, with the pre-shared keys, and says "The configuration of `<id>` was downloaded." The emulator leaves the ASN of the AWS side empty for a connection to a transit gateway, so the message then adds "The emulator leaves the ASN of the AWS side empty in it. Enter the ASN of `<transit gateway id>` there." The vendor choice of the console is left out.
- **Delete:** the dialog says that the tunnels and the static routes go with the connection, and that both gateways stay.

## Emulator behaviour

- A customer gateway with the settings of another one is not created: the call answers the existing gateway and drops the new name. Playground refuses it with the ID of the existing one.
- `DeleteVpnGateway` succeeds while a VPN connection uses the gateway, and leaves the connection without its target. Playground refuses it with the ID of the connection.
- Tunnels stay "Down": nothing negotiates them, so no traffic flows through a connection.
- The tunnel logs are settings only: nothing is written to the log group. The emulator takes a log group that does not exist and any output format, so the API checks the ARN and the format.
- A log that is turned off keeps its log group in the emulator. The API reports such a log as off.
- Route propagation is stored, but no route of a connection reaches the route table.
- A released attachment stays listed as "detached". Playground reads the current one only.
- Deleted customer gateways, virtual private gateways and VPN connections stay listed. A deleted connection also keeps the inside CIDR blocks of its tunnels, so a new connection cannot take them.
- The emulator gives a connection large bandwidth on a virtual private gateway too, and mixes the address families of the customer gateway and the tunnels. Playground refuses both, as AWS does.
- The certificate actions work with the ARN of a certificate that does not exist in ACM.
- Since release 1.0.1407 a VPN connection on a transit gateway creates a transit gateway attachment, associated with the default route table and propagated to it. The attachment is deleted with the connection, and the gateway can't be deleted before. CreateTags refuses the ID of such an attachment (`InvalidID`). Earlier releases made no attachment.
- `ModifyVpnConnection` (another target gateway) answers 501. `ReplaceVpnTunnel` and the device sample configurations work since release 1.0.1407; Playground does not use them.
