# Amazon VPC virtual private network

Customer gateways, virtual private gateways and Site-to-Site VPN connections, with the route propagation of the route tables. The side nav section is "Virtual private network (VPN)". All of it is built without a capture, from console conventions and the AWS documentation. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

## Customer gateways

- **List:** H1 "Customer gateways", columns Name, Customer gateway ID, State, BGP ASN, IP address, Type, Device, Certificate ARN. Actions: "Manage tags", "Delete customer gateway". A deleted gateway stays in the list with the state "Deleted" and takes no action.
- **Create:** "Name - optional", "BGP ASN" (65000 at first), "IP address", "Certificate ARN - optional", "Device - optional".
  - The ASN is a whole number from 1 to 4294967294. The IP address is an IPv4 or IPv6 address and may stay empty with a certificate.
  - Messages: "Enter a whole number from 1 to 4294967294.", "Enter an IP address such as 203.0.113.10, or a certificate ARN below.", "Enter the ARN of an ACM certificate.", "Enter up to 255 characters."
- **Details:** Customer gateway ID, State, Type, IP address, BGP ASN, Device, Certificate ARN. Tabs "Site-to-Site VPN connections" and "Tags".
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
- **Edit route propagation:** one checkbox "Enable" for the virtual private gateway of the VPC. Without a gateway the page says "This VPC has no virtual private gateway." with a link to the list.

## Site-to-Site VPN connections

- **List:** H1 "Site-to-Site VPN connections", columns Name, VPN ID, State, Virtual private gateway, Transit gateway, Customer gateway, Customer gateway address, Routing, Type. Actions: "Download configuration", "Edit static routes" (only with static routing on a virtual private gateway), "Modify VPN connection options", "Modify VPN tunnel options", "Manage tags", "Delete VPN connection".
- **Create VPN connection:**
  - "Name - optional", "Target gateway type" ("Virtual private gateway", "Transit gateway"), the gateway, "Customer gateway" ("Existing", "New"). "Existing" has "Customer gateway ID"; "New" has "IP address", "Certificate ARN - optional" and "BGP ASN".
  - "Routing options": "Dynamic (requires BGP)", "Static". Static on a virtual private gateway shows "Static IP prefixes - optional", one CIDR block per line item.
  - "Local IPv4 network CIDR - optional", "Remote IPv4 network CIDR - optional", both `0.0.0.0/0` when empty.
  - "Tunnel 1 options - optional" and "Tunnel 2 options - optional", closed: "Inside IPv4 CIDR for tunnel `<n>`", "Pre-shared key for tunnel `<n>`", "DPD timeout action", "Startup action".
  - Rules: the inside block is a /30 of `169.254.0.0/16` without the seven blocks AWS keeps, and different for both tunnels. A pre-shared key has 8 to 64 letters, digits, periods and underscores and does not start with 0. An empty field lets EC2 choose.
  - One connection per pair of gateways: a second one is refused with the ID of the first.
- **Details:** VPN ID, State, Virtual private gateway, Transit gateway, Customer gateway, Customer gateway address, Routing, Type, Local IPv4 network CIDR, Remote IPv4 network CIDR, Tunnel inside IP version, Acceleration enabled, Category.
  - "Tunnel details": Tunnel number, Outside IP address, Inside IPv4 CIDR, Status, Last status change, Details, Pre-shared key (hidden until "Show"), DPD timeout action, Startup action.
  - "Static routes" (static routing only): IP prefixes, Source, State, with "Edit static routes".
  - "Tags".
- **Download configuration** saves the XML file of the connection, with the pre-shared keys. The vendor choice of the console is left out.
- **Delete:** the dialog says that the tunnels and the static routes go with the connection, and that both gateways stay.

## Emulator behaviour

- A customer gateway with the settings of another one is not created: the call answers the existing gateway and drops the new name. Playground refuses it with the ID of the existing one.
- `DeleteVpnGateway` succeeds while a VPN connection uses the gateway, and leaves the connection without its target. Playground refuses it with the ID of the connection.
- Tunnels stay "Down": nothing negotiates them, so no traffic flows through a connection.
- Route propagation is stored, but no route of a connection reaches the route table.
- A released attachment stays listed as "detached". Playground reads the current one only.
- Deleted customer gateways, virtual private gateways and VPN connections stay listed.
- `ModifyVpnConnection` (another target gateway) and the device sample configurations answer 501.
