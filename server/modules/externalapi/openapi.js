import * as z from 'zod';
import { resources, scopes } from './contract.js';

function schema(type) {
  const { $schema, ...result } = z.toJSONSchema(type);
  return result;
}

const json = type => ({ 'application/json': { schema: type } });
const errors = { 400: 'Invalid query', 401: 'Invalid or expired token', 403: 'Scope required', 429: 'Rate limit exceeded', 503: 'Service unavailable' };
export function openapi(root) {
  const spec = {
    openapi: '3.1.0', info: { title: 'Syncoop Agency API', version: '1.0.0',
      description: 'Read-only access for one organisation per client. Use HTTP Basic at the token endpoint. For collections use limit (default 50, maximum 100) and pass next as after until next is null. Keep the same filters.' },
    servers: [{ url: root }],
    components: { securitySchemes: {
      partner: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: root + '/oauth/token', scopes } } },
      basic: { type: 'http', scheme: 'basic' }
    } },
    paths: {
      '/oauth/token': { post: {
        operationId: 'issueToken', summary: 'Exchange client credentials. Omit scope for all granted scopes.', security: [{ basic: [] }],
        requestBody: { required: true, content: { 'application/x-www-form-urlencoded': { schema: {
          type: 'object', required: ['grant_type'], properties: { grant_type: { const: 'client_credentials', type: 'string' }, scope: { type: 'string', description: 'Space-separated subset of granted scopes' } }
        } } } },
        responses: { 200: { description: 'Bearer access token', content: json(schema(z.strictObject({
          access_token: z.string(), token_type: z.literal('Bearer'), scope: z.string(), expires_in: z.number().int()
        }))) }, 400: { description: 'Invalid request' }, 401: { description: 'Invalid credentials or scope' }, 429: { description: errors[429] } }
      } }
    }
  };

  for (const [name, resource] of Object.entries(resources)) {
    const path = '/' + name;
    const input = schema(resource.input);
    spec.paths[path] = { get: {
      operationId: 'get_' + name, summary: resource.summary, security: [{ partner: [resource.scope] }],
      parameters: Object.entries(input.properties).map(([name, schema]) => ({ name, in: 'query', required: !!input.required?.includes(name), schema })),
      responses: { 200: { description: 'Success', content: json(schema(resource.output)) },
        ...Object.fromEntries(Object.entries(errors).map(([status, description]) => [status, { description }])) }
    } };
  }
  return spec;
}
