# Script Properties

Add these in Google Apps Script:

Project Settings -> Script Properties

| Property | Description |
| --- | --- |
| `SOURCE_GOOGLE_SPREADSHEET_ID` | Source Google spreadsheet ID. |
| `TARGET_FEISHU_SPREADSHEET_TOKEN` | Target Feishu/Lark spreadsheet token. |
| `FEISHU_APP_ID` | Feishu/Lark app ID. |
| `FEISHU_APP_SECRET` | Feishu/Lark app secret. |

Do not put real values in this repository.

## Feishu/Lark Permission Checklist

- The app must have the required Sheets permissions in the Feishu/Lark developer console.
- The app must have edit access to the target spreadsheet.
- The target token must point to an electronic spreadsheet, not a wiki URL.

After setting properties, run `verifyFeishuSpreadsheetStructure` from Apps Script.
