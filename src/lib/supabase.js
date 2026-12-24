import { createClient } from '@supabase/supabase-js';
import backupSeed from '../data/backupSeed.json';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const STORAGE_PREFIX = 'edulead_local_db_v1_';
const DEFAULT_ACADEMIC_YEAR = '2025/2026';
const YEAR_SCOPED_TABLES = new Set([
  'students',
  'leads_recap',
  'unregistered_students',
  'activity_reports',
  'referral_monitoring',
  'team_notes',
  'receipt_requests',
]);

function normalizeRows(tableName, rows) {
  if (!YEAR_SCOPED_TABLES.has(tableName)) return rows;
  return rows.map((row) =>
    row.academic_year ? row : { ...row, academic_year: DEFAULT_ACADEMIC_YEAR }
  );
}

function isBrowser() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

const memoryStore = {};

function loadTable(tableName) {
  if (memoryStore[tableName]) {
    return memoryStore[tableName];
  }
  const rawSeed = Array.isArray(backupSeed[tableName])
    ? JSON.parse(JSON.stringify(backupSeed[tableName]))
    : [];
  const seedRows = normalizeRows(tableName, rawSeed);

  if (isBrowser()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX + tableName);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && (parsed.length > 0 || seedRows.length === 0)) {
          memoryStore[tableName] = normalizeRows(tableName, parsed);
          return memoryStore[tableName];
        }
      }
      window.localStorage.setItem(STORAGE_PREFIX + tableName, JSON.stringify(seedRows));
    } catch (e) {
      // Quota or private browsing fallback to memoryStore
    }
  }

  memoryStore[tableName] = seedRows;
  return memoryStore[tableName];
}

function saveTable(tableName, rows) {
  memoryStore[tableName] = rows;
  if (isBrowser()) {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + tableName, JSON.stringify(rows));
    } catch (e) {
      // Ignore storage quota errors; in-memory store stays updated
    }
  }
}

export function resetLocalDatabaseToSeed() {
  Object.keys(backupSeed).forEach((table) => {
    const seedRows = JSON.parse(JSON.stringify(backupSeed[table] || []));
    saveTable(table, seedRows);
  });
}

export function isUsingLocalFallback() {
  return useLocalFallback;
}

export function getSupabaseHost() {
  return supabaseUrl || '';
}

export function exportLocalDatabase() {
  const tables = {};
  Object.keys(backupSeed).forEach((table) => {
    tables[table] = loadTable(table);
  });
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

export function importLocalDatabase(payload) {
  const tablesObj = payload?.tables || payload;
  if (!tablesObj || typeof tablesObj !== 'object') {
    return { success: false, error: 'Format file backup tidak valid.' };
  }
  const knownTables = Object.keys(backupSeed);
  let importedCount = 0;
  let totalRows = 0;
  knownTables.forEach((table) => {
    if (Array.isArray(tablesObj[table])) {
      const normalized = normalizeRows(table, tablesObj[table]);
      saveTable(table, normalized);
      importedCount++;
      totalRows += normalized.length;
    }
  });
  if (importedCount === 0) {
    return { success: false, error: 'Tidak ditemukan tabel data yang valid di dalam file.' };
  }
  return { success: true, importedCount, totalRows };
}

const TABLE_COLUMNS = {
  system_users: ['id', 'name', 'email', 'password', 'role', 'is_active', 'created_at'],
  students: ['id', 'nama', 'telepon', 'asal_sekolah', 'tanggal_daftar', 'status_pembayaran', 'pic_staff', 'nominal_pembayaran', 'catatan', 'program_interest', 'priority_level', 'priority_score', 'status_current', 'created_at', 'arrival_status', 'academic_year', 'is_assigned'],
  leads_recap: ['id', 'student_name', 'school', 'phone', 'program', 'note', 'staff_id', 'staff_name', 'created_at', 'status', 'referral', 'arrival_status', 'referred_by', 'academic_year'],
  unregistered_students: ['id', 'student_name', 'school', 'phone', 'program', 'referral', 'staff_id', 'staff_name', 'created_at', 'notes', 'academic_year'],
  activity_reports: ['id', 'staff_id', 'staff_name', 'report_date', 'leads_followed_up', 'leads_responded', 'leads_converted', 'response_notes', 'follow_up_actions', 'obstacles', 'next_day_plan', 'created_at', 'updated_at', 'responded_leads_details', 'academic_year'],
  referral_monitoring: ['id', 'lead_id', 'student_name', 'school', 'program', 'activity_date', 'student_response', 'staff_action', 'pic_staff', 'created_at', 'notes', 'academic_year'],
  team_notes: ['id', 'title', 'content', 'author_id', 'author_name', 'created_at', 'updated_at', 'note_date', 'academic_year'],
  activities: ['id', 'student_id', 'user_name', 'action_type', 'status_before', 'status_after', 'notes', 'created_at'],
  login_logs: ['id', 'user_id', 'user_name', 'email', 'role', 'device_info', 'login_date', 'login_time', 'created_at'],
  chat_messages: ['id', 'sender_id', 'sender_name', 'sender_role', 'recipient_id', 'recipient_name', 'message', 'is_read', 'created_at'],
  app_settings: ['key', 'value', 'updated_at'],
  receipt_requests: ['id', 'student_id', 'student_name', 'school', 'phone', 'staff_id', 'staff_name', 'receipt_no', 'payment_type', 'nominal', 'issued_date', 'status', 'assigned_by', 'assigned_at', 'academic_year', 'created_at'],
};

function sanitizeRowsForCloud(tableName, rows) {
  const allowed = TABLE_COLUMNS[tableName];
  if (!allowed) return rows;
  return rows.map((row) => {
    const clean = {};
    allowed.forEach((col) => {
      if (row[col] !== undefined) clean[col] = row[col];
    });
    return clean;
  });
}

export async function uploadLocalDatabaseToCloud(staffTargetsByYear = null) {
  if (!realSupabase) {
    return { success: false, error: 'Konfigurasi Supabase Cloud belum tersedia.' };
  }
  const order = [
    'system_users',
    'students',
    'leads_recap',
    'unregistered_students',
    'activity_reports',
    'referral_monitoring',
    'team_notes',
    'activities',
    'login_logs',
    'chat_messages',
  ];

  let totalRows = 0;
  try {
    for (const table of order) {
      const rows = sanitizeRowsForCloud(table, normalizeRows(table, loadTable(table)));
      if (!rows.length) continue;

      const CHUNK = 500;
      if (table === 'login_logs') {
        const numericRows = rows.filter((r) => /^\d+$/.test(String(r.id || '')));
        const newLocalRows = rows
          .filter((r) => !/^\d+$/.test(String(r.id || '')))
          .map(({ id, ...rest }) => rest);

        for (let i = 0; i < numericRows.length; i += CHUNK) {
          const chunk = numericRows.slice(i, i + CHUNK);
          const { error } = await realSupabase.from('login_logs').upsert(chunk, { onConflict: 'id' });
          if (error) return { success: false, error: `Gagal upload login_logs: ${error.message}` };
          totalRows += chunk.length;
        }
        for (let i = 0; i < newLocalRows.length; i += CHUNK) {
          const chunk = newLocalRows.slice(i, i + CHUNK);
          const { error } = await realSupabase.from('login_logs').insert(chunk);
          if (error) return { success: false, error: `Gagal upload login_logs: ${error.message}` };
          totalRows += chunk.length;
        }
        continue;
      }

      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        const { error } = await realSupabase
          .from(table)
          .upsert(chunk, { onConflict: 'id' });
        if (error) {
          return { success: false, error: `Gagal upload ${table}: ${error.message}` };
        }
        totalRows += chunk.length;
      }
    }

    if (staffTargetsByYear) {
      await realSupabase
        .from('app_settings')
        .upsert({
          key: 'staffTargetsByYear',
          value: staffTargetsByYear,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'key' });
    }

    return { success: true, totalRows };
  } catch (err) {
    return { success: false, error: err?.message || 'Gagal mengunggah ke Cloud Supabase.' };
  }
}

function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function matchIlike(val, pattern) {
  if (val === null || val === undefined) return false;
  const str = String(val).toLowerCase();
  const pat = String(pattern).toLowerCase();
  if (pat.startsWith('%') && pat.endsWith('%')) {
    return str.includes(pat.slice(1, -1));
  }
  if (pat.startsWith('%')) {
    return str.endsWith(pat.slice(1));
  }
  if (pat.endsWith('%')) {
    return str.startsWith(pat.slice(0, -1));
  }
  return str === pat;
}

function evaluateSingleCondition(row, condStr) {
  // e.g. "program.eq.N/A" or "program.is.null" or "program.eq." or "sender_id.eq.123"
  const firstDot = condStr.indexOf('.');
  if (firstDot === -1) return true;
  const col = condStr.slice(0, firstDot);
  const rest = condStr.slice(firstDot + 1);
  const secondDot = rest.indexOf('.');
  if (secondDot === -1) return true;
  const op = rest.slice(0, secondDot);
  const rawVal = rest.slice(secondDot + 1);

  const cell = row[col];
  if (op === 'eq') {
    return String(cell ?? '') === rawVal;
  }
  if (op === 'neq') {
    return String(cell ?? '') !== rawVal;
  }
  if (op === 'is') {
    if (rawVal === 'null') return cell === null || cell === undefined;
    if (rawVal === 'true') return cell === true;
    if (rawVal === 'false') return cell === false;
  }
  if (op === 'ilike') {
    return matchIlike(cell, rawVal);
  }
  return false;
}

function evaluateOrExpression(row, expr) {
  // Handles:
  // 1) "program.eq.N/A,program.is.null,program.eq."
  // 2) "and(sender_id.eq.X,recipient_id.eq.Y),and(sender_id.eq.Y,recipient_id.eq.X)"
  const topParts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      topParts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) topParts.push(current.trim());

  return topParts.some((part) => {
    if (part.startsWith('and(') && part.endsWith(')')) {
      const inner = part.slice(4, -1);
      const subParts = inner.split(',').map((s) => s.trim());
      return subParts.every((sp) => evaluateSingleCondition(row, sp));
    }
    return evaluateSingleCondition(row, part);
  });
}

class LocalQueryBuilder {
  constructor(tableName) {
    this.tableName = tableName;
    this.operation = 'select'; // 'select' | 'insert' | 'update' | 'delete'
    this.selectColumns = '*';
    this.selectOptions = {};
    this.payload = null;
    this.filters = [];
    this.orders = [];
    this.rangeBounds = null;
    this.limitCount = null;
    this.returnSingle = false;
    this.returnMaybeSingle = false;
    this.chainedSelect = false;
  }

  select(columns = '*', options = {}) {
    if (this.operation === 'select') {
      this.selectColumns = columns;
      this.selectOptions = options || {};
    } else {
      this.chainedSelect = true;
      this.selectColumns = columns;
    }
    return this;
  }

  insert(rows) {
    this.operation = 'insert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  upsert(rows, options = {}) {
    this.operation = 'upsert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.upsertOptions = options;
    return this;
  }

  update(updates) {
    this.operation = 'update';
    this.payload = updates;
    return this;
  }

  delete() {
    this.operation = 'delete';
    return this;
  }

  eq(col, val) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  neq(col, val) {
    this.filters.push((row) => row[col] !== val);
    return this;
  }

  ilike(col, pattern) {
    this.filters.push((row) => matchIlike(row[col], pattern));
    return this;
  }

  in(col, values) {
    const set = new Set(values || []);
    this.filters.push((row) => set.has(row[col]));
    return this;
  }

  is(col, val) {
    this.filters.push((row) => {
      if (val === null) return row[col] === null || row[col] === undefined;
      return row[col] === val;
    });
    return this;
  }

  gte(col, val) {
    this.filters.push((row) => {
      const cell = row[col];
      if (cell === null || cell === undefined) return true;
      return String(cell) >= String(val);
    });
    return this;
  }

  or(expr) {
    this.filters.push((row) => evaluateOrExpression(row, expr));
    return this;
  }

  order(col, { ascending = true } = {}) {
    this.orders.push({ col, ascending });
    return this;
  }

  range(from, to) {
    this.rangeBounds = { from, to };
    return this;
  }

  limit(n) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.returnSingle = true;
    return this;
  }

  maybeSingle() {
    this.returnMaybeSingle = true;
    return this;
  }

  _applyFilters(rows) {
    if (this.filters.length === 0) return [...rows];
    return rows.filter((row) => this.filters.every((fn) => fn(row)));
  }

  _applyOrders(rows) {
    if (this.orders.length === 0) return rows;
    return [...rows].sort((a, b) => {
      for (const { col, ascending } of this.orders) {
        const va = a[col];
        const vb = b[col];
        if (va === vb) continue;
        if (va === null || va === undefined) return ascending ? 1 : -1;
        if (vb === null || vb === undefined) return ascending ? -1 : 1;
        const cmp = va < vb ? -1 : 1;
        return ascending ? cmp : -cmp;
      }
      return 0;
    });
  }

  _execute() {
    const tableRows = loadTable(this.tableName);

    if (this.operation === 'upsert') {
      const conflictCol = this.upsertOptions?.onConflict || 'id';
      const nowIso = new Date().toISOString();
      const upserted = [];
      for (const item of this.payload) {
        const keyVal = item[conflictCol];
        const idx = keyVal !== undefined && keyVal !== null
          ? tableRows.findIndex((r) => r[conflictCol] === keyVal)
          : -1;
        const row = {
          ...(idx >= 0 ? tableRows[idx] : { created_at: nowIso }),
          ...item,
          updated_at: nowIso,
        };
        if (idx >= 0) {
          tableRows[idx] = row;
        } else {
          tableRows.push(row);
        }
        upserted.push(row);
      }
      saveTable(this.tableName, tableRows);
      if (this.returnSingle) return { data: upserted[0] || null, error: null };
      return { data: upserted, error: null };
    }

    if (this.operation === 'insert') {
      const nowIso = new Date().toISOString();
      const inserted = [];

      for (const item of this.payload) {
        if (this.tableName === 'system_users' && item.email) {
          const dup = tableRows.find(
            (u) => u.email?.toLowerCase() === item.email.trim().toLowerCase()
          );
          if (dup) {
            return {
              data: null,
              error: { code: '23505', message: 'Email sudah terdaftar di sistem!' },
            };
          }
        }

        const newRow = {
          id: item.id || generateUUID(),
          created_at: item.created_at || nowIso,
          ...(this.tableName === 'system_users' ? { is_active: true } : {}),
          ...(this.tableName === 'leads_recap'
            ? {
                status: item.status || 'Belum Dihubungi',
                arrival_status: item.arrival_status || 'BELUM KONFIRMASI',
              }
            : {}),
          ...(this.tableName === 'students'
            ? {
                arrival_status: item.arrival_status || 'BELUM KONFIRMASI',
              }
            : {}),
          ...(this.tableName === 'login_logs'
            ? {
                login_date: item.login_date || nowIso.split('T')[0],
                login_time: item.login_time || nowIso.split('T')[1].slice(0, 8),
              }
            : {}),
          ...(YEAR_SCOPED_TABLES.has(this.tableName)
            ? { academic_year: item.academic_year || DEFAULT_ACADEMIC_YEAR }
            : {}),
          ...item,
        };
        tableRows.push(newRow);
        inserted.push(newRow);
      }

      saveTable(this.tableName, tableRows);

      if (this.returnSingle) {
        return { data: inserted[0] || null, error: null };
      }
      return { data: inserted, error: null };
    }

    if (this.operation === 'update') {
      const matched = this._applyFilters(tableRows);
      const matchedIds = new Set(matched.map((r) => r.id));
      const updatedRows = [];

      const nextRows = tableRows.map((row) => {
        const isMatch = matchedIds.size > 0
          ? matchedIds.has(row.id)
          : this.filters.every((fn) => fn(row));
        if (isMatch) {
          const hasUpdatedAt = ['activity_reports', 'team_notes', 'app_settings'].includes(this.tableName);
          const updated = {
            ...row,
            ...this.payload,
            ...(hasUpdatedAt ? { updated_at: new Date().toISOString() } : {}),
          };
          updatedRows.push(updated);
          return updated;
        }
        return row;
      });

      saveTable(this.tableName, nextRows);

      if (this.returnSingle) {
        return { data: updatedRows[0] || null, error: null };
      }
      return { data: updatedRows, error: null };
    }

    if (this.operation === 'delete') {
      const remaining = tableRows.filter((row) => !this.filters.every((fn) => fn(row)));
      saveTable(this.tableName, remaining);
      return { data: null, error: null };
    }

    // SELECT operation
    let result = this._applyFilters(tableRows);
    const totalCount = result.length;

    if (this.selectOptions?.head) {
      return {
        data: null,
        count: this.selectOptions?.count ? totalCount : null,
        error: null,
      };
    }

    result = this._applyOrders(result);

    if (this.rangeBounds) {
      result = result.slice(this.rangeBounds.from, this.rangeBounds.to + 1);
    } else if (this.limitCount !== null) {
      result = result.slice(0, this.limitCount);
    }

    // Join system_users(name) for activity_reports if requested
    if (this.tableName === 'activity_reports' && String(this.selectColumns).includes('system_users')) {
      const users = loadTable('system_users');
      const userMap = new Map(users.map((u) => [u.id, u]));
      result = result.map((r) => ({
        ...r,
        system_users: userMap.get(r.staff_id)
          ? { name: userMap.get(r.staff_id).name }
          : { name: r.staff_name },
      }));
    }

    if (this.returnMaybeSingle) {
      return { data: result[0] || null, error: null };
    }
    if (this.returnSingle) {
      if (result.length === 0) {
        return { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
      }
      return { data: result[0], error: null };
    }

    return {
      data: result,
      ...(this.selectOptions?.count ? { count: totalCount } : {}),
      error: null,
    };
  }

  then(resolve, reject) {
    try {
      const res = this._execute();
      return Promise.resolve(res).then(resolve, reject);
    } catch (err) {
      return Promise.resolve({ data: null, error: { message: err.message } }).then(resolve, reject);
    }
  }
}

// Create real Supabase client if credentials exist
const realSupabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: { flowType: 'implicit' },
      })
    : null;

// Track whether remote Supabase project is paused/unreachable
// Note: gudnpkaddwmhgpruouri.supabase.co is currently paused (NXDOMAIN),
// so we default to offline/local mode for that paused host or when fetch fails.
let useLocalFallback =
  !realSupabase ||
  !supabaseUrl ||
  supabaseUrl.includes('gudnpkaddwmhgpruouri.supabase.co');

class HybridQueryBuilder {
  constructor(tableName) {
    this.tableName = tableName;
    this.localBuilder = new LocalQueryBuilder(tableName);
    this.ops = [];
  }

  _record(method, args) {
    this.ops.push({ method, args });
    this.localBuilder[method](...args);
    return this;
  }

  select(...args) { return this._record('select', args); }
  insert(...args) { return this._record('insert', args); }
  upsert(...args) { return this._record('upsert', args); }
  update(...args) { return this._record('update', args); }
  delete(...args) { return this._record('delete', args); }
  eq(...args) { return this._record('eq', args); }
  neq(...args) { return this._record('neq', args); }
  ilike(...args) { return this._record('ilike', args); }
  in(...args) { return this._record('in', args); }
  is(...args) { return this._record('is', args); }
  gte(...args) { return this._record('gte', args); }
  or(...args) { return this._record('or', args); }
  order(...args) { return this._record('order', args); }
  range(...args) { return this._record('range', args); }
  limit(...args) { return this._record('limit', args); }
  single(...args) { return this._record('single', args); }
  maybeSingle(...args) { return this._record('maybeSingle', args); }

  async _run() {
    if (useLocalFallback) {
      return this.localBuilder._execute();
    }

    try {
      let query = realSupabase.from(this.tableName);
      for (const op of this.ops) {
        query = query[op.method](...op.args);
      }
      const res = await query;
      if (
        res?.error &&
        (String(res.error.message || '').includes('Failed to fetch') ||
          String(res.error.message || '').includes('fetch failed') ||
          String(res.error.message || '').includes('NetworkError'))
      ) {
        console.warn('⚠️ Supabase cloud tidak dapat dijangkau, beralih ke database lokal backup.');
        useLocalFallback = true;
        return this.localBuilder._execute();
      }
      return res;
    } catch (err) {
      console.warn('⚠️ Koneksi Supabase gagal, beralih ke database lokal backup:', err?.message);
      useLocalFallback = true;
      return this.localBuilder._execute();
    }
  }

  then(resolve, reject) {
    return this._run().then(resolve, reject);
  }
}

export const supabase = {
  from(tableName) {
    return new HybridQueryBuilder(tableName);
  },
  channel(name) {
    if (!useLocalFallback && realSupabase) {
      return realSupabase.channel(name);
    }
    const dummyChannel = {
      name,
      on() {
        return dummyChannel;
      },
      subscribe() {
        return dummyChannel;
      },
    };
    return dummyChannel;
  },
  removeChannel(channel) {
    if (!useLocalFallback && realSupabase && channel) {
      try {
        return realSupabase.removeChannel(channel);
      } catch (e) {
        return Promise.resolve();
      }
    }
    return Promise.resolve();
  },
};
