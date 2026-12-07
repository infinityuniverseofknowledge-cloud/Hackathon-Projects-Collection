(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CSVGuard = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_LIMITS = Object.freeze({
    maxChars: 1_048_576,
    maxRows: 20_000,
    maxColumns: 200,
    maxFieldChars: 65_536
  });

  function parseCSV(input, limits = {}) {
    if (typeof input !== "string") throw new TypeError("CSV input must be text.");
    const cap = { ...DEFAULT_LIMITS, ...limits };
    if (!Number.isSafeInteger(cap.maxChars) || cap.maxChars < 1 || cap.maxChars > DEFAULT_LIMITS.maxChars) throw new RangeError("Invalid maximum input size.");
    if (input.length > cap.maxChars) throw new RangeError(`Input exceeds ${cap.maxChars} characters.`);
    if (!Number.isSafeInteger(cap.maxRows) || cap.maxRows < 1 || !Number.isSafeInteger(cap.maxColumns) || cap.maxColumns < 1 || !Number.isSafeInteger(cap.maxFieldChars) || cap.maxFieldChars < 1) {
      throw new RangeError("Parser limits must be positive integers.");
    }

    let text = input.charCodeAt(0) === 0xFEFF ? input.slice(1) : input;
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    let closedQuote = false;
    let rowTouched = false;

    function append(char) {
      field += char;
      if (field.length > cap.maxFieldChars) throw new RangeError(`A field exceeds ${cap.maxFieldChars} characters.`);
    }
    function finishField() {
      if (row.length >= cap.maxColumns) throw new RangeError(`A row exceeds ${cap.maxColumns} columns.`);
      row.push(field);
      field = "";
      closedQuote = false;
    }
    function finishRow() {
      finishField();
      if (rows.length >= cap.maxRows) throw new RangeError(`Input exceeds ${cap.maxRows} rows.`);
      rows.push(row);
      row = [];
      rowTouched = false;
    }

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { append('"'); i += 1; }
          else { inQuotes = false; closedQuote = true; }
        } else append(ch);
        continue;
      }
      if (closedQuote) {
        if (ch === ",") { finishField(); rowTouched = true; }
        else if (ch === "\n" || ch === "\r") {
          if (ch === "\r" && text[i + 1] === "\n") i += 1;
          finishRow();
        } else {
          throw new SyntaxError(`Unexpected character after closing quote at character ${i + 1}.`);
        }
        continue;
      }
      if (ch === '"') {
        if (field.length !== 0) throw new SyntaxError(`Quote inside an unquoted field at character ${i + 1}.`);
        inQuotes = true;
        rowTouched = true;
      } else if (ch === ",") {
        finishField();
        rowTouched = true;
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i += 1;
        finishRow();
      } else {
        append(ch);
        rowTouched = true;
      }
    }
    if (inQuotes) throw new SyntaxError("Unclosed quoted field at end of input.");
    if (rowTouched || field.length > 0 || row.length > 0 || closedQuote) finishRow();
    return rows;
  }

  function columnName(index) {
    let n = index + 1;
    let result = "";
    while (n > 0) {
      const remainder = (n - 1) % 26;
      result = String.fromCharCode(65 + remainder) + result;
      n = Math.floor((n - 1) / 26);
    }
    return result;
  }

  function inspectCSV(rows) {
    const issues = [];
    if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row))) throw new TypeError("Expected parsed CSV rows.");
    if (rows.length === 0) return { headers: [], dataRows: 0, columns: 0, issues, counts: { error: 0, warning: 0, review: 0 } };

    const headers = rows[0];
    const headerIndexes = new Map();
    headers.forEach((header, index) => {
      const normalized = header.trim().toLocaleLowerCase();
      if (!normalized) issues.push({ severity: "warning", code: "blank-header", row: 1, column: columnName(index), message: `Header ${columnName(index)} is blank.` });
      else if (headerIndexes.has(normalized)) issues.push({ severity: "warning", code: "duplicate-header", row: 1, column: columnName(index), message: `Header duplicates column ${columnName(headerIndexes.get(normalized))}.` });
      else headerIndexes.set(normalized, index);
    });

    rows.forEach((cells, rowIndex) => {
      const rowNumber = rowIndex + 1;
      if (cells.every((cell) => cell.trim() === "")) {
        issues.push({ severity: "warning", code: "empty-row", row: rowNumber, column: "", message: `Row ${rowNumber} is empty.` });
      }
      if (rowIndex > 0 && cells.length !== headers.length) {
        issues.push({ severity: "error", code: "column-count", row: rowNumber, column: "", message: `Row ${rowNumber} has ${cells.length} columns; expected ${headers.length}.` });
      }
      cells.forEach((cell, columnIndex) => {
        if (/^[\s\u0000-\u0020\u007f-\u009f\uFEFF]*[=+\-@]/.test(cell)) {
          const col = columnName(columnIndex);
          issues.push({ severity: "review", code: "formula-prefix", row: rowNumber, column: col, message: `Cell ${col}${rowNumber} starts with a formula-like character; review before sharing or opening in spreadsheet software.` });
        }
        if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(cell)) {
          issues.push({ severity: "warning", code: "control-character", row: rowNumber, column: columnName(columnIndex), message: `Cell ${columnName(columnIndex)}${rowNumber} contains a control character.` });
        }
      });
    });
    const counts = { error: 0, warning: 0, review: 0 };
    issues.forEach((issue) => { counts[issue.severity] += 1; });
    return { headers: headers.slice(), dataRows: Math.max(0, rows.length - 1), columns: headers.length, issues, counts };
  }

  return { DEFAULT_LIMITS, parseCSV, inspectCSV };
});
