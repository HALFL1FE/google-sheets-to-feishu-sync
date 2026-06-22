/**
 * Google Sheets -> Feishu Sheets full migration.
 *
 * What this script does:
 * 1. Reads every tab from the source Google spreadsheet.
 * 2. Ensures the target Feishu spreadsheet has matching sheet tabs.
 * 3. Deletes extra target tabs when configured.
 * 4. Clears target sheet content + formats, then rewrites current Google values.
 * 5. Re-applies common visual structure: styles, row heights, column widths,
 *    frozen rows/columns, and merged cells.
 * 6. Installs a daily trigger to repeat the overwrite sync.
 *
 * Important:
 * - Feishu Sheets and Google Sheets do not have a perfect 1:1 style model.
 *   This script copies the important spreadsheet layout signals that Apps
 *   Script can read reliably. Borders, charts, filters, images, and some
 *   Google-only formula/format features may still need manual review.
 * - Static display values are copied by default. This is safer than migrating
 *   Google formulas, because Feishu formula compatibility is not guaranteed.
 */

const MIGRATION_CONFIG = {
  // Required Script Properties:
  // SOURCE_GOOGLE_SPREADSHEET_ID, TARGET_FEISHU_SPREADSHEET_TOKEN,
  // FEISHU_APP_ID, FEISHU_APP_SECRET

  TIMEZONE: 'Asia/Shanghai',
  DAILY_TRIGGER_HOUR: 11,

  DELETE_EXTRA_TARGET_SHEETS: true,
  SKIP_HIDDEN_GOOGLE_SHEETS: false,

  COPY_CELL_STYLES: true,
  COPY_NOTES: true,
  COPY_ROW_HEIGHTS: false,
  COPY_COLUMN_WIDTHS: true,
  COPY_MERGED_CELLS: true,
  COPY_FROZEN_PANES: true,

  // Leave false unless you have tested Feishu formula compatibility. Display
  // values are the most reliable way to preserve report output.
  COPY_FORMULAS: false,

  CSV_CHUNK_ROWS: 1200,
  STYLE_CHUNK_ROWS: 120,
  RESIZE_GROUP_LIMIT: 80,
  FULL_VISUAL_COPY_MAX_ROWS: 500,
  LARGE_SHEET_VISUAL_ROWS: 120,

  MAX_CLEAR_ROWS: 50000,
  MAX_CLEAR_COLUMNS: 200,
  DEFAULT_MIN_ROWS: 200,
  DEFAULT_MIN_COLUMNS: 20
};

function syncGoogleToFeishuSpreadsheet() {
  const config = getRuntimeConfig_();
  const tenantToken = getTenantAccessToken_(config);
  const sourceSpreadsheet = SpreadsheetApp.openById(config.sourceGoogleSpreadsheetId);
  const sourceSheets = getSourceSheets_(sourceSpreadsheet, config);

  if (!sourceSheets.length) {
    throw new Error('No source sheets found in the Google spreadsheet.');
  }

  let targetSheets = getFeishuWorkbookSheets_(tenantToken, config);
  const targetNames = buildTargetSheetNames_(sourceSheets);
  const ensureSummary = ensureTargetSheets_(tenantToken, config, targetSheets, targetNames);

  targetSheets = getFeishuWorkbookSheets_(tenantToken, config);
  const deleteSummary = deleteExtraTargetSheets_(tenantToken, config, targetSheets, targetNames);

  targetSheets = getFeishuWorkbookSheets_(tenantToken, config);
  const targetByName = indexFeishuSheetsByName_(targetSheets);
  const results = [];

  sourceSheets.forEach(function (sourceSheet) {
    const targetName = targetNames[sourceSheet.getSheetId()];
    const targetInfo = targetByName[targetName] || {};
    const result = syncOneSheet_(sourceSheet, targetName, targetInfo, tenantToken, config);
    results.push(result);
    Logger.log('Synced %s -> %s: %s rows x %s cols.', sourceSheet.getName(), targetName, result.rows, result.columns);
  });

  Logger.log('Feishu spreadsheet migration complete.');
  Logger.log(JSON.stringify({
    targetSpreadsheet: 'configured in Script Properties',
    ensured: ensureSummary,
    deleted: deleteSummary,
    sheets: results
  }, null, 2));
}

function reinstallDailyFeishuSpreadsheetTrigger() {
  deleteTriggersForHandler_('syncGoogleToFeishuSpreadsheet');
  ScriptApp.newTrigger('syncGoogleToFeishuSpreadsheet')
    .timeBased()
    .everyDays(1)
    .atHour(MIGRATION_CONFIG.DAILY_TRIGGER_HOUR)
    .inTimezone(MIGRATION_CONFIG.TIMEZONE)
    .create();

  Logger.log('Installed daily trigger: syncGoogleToFeishuSpreadsheet at %s:00 %s.', MIGRATION_CONFIG.DAILY_TRIGGER_HOUR, MIGRATION_CONFIG.TIMEZONE);
}

function dryRunPreviewFeishuSpreadsheetMigration() {
  const props = PropertiesService.getScriptProperties();
  const config = {
    sourceGoogleSpreadsheetId: getRequiredScriptProperty_(props, 'SOURCE_GOOGLE_SPREADSHEET_ID'),
    skipHiddenGoogleSheets: MIGRATION_CONFIG.SKIP_HIDDEN_GOOGLE_SHEETS
  };
  const sourceSpreadsheet = SpreadsheetApp.openById(config.sourceGoogleSpreadsheetId);
  const sourceSheets = getSourceSheets_(sourceSpreadsheet, config);
  const targetNames = buildTargetSheetNames_(sourceSheets);
  const preview = sourceSheets.map(function (sheet) {
    const used = getUsedRangeInfo_(sheet);
    return {
      sourceSheet: sheet.getName(),
      targetSheet: targetNames[sheet.getSheetId()],
      rows: used.rows,
      columns: used.columns,
      frozenRows: sheet.getFrozenRows(),
      frozenColumns: sheet.getFrozenColumns(),
      hidden: sheet.isSheetHidden()
    };
  });
  Logger.log(JSON.stringify(preview, null, 2));
}

function verifyFeishuSpreadsheetStructure() {
  const config = getRuntimeConfig_();
  const tenantToken = getTenantAccessToken_(config);
  const sheets = getFeishuWorkbookSheets_(tenantToken, config);
  Logger.log(JSON.stringify(sheets, null, 2));
}

function setupFeishuSheetSyncProperties() {
  Logger.log('Set these Project Settings -> Script Properties manually:');
  Logger.log('SOURCE_GOOGLE_SPREADSHEET_ID');
  Logger.log('TARGET_FEISHU_SPREADSHEET_TOKEN');
  Logger.log('FEISHU_APP_ID');
  Logger.log('FEISHU_APP_SECRET');
}

function syncOneSheet_(sourceSheet, targetName, targetInfo, tenantToken, config) {
  const used = getUsedRangeInfo_(sourceSheet);
  const clearRows = Math.min(
    Math.max(config.defaultMinRows, used.rows, Number(targetInfo.row_count || targetInfo.rowCount || 0)),
    config.maxClearRows
  );
  const clearColumns = Math.min(
    Math.max(config.defaultMinColumns, used.columns, Number(targetInfo.column_count || targetInfo.columnCount || 0)),
    config.maxClearColumns
  );
  const clearRange = 'A1:' + columnToLetter_(clearColumns) + clearRows;
  const visualRows = getVisualRowLimit_(sourceSheet, used, config);

  safelyInvokeWriteTool_(tenantToken, config, 'merge_cells', {
    excel_id: config.targetFeishuSpreadsheetToken,
    sheet_name: targetName,
    operation: 'unmerge',
    range: clearRange
  });

  invokeFeishuWriteTool_(tenantToken, config, 'clear_cell_range', {
    excel_id: config.targetFeishuSpreadsheetToken,
    sheet_name: targetName,
    range: clearRange,
    clear_type: 'all'
  });

  if (used.rows > 0 && used.columns > 0) {
    Logger.log('Writing values for %s: %s rows x %s cols.', targetName, used.rows, used.columns);
    writeDisplayValuesByCsv_(sourceSheet, targetName, used, tenantToken, config);
    if (config.copyCellStyles) {
      Logger.log('Writing visual styles for %s: %s of %s rows.', targetName, visualRows, used.rows);
      writeCellStyles_(sourceSheet, targetName, { rows: visualRows, columns: used.columns }, tenantToken, config);
    }
    if (config.copyRowHeights) {
      copyRowHeights_(sourceSheet, targetName, visualRows, tenantToken, config);
    }
    if (config.copyColumnWidths) {
      copyColumnWidths_(sourceSheet, targetName, used.columns, tenantToken, config);
    }
    if (config.copyFrozenPanes) {
      copyFrozenPanes_(sourceSheet, targetName, tenantToken, config);
    }
    if (config.copyMergedCells) {
      copyMergedCells_(sourceSheet, targetName, { rows: visualRows, columns: used.columns }, tenantToken, config);
    }
  }

  return {
    sourceSheet: sourceSheet.getName(),
    targetSheet: targetName,
    rows: used.rows,
    columns: used.columns
  };
}

function getVisualRowLimit_(sourceSheet, used, config) {
  if (used.rows <= config.fullVisualCopyMaxRows) {
    return used.rows;
  }
  const frozenRows = sourceSheet.getFrozenRows();
  return Math.min(used.rows, Math.max(config.largeSheetVisualRows, frozenRows + 5));
}

function writeDisplayValuesByCsv_(sourceSheet, targetName, used, tenantToken, config) {
  for (let startRow = 1; startRow <= used.rows; startRow += config.csvChunkRows) {
    const rowCount = Math.min(config.csvChunkRows, used.rows - startRow + 1);
    const values = sourceSheet.getRange(startRow, 1, rowCount, used.columns).getDisplayValues();
    const csv = valuesToCsv_(values);
    invokeFeishuWriteTool_(tenantToken, config, 'set_range_from_csv', {
      excel_id: config.targetFeishuSpreadsheetToken,
      sheet_name: targetName,
      start_cell: 'A' + startRow,
      csv: csv
    });
  }
}

function writeCellStyles_(sourceSheet, targetName, used, tenantToken, config) {
  for (let startRow = 1; startRow <= used.rows; startRow += config.styleChunkRows) {
    const rowCount = Math.min(config.styleChunkRows, used.rows - startRow + 1);
    const range = sourceSheet.getRange(startRow, 1, rowCount, used.columns);
    const cells = buildStyledCellPayload_(range, config);
    const a1 = 'A' + startRow + ':' + columnToLetter_(used.columns) + (startRow + rowCount - 1);

    invokeFeishuWriteTool_(tenantToken, config, 'set_cell_range', {
      excel_id: config.targetFeishuSpreadsheetToken,
      sheet_name: targetName,
      range: a1,
      cells: cells
    });
  }
}

function buildStyledCellPayload_(range, config) {
  const formulas = config.copyFormulas ? range.getFormulas() : null;
  const backgrounds = range.getBackgrounds();
  const fontColors = range.getFontColors();
  const fontWeights = range.getFontWeights();
  const fontStyles = range.getFontStyles();
  const fontSizes = range.getFontSizes();
  const horizontalAlignments = range.getHorizontalAlignments();
  const verticalAlignments = range.getVerticalAlignments();
  const numberFormats = range.getNumberFormats();
  const wrapStrategies = range.getWrapStrategies();
  const notes = config.copyNotes ? range.getNotes() : null;

  const rows = [];
  for (let r = 0; r < backgrounds.length; r++) {
    const row = [];
    for (let c = 0; c < backgrounds[r].length; c++) {
      const cell = {
        cell_styles: {
          background_color: normalizeHexColor_(backgrounds[r][c]),
          font_color: normalizeHexColor_(fontColors[r][c]),
          font_weight: fontWeights[r][c] === 'bold' ? 'bold' : 'normal',
          font_style: fontStyles[r][c] === 'italic' ? 'italic' : 'normal',
          font_size: pointsToPixels_(fontSizes[r][c]),
          horizontal_alignment: mapHorizontalAlignment_(horizontalAlignments[r][c]),
          vertical_alignment: mapVerticalAlignment_(verticalAlignments[r][c]),
          number_format: normalizeNumberFormat_(numberFormats[r][c]),
          word_wrap: mapWrapStrategy_(wrapStrategies[r][c])
        }
      };

      if (formulas && formulas[r][c]) {
        cell.formula = formulas[r][c];
      }
      if (notes && notes[r][c]) {
        cell.note = notes[r][c];
      }
      row.push(cell);
    }
    rows.push(row);
  }
  return rows;
}

function copyRowHeights_(sourceSheet, targetName, rowCount, tenantToken, config) {
  const groups = [];
  let groupStart = 1;
  let currentHeight = sourceSheet.getRowHeight(1);

  for (let row = 2; row <= rowCount; row++) {
    const height = sourceSheet.getRowHeight(row);
    if (height !== currentHeight) {
      groups.push({ start: groupStart, end: row - 1, size: currentHeight });
      groupStart = row;
      currentHeight = height;
    }
  }
  groups.push({ start: groupStart, end: rowCount, size: currentHeight });

  groups.slice(0, config.resizeGroupLimit).forEach(function (group) {
    invokeFeishuWriteTool_(tenantToken, config, 'resize_range', {
      excel_id: config.targetFeishuSpreadsheetToken,
      sheet_name: targetName,
      range: group.start + ':' + group.end,
      resize_height: { type: 'pixel', value: group.size }
    });
  });
}

function copyColumnWidths_(sourceSheet, targetName, columnCount, tenantToken, config) {
  const groups = [];
  let groupStart = 1;
  let currentWidth = sourceSheet.getColumnWidth(1);

  for (let col = 2; col <= columnCount; col++) {
    const width = sourceSheet.getColumnWidth(col);
    if (width !== currentWidth) {
      groups.push({ start: groupStart, end: col - 1, size: currentWidth });
      groupStart = col;
      currentWidth = width;
    }
  }
  groups.push({ start: groupStart, end: columnCount, size: currentWidth });

  groups.slice(0, config.resizeGroupLimit).forEach(function (group) {
    const range = columnToLetter_(group.start) + ':' + columnToLetter_(group.end);
    invokeFeishuWriteTool_(tenantToken, config, 'resize_range', {
      excel_id: config.targetFeishuSpreadsheetToken,
      sheet_name: targetName,
      range: range,
      resize_width: { type: 'pixel', value: group.size }
    });
  });
}

function copyFrozenPanes_(sourceSheet, targetName, tenantToken, config) {
  const frozenRows = sourceSheet.getFrozenRows();
  const frozenColumns = sourceSheet.getFrozenColumns();
  const payload = {
    excel_id: config.targetFeishuSpreadsheetToken,
    sheet_name: targetName,
    operation: 'freeze'
  };
  if (frozenRows > 0) {
    payload.freeze_rows = frozenRows;
  }
  if (frozenColumns > 0) {
    payload.freeze_columns = frozenColumns;
  }
  if (payload.freeze_rows || payload.freeze_columns) {
    invokeFeishuWriteTool_(tenantToken, config, 'modify_sheet_structure', payload);
  }
}

function copyMergedCells_(sourceSheet, targetName, used, tenantToken, config) {
  const mergedRanges = sourceSheet.getRange(1, 1, used.rows, used.columns).getMergedRanges();
  mergedRanges.forEach(function (mergedRange) {
    invokeFeishuWriteTool_(tenantToken, config, 'merge_cells', {
      excel_id: config.targetFeishuSpreadsheetToken,
      sheet_name: targetName,
      operation: 'merge',
      merge_type: 'all',
      range: rangeToA1_(mergedRange)
    });
  });
}

function ensureTargetSheets_(tenantToken, config, targetSheets, targetNames) {
  const targetByName = indexFeishuSheetsByName_(targetSheets);
  const sourceTargetNames = uniqueObjectValues_(targetNames);
  const created = [];
  const renamed = [];
  let reusableTargets = targetSheets.filter(function (sheet) {
    return !targetNamesByValue_(targetNames)[sheet.sheet_name];
  });

  sourceTargetNames.forEach(function (targetName, index) {
    if (targetByName[targetName]) {
      return;
    }

    const reusable = reusableTargets.shift();
    if (reusable) {
      invokeFeishuWriteTool_(tenantToken, config, 'modify_workbook_structure', {
        excel_id: config.targetFeishuSpreadsheetToken,
        operation: 'rename',
        sheet_name: reusable.sheet_name,
        new_name: targetName
      });
      renamed.push({ from: reusable.sheet_name, to: targetName });
      targetByName[targetName] = reusable;
      return;
    }

    invokeFeishuWriteTool_(tenantToken, config, 'modify_workbook_structure', {
      excel_id: config.targetFeishuSpreadsheetToken,
      operation: 'create',
      sheet_name: targetName,
      rows: config.defaultMinRows,
      columns: config.defaultMinColumns,
      index: index
    });
    created.push(targetName);
  });

  return { created: created, renamed: renamed };
}

function deleteExtraTargetSheets_(tenantToken, config, targetSheets, targetNames) {
  if (!config.deleteExtraTargetSheets) {
    return [];
  }

  const keep = targetNamesByValue_(targetNames);
  const deleted = [];
  targetSheets.forEach(function (sheet) {
    if (keep[sheet.sheet_name]) {
      return;
    }
    if (targetSheets.length - deleted.length <= 1) {
      return;
    }
    invokeFeishuWriteTool_(tenantToken, config, 'modify_workbook_structure', {
      excel_id: config.targetFeishuSpreadsheetToken,
      operation: 'delete',
      sheet_name: sheet.sheet_name
    });
    deleted.push(sheet.sheet_name);
  });
  return deleted;
}

function getFeishuWorkbookSheets_(tenantToken, config) {
  const output = invokeFeishuReadTool_(tenantToken, config, 'get_workbook_structure', {
    excel_id: config.targetFeishuSpreadsheetToken
  });
  const sheets = output.sheets || output.sheet_infos || output.sheetInfo || output.data || [];
  return sheets.map(function (sheet) {
    return {
      sheet_id: sheet.sheet_id || sheet.sheetId || sheet.id || sheet.reference_id || '',
      sheet_name: sheet.sheet_name || sheet.sheetName || sheet.title || sheet.name || '',
      row_count: sheet.row_count || sheet.rowCount || sheet.rows || 0,
      column_count: sheet.column_count || sheet.columnCount || sheet.columns || 0,
      index: sheet.index || 0
    };
  }).filter(function (sheet) {
    return sheet.sheet_name;
  });
}

function invokeFeishuReadTool_(tenantToken, config, toolName, input) {
  return invokeFeishuSheetTool_(tenantToken, config, 'invoke_read', toolName, input);
}

function invokeFeishuWriteTool_(tenantToken, config, toolName, input) {
  return invokeFeishuSheetTool_(tenantToken, config, 'invoke_write', toolName, input);
}

function safelyInvokeWriteTool_(tenantToken, config, toolName, input) {
  try {
    return invokeFeishuWriteTool_(tenantToken, config, toolName, input);
  } catch (error) {
    Logger.log('Ignoring non-critical Feishu operation failure for %s: %s', toolName, error.message);
    return null;
  }
}

function invokeFeishuSheetTool_(tenantToken, config, invokeType, toolName, input) {
  const endpoint = 'https://open.feishu.cn/open-apis/sheet_ai/v2/spreadsheets/' +
    encodeURIComponent(config.targetFeishuSpreadsheetToken) + '/tools/' + invokeType;
  const response = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: {
      Authorization: 'Bearer ' + tenantToken
    },
    payload: JSON.stringify({
      tool_name: toolName,
      input: JSON.stringify(input)
    }),
    muteHttpExceptions: true
  });
  const parsed = parseJsonResponse_(response, toolName);
  if (Number(parsed.code || 0) !== 0) {
    throw new Error(toolName + ' failed: ' + JSON.stringify(parsed));
  }
  return parseFeishuToolOutput_(parsed);
}

function getTenantAccessToken_(config) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('FEISHU_TENANT_ACCESS_TOKEN');
  if (cached) {
    return cached;
  }

  const response = UrlFetchApp.fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    payload: JSON.stringify({
      app_id: config.feishuAppId,
      app_secret: config.feishuAppSecret
    }),
    muteHttpExceptions: true
  });
  const parsed = parseJsonResponse_(response, 'tenant_access_token');
  if (Number(parsed.code || 0) !== 0 || !parsed.tenant_access_token) {
    throw new Error('Failed to get Feishu tenant access token: ' + JSON.stringify(parsed));
  }
  cache.put('FEISHU_TENANT_ACCESS_TOKEN', parsed.tenant_access_token, Math.max(60, Number(parsed.expire || 7200) - 300));
  return parsed.tenant_access_token;
}

function getRuntimeConfig_() {
  const props = PropertiesService.getScriptProperties();
  const sourceGoogleSpreadsheetId = getRequiredScriptProperty_(props, 'SOURCE_GOOGLE_SPREADSHEET_ID');
  const appId = getRequiredScriptProperty_(props, 'FEISHU_APP_ID');
  const appSecret = getRequiredScriptProperty_(props, 'FEISHU_APP_SECRET');
  const targetToken = getRequiredScriptProperty_(props, 'TARGET_FEISHU_SPREADSHEET_TOKEN');

  return {
    sourceGoogleSpreadsheetId: sourceGoogleSpreadsheetId,
    targetFeishuSpreadsheetToken: targetToken,
    feishuAppId: appId,
    feishuAppSecret: appSecret,
    timezone: MIGRATION_CONFIG.TIMEZONE,
    dailyTriggerHour: MIGRATION_CONFIG.DAILY_TRIGGER_HOUR,
    deleteExtraTargetSheets: MIGRATION_CONFIG.DELETE_EXTRA_TARGET_SHEETS,
    skipHiddenGoogleSheets: MIGRATION_CONFIG.SKIP_HIDDEN_GOOGLE_SHEETS,
    copyCellStyles: MIGRATION_CONFIG.COPY_CELL_STYLES,
    copyNotes: MIGRATION_CONFIG.COPY_NOTES,
    copyRowHeights: MIGRATION_CONFIG.COPY_ROW_HEIGHTS,
    copyColumnWidths: MIGRATION_CONFIG.COPY_COLUMN_WIDTHS,
    copyMergedCells: MIGRATION_CONFIG.COPY_MERGED_CELLS,
    copyFrozenPanes: MIGRATION_CONFIG.COPY_FROZEN_PANES,
    copyFormulas: MIGRATION_CONFIG.COPY_FORMULAS,
    csvChunkRows: MIGRATION_CONFIG.CSV_CHUNK_ROWS,
    styleChunkRows: MIGRATION_CONFIG.STYLE_CHUNK_ROWS,
    resizeGroupLimit: MIGRATION_CONFIG.RESIZE_GROUP_LIMIT,
    fullVisualCopyMaxRows: MIGRATION_CONFIG.FULL_VISUAL_COPY_MAX_ROWS,
    largeSheetVisualRows: MIGRATION_CONFIG.LARGE_SHEET_VISUAL_ROWS,
    maxClearRows: MIGRATION_CONFIG.MAX_CLEAR_ROWS,
    maxClearColumns: MIGRATION_CONFIG.MAX_CLEAR_COLUMNS,
    defaultMinRows: MIGRATION_CONFIG.DEFAULT_MIN_ROWS,
    defaultMinColumns: MIGRATION_CONFIG.DEFAULT_MIN_COLUMNS
  };
}

function getRequiredScriptProperty_(props, name) {
  const value = props.getProperty(name);
  if (!value) {
    throw new Error('Missing required Script Property: ' + name);
  }
  return value;
}

function getSourceSheets_(sourceSpreadsheet, config) {
  return sourceSpreadsheet.getSheets().filter(function (sheet) {
    return !config.skipHiddenGoogleSheets || !sheet.isSheetHidden();
  });
}

function getUsedRangeInfo_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) {
    return { rows: 0, columns: 0 };
  }
  return { rows: lastRow, columns: lastColumn };
}

function buildTargetSheetNames_(sourceSheets) {
  const usedNames = {};
  const map = {};
  sourceSheets.forEach(function (sheet) {
    const baseName = sanitizeSheetName_(sheet.getName()) || 'Sheet';
    let candidate = baseName;
    let suffix = 2;
    while (usedNames[candidate]) {
      const tail = ' (' + suffix + ')';
      candidate = baseName.substring(0, Math.max(1, 80 - tail.length)) + tail;
      suffix++;
    }
    usedNames[candidate] = true;
    map[sheet.getSheetId()] = candidate;
  });
  return map;
}

function sanitizeSheetName_(name) {
  return String(name || '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 80);
}

function indexFeishuSheetsByName_(sheets) {
  const map = {};
  sheets.forEach(function (sheet) {
    map[sheet.sheet_name] = sheet;
  });
  return map;
}

function targetNamesByValue_(targetNames) {
  const keep = {};
  Object.keys(targetNames).forEach(function (key) {
    keep[targetNames[key]] = true;
  });
  return keep;
}

function uniqueObjectValues_(object) {
  const seen = {};
  const values = [];
  Object.keys(object).forEach(function (key) {
    const value = object[key];
    if (!seen[value]) {
      seen[value] = true;
      values.push(value);
    }
  });
  return values;
}

function valuesToCsv_(values) {
  return values.map(function (row) {
    return row.map(csvEscape_).join(',');
  }).join('\n');
}

function csvEscape_(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

function normalizeHexColor_(color) {
  if (!color) {
    return '#ffffff';
  }
  const text = String(color).trim();
  if (/^#[0-9a-fA-F]{6}$/.test(text)) {
    return text.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(text)) {
    return '#' + text.substring(1).split('').map(function (ch) { return ch + ch; }).join('').toLowerCase();
  }
  return '#ffffff';
}

function pointsToPixels_(points) {
  const number = Number(points || 10);
  return Math.max(8, Math.round(number * 4 / 3));
}

function mapHorizontalAlignment_(alignment) {
  const value = String(alignment || '').toLowerCase();
  if (value === 'center') {
    return 'center';
  }
  if (value === 'right') {
    return 'right';
  }
  return 'left';
}

function mapVerticalAlignment_(alignment) {
  const value = String(alignment || '').toLowerCase();
  if (value === 'middle') {
    return 'middle';
  }
  if (value === 'bottom') {
    return 'bottom';
  }
  return 'top';
}

function mapWrapStrategy_(strategy) {
  const value = String(strategy || '').toLowerCase();
  if (value.indexOf('wrap') !== -1) {
    return 'auto-wrap';
  }
  if (value.indexOf('clip') !== -1) {
    return 'word-clip';
  }
  return 'overflow';
}

function normalizeNumberFormat_(format) {
  const text = String(format || '').trim();
  if (!text) {
    return '@';
  }
  return text;
}

function rangeToA1_(range) {
  const row = range.getRow();
  const col = range.getColumn();
  const lastRow = range.getLastRow();
  const lastCol = range.getLastColumn();
  return columnToLetter_(col) + row + ':' + columnToLetter_(lastCol) + lastRow;
}

function columnToLetter_(column) {
  let temp = '';
  let letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

function parseJsonResponse_(response, label) {
  const status = response.getResponseCode();
  const text = response.getContentText();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch (error) {
    throw new Error(label + ' returned non-JSON response. HTTP ' + status + ': ' + text);
  }
  if (status >= 300) {
    throw new Error(label + ' returned HTTP ' + status + ': ' + text);
  }
  return parsed;
}

function parseFeishuToolOutput_(parsed) {
  if (!parsed || !parsed.data) {
    return {};
  }
  const output = parsed.data.output || parsed.data.result || parsed.data;
  if (typeof output === 'string') {
    try {
      return output ? JSON.parse(output) : {};
    } catch (error) {
      return { raw_output: output };
    }
  }
  return output || {};
}

function deleteTriggersForHandler_(handlerName) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === handlerName) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}
