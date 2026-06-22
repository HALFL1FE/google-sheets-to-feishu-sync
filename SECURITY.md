# Security Policy

## Reporting a Vulnerability

Please open a GitHub issue if you find a security problem in the sync logic.

## Secret Handling

This project must not contain:

- Feishu/Lark app secrets
- Feishu/Lark access tokens
- Google OAuth tokens
- Real private spreadsheet IDs or tokens
- `.clasp.json` files with project IDs
- local credential files

Store runtime secrets only in Google Apps Script Script Properties.
