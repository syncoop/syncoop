# Cecurity

Enable Cecurity in Admin → Modules under Direct PDF signing or Digital vault. Both entries share the same settings and switch. The module is disabled initially.

## Vault

Enter the HTTPS portal address supplied by Cecurity under cecurity.com, without query parameters, credentials or session tokens. The link is visible to document readers across this installation. Leave it empty to hide the vault option.

In Documents, choose the file lock icon, download the original or a signed copy and open the vault. Follow [Cecurity’s import instructions](https://dpocfec.cecurity.com/cecurvue/help/docs/Coffre-fort/Gestion-documents/) to import the file and inspect the deposit certificate. No document is automatically sent to the vault. Syncoop does not record a completed deposit from a download or a click.

## Direct PDF signing

In organisation settings, connect a Cecurity Services API account. Start with sandbox credentials and test files. Verify your signing identity, authorisation and subscription with Cecurity before switching to production. Re-enter the credentials for the chosen environment.

A manager opens the same file lock icon on an unsigned PDF and chooses to sign and download a copy. The server authenticates and submits the PDF using the [Services API](https://app.cecurity.com/demat/v2/public-api/services-api.html). Syncoop checks the returned file header and downloads the result without overwriting the original. It does not independently validate the signature or certificate chain. Check the returned signature with a trusted PDF validator before relying on it.

Keep using signature requests for transactions that require human signers, invitations or consent records.

Run `node scripts/test.js api/cecurity` from the server directory for simulated provider tests.
