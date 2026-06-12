/**
 * Expense & Budget Visualizer — js/app.js
 *
 * All modules are structured as IIFE closures assigned to const variables.
 * No ES module exports — the file is loaded as a plain script (defer) in index.html.
 */

// ---------------------------------------------------------------------------
// StorageModule — read / write / reset localStorage
// Requirements: 7.1, 7.4
// ---------------------------------------------------------------------------
const StorageModule = (() => {
  const KEYS = {
    transactions: 'ebv_transactions',
    budgets:      'ebv_budgets',
    categories:   'ebv_categories',
  };

  /**
   * Read and JSON-parse a localStorage key.
   * Returns the parsed value, or null if the key is absent or parsing fails.
   *
   * @param {string} key
   * @returns {*|null}
   */
  function load(key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return null;
      return JSON.parse(raw);
    } catch (_e) {
      return null;
    }
  }

  /**
   * JSON-stringify `data` and write it to localStorage under `key`.
   * All writes are wrapped in try/catch so QuotaExceededError and similar
   * failures are surfaced as { ok: false, error } rather than thrown.
   *
   * @param {string} key
   * @param {*} data
   * @returns {{ ok: true } | { ok: false, error: Error }}
   */
  function save(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e };
    }
  }

  /**
   * Remove all three app-owned localStorage keys.
   */
  function clear() {
    localStorage.removeItem(KEYS.transactions);
    localStorage.removeItem(KEYS.budgets);
    localStorage.removeItem(KEYS.categories);
  }

  return { load, save, clear, KEYS };
})();

// ---------------------------------------------------------------------------
// StateModule — in-memory application state; initialise from storage on load
// Requirements: 7.2, 7.3, 4.5
// ---------------------------------------------------------------------------
const StateModule = (() => {
  const DEFAULT_CATEGORIES = [
    { name: 'Food',          isDefault: true },
    { name: 'Transport',     isDefault: true },
    { name: 'Housing',       isDefault: true },
    { name: 'Entertainment', isDefault: true },
    { name: 'Health',        isDefault: true },
    { name: 'Education',     isDefault: true },
    { name: 'Other',         isDefault: true },
  ];

  /**
   * Derive the current calendar month as a "YYYY-MM" string.
   * @returns {string}
   */
  function currentYearMonth() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  /** Private state object — single source of truth for the running app. */
  let state = {
    transactions:   [],
    budgets:        {},
    categories:     [],
    selectedMonth:  currentYearMonth(),
    sortOption:     'date-desc',
    filterCategory: 'all',
    filterType:     'all',
  };

  /**
   * Notifications queued during init (before UIModule is ready).
   * UIModule should call StateModule.drainNotifications() on startup to
   * display any messages that were generated before the DOM was ready.
   *
   * Each entry: { type: 'error' | 'info' | 'warning', message: string }
   */
  let pendingNotifications = [];

  /**
   * Reset state to its clean defaults and re-seed categories.
   * Does NOT touch localStorage — callers are responsible for clearing first.
   */
  function _resetToDefaults() {
    state.transactions   = [];
    state.budgets        = {};
    state.categories     = DEFAULT_CATEGORIES.map(c => ({ ...c }));
    state.selectedMonth  = currentYearMonth();
    state.sortOption     = 'date-desc';
    state.filterCategory = 'all';
    state.filterType     = 'all';
  }

  /**
   * Initialise in-memory state from localStorage.
   *
   * Strategy:
   *  1. Attempt to load each key via StorageModule.load (returns null on failure).
   *  2. StorageModule.load() already returns null on JSON.parse failure, but we
   *     also guard against corrupted-but-valid-JSON that doesn't match expected
   *     shapes (e.g. a plain string stored where an array is expected).
   *  3. If any key signals corruption (StorageModule itself catches the parse
   *     error and returns null while the raw item is non-null), we treat the
   *     whole store as corrupted: clear all keys, seed defaults, queue a
   *     notification.
   *  4. If a key is simply absent (raw item is null), that is a fresh start for
   *     that key — not corruption.
   */
  function init() {
    const rawTransactions = localStorage.getItem(StorageModule.KEYS.transactions);
    const rawBudgets      = localStorage.getItem(StorageModule.KEYS.budgets);
    const rawCategories   = localStorage.getItem(StorageModule.KEYS.categories);

    // Detect corruption: StorageModule.load returns null both for "key absent"
    // and for "parse failure". We distinguish them by checking whether the raw
    // value is non-null (meaning the key exists but couldn't be parsed).
    const transactionsParsed = StorageModule.load(StorageModule.KEYS.transactions);
    const budgetsParsed      = StorageModule.load(StorageModule.KEYS.budgets);
    const categoriesParsed   = StorageModule.load(StorageModule.KEYS.categories);

    const transactionsCorrupted = rawTransactions !== null && transactionsParsed === null;
    const budgetsCorrupted      = rawBudgets      !== null && budgetsParsed      === null;
    const categoriesCorrupted   = rawCategories   !== null && categoriesParsed   === null;

    if (transactionsCorrupted || budgetsCorrupted || categoriesCorrupted) {
      // Wipe everything, seed defaults, notify user.
      StorageModule.clear();
      _resetToDefaults();
      pendingNotifications.push({
        type:    'error',
        message: 'Your previous data could not be loaded and has been reset.',
      });
      return;
    }

    // --- Transactions ---
    if (Array.isArray(transactionsParsed)) {
      state.transactions = transactionsParsed;
    } else {
      state.transactions = [];
    }

    // --- Budgets ---
    if (budgetsParsed !== null && typeof budgetsParsed === 'object' && !Array.isArray(budgetsParsed)) {
      state.budgets = budgetsParsed;
    } else {
      state.budgets = {};
    }

    // --- Categories ---
    if (Array.isArray(categoriesParsed) && categoriesParsed.length > 0) {
      state.categories = categoriesParsed;
    } else {
      // Absent or empty — seed defaults and persist them.
      state.categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
      StorageModule.save(StorageModule.KEYS.categories, state.categories);
    }

    // --- UI control defaults ---
    state.selectedMonth  = currentYearMonth();
    state.sortOption     = 'date-desc';
    state.filterCategory = 'all';
    state.filterType     = 'all';
  }

  /**
   * Return the live state reference.
   * Callers should not replace the reference; mutate the object in place or
   * use the domain modules (TransactionModule, BudgetModule, etc.).
   *
   * @returns {object}
   */
  function getState() {
    return state;
  }

  /**
   * Consume and return any notifications that were queued during init.
   * After this call the internal queue is emptied.
   *
   * @returns {{ type: string, message: string }[]}
   */
  function drainNotifications() {
    const queued = pendingNotifications.slice();
    pendingNotifications = [];
    return queued;
  }

  return { init, getState, drainNotifications, DEFAULT_CATEGORIES };
})();

// ---------------------------------------------------------------------------
// TransactionModule — add / delete / validate transactions
// Requirements: 1.1, 1.2, 1.3, 1.6
// ---------------------------------------------------------------------------
const TransactionModule = (() => {
  /**
   * Returns today's date as a "YYYY-MM-DD" string (local time).
   * @returns {string}
   */
  function todayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Pure validation — no side effects.
   *
   * Rules:
   *  - description: string, 1–100 chars
   *  - amount: numeric (not NaN, not Infinity), > 0
   *  - category: non-empty string
   *  - type: exactly "income" or "expense"
   *  - date: non-empty string, not in the future (compared as YYYY-MM-DD)
   *
   * @param {{ description, amount, category, type, date }} fields
   * @returns {{ valid: boolean, errors: Object.<string, string> }}
   */
  function validate(fields) {
    const errors = {};

    // description
    const desc = fields.description;
    if (typeof desc !== 'string' || desc.trim().length === 0) {
      errors.description = 'Description is required.';
    } else if (desc.trim().length > 100) {
      errors.description = 'Description must be 100 characters or fewer.';
    }

    // amount
    const rawAmount = fields.amount;
    const parsedAmount = typeof rawAmount === 'number' ? rawAmount : parseFloat(rawAmount);
    if (rawAmount === '' || rawAmount === null || rawAmount === undefined) {
      errors.amount = 'Amount is required.';
    } else if (isNaN(parsedAmount) || !isFinite(parsedAmount)) {
      errors.amount = 'Amount must be a valid number.';
    } else if (parsedAmount <= 0) {
      errors.amount = 'Amount must be greater than zero.';
    }

    // category
    const cat = fields.category;
    if (typeof cat !== 'string' || cat.trim().length === 0) {
      errors.category = 'Category is required.';
    }

    // type
    const type = fields.type;
    if (type !== 'income' && type !== 'expense') {
      errors.type = 'Type must be "income" or "expense".';
    }

    // date
    const date = fields.date;
    if (typeof date !== 'string' || date.trim().length === 0) {
      errors.date = 'Date is required.';
    } else if (date.trim() > todayString()) {
      errors.date = 'Date cannot be in the future.';
    }

    return { valid: Object.keys(errors).length === 0, errors };
  }

  /**
   * Add a new transaction.
   *
   * 1. Validates `fields`; returns `{ ok: false, errors }` if invalid.
   * 2. Generates a UUID, builds the transaction object, pushes to state.
   * 3. Persists via StorageModule.save; on failure rolls back the push and
   *    returns `{ ok: false, errors: { _storage: '...' } }`.
   * 4. On success returns `{ ok: true, transaction }`.
   *
   * @param {{ description, amount, category, type, date }} fields
   * @returns {{ ok: boolean, transaction?: object, errors?: object }}
   */
  function add(fields) {
    const { valid, errors } = validate(fields);
    if (!valid) {
      return { ok: false, errors };
    }

    const state = StateModule.getState();

    const transaction = {
      id:          crypto.randomUUID(),
      description: fields.description.trim(),
      amount:      parseFloat(fields.amount),
      category:    fields.category.trim(),
      type:        fields.type,
      date:        fields.date.trim(),
    };

    state.transactions.push(transaction);

    const saveResult = StorageModule.save('ebv_transactions', state.transactions);
    if (!saveResult.ok) {
      // Rollback — remove the transaction we just pushed.
      state.transactions.pop();
      return { ok: false, errors: { _storage: 'Could not save transaction' } };
    }

    return { ok: true, transaction };
  }

  /**
   * Delete a transaction by id.
   *
   * 1. Finds the transaction index; returns `{ ok: false, error }` if absent.
   * 2. Splices it from state, persists via StorageModule.save.
   * 3. On save failure re-inserts the transaction at its original index (rollback)
   *    and returns `{ ok: false, error: 'Could not save changes' }`.
   * 4. On success returns `{ ok: true }`.
   *
   * @param {string} id
   * @returns {{ ok: boolean, error?: string }}
   */
  function deleteTransaction(id) {
    const state = StateModule.getState();
    const index = state.transactions.findIndex(t => t.id === id);

    if (index === -1) {
      return { ok: false, error: 'Transaction not found' };
    }

    const [removed] = state.transactions.splice(index, 1);

    const saveResult = StorageModule.save('ebv_transactions', state.transactions);
    if (!saveResult.ok) {
      // Rollback — re-insert at original position.
      state.transactions.splice(index, 0, removed);
      return { ok: false, error: 'Could not save changes' };
    }

    return { ok: true };
  }

  return { validate, add, delete: deleteTransaction };
})();

// ---------------------------------------------------------------------------
// BudgetModule — set / get / validate budgets
// Requirements: 2.1, 2.2, 2.4
// ---------------------------------------------------------------------------
const BudgetModule = (() => {
  /**
   * Validate a budget amount.
   *
   * Rules:
   *  - Must not be an empty string
   *  - Must be numeric (not NaN, not Infinity, not -Infinity)
   *  - Must be greater than zero (zero and negative are rejected)
   *
   * @param {*} amount
   * @returns {{ valid: true } | { valid: false, error: string }}
   */
  function validate(amount) {
    if (amount === '' || amount === null || amount === undefined) {
      return { valid: false, error: 'Budget amount is required.' };
    }

    const parsed = typeof amount === 'number' ? amount : parseFloat(amount);

    if (isNaN(parsed)) {
      return { valid: false, error: 'Budget amount must be a valid number.' };
    }

    if (!isFinite(parsed)) {
      return { valid: false, error: 'Budget amount must be a finite number.' };
    }

    if (parsed <= 0) {
      return { valid: false, error: 'Budget amount must be greater than zero.' };
    }

    return { valid: true };
  }

  /**
   * Set (upsert) a budget for a given month + category.
   *
   * 1. Validates `amount`; returns `{ ok: false, error }` if invalid.
   * 2. Upserts into `state.budgets[yearMonth][category]`.
   * 3. Persists via StorageModule.save('ebv_budgets', state.budgets).
   * 4. Returns `{ ok: true }` on success.
   *
   * @param {string} yearMonth  "YYYY-MM"
   * @param {string} category   Category name
   * @param {*}      amount     Budget amount (number or numeric string)
   * @returns {{ ok: true } | { ok: false, error: string }}
   */
  function set(yearMonth, category, amount) {
    const validation = validate(amount);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    const state = StateModule.getState();

    if (!state.budgets[yearMonth]) {
      state.budgets[yearMonth] = {};
    }

    const parsed = typeof amount === 'number' ? amount : parseFloat(amount);
    state.budgets[yearMonth][category] = parsed;

    const saveResult = StorageModule.save('ebv_budgets', state.budgets);
    if (!saveResult.ok) {
      // Rollback: remove the value we just set
      delete state.budgets[yearMonth][category];
      if (Object.keys(state.budgets[yearMonth]).length === 0) {
        delete state.budgets[yearMonth];
      }
      return { ok: false, error: 'Could not save budget.' };
    }

    return { ok: true };
  }

  /**
   * Get the stored budget amount for a given month + category.
   *
   * @param {string} yearMonth  "YYYY-MM"
   * @param {string} category   Category name
   * @returns {number|undefined}
   */
  function get(yearMonth, category) {
    const state = StateModule.getState();
    return state.budgets?.[yearMonth]?.[category];
  }

  /**
   * Get all budgets for a given month.
   *
   * @param {string} yearMonth  "YYYY-MM"
   * @returns {{ [category: string]: number }}
   */
  function getAll(yearMonth) {
    const state = StateModule.getState();
    return state.budgets?.[yearMonth] ?? {};
  }

  return { validate, set, get, getAll };
})();

// ---------------------------------------------------------------------------
// CategoryModule — add / delete / validate categories
// Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
// ---------------------------------------------------------------------------
const CategoryModule = (() => {
  const DEFAULT_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Entertainment', 'Health', 'Education', 'Other',
  ];

  /**
   * Validate a proposed new category name against the current category list.
   *
   * Rules:
   *  - Must not be empty (after trimming)
   *  - Must be 50 characters or fewer
   *  - Must not match any existing category name case-insensitively
   *
   * @param {string} name
   * @returns {{ valid: boolean, error: string }}
   */
  function validate(name) {
    if (typeof name !== 'string' || name.trim().length === 0) {
      return { valid: false, error: 'Category name is required.' };
    }

    if (name.trim().length > 50) {
      return { valid: false, error: 'Category name must be 50 characters or fewer.' };
    }

    const state = StateModule.getState();
    const nameLower = name.trim().toLowerCase();
    const duplicate = state.categories.some(
      c => c.name.toLowerCase() === nameLower
    );

    if (duplicate) {
      return { valid: false, error: 'A category with that name already exists.' };
    }

    return { valid: true, error: '' };
  }

  /**
   * Add a new custom category.
   *
   * 1. Calls validate(name); returns { ok: false, error } if invalid.
   * 2. Pushes { name: trimmedName, isDefault: false } to state.categories.
   * 3. Persists via StorageModule.save('ebv_categories', state.categories).
   * 4. On save failure, rolls back the push and returns { ok: false, error }.
   * 5. On success returns { ok: true, category }.
   *
   * @param {string} name
   * @returns {{ ok: true, category: object } | { ok: false, error: string }}
   */
  function add(name) {
    const { valid, error } = validate(name);
    if (!valid) {
      return { ok: false, error };
    }

    const state = StateModule.getState();
    const category = { name: name.trim(), isDefault: false };

    state.categories.push(category);

    const saveResult = StorageModule.save('ebv_categories', state.categories);
    if (!saveResult.ok) {
      // Rollback — remove the category we just pushed.
      state.categories.pop();
      return { ok: false, error: 'Could not save category.' };
    }

    return { ok: true, category };
  }

  /**
   * Delete a category by name.
   *
   * Behaviour:
   *  - If category not found: return { ok: false, error: 'Category not found.' }
   *  - If category isDefault === true: return { ok: false, error: 'Default categories cannot be deleted.' }
   *  - If category has associated transactions AND confirmed !== true:
   *      return { requiresConfirmation: true, affectedCount: N }
   *  - If confirmed === true (or no associated transactions):
   *      remove category from state.categories, remove all transactions with
   *      that category from state.transactions, save both keys,
   *      return { ok: true }
   *
   * @param {string} name
   * @param {boolean} [confirmed=false]
   * @returns {object}
   */
  function deleteCategory(name, confirmed = false) {
    const state = StateModule.getState();

    const categoryIndex = state.categories.findIndex(
      c => c.name.toLowerCase() === name.trim().toLowerCase()
    );

    if (categoryIndex === -1) {
      return { ok: false, error: 'Category not found.' };
    }

    const category = state.categories[categoryIndex];

    if (category.isDefault === true) {
      return { ok: false, error: 'Default categories cannot be deleted.' };
    }

    // Count associated transactions (case-insensitive match on category name)
    const nameLower = name.trim().toLowerCase();
    const affectedTransactions = state.transactions.filter(
      t => t.category.toLowerCase() === nameLower
    );
    const affectedCount = affectedTransactions.length;

    if (affectedCount > 0 && confirmed !== true) {
      return { requiresConfirmation: true, affectedCount };
    }

    // Proceed with deletion: remove category and its transactions from state
    state.categories.splice(categoryIndex, 1);
    state.transactions = state.transactions.filter(
      t => t.category.toLowerCase() !== nameLower
    );

    // Persist both keys
    const categorySave = StorageModule.save('ebv_categories', state.categories);
    const transactionSave = StorageModule.save('ebv_transactions', state.transactions);

    if (!categorySave.ok || !transactionSave.ok) {
      // Rollback — re-insert category and restore transactions
      state.categories.splice(categoryIndex, 0, category);
      state.transactions = [...state.transactions, ...affectedTransactions];
      return { ok: false, error: 'Could not save changes.' };
    }

    return { ok: true };
  }

  /**
   * Return the full list of categories (default + custom).
   *
   * @returns {{ name: string, isDefault: boolean }[]}
   */
  function getAll() {
    return StateModule.getState().categories;
  }

  return { validate, add, delete: deleteCategory, getAll, DEFAULT_CATEGORIES };
})();

// ---------------------------------------------------------------------------
// SummaryModule — compute totals, net balance, per-category breakdowns, month range
// Requirements: 4.1, 4.3, 4.4, 4.6, 1.4
// ---------------------------------------------------------------------------
const SummaryModule = (() => {
  /**
   * Filter an array of transactions to only those whose `date` field starts
   * with the given `yearMonth` string (e.g. "2025-06").
   *
   * Pure function — the original array is never mutated.
   *
   * @param {object[]} transactions
   * @param {string}   yearMonth  "YYYY-MM"
   * @returns {object[]}
   */
  function filterByMonth(transactions, yearMonth) {
    return transactions.filter(t => t.date.startsWith(yearMonth));
  }

  /**
   * Compute summary totals from a transaction array.
   *
   * Returns:
   *  - totalIncome:    sum of `amount` for all transactions with type === 'income'
   *  - totalExpenses:  sum of `amount` for all transactions with type === 'expense'
   *  - netBalance:     totalIncome − totalExpenses (may be negative)
   *
   * Pure function.
   *
   * @param {object[]} transactions
   * @returns {{ totalIncome: number, totalExpenses: number, netBalance: number }}
   */
  function computeTotals(transactions) {
    let totalIncome   = 0;
    let totalExpenses = 0;

    for (const t of transactions) {
      if (t.type === 'income') {
        totalIncome += t.amount;
      } else if (t.type === 'expense') {
        totalExpenses += t.amount;
      }
    }

    return { totalIncome, totalExpenses, netBalance: totalIncome - totalExpenses };
  }

  /**
   * Compute a per-category expense breakdown from a transaction array.
   *
   * Only expense-type transactions are included.
   * Returns one entry per unique category; no duplicates or omissions.
   * Each entry: { category: string, total: number }
   *
   * Pure function.
   *
   * @param {object[]} transactions
   * @returns {{ category: string, total: number }[]}
   */
  function computeCategoryBreakdown(transactions) {
    const map = {};

    for (const t of transactions) {
      if (t.type !== 'expense') continue;
      if (map[t.category] === undefined) {
        map[t.category] = 0;
      }
      map[t.category] += t.amount;
    }

    return Object.entries(map).map(([category, total]) => ({ category, total }));
  }

  /**
   * Derive the current calendar month as a "YYYY-MM" string (local time).
   * @returns {string}
   */
  function _currentYearMonth() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  /**
   * Compute the selectable month range for the month selector.
   *
   * Returns { min: "YYYY-MM", max: "YYYY-MM" } where:
   *  - max is always the current calendar month
   *  - min is the year-month of the earliest transaction's `date`
   *  - If `transactions` is empty, both min and max equal the current calendar month
   *
   * Pure function (with respect to the transactions input; max derives from
   * the current wall-clock time).
   *
   * @param {object[]} transactions
   * @returns {{ min: string, max: string }}
   */
  function computeMonthRange(transactions) {
    const max = _currentYearMonth();

    if (!transactions || transactions.length === 0) {
      return { min: max, max };
    }

    // Find the earliest date by plain ISO-string comparison ("YYYY-MM-DD" sorts correctly lexicographically)
    let earliestDate = transactions[0].date;
    for (let i = 1; i < transactions.length; i++) {
      if (transactions[i].date < earliestDate) {
        earliestDate = transactions[i].date;
      }
    }

    // Extract "YYYY-MM" from "YYYY-MM-DD"
    const min = earliestDate.slice(0, 7);

    return { min, max };
  }

  return { filterByMonth, computeTotals, computeCategoryBreakdown, computeMonthRange };
})();

// ---------------------------------------------------------------------------
// FilterSortModule — pure filter and sort functions for transaction arrays
// Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
// ---------------------------------------------------------------------------
const FilterSortModule = (() => {
  /**
   * Filter a transaction array by category and/or type.
   *
   * Criteria are only applied when they are not "all":
   *  - filterConfig.category: a category name or "all"
   *  - filterConfig.type: "income" | "expense" | "all"
   *
   * The function is pure — the original array is never mutated.
   *
   * @param {object[]} transactions
   * @param {{ category: string, type: string }} filterConfig
   * @returns {object[]}
   */
  function filter(transactions, { category = 'all', type = 'all' } = {}) {
    return transactions.filter(t => {
      const categoryMatch = category === 'all' || t.category === category;
      const typeMatch     = type     === 'all' || t.type     === type;
      return categoryMatch && typeMatch;
    });
  }

  /**
   * Sort a transaction array according to `sortOption`.
   *
   * Supported options:
   *  - "date-desc"     : newest first (ISO string comparison descending)
   *  - "date-asc"      : oldest first (ISO string comparison ascending)
   *  - "amount-desc"   : largest amount first
   *  - "amount-asc"    : smallest amount first
   *  - "category-asc"  : alphabetical by category (A → Z), case-insensitive
   *
   * The function is pure — a shallow copy of the array is sorted and returned;
   * the original array is never mutated.
   *
   * @param {object[]} transactions
   * @param {string}   sortOption
   * @returns {object[]}
   */
  function sort(transactions, sortOption) {
    const copy = transactions.slice();

    switch (sortOption) {
      case 'date-desc':
        copy.sort((a, b) => b.date.localeCompare(a.date));
        break;

      case 'date-asc':
        copy.sort((a, b) => a.date.localeCompare(b.date));
        break;

      case 'amount-desc':
        copy.sort((a, b) => b.amount - a.amount);
        break;

      case 'amount-asc':
        copy.sort((a, b) => a.amount - b.amount);
        break;

      case 'category-asc':
        copy.sort((a, b) =>
          a.category.toLowerCase().localeCompare(b.category.toLowerCase())
        );
        break;

      default:
        // Unknown sort option — return copy in original order
        break;
    }

    return copy;
  }

  /**
   * Compose filter then sort in a single call.
   *
   * @param {object[]} transactions
   * @param {{ category: string, type: string }} filterConfig
   * @param {string}   sortOption
   * @returns {object[]}
   */
  function applyAll(transactions, filterConfig, sortOption) {
    return sort(filter(transactions, filterConfig), sortOption);
  }

  return { filter, sort, applyAll };
})();

// ---------------------------------------------------------------------------
// ChartModule — canvas-based donut chart renderer
// Requirements: 3.1, 3.4, 3.5
// ---------------------------------------------------------------------------
const ChartModule = (() => {
  /**
   * Fixed palette of 8 sage-green colours cycled across chart slices/bars.
   * Colours are drawn left-to-right / slice-by-slice; wraps around when
   * there are more than 8 categories.
   */
  const CHART_COLORS = [
    '#4a7c59', '#6bab8b', '#a8d5ba', '#2d5a3d',
    '#8bc4a0', '#3d7a5a', '#c8e6d4', '#1e3d2b',
  ];

  /**
   * Render a donut chart onto `canvas` using the supplied `data` array.
   *
   * Each data item: { label: string, value: number, color?: string }
   * Colors are auto-assigned from CHART_COLORS if not provided.
   *
   * Edge cases:
   *  - canvas.getContext('2d') returns null  → render error message in parent
   *  - data is empty (or all values are 0)   → draw grey circle + empty message
   *
   * @param {HTMLCanvasElement} canvas
   * @param {{ label: string, value: number, color?: string }[]} data
   */
  function drawDonut(canvas, data) {
    // --- Guard: canvas context unavailable ---
    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      const parent = canvas.parentElement;
      if (parent) {
        const msg = document.createElement('p');
        msg.className = 'chart-error';
        msg.textContent = 'Chart could not be rendered: canvas is not supported in this browser.';
        parent.replaceChild(msg, canvas);
      }
      return;
    }

    const width  = canvas.width;
    const height = canvas.height;
    const cx     = width / 2;

    // Reserve bottom area for legend (~28px per row, min 80px)
    const legendRowHeight = 28;
    const maxLegendRows   = Math.max(data.length, 1);
    const legendHeight    = maxLegendRows * legendRowHeight + 16; // 16px top-padding
    const chartAreaHeight = height - legendHeight;
    const cy              = chartAreaHeight / 2;
    const outerRadius     = Math.min(cx, cy) * 0.85;
    const innerRadius     = outerRadius * 0.55; // donut hole

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // --- Empty state ---
    const total = data.reduce((sum, d) => sum + (d.value > 0 ? d.value : 0), 0);

    if (!data || data.length === 0 || total === 0) {
      // Grey placeholder circle
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#cccccc';
      ctx.fill();

      // Inner circle (donut hole)
      ctx.beginPath();
      ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Empty-state message
      ctx.fillStyle = '#888888';
      ctx.font      = `14px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('No data for this period', cx, chartAreaHeight + legendHeight / 2);
      return;
    }

    // --- Draw slices ---
    let startAngle = -Math.PI / 2; // start at top

    data.forEach((item, index) => {
      if (item.value <= 0) return; // skip zero/negative slices

      const sliceAngle = (item.value / total) * 2 * Math.PI;
      const color      = item.color || CHART_COLORS[index % CHART_COLORS.length];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerRadius, startAngle, startAngle + sliceAngle);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      startAngle += sliceAngle;
    });

    // --- Draw center white circle (donut hole) ---
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // --- Draw legend below the chart area ---
    const swatchSize  = 14;
    const swatchGap   = 8;
    const rowPadLeft  = 16;
    let legendY       = chartAreaHeight + 16;

    ctx.textAlign    = 'left';
    ctx.textBaseline = 'middle';
    ctx.font         = '13px system-ui, sans-serif';

    data.forEach((item, index) => {
      const color      = item.color || CHART_COLORS[index % CHART_COLORS.length];
      const percentage = ((item.value / total) * 100).toFixed(1);

      // Color swatch
      ctx.fillStyle = color;
      ctx.fillRect(rowPadLeft, legendY - swatchSize / 2, swatchSize, swatchSize);

      // Label + percentage
      ctx.fillStyle = '#333333';
      ctx.fillText(
        `${item.label}: ${percentage}%`,
        rowPadLeft + swatchSize + swatchGap,
        legendY,
      );

      legendY += legendRowHeight;
    });
  }

  /**
   * Render a bar chart comparing spent vs. budget per category onto `canvas`.
   *
   * Each data item: { label: string, spent: number, budget: number, color?: string }
   *
   * Algorithm:
   *  1. If data is empty → render hidden/empty state message (Req 3.7)
   *  2. Compute max Y = max(spent, budget) across all groups × 1.1 padding
   *  3. Draw Y-axis grid lines and labels
   *  4. For each category: draw two side-by-side bars
   *     - spent bar: sage green (#4a7c59), turns red (#c0392b) if spent > budget
   *     - budget bar: lighter green/grey (#a8d5ba)
   *  5. Draw X-axis category labels below each group
   *  6. Draw legend (spent colour, budget colour)
   *
   * Requirements: 3.2, 3.4, 3.5, 3.7
   *
   * @param {HTMLCanvasElement} canvas
   * @param {{ label: string, spent: number, budget: number, color?: string }[]} data
   */
  function drawBar(canvas, data) {
    // --- Guard: canvas context unavailable ---
    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      const parent = canvas.parentElement;
      if (parent) {
        const msg = document.createElement('p');
        msg.className = 'chart-error';
        msg.textContent = 'Chart could not be rendered: canvas is not supported in this browser.';
        parent.replaceChild(msg, canvas);
      }
      return;
    }

    const width  = canvas.width;
    const height = canvas.height;

    // Layout constants
    const PADDING_TOP    = 20;
    const PADDING_LEFT   = 55;  // room for Y-axis labels
    const PADDING_RIGHT  = 20;
    const LEGEND_HEIGHT  = 36;
    const X_LABEL_HEIGHT = 40;
    const PADDING_BOTTOM = LEGEND_HEIGHT + X_LABEL_HEIGHT;

    const chartW = width  - PADDING_LEFT - PADDING_RIGHT;
    const chartH = height - PADDING_TOP  - PADDING_BOTTOM;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // --- Empty state (Req 3.7) ---
    if (!data || data.length === 0) {
      ctx.fillStyle    = '#888888';
      ctx.font         = '14px system-ui, sans-serif';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'No budgets set for this month. Set a budget to see the comparison.',
        width / 2,
        height / 2,
      );
      return;
    }

    // --- 1. Compute max Y with 1.1× padding ---
    let maxVal = 0;
    data.forEach(d => {
      if (d.spent  > maxVal) maxVal = d.spent;
      if (d.budget > maxVal) maxVal = d.budget;
    });
    if (maxVal <= 0) maxVal = 1; // avoid division by zero
    const maxY = maxVal * 1.1;

    // --- 2. Draw Y-axis grid lines and labels ---
    const gridLineCount = 5;
    ctx.font         = '11px system-ui, sans-serif';
    ctx.textAlign    = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= gridLineCount; i++) {
      const value  = (maxY / gridLineCount) * i;
      const y      = PADDING_TOP + chartH - (value / maxY) * chartH;

      // Grid line
      ctx.beginPath();
      ctx.moveTo(PADDING_LEFT, y);
      ctx.lineTo(PADDING_LEFT + chartW, y);
      ctx.strokeStyle = i === 0 ? '#cccccc' : '#e8e8e8';
      ctx.lineWidth   = i === 0 ? 1 : 0.5;
      ctx.stroke();

      // Y label (format large numbers compactly)
      let label;
      if (value >= 1_000_000) {
        label = (value / 1_000_000).toFixed(1) + 'M';
      } else if (value >= 1_000) {
        label = (value / 1_000).toFixed(1) + 'K';
      } else {
        label = Math.round(value).toString();
      }
      ctx.fillStyle = '#555555';
      ctx.fillText(label, PADDING_LEFT - 6, y);
    }

    // --- 3. Draw bars ---
    const groupCount  = data.length;
    const groupWidth  = chartW / groupCount;
    const barPadding  = groupWidth * 0.15; // 15% padding per side of group
    const barAreaWidth = groupWidth - barPadding * 2;
    const barGap      = barAreaWidth * 0.05;
    const barWidth    = (barAreaWidth - barGap) / 2;

    const COLOR_SPENT_DEFAULT = '#4a7c59';  // sage green
    const COLOR_SPENT_OVER    = '#c0392b';  // red when over budget
    const COLOR_BUDGET        = '#a8d5ba';  // lighter green/grey

    data.forEach((item, index) => {
      const groupX = PADDING_LEFT + index * groupWidth + barPadding;

      // Spent bar x position (left of the pair)
      const spentX  = groupX;
      // Budget bar x position (right of the pair)
      const budgetX = groupX + barWidth + barGap;

      // Bar heights
      const spentH  = item.spent  > 0 ? (item.spent  / maxY) * chartH : 0;
      const budgetH = item.budget > 0 ? (item.budget / maxY) * chartH : 0;

      // --- Spent bar ---
      const spentColor = item.spent > item.budget ? COLOR_SPENT_OVER : COLOR_SPENT_DEFAULT;
      ctx.fillStyle    = spentColor;
      ctx.fillRect(
        spentX,
        PADDING_TOP + chartH - spentH,
        barWidth,
        spentH,
      );

      // --- Budget bar ---
      ctx.fillStyle = COLOR_BUDGET;
      ctx.fillRect(
        budgetX,
        PADDING_TOP + chartH - budgetH,
        barWidth,
        budgetH,
      );
    });

    // --- 4. Draw X-axis baseline ---
    ctx.beginPath();
    ctx.moveTo(PADDING_LEFT, PADDING_TOP + chartH);
    ctx.lineTo(PADDING_LEFT + chartW, PADDING_TOP + chartH);
    ctx.strokeStyle = '#cccccc';
    ctx.lineWidth   = 1;
    ctx.stroke();

    // --- 5. Draw X-axis category labels ---
    ctx.font         = '11px system-ui, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle    = '#333333';

    data.forEach((item, index) => {
      const groupCenterX = PADDING_LEFT + index * groupWidth + groupWidth / 2;
      const labelY       = PADDING_TOP + chartH + 6;

      // Truncate long labels
      let label = item.label;
      if (label.length > 10) label = label.slice(0, 9) + '…';

      ctx.fillText(label, groupCenterX, labelY);
    });

    // --- 6. Draw legend ---
    const legendY     = height - LEGEND_HEIGHT + 8;
    const swatchSize  = 12;
    const swatchGap   = 6;
    const legendGap   = 20;

    // "Spent" legend entry
    const spentLegendX = width / 2 - legendGap - swatchSize * 2 - 30;
    ctx.fillStyle = COLOR_SPENT_DEFAULT;
    ctx.fillRect(spentLegendX, legendY, swatchSize, swatchSize);
    ctx.fillStyle    = '#333333';
    ctx.font         = '12px system-ui, sans-serif';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Spent', spentLegendX + swatchSize + swatchGap, legendY);

    // "Budget" legend entry
    const budgetLegendX = width / 2 + legendGap;
    ctx.fillStyle = COLOR_BUDGET;
    ctx.fillRect(budgetLegendX, legendY, swatchSize, swatchSize);
    ctx.fillStyle = '#333333';
    ctx.fillText('Budget', budgetLegendX + swatchSize + swatchGap, legendY);
  }

  // ---------------------------------------------------------------------------
  // Debounced window resize handler — re-renders both charts on viewport change
  // Requirements: 8.2
  // ---------------------------------------------------------------------------

  /**
   * Returns a debounced version of `fn` that delays invocation by `wait` ms.
   * Any call within the delay window resets the timer.
   *
   * @param {Function} fn   Function to debounce
   * @param {number}   wait Delay in milliseconds
   * @returns {Function}
   */
  function _debounce(fn, wait) {
    let timerId;
    return function (...args) {
      clearTimeout(timerId);
      timerId = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  /**
   * Re-render both charts with fresh data derived from current application state.
   * Called by the debounced resize listener so charts fit their new container
   * dimensions after a viewport change.
   *
   * This function is intentionally tolerant: if UIModule is not yet initialised
   * (e.g. the resize fires before DOMContentLoaded), it exits silently.
   */
  function _refreshChartsOnResize() {
    // UIModule wires the chart canvases and prepares data — skip if not ready.
    if (typeof UIModule === 'undefined') return;
    if (typeof UIModule.refreshCharts === 'function') {
      UIModule.refreshCharts();
    }
  }

  // Attach listener immediately when this module is evaluated.
  // 150 ms debounce per design spec (§ Chart Resize Handling).
  window.addEventListener('resize', _debounce(_refreshChartsOnResize, 150));

  return { drawDonut, drawBar, CHART_COLORS };
})();

// ---------------------------------------------------------------------------
// UIModule — DOM renderers, event wiring, toast notifications
// Requirements: 1.1–1.6, 2.3, 2.5, 2.6, 3.3, 4.1–4.6, 5.1–5.5, 6.1–6.6,
//               7.2, 7.3, 7.5, 8.4
// ---------------------------------------------------------------------------
const UIModule = (() => {

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /**
   * Format a number as a US-dollar currency string: "$1,234.56"
   * Negative values are rendered as "−$X.XX" (minus sign, not hyphen).
   *
   * @param {number} amount
   * @returns {string}
   */
  function _formatCurrency(amount) {
    const abs = Math.abs(amount);
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return (amount < 0 ? '\u2212$' : '$') + formatted;
  }

  /**
   * Return today's date as a "YYYY-MM-DD" string (local time).
   * @returns {string}
   */
  function _todayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Re-populate the category <select> inside the transaction form and the
   * filter-category <select> in the controls row.  Called after a category
   * is added or deleted so both dropdowns stay in sync.
   */
  function _refreshCategoryDropdowns() {
    const categories = CategoryModule.getAll();

    // --- Transaction form category select ---
    const txCatSelect = document.getElementById('tx-category');
    if (txCatSelect) {
      const prev = txCatSelect.value;
      txCatSelect.innerHTML = '';
      categories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat.name;
        opt.textContent = cat.name;
        txCatSelect.appendChild(opt);
      });
      // Restore previous selection if still valid
      if ([...txCatSelect.options].some(o => o.value === prev)) {
        txCatSelect.value = prev;
      }
    }

    // --- Filter category select ---
    const filterCatSelect = document.getElementById('filter-category-select');
    if (filterCatSelect) {
      const prev = filterCatSelect.value;
      filterCatSelect.innerHTML = '<option value="all">All Categories</option>';
      categories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat.name;
        opt.textContent = cat.name;
        filterCatSelect.appendChild(opt);
      });
      if ([...filterCatSelect.options].some(o => o.value === prev)) {
        filterCatSelect.value = prev;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Task 13.1 — Summary cards & month selector
  // -------------------------------------------------------------------------

  /**
   * Update the three summary cards (income, expenses, net balance) for the
   * currently selected month.
   *
   * Requirements: 1.4, 4.1, 4.3
   */
  function renderSummaryCards() {
    const state    = StateModule.getState();
    const filtered = SummaryModule.filterByMonth(state.transactions, state.selectedMonth);
    const { totalIncome, totalExpenses, netBalance } = SummaryModule.computeTotals(filtered);

    const incomeEl  = document.getElementById('total-income');
    const expEl     = document.getElementById('total-expenses');
    const balanceEl = document.getElementById('net-balance');

    if (incomeEl)  incomeEl.textContent  = _formatCurrency(totalIncome);
    if (expEl)     expEl.textContent     = _formatCurrency(totalExpenses);
    if (balanceEl) {
      balanceEl.textContent = _formatCurrency(netBalance);
      if (netBalance < 0) {
        balanceEl.classList.add('negative');
      } else {
        balanceEl.classList.remove('negative');
      }
    }
  }

  /**
   * Build (or rebuild) the month selector input constrained to the range of
   * existing transactions.
   *
   * Requirements: 4.5, 4.6
   */
  function renderMonthSelector() {
    const state     = StateModule.getState();
    const { min, max } = SummaryModule.computeMonthRange(state.transactions);
    const container = document.getElementById('month-selector-container');
    if (!container) return;

    // Preserve existing element if already rendered to avoid losing focus
    let input = document.getElementById('month-selector');
    if (!input) {
      input = document.createElement('input');
      input.type = 'month';
      input.id   = 'month-selector';
      container.appendChild(input);
    }
    input.min   = min;
    input.max   = max;
    input.value = state.selectedMonth;
  }

  // -------------------------------------------------------------------------
  // Task 13.2 — Budget rows
  // -------------------------------------------------------------------------

  /**
   * Compute the budget status for a single (spent, budget) pair.
   * Extracted as a pure helper so it can also be property-tested (Task 13.3).
   *
   * @param {number} spent
   * @param {number} budget
   * @returns {{ isOver: boolean, overAmount: number, remaining: number, fillPct: number }}
   */
  function computeBudgetStatus(spent, budget) {
    const isOver     = spent > budget;
    const overAmount = isOver ? spent - budget : 0;
    const remaining  = isOver ? 0 : budget - spent;
    const fillPct    = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
    return { isOver, overAmount, remaining, fillPct };
  }

  /**
   * Render a budget row for each category that has a budget set for the
   * selected month.
   *
   * Requirements: 2.3, 2.5, 2.6
   */
  function renderBudgetRows() {
    const state     = StateModule.getState();
    const container = document.getElementById('budget-rows');
    if (!container) return;

    container.innerHTML = '';

    const budgets  = BudgetModule.getAll(state.selectedMonth);
    const catNames = Object.keys(budgets);

    if (catNames.length === 0) {
      const msg = document.createElement('p');
      msg.className   = 'empty-state';
      msg.textContent = 'No budgets set. Add a budget below.';
      container.appendChild(msg);
      return;
    }

    // Pre-compute per-category spending for the selected month
    const monthTxns = SummaryModule.filterByMonth(state.transactions, state.selectedMonth);

    catNames.forEach(category => {
      const budget = budgets[category];
      const spent  = monthTxns
        .filter(t => t.type === 'expense' && t.category === category)
        .reduce((sum, t) => sum + t.amount, 0);

      const { isOver, overAmount, remaining, fillPct } = computeBudgetStatus(spent, budget);

      const row = document.createElement('div');
      row.className = 'budget-row';

      // Category name
      const nameSpan = document.createElement('span');
      nameSpan.className   = 'budget-category-name';
      nameSpan.textContent = category;

      // Budget input
      const budgetInput = document.createElement('input');
      budgetInput.type        = 'number';
      budgetInput.min         = '0.01';
      budgetInput.step        = '0.01';
      budgetInput.value       = budget;
      budgetInput.className   = 'budget-input';
      budgetInput.setAttribute('aria-label', `Budget for ${category}`);
      budgetInput.addEventListener('change', () => {
        const result = BudgetModule.set(state.selectedMonth, category, parseFloat(budgetInput.value));
        if (result.ok) {
          UIModule.refresh();
        } else {
          UIModule.showToast(result.error, 'error');
        }
      });

      // Spent label
      const spentSpan = document.createElement('span');
      spentSpan.className   = 'budget-spent';
      spentSpan.textContent = `Spent: ${_formatCurrency(spent)}`;

      // Remaining / over label
      const statusSpan = document.createElement('span');
      if (isOver) {
        statusSpan.className   = 'budget-over';
        statusSpan.textContent = `\u2212 ${_formatCurrency(overAmount)} over budget`;
        const overLabel = document.createElement('span');
        overLabel.className   = 'over-budget-label';
        overLabel.textContent = 'Over Budget';
        row.appendChild(nameSpan);
        row.appendChild(budgetInput);
        row.appendChild(spentSpan);
        row.appendChild(statusSpan);
        row.appendChild(overLabel);
      } else {
        statusSpan.className   = 'budget-remaining';
        statusSpan.textContent = `+ ${_formatCurrency(remaining)} remaining`;
        row.appendChild(nameSpan);
        row.appendChild(budgetInput);
        row.appendChild(spentSpan);
        row.appendChild(statusSpan);
      }

      // Progress bar
      const track = document.createElement('div');
      track.className = 'progress-bar-track';
      const fill = document.createElement('div');
      fill.className = 'progress-bar-fill' + (isOver ? ' over' : '');
      fill.style.width = fillPct + '%';
      track.appendChild(fill);
      row.appendChild(track);

      container.appendChild(row);
    });
  }

  // -------------------------------------------------------------------------
  // Task 13.4 — Transaction form
  // -------------------------------------------------------------------------

  /**
   * Build the transaction form and inject it into #transaction-form-container.
   * Wires submit handler, inline field errors, and clears errors on input.
   *
   * Requirements: 1.1, 1.2, 1.6
   */
  function _renderTransactionForm() {
    const container = document.getElementById('transaction-form-container');
    if (!container) return;

    const categories = CategoryModule.getAll();

    // Build category options markup
    const catOptions = categories
      .map(c => `<option value="${c.name}">${c.name}</option>`)
      .join('');

    container.innerHTML = `
      <form id="transaction-form" novalidate>
        <div class="form-group">
          <label for="tx-description">Description</label>
          <input type="text" id="tx-description" name="description" maxlength="100" required autocomplete="off" />
          <span class="field-error" id="err-description"></span>
        </div>
        <div class="form-group">
          <label for="tx-amount">Amount</label>
          <input type="number" id="tx-amount" name="amount" min="0.01" step="0.01" required />
          <span class="field-error" id="err-amount"></span>
        </div>
        <div class="form-group">
          <label for="tx-category">Category</label>
          <select id="tx-category" name="category" required>${catOptions}</select>
          <span class="field-error" id="err-category"></span>
        </div>
        <div class="form-group">
          <label>Type</label>
          <div class="radio-group">
            <label class="radio-label"><input type="radio" name="type" value="expense" checked /> Expense</label>
            <label class="radio-label"><input type="radio" name="type" value="income" /> Income</label>
          </div>
          <span class="field-error" id="err-type"></span>
        </div>
        <div class="form-group">
          <label for="tx-date">Date</label>
          <input type="date" id="tx-date" name="date" max="${_todayString()}" required />
          <span class="field-error" id="err-date"></span>
        </div>
        <button type="submit">Add Transaction</button>
      </form>
    `;

    const form = document.getElementById('transaction-form');

    // Clear errors on input
    form.querySelectorAll('input, select').forEach(el => {
      el.addEventListener('input', () => _clearFieldError(el.name));
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      _clearAllFormErrors();

      const data = new FormData(form);
      const fields = {
        description: data.get('description'),
        amount:      data.get('amount'),
        category:    data.get('category'),
        type:        data.get('type'),
        date:        data.get('date'),
      };

      const result = TransactionModule.add(fields);

      if (!result.ok) {
        if (result.errors._storage) {
          UIModule.showToast(result.errors._storage, 'error');
          return;
        }
        Object.entries(result.errors).forEach(([field, msg]) => {
          _setFieldError(field, msg);
        });
        return;
      }

      form.reset();
      // Re-set date max after reset
      const dateInput = document.getElementById('tx-date');
      if (dateInput) dateInput.max = _todayString();
      UIModule.refresh();
    });
  }

  function _setFieldError(fieldName, message) {
    const errEl = document.getElementById(`err-${fieldName}`);
    if (errEl) errEl.textContent = message;
    const fieldEl = document.querySelector(`[name="${fieldName}"]`);
    if (fieldEl) fieldEl.classList.add('has-error');
  }

  function _clearFieldError(fieldName) {
    const errEl = document.getElementById(`err-${fieldName}`);
    if (errEl) errEl.textContent = '';
    const fieldEl = document.querySelector(`[name="${fieldName}"]`);
    if (fieldEl) fieldEl.classList.remove('has-error');
  }

  function _clearAllFormErrors() {
    document.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
    document.querySelectorAll('.has-error').forEach(el => el.classList.remove('has-error'));
  }

  // -------------------------------------------------------------------------
  // Task 13.5 — Transaction list
  // -------------------------------------------------------------------------

  /**
   * Render the filtered+sorted transaction cards for the selected month.
   *
   * Requirements: 1.3, 1.5, 6.6
   */
  function renderTransactionList() {
    const state     = StateModule.getState();
    const container = document.getElementById('transaction-cards');
    if (!container) return;

    container.innerHTML = '';

    // 1. Filter by month, then apply category/type filter + sort
    const monthFiltered = SummaryModule.filterByMonth(state.transactions, state.selectedMonth);
    const displayed     = FilterSortModule.applyAll(
      monthFiltered,
      { category: state.filterCategory, type: state.filterType },
      state.sortOption,
    );

    if (displayed.length === 0) {
      const msg = document.createElement('p');
      msg.className   = 'empty-state';
      msg.textContent = 'No transactions match the selected filters.';
      container.appendChild(msg);
      return;
    }

    displayed.forEach(tx => {
      const card = document.createElement('div');
      card.className = 'transaction-card';
      card.dataset.id = tx.id;

      const amountClass = tx.type === 'income' ? 'tx-income' : 'tx-expense';
      const formattedAmt = _formatCurrency(tx.amount);

      card.innerHTML = `
        <span class="tx-description">${_escapeHtml(tx.description)}</span>
        <span class="tx-amount ${amountClass}">${formattedAmt}</span>
        <span class="tx-category">${_escapeHtml(tx.category)}</span>
        <span class="tx-type">${tx.type === 'income' ? 'Income' : 'Expense'}</span>
        <span class="tx-date">${tx.date}</span>
        <button class="btn-delete" data-id="${tx.id}" aria-label="Delete transaction ${_escapeHtml(tx.description)}">Delete</button>
      `;

      card.querySelector('.btn-delete').addEventListener('click', () => {
        const result = TransactionModule.delete(tx.id);
        if (result.ok) {
          UIModule.refresh();
        } else {
          UIModule.showToast(result.error, 'error');
        }
      });

      container.appendChild(card);
    });
  }

  /**
   * Minimal HTML escape to prevent XSS when inserting user data via innerHTML.
   * @param {string} str
   * @returns {string}
   */
  function _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // -------------------------------------------------------------------------
  // Task 13.6 — Sort and filter controls
  // -------------------------------------------------------------------------

  /**
   * Build the sort/filter controls row and inject into #transaction-controls.
   *
   * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
   */
  function _renderControls() {
    const container = document.getElementById('transaction-controls');
    if (!container) return;

    const state      = StateModule.getState();
    const categories = CategoryModule.getAll();
    const catOptions = categories
      .map(c => `<option value="${c.name}">${_escapeHtml(c.name)}</option>`)
      .join('');

    container.innerHTML = `
      <div class="controls-row">
        <select id="sort-select" aria-label="Sort transactions">
          <option value="date-desc">Date ↓</option>
          <option value="date-asc">Date ↑</option>
          <option value="amount-desc">Amount ↓</option>
          <option value="amount-asc">Amount ↑</option>
          <option value="category-asc">Category A–Z</option>
        </select>
        <select id="filter-category-select" aria-label="Filter by category">
          <option value="all">All Categories</option>
          ${catOptions}
        </select>
        <select id="filter-type-select" aria-label="Filter by type">
          <option value="all">All Types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
        <button id="reset-controls" type="button">Reset</button>
      </div>
    `;

    // Set current selections
    document.getElementById('sort-select').value             = state.sortOption;
    document.getElementById('filter-category-select').value = state.filterCategory;
    document.getElementById('filter-type-select').value     = state.filterType;

    // Wire change handlers
    document.getElementById('sort-select').addEventListener('change', e => {
      StateModule.getState().sortOption = e.target.value;
      renderTransactionList();
    });

    document.getElementById('filter-category-select').addEventListener('change', e => {
      StateModule.getState().filterCategory = e.target.value;
      renderTransactionList();
    });

    document.getElementById('filter-type-select').addEventListener('change', e => {
      StateModule.getState().filterType = e.target.value;
      renderTransactionList();
    });

    document.getElementById('reset-controls').addEventListener('click', () => {
      const s = StateModule.getState();
      s.sortOption     = 'date-desc';
      s.filterCategory = 'all';
      s.filterType     = 'all';

      document.getElementById('sort-select').value             = 'date-desc';
      document.getElementById('filter-category-select').value = 'all';
      document.getElementById('filter-type-select').value     = 'all';

      renderTransactionList();
    });
  }

  // -------------------------------------------------------------------------
  // Task 13.7 — Category manager
  // -------------------------------------------------------------------------

  /**
   * Render the category add-form and category list into their containers.
   *
   * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
   */
  function _renderCategoryManager() {
    _renderCategoryForm();
    _renderCategoryList();
  }

  function _renderCategoryForm() {
    const container = document.getElementById('category-form-container');
    if (!container) return;

    container.innerHTML = `
      <div class="category-add-form">
        <input type="text" id="new-category-input" maxlength="50" placeholder="New category name" aria-label="New category name" />
        <button id="add-category-btn" type="button">Add</button>
        <span class="field-error" id="category-error"></span>
      </div>
    `;

    const input   = document.getElementById('new-category-input');
    const errSpan = document.getElementById('category-error');

    document.getElementById('add-category-btn').addEventListener('click', () => {
      const name   = input.value.trim();
      const result = CategoryModule.add(name);

      if (!result.ok) {
        errSpan.textContent = result.error;
        return;
      }

      // Success: clear input and error, refresh dropdowns, re-render list
      input.value         = '';
      errSpan.textContent = '';
      _refreshCategoryDropdowns();
      _renderCategoryList();
    });

    // Clear error on input
    input.addEventListener('input', () => { errSpan.textContent = ''; });
  }

  function _renderCategoryList() {
    const container = document.getElementById('category-list');
    if (!container) return;

    container.innerHTML = '';
    const categories = CategoryModule.getAll();

    categories.forEach(cat => {
      const item = document.createElement('div');

      if (cat.isDefault) {
        item.className = 'category-item default is-default';
        item.innerHTML = `
          <span>${_escapeHtml(cat.name)}</span>
          <span class="default-badge">Default</span>
        `;
      } else {
        item.className = 'category-item custom';
        item.innerHTML = `
          <span>${_escapeHtml(cat.name)}</span>
          <button class="btn-delete-category" data-name="${_escapeHtml(cat.name)}" aria-label="Delete category ${_escapeHtml(cat.name)}">Delete</button>
        `;
        item.querySelector('.btn-delete-category').addEventListener('click', () => {
          _handleCategoryDelete(cat.name);
        });
      }

      container.appendChild(item);
    });
  }

  function _handleCategoryDelete(name) {
    const result = CategoryModule.delete(name);

    if (result.requiresConfirmation) {
      const confirmed = window.confirm(
        `Delete "${name}" and its ${result.affectedCount} transaction(s)?`
      );
      if (!confirmed) return;

      const confirmResult = CategoryModule.delete(name, true);
      if (confirmResult.ok) {
        UIModule.refresh();
        _renderCategoryList();
      } else {
        UIModule.showToast(confirmResult.error, 'error');
      }
      return;
    }

    if (!result.ok) {
      UIModule.showToast(result.error, 'error');
      return;
    }

    // Simple delete succeeded (no transactions affected)
    UIModule.refresh();
    _renderCategoryList();
  }

  // -------------------------------------------------------------------------
  // Task 13.8 — Month selector change handler & refresh()
  // -------------------------------------------------------------------------

  /**
   * Prepare donut chart data from the current state for the selected month.
   * @returns {{ label: string, value: number, color: string }[]}
   */
  function _buildDonutData() {
    const state      = StateModule.getState();
    const filtered   = SummaryModule.filterByMonth(state.transactions, state.selectedMonth);
    const breakdown  = SummaryModule.computeCategoryBreakdown(filtered);
    return breakdown.map((c, i) => ({
      label: c.category,
      value: c.total,
      color: ChartModule.CHART_COLORS[i % ChartModule.CHART_COLORS.length],
    }));
  }

  /**
   * Prepare bar chart data from the current state for the selected month.
   * @returns {{ label: string, spent: number, budget: number, color: string }[]}
   */
  function _buildBarData() {
    const state      = StateModule.getState();
    const filtered   = SummaryModule.filterByMonth(state.transactions, state.selectedMonth);
    const budgets    = BudgetModule.getAll(state.selectedMonth);

    return Object.entries(budgets).map(([category, budget], i) => {
      const spent = filtered
        .filter(t => t.type === 'expense' && t.category === category)
        .reduce((sum, t) => sum + t.amount, 0);
      return {
        label:  category,
        spent,
        budget,
        color:  ChartModule.CHART_COLORS[i % ChartModule.CHART_COLORS.length],
      };
    });
  }

  /**
   * Full application refresh — re-renders all panels and redraws charts.
   *
   * Requirements: 3.3, 4.1, 4.2
   */
  function refresh() {
    renderSummaryCards();
    renderBudgetRows();
    renderTransactionList();
    refreshCharts();
  }

  /**
   * Redraw both charts with current state data.
   * Called by ChartModule's resize handler and by refresh().
   */
  function refreshCharts() {
    const donutCanvas = document.getElementById('donut-chart');
    const barCanvas   = document.getElementById('bar-chart');

    if (donutCanvas) ChartModule.drawDonut(donutCanvas, _buildDonutData());
    if (barCanvas)   ChartModule.drawBar(barCanvas,   _buildBarData());
  }

  /**
   * Wire the month selector <change> event.
   * Called once during init().
   */
  function _wireMonthSelector() {
    const container = document.getElementById('month-selector-container');
    if (!container) return;

    // Use event delegation on the container since the input may be re-created
    container.addEventListener('change', e => {
      if (e.target.id !== 'month-selector') return;
      const state    = StateModule.getState();
      const previous = state.selectedMonth;

      try {
        state.selectedMonth = e.target.value;
        UIModule.refresh();
      } catch (err) {
        UIModule.showToast('Failed to update month view. Reverting.', 'error');
        state.selectedMonth = previous;
        e.target.value      = previous;
      }
    });
  }

  // -------------------------------------------------------------------------
  // Task 13.9 — Toast / notification system
  // -------------------------------------------------------------------------

  /**
   * Show a self-dismissing notification toast.
   *
   * @param {string} message
   * @param {'info'|'error'|'warning'} [type='info']
   *
   * Requirements: 7.3, 7.5, 1.6, 4.2
   */
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'alert');

    const msgSpan = document.createElement('span');
    msgSpan.className   = 'toast-message';
    msgSpan.textContent = message;

    const dismissBtn = document.createElement('button');
    dismissBtn.className             = 'toast-dismiss';
    dismissBtn.setAttribute('aria-label', 'Dismiss');
    dismissBtn.textContent           = '\u00d7'; // ×

    toast.appendChild(msgSpan);
    toast.appendChild(dismissBtn);
    container.appendChild(toast);

    const remove = () => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    };

    dismissBtn.addEventListener('click', remove);
    setTimeout(remove, 5000);
  }

  // -------------------------------------------------------------------------
  // Task 13.10 — UIModule.init()
  // -------------------------------------------------------------------------

  /**
   * Bootstrap the entire UI.
   * Called once from the DOMContentLoaded listener at the bottom of the file.
   *
   * Requirements: 7.2, 4.5, 8.4
   */
  function init() {
    renderMonthSelector();
    renderSummaryCards();
    renderBudgetRows();
    _renderTransactionForm();
    _renderControls();
    _renderCategoryManager();
    renderTransactionList();
    refreshCharts();
    _wireMonthSelector();

    // Drain any notifications queued during StateModule.init()
    StateModule.drainNotifications().forEach(n => {
      showToast(n.message, n.type);
    });
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------
  return {
    renderSummaryCards,
    renderMonthSelector,
    renderBudgetRows,
    renderTransactionList,
    refresh,
    refreshCharts,
    showToast,
    init,
    // Exposed for testing (Task 13.3)
    computeBudgetStatus,
  };
})();

// ---------------------------------------------------------------------------
// Bootstrap — initialise state then UI after the DOM is ready
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  StateModule.init();
  UIModule.init();
});
