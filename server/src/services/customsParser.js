import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";

const MAX_ROWS = 2000;

// 标准模板表头：与平台下载的《海关数据导入模板.xlsx》完全一致，命中后走直读路径。
export const TEMPLATE_HEADERS = ["进口商名称", "国家或地区", "产品名称", "HS编码", "交易日期", "交易数量"];

const FIELD_ALIASES = {
  importerName: ["importername", "importer", "buyer", "consignee", "customer", "company", "进口商名称", "进口商", "买家", "收货人", "公司名称"],
  country: ["country", "destinationcountry", "importcountry", "market", "国家", "国家或地区", "进口国", "目的国", "市场"],
  productName: ["productname", "product", "goodsdescription", "description", "itemdescription", "commodity", "产品名称", "产品", "商品描述", "货物描述", "品名"],
  hsCode: ["hscode", "hs", "tariffcode", "税号", "hs编码", "海关编码"],
  transactionDate: ["transactiondate", "shipmentdate", "date", "arrivaldate", "交易日期", "出运日期", "日期", "提单日期"],
  transactionCount: ["transactioncount", "count", "quantity", "qty", "records", "交易次数", "记录数", "数量", "票数"]
};

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()（）:：#]+/g, "");
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
}

function parseDelimitedLine(line, delimiter) {
  const cells = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === "\"" && quoted && next === "\"") {
      cell += "\"";
      index += 1;
    } else if (char === "\"") {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function parseDelimited(text, delimiter) {
  return stripBom(text)
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => parseDelimitedLine(line, delimiter));
}

function inferFileType(input = {}) {
  if (input.fileType) return input.fileType;
  const ext = path.extname(input.fileName || input.filePath || "").toLowerCase().replace(".", "");
  return ["csv", "tsv", "xlsx", "xls"].includes(ext) ? ext : "csv";
}

function readBuffer(input = {}) {
  if (input.fileBase64) {
    const cleanBase64 = String(input.fileBase64).replace(/^data:.*?;base64,/, "");
    return Buffer.from(cleanBase64, "base64");
  }
  if (input.filePath) {
    const resolved = path.resolve(input.filePath);
    if (!fs.existsSync(resolved)) throw Object.assign(new Error("海关文件不存在"), { status: 400 });
    if (!fs.statSync(resolved).isFile()) throw Object.assign(new Error("海关文件路径不是文件"), { status: 400 });
    return fs.readFileSync(resolved);
  }
  return null;
}

function sheetRowsFromBuffer(buffer, fileType) {
  if (!buffer) return null;
  if (fileType === "csv" || fileType === "tsv") {
    return parseDelimited(buffer.toString("utf8"), fileType === "tsv" ? "\t" : ",");
  }

  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "", raw: false });
}

function findHeaderRow(rows) {
  return rows.findIndex((row) => row.filter((cell) => String(cell || "").trim()).length >= 2);
}

function detectColumns(headers) {
  const normalized = headers.map(normalizeHeader);
  const columns = {};
  const recognizedFields = {};

  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    const index = normalized.findIndex((header) => aliases.includes(header));
    if (index >= 0) {
      columns[field] = index;
      recognizedFields[field] = String(headers[index] || "").trim();
    }
  }

  return { columns, recognizedFields };
}

function cell(row, columns, field) {
  const index = columns[field];
  if (index === undefined) return "";
  return String(row[index] ?? "").trim();
}

function parseCount(value) {
  const number = Number(String(value || "").replace(/[^\d.]/g, ""));
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.round(number)) : 1;
}

function scoreRecord(record) {
  let score = 35;
  if (record.importerName && record.importerName !== "Unknown Importer") score += 20;
  if (record.productName && record.productName !== "To be verified") score += 18;
  if (record.country && record.country !== "To be verified") score += 12;
  if (record.hsCode) score += 8;
  if (record.transactionDate) score += 7;
  return Math.min(100, score + Math.min(10, record.transactionCount));
}

function normalizeRecord(row, columns) {
  const record = {
    importerName: cell(row, columns, "importerName") || "Unknown Importer",
    country: cell(row, columns, "country") || "To be verified",
    productName: cell(row, columns, "productName") || "To be verified",
    hsCode: cell(row, columns, "hsCode"),
    transactionDate: cell(row, columns, "transactionDate"),
    transactionCount: parseCount(cell(row, columns, "transactionCount"))
  };
  return { ...record, matchScore: scoreRecord(record) };
}

export function parseCustomsFile(input = {}) {
  const fileType = inferFileType(input);
  const buffer = readBuffer(input);
  const rows = sheetRowsFromBuffer(buffer, fileType);
  if (!rows) return null;

  const headerIndex = findHeaderRow(rows);
  if (headerIndex < 0) return { fileType, recognizedFields: {}, records: [], rowErrors: [], usedTemplate: false };

  const headers = rows[headerIndex].map((header) => String(header || "").trim());
  const normalized = headers.map(normalizeHeader);
  const { columns, recognizedFields } = detectColumns(headers);
  const usedTemplate = TEMPLATE_HEADERS.every((header) => normalized.includes(normalizeHeader(header)));
  if (!columns.importerName && !columns.productName) {
    throw Object.assign(new Error("未识别到进口商或产品字段：推荐下载《海关数据导入模板》按模板列填写后导入，或使用中英文标准表头"), { status: 400, data: { usedTemplate: false } });
  }

  const dataRows = rows
    .slice(headerIndex + 1)
    .filter((row) => row.some((cellValue) => String(cellValue || "").trim()))
    .slice(0, MAX_ROWS);

  const records = [];
  const rowErrors = [];
  let skipped = 0;
  dataRows.forEach((row, index) => {
    const rowNumber = headerIndex + index + 2;
    const importer = cell(row, columns, "importerName");
    if (!importer) {
      skipped += 1;
      if (rowErrors.length < 20) rowErrors.push({ row: rowNumber, level: "skipped", message: "进口商名称为空，该行已跳过" });
      return;
    }
    const record = normalizeRecord(row, columns);
    const dateValue = cell(row, columns, "transactionDate");
    if (dateValue && !/^\d{4}[-/年]\d{1,2}[-/月]\d{1,2}/.test(dateValue) && rowErrors.length < 20) {
      rowErrors.push({ row: rowNumber, level: "warning", message: `交易日期建议 YYYY-MM-DD 格式（当前：${dateValue}），已按原文保留` });
    }
    records.push(record);
  });

  return {
    fileType,
    recognizedFields,
    records,
    usedTemplate,
    rowErrors,
    skippedRows: skipped
  };
}
