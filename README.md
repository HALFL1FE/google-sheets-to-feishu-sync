# Google Sheets to Feishu/Lark Sheets Sync

Google Apps Script automation that overwrites a Feishu/Lark spreadsheet with the latest data from every tab in a Google spreadsheet.

中文：这是一个 Google Apps Script 自动同步脚本，用来把 Google 表格中所有工作表的数据覆盖同步到飞书/ Lark 电子表格。

It is designed for recurring report mirroring: Google Sheets stays the data source, while Feishu/Lark Sheets becomes the shared destination.

中文：适合日报、周报、运营报表等场景。Google 表格作为数据源，飞书/ Lark 表格作为团队查看和共享的目标表。

## Features / 功能

- Copies every visible or hidden Google Sheet tab, depending on configuration.
- 根据配置复制 Google 表格中的所有工作表，包括隐藏或非隐藏工作表。
- Creates, renames, deletes, and reorders target tabs to match the source workbook.
- 自动创建、重命名、删除和排序飞书/ Lark 子表，使其尽量匹配源 Google 表格。
- Clears the target sheet and rewrites current display values.
- 每次同步会清空目标区域，并写入 Google 表格当前显示值。
- Copies common layout signals such as cell styles, column widths, frozen panes, and merged cells.
- 复制常见布局信息，例如单元格样式、列宽、冻结窗格和合并单元格。
- Uses Script Properties for all private identifiers and secrets.
- 所有私有 ID、token、app secret 都通过 Apps Script 的 Script Properties 配置。
- Installs a daily Apps Script trigger.
- 支持安装每日自动运行的 Apps Script 定时器。
- Avoids full-style copying on very large sheets to stay under Apps Script execution limits.
- 对大表避免全量复制样式，减少触发 Apps Script 执行时间上限的风险。

## Security / 安全提醒

Do not hard-code private values in `src/Code.gs`.

中文：不要把任何私有值直接写进 `src/Code.gs`。

These values must be stored in Apps Script **Project Settings -> Script Properties**:

中文：以下值必须存放在 Apps Script 的 **Project Settings -> Script Properties** 中：

- `SOURCE_GOOGLE_SPREADSHEET_ID`
- `TARGET_FEISHU_SPREADSHEET_TOKEN`
- `FEISHU_APP_ID`
- `FEISHU_APP_SECRET`

The repository intentionally does not include real spreadsheet IDs, Feishu/Lark tokens, app IDs, app secrets, OAuth tokens, or local `.clasp.json` files.

中文：本仓库不会包含真实表格 ID、飞书/ Lark token、应用 ID、应用密钥、OAuth token 或本地 `.clasp.json` 文件。

## Setup / 安装配置

1. Create a Google Apps Script project.
2. Copy `src/Code.gs` into the Apps Script editor.
3. Optional: copy `appsscript.json` if you manage the project with clasp.
4. In Apps Script, open **Project Settings -> Script Properties**.
5. Add the required properties listed above.
6. In Feishu/Lark, grant the app edit access to the target spreadsheet.
7. Run `verifyFeishuSpreadsheetStructure` once to verify the Feishu/Lark credentials.
8. Run `syncGoogleToFeishuSpreadsheet` once to perform the first migration.
9. Run `reinstallDailyFeishuSpreadsheetTrigger` to install the daily trigger.

中文步骤：

1. 创建一个 Google Apps Script 项目。
2. 将 `src/Code.gs` 复制到 Apps Script 编辑器。
3. 如果使用 clasp 管理项目，可以同时复制 `appsscript.json`。
4. 在 Apps Script 中打开 **Project Settings -> Script Properties**。
5. 添加上方列出的 4 个必填属性。
6. 在飞书/ Lark 中给应用授予目标电子表格的编辑权限。
7. 先运行一次 `verifyFeishuSpreadsheetStructure`，确认飞书/ Lark 配置可用。
8. 再运行一次 `syncGoogleToFeishuSpreadsheet`，完成首次同步。
9. 最后运行 `reinstallDailyFeishuSpreadsheetTrigger`，安装每日定时同步。

By default the trigger runs daily at `11:00` in `Asia/Shanghai`.

中文：默认定时器会在 `Asia/Shanghai` 时区每天 `11:00` 运行。

## Apps Script Functions / 脚本函数

- `syncGoogleToFeishuSpreadsheet`: full overwrite sync from Google Sheets to Feishu/Lark Sheets.
- `syncGoogleToFeishuSpreadsheet`：从 Google 表格全量覆盖同步到飞书/ Lark 表格。
- `reinstallDailyFeishuSpreadsheetTrigger`: removes old sync triggers and installs a daily trigger.
- `reinstallDailyFeishuSpreadsheetTrigger`：删除旧同步定时器，并安装新的每日定时器。
- `dryRunPreviewFeishuSpreadsheetMigration`: logs the source tab list and dimensions without writing to Feishu/Lark.
- `dryRunPreviewFeishuSpreadsheetMigration`：只预览源表工作表列表和尺寸，不写入飞书/ Lark。
- `verifyFeishuSpreadsheetStructure`: reads and logs the target workbook structure.
- `verifyFeishuSpreadsheetStructure`：读取并打印目标飞书/ Lark 表格结构。
- `setupFeishuSheetSyncProperties`: prints the required Script Property names.
- `setupFeishuSheetSyncProperties`：打印需要配置的 Script Property 名称。

## Formatting Notes / 格式说明

Google Sheets and Feishu/Lark Sheets do not have identical formatting models. This script copies the most useful layout information Apps Script can read reliably, but borders, charts, filters, images, and some Google-specific formatting may still need manual review.

中文：Google Sheets 和飞书/ Lark Sheets 的格式模型不是完全一致的。脚本会尽量复制 Apps Script 能可靠读取的主要布局信息，但边框、图表、筛选器、图片以及某些 Google 专属格式可能仍需要人工检查。

For large sheets, values are copied in full, but styles are copied only for the first `LARGE_SHEET_VISUAL_ROWS` rows by default. This keeps the scheduled job under Apps Script runtime limits.

中文：对于大表，数据会完整复制，但默认只复制前 `LARGE_SHEET_VISUAL_ROWS` 行的样式，以避免定时任务超过 Apps Script 执行时间限制。

`COPY_ROW_HEIGHTS` is `false` by default so manual row-height edits in Feishu/Lark are not overwritten by the next sync.

中文：`COPY_ROW_HEIGHTS` 默认是 `false`，所以你在飞书/ Lark 中手动调整的行高不会被下一次同步覆盖。

## License / 许可证

MIT
