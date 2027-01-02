# Syncoop REST API v1

The API lets an agency connect a server-side application to its organisation. It supports read-only access. Each client belongs to one agency and can see current and future records across its active portfolio for the selected scopes.

## Create a client

1. An administrator enables **REST API v1** under **Administration > Modules**. The module starts disabled.
2. The agency owner opens **API v1** in the agency workspace, names the partner and selects the required scopes.
3. Choose **Create access**. Store the client ID and one-time secret in the partner application’s secret store. Use a separate client for each integration.

The dialog shows the token endpoint, the OpenAPI link and recent activity. Owners can also use the MCP tools `agency_api_clients` and `agency_api_manage`. Management requires confirmation and write permission.

## Read the catalogue

Use the HTTPS base URL from the agency dialog. The following shell example assumes that the application supplies `CLIENT_ID` and `CLIENT_SECRET` and that `jq` is installed.

```sh
BASE=https://syncoop.example/api/v1
TOKEN=$(curl --fail --silent --show-error \
  --user "$CLIENT_ID:$CLIENT_SECRET" \
  --data-urlencode grant_type=client_credentials \
  --data-urlencode scope=listings:read \
  "$BASE/oauth/token" | jq -er .access_token)

curl --fail --silent --show-error \
  --header "Authorization: Bearer $TOKEN" \
  "$BASE/listings?transaction=rent&limit=20"
```

A token lasts one hour. Request another token when it expires. Multiple scopes are separated by spaces. Omitting scope requests all permissions assigned to the client.

| GET path | Scope | Returned fields |
| --- | --- | --- |
| `/organisation` | `organisation:read` | Organisation ID and name |
| `/entities` | `entities:read` | Active portfolio entity IDs and names |
| `/contacts` | `contacts:read` | Contact IDs, names, email addresses and optional telephone numbers |
| `/listings?transaction=rent` or `/listings?transaction=sale` | `listings:read` | Public ID, transaction, title, city, price in euro cents and public URL |

Only listings eligible for the agency’s active public website are returned. Rental prices are monthly. Each transaction has its own collection.

Collections return `items` and `next`. Supply the last response’s `next` as `after` with the same filters until it is null. The default page size is 50 and the maximum is 100. Pages reflect live data.

## Access and errors

A 400 response indicates an invalid query or grant type. Check credentials and requested scopes on a 401 from the token endpoint. For a 401 on a resource, check token expiry, client revocation, agency eligibility and module status. A 403 indicates that the token lacks the resource scope. With rate limits enabled, the server allows 60 token requests and 600 resource requests per IP every 15 minutes. Respect the retry delay on 429. Retry a 503 with backoff.

Revoke a client in **API v1** to invalidate its secret and access tokens. To rotate a secret, create a replacement client, switch the partner over and revoke the previous client. Disabling the module suspends access across agencies. Revocation is permanent. The audit history retains client names, operations, timestamps and status codes for 90 days.

## OpenAPI

With the REST API v1 module active, the JSON specification is public. To offer interactive documentation, enable **Show Swagger UI for the external API** in the module settings. Open `/api/v1/docs/` or follow the Swagger UI link in the agency dialog. The UI is disabled by default. It uses local assets and shows only the external contract. Requests to agency resources still require a token.

In local development, use `http://localhost:8080/api/v1/openapi.json` or `http://localhost:8080/api/v1/docs/`. Vite and Caddy strip the `/api` prefix before forwarding to the server.

Import [OpenAPI 3.1](openapi-v1.json) or fetch `/api/v1/openapi.json` for the deployment-specific URLs. Both use the server’s request and response schemas.

Regenerate the portable contract from the repository root with Node.js after installing server dependencies.

```sh
node --input-type=module -e "import {openapi} from './server/modules/externalapi/openapi.js'; import {writeFileSync} from 'node:fs'; writeFileSync('docs/openapi-v1.json', JSON.stringify(openapi('/api/v1'), null, 2) + String.fromCharCode(10))"
```
