# Amazon VPC Traffic Mirroring

Traffic Mirroring copies the traffic of a network interface to a monitoring appliance. The side nav section "Traffic Mirroring" comes after "Transit gateways" and has the items "Mirror sessions", "Mirror targets" and "Mirror filters". It is built without a capture, from console conventions and the Traffic Mirroring guide, which names the fields and actions. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share". "Filter by VPC" does not apply to these lists.

## Mirror targets

- **List:** H1 "Traffic mirror targets", columns Name, Traffic mirror target ID, Description, Target type, Target, Owner ID.
- **Actions:** "Manage tags", "Delete traffic mirror target". The settings of a target cannot be changed.
- **Create traffic mirror target:** "Name - optional", "Description - optional", "Target type" with "Network interface" (default), "Network Load Balancer" and "Gateway Load Balancer endpoint", and "Target" ("Select a target."). "Target" lists the network interfaces of the type interface, the Network Load Balancers or the Gateway Load Balancer endpoints.
- **Details:** Traffic mirror target ID, Description, Target type, Target (a link to the resource), Owner ID. Tab "Tags".

## Mirror filters

- **List:** H1 "Traffic mirror filters", columns Name, Traffic mirror filter ID, Description, Inbound rules (count), Outbound rules (count), Network services.
- **Actions:** "Modify network services", "Manage tags", "Delete traffic mirror filter".
- **Create traffic mirror filter:** "Name - optional", "Description - optional", "Network services - optional" with the checkbox "amazon-dns", then the containers "Inbound rules - optional" and "Outbound rules - optional". Each has "Add rule", and each rule has "Remove".
- **Rule fields:** "Number", "Rule action" ("accept", "reject"), "Protocol" ("All protocols", "TCP (6)", "UDP (17)", "ICMP (1)", "IPv6 ICMP (58)", "Custom protocol" with "Protocol number"), "Source port range - optional" and "Destination port range - optional" (TCP and UDP only), "Source CIDR block", "Destination CIDR block", "Description - optional". A new rule gets the next number in steps of 100, accepts, and has 0.0.0.0/0 on both sides.
- **Messages:**
  - "Enter a whole number from 1 to 32766." / "Another rule uses this number."
  - "Enter a protocol number from 0 to 255."
  - "Enter a port from 0 to 65535 or a range such as 1024-65535."
  - "Enter an IPv4 or IPv6 CIDR block such as 10.0.0.0/16."
  - "The source and the destination must both be IPv4 or both be IPv6."
- **Details:** Traffic mirror filter ID, Description, Network services. Tabs "Inbound rules", "Outbound rules" and "Tags". A rules tab has the columns Number, Rule action, Protocol, Source port range, Destination port range, Source CIDR block, Destination CIDR block, Description, the button "Add inbound rule" or "Add outbound rule" and the actions "Modify rule" and "Delete rule".

## Mirror sessions

- **List:** H1 "Traffic mirror sessions", columns Name, Traffic mirror session ID, Description, Source, Target, Filter, Session number, VNI, Packet length.
- **Actions:** "Modify session", "Manage tags", "Delete traffic mirror session".
- **Create traffic mirror session:** "Name - optional", "Description - optional", "Mirror source" ("Select a network interface."), "Mirror target" ("Select a traffic mirror target."), then the container "Additional settings": "Session number", "VNI - optional", "Packet length - optional", "Filter" ("Select a traffic mirror filter.").
- **Messages:** "Enter a whole number from 1 to 32766." (Session number), "Enter a whole number from 0 to 16777215." (VNI), "Enter a whole number from 1 to 8500." (Packet length).
- **Modify session** (`/modify`) has the same fields, with the mirror source as text. An empty VNI gets a new number, an empty packet length mirrors the entire packet.
- **Details:** Traffic mirror session ID, Description, Source, Target, Filter, Session number, VNI, Packet length ("Entire packet" without one), Owner ID. Tab "Tags".

## Rules Playground adds

- A description has up to 255 characters: "The description can be up to 255 characters long."
- A network interface that is a traffic mirror target cannot be a mirror source, as the guide says. The option is disabled ("It is the traffic mirror target `<id>`."), and the API answers 409.
- A Network Load Balancer must exist to become a target.
- Ports need the protocol TCP or UDP.
- A filter whose rules cannot all be created is deleted again.

## Emulator behaviour

- Targets, filters, rules and sessions are stored. An instance has no tool that captures packets and cannot listen on UDP, so mirrored traffic cannot be seen.
- A target or filter that a session uses cannot be deleted (`TrafficMirrorTargetInUse`, `TrafficMirrorFilterInUse`).
- Deleting the network interface of a source or target succeeds. The session and the target stay. On AWS the session goes with its source.
- A mirror source can be a target at the same time, and the ARN of a load balancer that does not exist is accepted.
- Several sessions of one source can have the same session number and the same VNI. A session without a VNI gets the lowest free number.
- Rule numbers are unique per direction.
- A rule takes a CIDR block with host bits and ports with any protocol.
