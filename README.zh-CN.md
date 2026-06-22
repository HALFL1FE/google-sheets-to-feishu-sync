<div align="center">

# Google Sheets 到飞书/Lark 表格同步

使用 Google Apps Script 将 Google 表格中的所有工作表同步到飞书/Lark 电子表格。

<p>
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/Language-English-1f6feb?style=for-the-badge"></a>
  <a href="./README.zh-CN.md"><img alt="中文" src="https://img.shields.io/badge/Language-%E4%B8%AD%E6%96%87-2ea44f?style=for-the-badge"></a>
</p>

<p>
  <img alt="Runtime" src="https://img.shields.io/badge/Runtime-Google%20Apps%20Script-4285F4">
  <img alt="Target" src="https://img.shields.io/badge/Target-Feishu%20%2F%20Lark%20Sheets-00B578">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-black">
  <img alt="Secrets" src="https://img.shields.io/badge/Secrets-Script%20Properties-orange">
</p>

</div>

## 项目简介

这是一个用于周期性报表镜像的 Google Apps Script 自动化项目。Google Sheets 作为数据源，飞书/Lark Sheets 作为团队查看和共享的目标表。

适合日报、周报、运营报表、合作方共享表格，以及任何需要把 Google 表格同步到飞书/Lark 的流程。

## 功能

| 功能 | 说明 |
| --- | --- |
| 全工作簿同步 | 将源 Google 表格中的每个工作表同步到目标飞书/Lark 表格。 |
| 子表管理 | 自动创建、重命名、删除和排序目标子表，使其匹配源工作簿。 |
| 数据覆盖 | 清空目标区域，并写入 Google 表格当前显示值。 |
| 保留布局 | 复制选定的视觉结构，例如样式、列宽、冻结窗格和合并单元格。 |
| 定时刷新 | 安装每日自动运行的 Apps Script 定时器。 |
| 密钥安全 | 通过 Script Properties 读取私有 ID 和 app secret，不写进源码。 |
| 大表保护 | 对大表限制样式渲染行数，降低 Apps Script 超时风险。 |

## 快速开始

1. 创建一个 Google Apps Script 项目。
2. 将 `src/Code.gs` 复制到 Apps Script 编辑器。
3. 如果使用 clasp 管理项目，可以同时复制 `appsscript.json`。
4. 打开 **Project Settings -> Script Properties**。
5. 添加下方列出的必填 Script Properties。
6. 在飞书/Lark 中给应用授予目标电子表格编辑权限。
7. 先运行一次 `verifyFeishuSpreadsheetStructure`。
8. 再运行一次 `syncGoogleToFeishuSpreadsheet`。
9. 最后运行 `reinstallDailyFeishuSpreadsheetTrigger` 安装每日刷新。

默认定时器会在 `Asia/Shanghai` 时区每天 `11:00` 运行。

## 必填 Script Properties

不要把这些值直接写进 `src/Code.gs`。

| 属性 | 用途 |
| --- | --- |
| `SOURCE_GOOGLE_SPREADSHEET_ID` | 源 Google 表格 ID。 |
| `TARGET_FEISHU_SPREADSHEET_TOKEN` | 目标飞书/Lark 电子表格 token。 |
| `FEISHU_APP_ID` | 飞书/Lark 应用 ID。 |
| `FEISHU_APP_SECRET` | 飞书/Lark 应用密钥。 |

## 完整流程

1. 从 Apps Script Script Properties 读取必填配置和密钥。
2. 使用配置的飞书/Lark app ID 和 app secret 获取 tenant access token。
3. 通过 Google spreadsheet ID 打开源 Google 表格。
4. 读取所有源工作表，并生成安全的目标子表名称。
5. 读取目标飞书/Lark 电子表格的当前结构。
6. 创建缺失的目标子表，并尽量复用或重命名默认子表。
7. 如果启用 `DELETE_EXTRA_TARGET_SHEETS`，删除目标表中多余的子表。
8. 对每个源工作表计算实际使用区域。
9. 取消目标区域合并，并清空目标单元格。
10. 分块把 Google 表格的显示值写入飞书/Lark。
11. 重新应用选定的视觉结构，例如单元格样式、列宽、冻结窗格和合并单元格。
12. 为每个子表记录同步结果日志。
13. 每日定时器会按计划重复同样的覆盖同步流程。

## 格式与运行时间限制

Google Sheets 和飞书/Lark Sheets 的格式模型不是完全一致的。脚本会尽量复制 Apps Script 能可靠读取的主要布局信息，但边框、图表、筛选器、图片以及某些 Google 专属格式可能仍需要人工检查。

Apps Script 有执行时间限制。复制单元格值相对快，因为脚本可以用 CSV 分块写入；但复制视觉格式要慢得多，因为脚本需要从 Google Sheets 读取样式数组、转换成飞书/Lark 的样式模型，再向飞书/Lark API 发送额外写入请求。

对于大表，如果每一行都完整渲染样式，定时任务可能还没同步完所有子表就超过 Apps Script 的运行时间限制。所以本项目会完整复制所有数据行，但对大表只渲染前 `LARGE_SHEET_VISUAL_ROWS` 行的格式。

这个取舍是为了保证报表同步可靠：数据仍然完整，关键表头格式可以保留，每日自动化也更容易稳定完成。

`COPY_ROW_HEIGHTS` 默认是 `false`，所以你在飞书/Lark 中手动调整的行高不会被下一次同步覆盖。

## Apps Script 函数

| 函数 | 用途 |
| --- | --- |
| `syncGoogleToFeishuSpreadsheet` | 从 Google 表格全量覆盖同步到飞书/Lark 表格。 |
| `reinstallDailyFeishuSpreadsheetTrigger` | 删除旧同步定时器，并安装新的每日定时器。 |
| `dryRunPreviewFeishuSpreadsheetMigration` | 只预览源表工作表名称和尺寸，不写入飞书/Lark。 |
| `verifyFeishuSpreadsheetStructure` | 读取并打印目标飞书/Lark 表格结构。 |
| `setupFeishuSheetSyncProperties` | 打印需要配置的 Script Property 名称。 |

## 安全提醒

本仓库不会包含真实表格 ID、飞书/Lark token、应用 ID、应用密钥、OAuth token 或本地 `.clasp.json` 文件。

发布你自己的 fork 前，请扫描：

- 飞书/Lark app secret
- 飞书/Lark access token
- Google OAuth token
- 私有表格 ID 或 token
- `.clasp.json` 文件
- 本地凭证文件

## 项目结构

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

## 小记

这是我的第一个小工具，千里之行始于此。

## 许可证

MIT
