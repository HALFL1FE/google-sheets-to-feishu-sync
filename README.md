<div align="center">

# Google Sheets to Feishu/Lark Sheets Sync

Mirror every tab in a Google spreadsheet into a Feishu/Lark spreadsheet with Google Apps Script.

<p>
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/Language-English-1f6feb?style=for-the-badge"></a>
  <a href="./README.zh-CN.md"><img alt="Chinese" src="https://img.shields.io/badge/Language-%E4%B8%AD%E6%96%87-2ea44f?style=for-the-badge"></a>
</p>

<p>
  <img alt="Runtime" src="https://img.shields.io/badge/Runtime-Google%20Apps%20Script-4285F4">
  <img alt="Target" src="https://img.shields.io/badge/Target-Feishu%20%2F%20Lark%20Sheets-00B578">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-black">
  <img alt="Secrets" src="https://img.shields.io/badge/Secrets-Script%20Properties-orange">
</p>

</div>

## Overview

This project is a Google Apps Script automation for recurring spreadsheet mirroring. Google Sheets remains the source of truth, while Feishu/Lark Sheets becomes the shared report destination.

It is useful for daily reports, weekly reports, operations dashboards, partner-facing workbooks, and any workflow where teams need a Feishu/Lark copy of a Google spreadsheet.

## What It Does

| Capability | Description |
| --- | --- |
| Full workbook sync | Copies every source Google Sheet tab into the target Feishu/Lark spreadsheet. |
| Tab management | Creates, renames, deletes, and reorders target tabs to match the source workbook. |
| Data overwrite | Clears the target range and rewrites current Google display values. |
| Layout preservation | Copies selected visual structure such as styles, column widths, frozen panes, and merged cells. |
| Scheduled refresh | Installs a daily Apps Script trigger. |
| Secret-safe config | Reads private IDs and app secrets from Script Properties instead of source code. |
| Large-sheet protection | Limits style rendering on large sheets to avoid Apps Script timeout failures. |

## Quick Start

1. Create a Google Apps Script project.
2. Copy `src/Code.gs` into the Apps Script editor.
3. Optional: copy `appsscript.json` if you manage the project with clasp.
4. Open **Project Settings -> Script Properties**.
5. Add the required Script Properties listed below.
6. Grant your Feishu/Lark app edit access to the target spreadsheet.
7. Run `verifyFeishuSpreadsheetStructure` once.
8. Run `syncGoogleToFeishuSpreadsheet` once.
9. Run `reinstallDailyFeishuSpreadsheetTrigger` to install the daily refresh.

By default, the trigger runs every day at `11:00` in the `Asia/Shanghai` timezone.

## Required Script Properties

Do not hard-code these values in `src/Code.gs`.

| Property | Purpose |
| --- | --- |
| `SOURCE_GOOGLE_SPREADSHEET_ID` | Source Google spreadsheet ID. |
| `TARGET_FEISHU_SPREADSHEET_TOKEN` | Target Feishu/Lark spreadsheet token. |
| `FEISHU_APP_ID` | Feishu/Lark app ID. |
| `FEISHU_APP_SECRET` | Feishu/Lark app secret. |

## How It Works

1. Read required credentials and IDs from Apps Script Script Properties.
2. Request a Feishu/Lark tenant access token with the configured app ID and app secret.
3. Open the source Google spreadsheet by ID.
4. Read all source tabs and build safe target tab names.
5. Read the target Feishu/Lark workbook structure.
6. Create missing target tabs and reuse or rename default tabs when possible.
7. Delete extra target tabs when `DELETE_EXTRA_TARGET_SHEETS` is enabled.
8. For each source tab, calculate the used range.
9. Unmerge the target range and clear existing target cells.
10. Write Google display values into Feishu/Lark in CSV chunks.
11. Reapply selected visual structure such as cell styles, column widths, frozen panes, and merged cells.
12. Log the sync result for each tab.
13. The daily trigger repeats the same overwrite workflow on schedule.

## Formatting and Runtime Limits

Google Sheets and Feishu/Lark Sheets do not have identical formatting models. The script copies the most useful layout information Apps Script can read reliably, but borders, charts, filters, images, and some Google-specific formatting may still need manual review.

Apps Script also has a limited execution window. Copying values is relatively fast because the script writes CSV chunks, while copying visual formatting is much more expensive: it must read style arrays from Google Sheets, convert them into the Feishu/Lark style model, and send extra write requests.

For large sheets, fully rendering styles for every row can cause the scheduled job to exceed the Apps Script runtime limit before all tabs finish syncing. This project therefore copies all data rows, but limits style rendering to the first `LARGE_SHEET_VISUAL_ROWS` rows on large sheets.

The tradeoff keeps the automation reliable: data remains complete, key header formatting is preserved, and the daily job is more likely to finish successfully.

`COPY_ROW_HEIGHTS` is `false` by default so manual row-height edits in Feishu/Lark are not overwritten by the next sync.

## Apps Script Functions

| Function | Purpose |
| --- | --- |
| `syncGoogleToFeishuSpreadsheet` | Full overwrite sync from Google Sheets to Feishu/Lark Sheets. |
| `reinstallDailyFeishuSpreadsheetTrigger` | Removes old sync triggers and installs a daily trigger. |
| `dryRunPreviewFeishuSpreadsheetMigration` | Logs source tab names and dimensions without writing to Feishu/Lark. |
| `verifyFeishuSpreadsheetStructure` | Reads and logs the target workbook structure. |
| `setupFeishuSheetSyncProperties` | Prints the required Script Property names. |

## Security

This repository intentionally excludes real spreadsheet IDs, Feishu/Lark tokens, app IDs, app secrets, OAuth tokens, and local `.clasp.json` files.

Before publishing your fork, scan for:

- Feishu/Lark app secrets
- Feishu/Lark access tokens
- Google OAuth tokens
- Private spreadsheet IDs or tokens
- `.clasp.json` files
- local credential files

## Project Structure

```text
.
├── appsscript.json
├── docs/
│   └── script-properties.md
├── src/
│   └── Code.gs
├── README.md
├── README.zh-CN.md
├── SECURITY.md
└── LICENSE
```

## Note

This is my first small tool. A journey of a thousand miles begins here.

## License

MIT
