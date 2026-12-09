# NAVigate organization admin setup

## 1. Configure server secrets

Set these variables in the API server's private `.env` file (never use a `VITE_` prefix):

- `NAVIGATE_JWT_SECRET`: a long random secret (32+ bytes) used to sign short-lived HS256 organization tokens.
- `NAVIGATE_ORG_BOOTSTRAP_SECRET`: a different long random secret used only to initialize the first owner of an organization.
- `DATABASE_URL`: PostgreSQL connection string.
- `CLIENT_ORIGIN`: allowed frontend origin.

The bootstrap secret can initialize an organization only while it has no members. After creating the owner, rotate or remove the bootstrap secret. Owner access tokens expire after eight hours.

## 2. Apply the database schema

After pulling the branch, install dependencies and apply the Prisma schema:

```powershell
npm install
npx prisma generate
npx prisma db push
```

This adds organization memberships, issue-report photo/resolution fields, and a persistent blocked flag for navigation edges.

## 3. Initialize an organization owner

Open `/admin` in NAVigate. Enter the organization database ID and expand **First-time organization owner setup**. Supply the bootstrap secret, the user's stable identity-provider subject (user ID), email and display name.

The server returns an eight-hour organization-scoped access token. Copy it securely; the dashboard keeps it in page memory and does not place it in a URL.

The organization ID can be read from the `organizationId` field in `GET /api/locations`.

## 4. Connect other users

An owner/admin adds members under **Users & Permissions** using the user's stable identity-provider subject and email. The identity provider must issue a short-lived HS256 JWT signed with the same `NAVIGATE_JWT_SECRET`, with `sub` set to that subject and `organizationId` set to the target organization. The API checks both the signature and the organization membership/role on every administrative request.

Roles:
- OWNER: full organization administration.
- ADMIN: organization administration, users, settings, review and publish.
- EDITOR: map, destination, building/floor and issue workflow edits.
- VIEWER: read-only dashboard and issue visibility.

## 5. Issue reporting

Public users submit reports through `/report` or the Explore page. Photos are optional (JPEG/PNG/WebP, maximum 8 MB). Reports are associated with a location and optional building, floor, node or edge; administrators can update status and resolution notes.

## Security boundaries

Administrative API requests are scoped to an organization and checked against its membership table. Blueprint editing and publication require a matching organization token; public route links do not grant admin access. The first-owner bootstrap endpoint is protected by the separate server-only bootstrap secret.
