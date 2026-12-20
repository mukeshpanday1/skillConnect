import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import { config } from '../config.js';

const models = new Map();
const tables = new Map();
let writeQueue = Promise.resolve();
let initialized = false;

const clone = (value) => {
  if (value instanceof Date) return new Date(value);
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  return value;
};

const dateMarker = '__skillconnect_excel_date__';
const nullMarker = '__skillconnect_excel_null__';
const jsonPrefix = 'json:';
const textPrefix = 'text:';
const dateFields = new Set([
  'createdAt',
  'updatedAt',
  'expiresAt',
  'availableAt',
  'scheduledFor',
  'startedAt',
  'endedAt',
  'cancelledAt',
  'paidAt',
  'processedAt',
  'providerLocationAt',
  'submittedAt',
  'reviewedAt',
  'readAt',
]);

function encodeNested(value) {
  if (value instanceof Date) return { [dateMarker]: value.toISOString() };
  if (Array.isArray(value)) return value.map(encodeNested);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encodeNested(item)]));
  return value;
}

function decodeNested(value) {
  if (Array.isArray(value)) return value.map(decodeNested);
  if (value && typeof value === 'object') {
    if (Object.keys(value).length === 1 && typeof value[dateMarker] === 'string') return new Date(value[dateMarker]);
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeNested(item)]));
  }
  return value;
}

function encodeCell(value) {
  if (value === null) return nullMarker;
  if (value === undefined) return undefined;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    if (value.startsWith(nullMarker) || value.startsWith(jsonPrefix) || value.startsWith(textPrefix)) return `${textPrefix}${value}`;
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) return `${jsonPrefix}${JSON.stringify(value)}`;
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return `${jsonPrefix}${JSON.stringify(encodeNested(value))}`;
}

function decodeCell(value, field) {
  if (typeof value === 'string' && value.startsWith(textPrefix)) return value.slice(textPrefix.length);
  if (value === nullMarker) return null;
  if (typeof value === 'string' && value.startsWith(jsonPrefix)) return decodeNested(JSON.parse(value.slice(jsonPrefix.length)));
  if (dateFields.has(field) && value !== undefined && value !== null) {
    const date = typeof value === 'number' ? new Date(Date.UTC(1899, 11, 30) + value * 86400000) : new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(`Invalid date value in Excel column "${field}"`);
    return date;
  }
  return value;
}

function excelColumn(index) {
  let column = '';
  for (let value = index; value > 0; value = Math.floor((value - 1) / 26)) {
    column = String.fromCharCode(((value - 1) % 26) + 65) + column;
  }
  return column;
}

function getPathValues(value, parts) {
  if (!parts.length) return [value];
  if (value == null) return [undefined];
  const [part, ...rest] = parts;
  if (Array.isArray(value)) {
    if (/^\d+$/.test(part)) return getPathValues(value[Number(part)], rest);
    return value.flatMap((item) => getPathValues(item, parts));
  }
  return getPathValues(value[part], rest);
}

function sameValue(left, right) {
  if (left instanceof Date || right instanceof Date) {
    const a = left instanceof Date ? left.getTime() : new Date(left).getTime();
    const b = right instanceof Date ? right.getTime() : new Date(right).getTime();
    return a === b;
  }
  if (left && typeof left === 'object' && '_id' in left) left = left._id;
  if (right && typeof right === 'object' && '_id' in right) right = right._id;
  return String(left) === String(right);
}

function compare(value, expected) {
  if (expected instanceof RegExp) {
    return value != null && expected.test(String(value));
  }
  if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
    for (const [operator, operand] of Object.entries(expected)) {
      if (operator === '$exists' && (value !== undefined) !== operand) return false;
      if (operator === '$in' && !operand.some((item) => compare(value, item))) return false;
      if (operator === '$nin' && operand.some((item) => compare(value, item))) return false;
      if (operator === '$ne' && compare(value, operand)) return false;
      if (operator === '$eq' && !compare(value, operand)) return false;
      if (operator === '$gt' && !(value > operand)) return false;
      if (operator === '$gte' && !(value >= operand)) return false;
      if (operator === '$lt' && !(value < operand)) return false;
      if (operator === '$lte' && !(value <= operand)) return false;
    }
    return true;
  }
  if (Array.isArray(value) && !Array.isArray(expected)) return value.some((item) => compare(item, expected));
  if (value == null || expected == null) return value == null && expected == null;
  return sameValue(value, expected);
}

function matches(document, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((part) => matches(document, part));
    if (key === '$and') return expected.every((part) => matches(document, part));
    if (key.startsWith('$')) throw new Error(`Unsupported Excel filter operator: ${key}`);
    return getPathValues(document, key.split('.')).some((value) => compare(value, expected));
  });
}

function getPath(value, pathName) {
  return pathName.split('.').reduce((result, part) => result?.[part], value);
}

function setPath(value, pathName, next) {
  const parts = pathName.split('.');
  const last = parts.pop();
  const parent = parts.reduce((result, part) => {
    if (result[part] == null || typeof result[part] !== 'object') result[part] = {};
    return result[part];
  }, value);
  parent[last] = clone(next);
}

function project(document, selection, hidden = []) {
  const result = clone(document);
  if (!selection) {
    for (const key of hidden) delete result[key];
    return result;
  }
  const fields = selection.split(/\s+/).filter(Boolean);
  const included = fields.filter((field) => !field.startsWith('-') && !field.startsWith('+'));
  const excluded = fields.filter((field) => field.startsWith('-')).map((field) => field.slice(1));
  const explicitlyIncludedHidden = new Set(fields.filter((field) => field.startsWith('+')).map((field) => field.slice(1)));
  if (included.length) {
    const selected = { _id: result._id };
    for (const field of included) {
      const value = getPath(result, field);
      if (value !== undefined) setPath(selected, field, value);
    }
    for (const field of explicitlyIncludedHidden) {
      const value = getPath(result, field);
      if (value !== undefined) setPath(selected, field, value);
    }
    return selected;
  }
  for (const field of excluded) {
    const parts = field.split('.');
    const last = parts.pop();
    const parent = parts.reduce((target, part) => target?.[part], result);
    if (parent) delete parent[last];
  }
  for (const field of hidden) {
    if (!explicitlyIncludedHidden.has(field)) delete result[field];
  }
  return result;
}

function asId(value) {
  return value && typeof value === 'object' && '_id' in value ? value._id : value;
}

function applyUpdate(document, update) {
  const operations = Object.keys(update).some((key) => key.startsWith('$')) ? update : { $set: update };
  for (const [field, value] of Object.entries(operations.$set || {})) setPath(document, field, value);
  for (const [field, value] of Object.entries(operations.$inc || {})) {
    setPath(document, field, Number(getPath(document, field) || 0) + Number(value));
  }
  for (const [field, value] of Object.entries(operations.$addToSet || {})) {
    const current = getPath(document, field) || [];
    const additions = value && Array.isArray(value.$each) ? value.$each : [value];
    for (const item of additions) if (!current.some((existing) => sameValue(existing, item))) current.push(clone(item));
    setPath(document, field, current);
  }
  for (const [field, value] of Object.entries(operations.$pull || {})) {
    const current = getPath(document, field) || [];
    setPath(document, field, current.filter((item) => !compare(item, value)));
  }
  for (const field of Object.keys(operations.$unset || {})) {
    const parts = field.split('.');
    const last = parts.pop();
    const parent = parts.reduce((target, part) => target?.[part], document);
    if (parent) delete parent[last];
  }
  return document;
}

const xmlEscape = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

function parseXml(xml, handlers) {
  const parser = new SaxesParser({ xmlns: false });
  for (const [event, handler] of Object.entries(handlers)) {
    parser.on(event, event === 'closetag' ? (tag) => handler(typeof tag === 'string' ? tag : tag.name) : handler);
  }
  parser.on('error', (error) => { throw error; });
  parser.write(xml).close();
}

function parseRelationships(xml) {
  const relationships = new Map();
  parseXml(xml, {
    opentag(tag) {
      if (tag.name === 'Relationship') relationships.set(tag.attributes.Id, tag.attributes.Target);
    },
  });
  return relationships;
}

function parseWorkbookSheets(xml) {
  const sheets = [];
  parseXml(xml, {
    opentag(tag) {
      if (tag.name === 'sheet') sheets.push({ name: tag.attributes.name, relationshipId: tag.attributes['r:id'] });
    },
  });
  return sheets;
}

function parseSharedStrings(xml) {
  const strings = [];
  let insideString = false;
  let insideText = false;
  let value = '';
  parseXml(xml, {
    opentag(tag) {
      if (tag.name === 'si') {
        insideString = true;
        value = '';
      } else if (insideString && tag.name === 't') {
        insideText = true;
      }
    },
    text(text) {
      if (insideString && insideText) value += text;
    },
    closetag(name) {
      if (name === 't') insideText = false;
      if (name === 'si') {
        strings.push(value);
        insideString = false;
      }
    },
  });
  return strings;
}

function columnIndex(reference) {
  const letters = /^([A-Z]+)/i.exec(reference)?.[1]?.toUpperCase();
  if (!letters) throw new Error(`Invalid Excel cell reference "${reference}"`);
  let result = 0;
  for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
  return result - 1;
}

function parseWorksheet(xml, sharedStrings) {
  const rows = [];
  let currentRow = null;
  let currentCell = null;
  let captureTag = null;
  parseXml(xml, {
    opentag(tag) {
      if (tag.name === 'row') {
        currentRow = { index: Number(tag.attributes.r) || rows.length + 1, values: [] };
      } else if (tag.name === 'c' && currentRow) {
        currentCell = {
          column: columnIndex(tag.attributes.r),
          type: tag.attributes.t || '',
          raw: '',
        };
      } else if (currentCell && (tag.name === 'v' || tag.name === 't')) {
        captureTag = tag.name;
      }
    },
    text(text) {
      if (captureTag && currentCell) currentCell.raw += text;
    },
    closetag(name) {
      if ((name === 'v' || name === 't') && captureTag === name) {
        captureTag = null;
      } else if (name === 'c' && currentCell && currentRow) {
        let value;
        if (currentCell.type === 's') value = sharedStrings[Number(currentCell.raw)] ?? '';
        else if (currentCell.type === 'b') value = currentCell.raw === '1';
        else if (currentCell.type === 'inlineStr' || currentCell.type === 'str' || currentCell.type === 'e') value = currentCell.raw;
        else if (currentCell.raw !== '') {
          const number = Number(currentCell.raw);
          value = Number.isNaN(number) ? currentCell.raw : number;
        }
        currentRow.values[currentCell.column] = value;
        currentCell = null;
      } else if (name === 'row' && currentRow) {
        rows.push(currentRow);
        currentRow = null;
      }
    },
  });
  return rows.sort((left, right) => left.index - right.index).map((row) => row.values);
}

function parseXlsx(bytes) {
  const files = unzipSync(bytes);
  const workbookXml = files['xl/workbook.xml'];
  const relationshipsXml = files['xl/_rels/workbook.xml.rels'];
  if (!workbookXml || !relationshipsXml) throw new Error('Excel file is missing workbook metadata');
  const relationships = parseRelationships(strFromU8(relationshipsXml));
  const sharedStrings = files['xl/sharedStrings.xml'] ? parseSharedStrings(strFromU8(files['xl/sharedStrings.xml'])) : [];
  const sheets = new Map();
  for (const sheet of parseWorkbookSheets(strFromU8(workbookXml))) {
    const target = relationships.get(sheet.relationshipId);
    if (!target) throw new Error(`Excel workbook has no worksheet relationship for "${sheet.name}"`);
    const worksheetPath = target.startsWith('/') ? target.slice(1) : path.posix.normalize(path.posix.join('xl', target));
    const worksheet = files[worksheetPath];
    if (!worksheet) throw new Error(`Excel workbook worksheet "${sheet.name}" is missing`);
    sheets.set(sheet.name, parseWorksheet(strFromU8(worksheet), sharedStrings));
  }
  return sheets;
}

function cellXml(reference, value) {
  if (value === undefined) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${reference}" t="n"><v>${value}</v></c>`;
  if (typeof value === 'boolean') return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`;
  return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function worksheetXml(rows, columnCount) {
  const lastColumn = excelColumn(columnCount);
  const xmlRows = rows.map((row, index) => {
    const number = index + 1;
    const cells = row.map((value, column) => cellXml(`${excelColumn(column + 1)}${number}`, value)).join('');
    return `<row r="${number}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastColumn}${rows.length}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>${xmlRows}</sheetData><autoFilter ref="A1:${lastColumn}1"/></worksheet>`;
}

function createWorkbook() {
  const sheets = [...tables];
  const files = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([name], index) => `<sheet name="${xmlEscape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}</Relationships>`),
  };
  for (const [index, [name, records]] of sheets.entries()) {
    const fields = [...new Set(records.flatMap((record) => Object.keys(record).filter((key) => key !== '_id')))].sort();
    const headers = ['_id', ...fields];
    const rows = [headers, ...records.map((record) => headers.map((field) => encodeCell(record[field])))];
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheetXml(rows, headers.length));
  }
  return zipSync(files, { level: 6 });
}

async function writeWorkbook() {
  const file = config.excelFile;
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  await fs.writeFile(temporary, createWorkbook());
  await fs.rename(temporary, file);
}

export async function initializeExcelStore() {
  if (initialized) return;
  let workbookSheets = new Map();
  try {
    workbookSheets = parseXlsx(new Uint8Array(await fs.readFile(config.excelFile)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Cannot read Excel data file ${config.excelFile}: ${error.message}`, { cause: error });
  }

  const sheetNames = new Set([...models.keys(), ...workbookSheets.keys()]);
  for (const name of sheetNames) {
    const rows = [];
    const sheetRows = workbookSheets.get(name);
    if (sheetRows?.length) {
      const headers = sheetRows[0].map((value) => String(value ?? ''));
      for (const row of sheetRows.slice(1)) {
        const document = {};
        headers.forEach((field, column) => {
          const value = row[column];
          if (field && value !== undefined) document[field] = field === '_id' ? String(value) : decodeCell(value, field);
        });
        if (document._id) rows.push(document);
      }
    }
    tables.set(name, rows);
  }
  initialized = true;
  if (!(await fileExists(config.excelFile))) await persist();
}

async function fileExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function persist() {
  const operation = writeQueue.catch(() => {}).then(writeWorkbook);
  writeQueue = operation;
  return operation;
}

function makeDocument(model, values, original = values, applyDefaults = true) {
  const document = clone(values);
  if (applyDefaults) {
    for (const [key, value] of Object.entries(model.defaults || {})) {
      if (document[key] === undefined) document[key] = typeof value === 'function' ? value() : clone(value);
    }
  }
  if (!document._id) document._id = crypto.randomBytes(12).toString('hex');
  if (!document.createdAt) document.createdAt = new Date();
  if (!document.updatedAt) document.updatedAt = new Date();
  Object.defineProperties(document, {
    __original: { configurable: true, enumerable: false, value: clone(original), writable: true },
    save: { enumerable: false, value: async function save() { return model.saveDocument(this); } },
    deleteOne: { enumerable: false, value: async function deleteOne() { return model.deleteOne({ _id: this._id }); } },
    toObject: { enumerable: false, value: function toObject() { return clone(this); } },
    populate: { enumerable: false, value: async function populate(paths, selection) { await populateDocuments(model, [this], paths, selection); return this; } },
  });
  return document;
}

async function populateDocuments(model, documents, paths, selection) {
  for (const request of String(paths).split(/\s+/).filter(Boolean)) {
    const [field, ...selected] = request.split(' ');
    const modelName = model.refs?.[field];
    if (!modelName || !models.has(modelName)) continue;
    const refModel = models.get(modelName);
    const select = selected.join(' ') || selection;
    for (const document of documents) {
      const original = getPath(document, field);
      if (original == null) continue;
      if (Array.isArray(original)) {
        const populated = [];
        for (const item of original) {
          const found = refModel.rows().find((row) => sameValue(row._id, asId(item)));
          if (found) populated.push(makeDocument(refModel, project(found, select, refModel.hidden), found, false));
        }
        setPath(document, field, populated);
      } else {
        const found = refModel.rows().find((row) => sameValue(row._id, asId(original)));
        setPath(document, field, found ? makeDocument(refModel, project(found, select, refModel.hidden), found, false) : null);
      }
    }
  }
}

class ExcelQuery {
  constructor(model, filter, single = false) {
    this.model = model;
    this.filter = filter;
    this.single = single;
    this.sortSpec = null;
    this.maxResults = null;
    this.offset = 0;
    this.selection = null;
    this.populateSpec = [];
  }

  sort(spec) { this.sortSpec = spec; return this; }
  limit(count) { this.maxResults = Number(count); return this; }
  skip(count) { this.offset = Math.max(0, Number(count) || 0); return this; }
  select(selection) { this.selection = selection; return this; }
  populate(paths, selection) { this.populateSpec.push([paths, selection]); return this; }

  async exec() {
    let rows = this.model.rows().filter((row) => matches(row, this.filter)).map((row) => ({ row: clone(row), original: row }));
    if (this.sortSpec) {
      const entries = Object.entries(this.sortSpec);
      rows.sort((left, right) => {
        for (const [field, direction] of entries) {
          const a = getPath(left.row, field);
          const b = getPath(right.row, field);
          if (a == null && b != null) return direction < 0 ? 1 : -1;
          if (a != null && b == null) return direction < 0 ? -1 : 1;
          if (a < b) return -1 * direction;
          if (a > b) return direction;
        }
        return 0;
      });
    }
    if (this.offset) rows = rows.slice(this.offset);
    if (this.maxResults != null) rows = rows.slice(0, this.maxResults);
    rows = rows.map(({ row, original }) => makeDocument(this.model, project(row, this.selection, this.model.hidden), original, false));
    for (const [paths, selection] of this.populateSpec) await populateDocuments(this.model, rows, paths, selection);
    return this.single ? rows[0] || null : rows;
  }

  then(resolve, reject) { return this.exec().then(resolve, reject); }
}

function createModel(name, { defaults = {}, refs = {}, hidden = [] } = {}) {
  const model = {
    name,
    defaults,
    refs,
    hidden,
    rows: () => {
      if (!initialized) throw new Error('Excel store is not initialized');
      return tables.get(name);
    },
    find: (filter = {}) => new ExcelQuery(model, filter),
    findOne: (filter = {}) => new ExcelQuery(model, filter, true),
    findById: (id) => new ExcelQuery(model, { _id: String(id) }, true),
    exists: async (filter = {}) => {
      const found = model.rows().find((row) => matches(row, filter));
      return found ? { _id: found._id } : null;
    },
    countDocuments: async (filter = {}) => model.rows().filter((row) => matches(row, filter)).length,
    create: async (values) => {
      const document = makeDocument(model, values);
      await model.saveDocument(document, true);
      return document;
    },
    saveDocument: async (document, inserting = false) => {
      const rows = model.rows();
      const serializable = { ...clone(document.__original || {}), ...clone(document) };
      for (const [field, refName] of Object.entries(model.refs)) {
        if (serializable[field] && typeof serializable[field] === 'object') serializable[field] = asId(serializable[field]);
      }
      serializable.updatedAt = new Date();
      const index = rows.findIndex((row) => sameValue(row._id, serializable._id));
      if (index < 0) {
        if (!inserting) throw new Error(`${name} record ${serializable._id} no longer exists`);
        rows.push(serializable);
      } else {
        rows[index] = serializable;
      }
      document.updatedAt = serializable.updatedAt;
      document.__original = clone(serializable);
      await persist();
      return document;
    },
    updateOne: async (filter, update) => updateManyInternal(model, filter, update, true),
    updateMany: async (filter, update) => updateManyInternal(model, filter, update, false),
    findOneAndUpdate: (filter, update, options = {}) => new UpdateQuery(model, filter, update, options),
    deleteOne: async (filter) => deleteInternal(model, filter, true),
    deleteMany: async (filter) => deleteInternal(model, filter, false),
  };
  models.set(name, model);
  return model;
}

async function updateManyInternal(model, filter, update, single) {
  const rows = model.rows();
  let matchedCount = 0;
  let modifiedCount = 0;
  for (const row of rows) {
    if (!matches(row, filter)) continue;
    matchedCount += 1;
    applyUpdate(row, update);
    row.updatedAt = new Date();
    modifiedCount += 1;
    if (single) break;
  }
  if (modifiedCount) await persist();
  return { acknowledged: true, matchedCount, modifiedCount };
}

async function deleteInternal(model, filter, single) {
  const rows = model.rows();
  let deletedCount = 0;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (!matches(rows[index], filter)) continue;
    rows.splice(index, 1);
    deletedCount += 1;
    if (single) break;
  }
  if (deletedCount) await persist();
  return { acknowledged: true, deletedCount };
}

class UpdateQuery {
  constructor(model, filter, update, options) {
    this.model = model;
    this.filter = filter;
    this.update = update;
    this.options = options;
    this.populateSpec = [];
  }

  populate(paths, selection) { this.populateSpec.push([paths, selection]); return this; }

  async exec() {
    let row = this.model.rows().find((entry) => matches(entry, this.filter));
    if (!row && this.options.upsert) {
      const base = Object.fromEntries(Object.entries(this.filter).filter(([key]) => !key.startsWith('$') && !(this.filter[key] && typeof this.filter[key] === 'object' && Object.keys(this.filter[key]).some((op) => op.startsWith('$')))));
      row = clone(base);
      applyUpdate(row, this.update);
      const document = makeDocument(this.model, row);
      await this.model.saveDocument(document, true);
      row = this.model.rows().find((entry) => sameValue(entry._id, document._id));
    } else if (row) {
      applyUpdate(row, this.update);
      row.updatedAt = new Date();
      await persist();
    }
    if (!row) return null;
    const document = makeDocument(this.model, row, row, false);
    for (const [paths, selection] of this.populateSpec) await populateDocuments(this.model, [document], paths, selection);
    return document;
  }

  then(resolve, reject) { return this.exec().then(resolve, reject); }
}

export function isValidObjectId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

export function newObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

export { createModel };
