# Digiposte

This optional vault provider is off by default. It uses the [Digiposte v3 partner API](https://documentation-partner.digiposte.fr/docs/apis/digiposte-apis-raccordement-standard/). A standard consumer account cannot provision this integration.

## Operator setup

1. Confirm with La Poste that the partner agreement covers the intended issuers and PDF categories, activation by invitation email and single certified deposits. The adapter uses one Partner ID and one document type for the entire installation. Do not enable it for mixed issuers or document types that require different codes.
2. In Admin → Modules → Digital vault, enter the OKAPI key, OAuth client ID and secret, Partner ID and approved document type. Saving tests OAuth and partner access. The adapter uses the production URL. Complete provider acceptance before enabling the module.
3. Enable Digiposte. Ensure the existing hourly drives job runs. No credentials are needed in the browser after configuration.

## Delivery

- On the personal drive page, users can enrol their own account and choose PDFs visible to their personal drive. This includes shared documents. Automatic rules apply across all eligible properties.
- On a lease, a manager with write access can confirm tenant agreement and invite a listed email address. Only rent receipts already generated for that lease are eligible. Existing email delivery is unchanged.
- The recipient activates via the invitation. Use the activation check in Syncoop to verify the membership. Deposits require status 4 and a personalized vault.
- A saved rule starts with newly created PDFs. Clearing and saving the selection stops future automatic deliveries. Turning off the module pauses processing. Neither action removes existing deposits or cancels membership at La Poste.
- Each recipient and document pair is deposited once. Signed replacements with the same document ID are not automatically deposited again. A definite refusal allows a manual retry. Reconcile unknown or persistently pending entries with Digiposte Manager before any intervention. The app deliberately blocks resending those entries.

## Verification

Run `node scripts/test.js api/vault` from the server directory. Tests use disposable MongoDB and simulated provider responses. Before rollout, verify email activation, document type, SHA-256 encoding, PDF appearance, and receipt of the deposit in Digiposte Manager with La Poste's approved test procedure.
