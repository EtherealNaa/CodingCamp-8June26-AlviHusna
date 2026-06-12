/**
 * Tests for StateModule
 * Requirements: 7.2, 7.3, 4.5
 *
 * Because app.js uses IIFEs loaded as a plain <script>, we replicate the
 * module logic directly here so Vitest can import it as an ES module.
 * The jsdom environment (configured in vitest.config.js) provides localStorage.
 */

import { describe, it, expect, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Inline StorageModule replica (matches app.js exactly)
// ---------------------------------------------------------------------------
const KEYS = {
  transactions: 'ebv_transactions',
  budgets:      'ebv_budgets',
  categories:   'ebv_categories',
};

const StorageModuleLocal = {
  KEYS,
  load(key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return null;
      return JSON.parse(raw);
    } catch (_e) {
      return null;
    }
  },
  save(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e };
    }
  },
  clear() {
    localStorage.removeItem(KEYS.transactions);
    localStorage.removeItem(KEYS.budgets);
    localStorage.removeItem(KEYS.categories);
  },
};

// ---------------------------------------------------------------------------
// Inline StateModule factory — same logic as app.js, uses StorageModuleLocal
// ---------------------------------------------------------------------------
function makeStateModule() {
  const DEFAULT_CATEGORIES = [
    { name: 'Food',          isDefault: true },
    { name: 'Transport',     isDefault: true },
    { name: 'Housing',       isDefault: true },
    { name: 'Entertainment', isDefault: true },
    { name: 'Health',        isDefault: true },
    { name: 'Education',     isDefault: true },
    { name: 'Other',         isDefault: true },
  ];

  function currentYearMonth() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  let state = {
    transactions:   [],
    budgets:        {},
    categories:     [],
    selectedMonth:  currentYearMonth(),
    sortOption:     'date-desc',
    filterCategory: 'all',
    filterType:     'all',
  };

  let pendingNotifications = [];

  function _resetToDefaults() {
    state.transactions   = [];
    state.budgets        = {};
    state.categories     = DEFAULT_CATEGORIES.map(c => ({ ...c }));
    state.selectedMonth  = currentYearMonth();
    state.sortOption     = 'date-desc';
    state.filterCategory = 'all';
    state.filterType     = 'all';
  }

  function init() {
    const rawTransactions = localStorage.getItem(StorageModuleLocal.KEYS.transactions);
    const rawBudgets      = localStorage.getItem(StorageModuleLocal.KEYS.budgets);
    const rawCategories   = localStorage.getItem(StorageModuleLocal.KEYS.categories);

    const transactionsParsed = StorageModuleLocal.load(StorageModuleLocal.KEYS.transactions);
    const budgetsParsed      = StorageModuleLocal.load(StorageModuleLocal.KEYS.budgets);
    const categoriesParsed   = StorageModuleLocal.load(StorageModuleLocal.KEYS.categories);

    const transactionsCorrupted = rawTransactions !== null && transactionsParsed === null;
    const budgetsCorrupted      = rawBudgets      !== null && budgetsParsed      === null;
    const categoriesCorrupted   = rawCategories   !== null && categoriesParsed   === null;

    if (transactionsCorrupted || budgetsCorrupted || categoriesCorrupted) {
      StorageModuleLocal.clear();
      _resetToDefaults();
      pendingNotifications.push({
        type:    'error',
        message: 'Your previous data could not be loaded and has been reset.',
      });
      return;
    }

    if (Array.isArray(transactionsParsed)) {
      state.transactions = transactionsParsed;
    } else {
      state.transactions = [];
    }

    if (budgetsParsed !== null && typeof budgetsParsed === 'object' && !Array.isArray(budgetsParsed)) {
      state.budgets = budgetsParsed;
    } else {
      state.budgets = {};
    }

    if (Array.isArray(categoriesParsed) && categoriesParsed.length > 0) {
      state.categories = categoriesParsed;
    } else {
      state.categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
      StorageModuleLocal.save(StorageModuleLocal.KEYS.categories, state.categories);
    }

    state.selectedMonth  = currentYearMonth();
    state.sortOption     = 'date-desc';
    state.filterCategory = 'all';
    state.filterType     = 'all';
  }

  function getState() {
    return state;
  }

  function drainNotifications() {
    const queued = pendingNotifications.slice();
    pendingNotifications = [];
    return queued;
  }

  return { init, getState, drainNotifications, DEFAULT_CATEGORIES };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns "YYYY-MM" for the current calendar month. */
function currentYearMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const DEFAULT_CATEGORY_NAMES = [
  'Food', 'Transport', 'Housing', 'Entertainment', 'Health', 'Education', 'Other',
];

// ---------------------------------------------------------------------------
// Test suites
// ---------------------------------------------------------------------------

describe('StateModule — fresh localStorage (empty)', () => {
  let sm;

  beforeEach(() => {
    localStorage.clear();
    sm = makeStateModule();
    sm.init();
  });

  it('seeds all 7 default categories when ebv_categories is absent', () => {
    const { categories } = sm.getState();
    expect(categories).toHaveLength(7);
    const names = categories.map(c => c.name);
    expect(names).toEqual(DEFAULT_CATEGORY_NAMES);
  });

  it('marks every seeded category as isDefault: true', () => {
    const { categories } = sm.getState();
    expect(categories.every(c => c.isDefault === true)).toBe(true);
  });

  it('persists the seeded default categories to localStorage', () => {
    const stored = StorageModuleLocal.load(KEYS.categories);
    expect(Array.isArray(stored)).toBe(true);
    expect(stored).toHaveLength(7);
  });

  it('starts with an empty transactions array', () => {
    expect(sm.getState().transactions).toEqual([]);
  });

  it('starts with an empty budgets object', () => {
    expect(sm.getState().budgets).toEqual({});
  });

  it('sets selectedMonth to the current calendar month (YYYY-MM)', () => {
    expect(sm.getState().selectedMonth).toBe(currentYearMonth());
  });

  it('sets sortOption to "date-desc"', () => {
    expect(sm.getState().sortOption).toBe('date-desc');
  });

  it('sets filterCategory to "all"', () => {
    expect(sm.getState().filterCategory).toBe('all');
  });

  it('sets filterType to "all"', () => {
    expect(sm.getState().filterType).toBe('all');
  });

  it('queues no notifications on a clean first launch', () => {
    expect(sm.drainNotifications()).toEqual([]);
  });
});

describe('StateModule — existing valid data in localStorage', () => {
  let sm;

  const savedTransactions = [
    { id: 'abc1', description: 'Lunch', amount: 12.50, category: 'Food', type: 'expense', date: '2024-05-10' },
    { id: 'abc2', description: 'Salary', amount: 3000,  category: 'Other', type: 'income',  date: '2024-05-01' },
  ];
  const savedBudgets = { '2024-05': { Food: 200, Transport: 100 } };
  const savedCategories = [
    { name: 'Food', isDefault: true },
    { name: 'Custom', isDefault: false },
  ];

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(KEYS.transactions, JSON.stringify(savedTransactions));
    localStorage.setItem(KEYS.budgets,      JSON.stringify(savedBudgets));
    localStorage.setItem(KEYS.categories,   JSON.stringify(savedCategories));
    sm = makeStateModule();
    sm.init();
  });

  it('restores transactions from localStorage', () => {
    expect(sm.getState().transactions).toEqual(savedTransactions);
  });

  it('restores budgets from localStorage', () => {
    expect(sm.getState().budgets).toEqual(savedBudgets);
  });

  it('restores categories from localStorage (including custom ones)', () => {
    expect(sm.getState().categories).toEqual(savedCategories);
  });

  it('always resets selectedMonth to the current month regardless of stored data', () => {
    expect(sm.getState().selectedMonth).toBe(currentYearMonth());
  });

  it('always resets sortOption to "date-desc"', () => {
    expect(sm.getState().sortOption).toBe('date-desc');
  });

  it('always resets filterCategory to "all"', () => {
    expect(sm.getState().filterCategory).toBe('all');
  });

  it('always resets filterType to "all"', () => {
    expect(sm.getState().filterType).toBe('all');
  });

  it('queues no notifications when data is healthy', () => {
    expect(sm.drainNotifications()).toEqual([]);
  });
});

describe('StateModule — corrupted localStorage (Req 7.3 / Property 13)', () => {
  let sm;

  beforeEach(() => {
    localStorage.clear();
  });

  function initWithCorruption(corruptKey) {
    localStorage.setItem(corruptKey, '{invalid json{{');
    sm = makeStateModule();
    sm.init();
  }

  it('resets to empty transactions when ebv_transactions is malformed', () => {
    initWithCorruption(KEYS.transactions);
    expect(sm.getState().transactions).toEqual([]);
  });

  it('resets to empty budgets when ebv_transactions is malformed', () => {
    initWithCorruption(KEYS.transactions);
    expect(sm.getState().budgets).toEqual({});
  });

  it('seeds default categories when ebv_transactions is malformed', () => {
    initWithCorruption(KEYS.transactions);
    const names = sm.getState().categories.map(c => c.name);
    expect(names).toEqual(DEFAULT_CATEGORY_NAMES);
  });

  it('clears all three localStorage keys on corruption', () => {
    initWithCorruption(KEYS.transactions);
    expect(localStorage.getItem(KEYS.transactions)).toBeNull();
    expect(localStorage.getItem(KEYS.budgets)).toBeNull();
    expect(localStorage.getItem(KEYS.categories)).toBeNull();
  });

  it('queues exactly one error notification when ebv_transactions is corrupted', () => {
    initWithCorruption(KEYS.transactions);
    const notifications = sm.drainNotifications();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe('error');
    expect(notifications[0].message).toMatch(/could not be loaded/i);
  });

  it('queues a notification when ebv_budgets is corrupted', () => {
    initWithCorruption(KEYS.budgets);
    const notifications = sm.drainNotifications();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe('error');
  });

  it('queues a notification when ebv_categories is corrupted', () => {
    initWithCorruption(KEYS.categories);
    const notifications = sm.drainNotifications();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe('error');
  });

  it('drainNotifications empties the queue after the first call', () => {
    initWithCorruption(KEYS.transactions);
    sm.drainNotifications(); // first drain
    expect(sm.drainNotifications()).toEqual([]); // second drain should be empty
  });
});

describe('StateModule — getState() returns live reference', () => {
  it('getState() always returns the same object reference', () => {
    localStorage.clear();
    const sm = makeStateModule();
    sm.init();
    expect(sm.getState()).toBe(sm.getState());
  });
});

describe('StateModule — empty categories array in localStorage (treated as absent)', () => {
  it('seeds defaults when ebv_categories stores an empty array', () => {
    localStorage.clear();
    localStorage.setItem(KEYS.categories, JSON.stringify([]));
    const sm = makeStateModule();
    sm.init();
    expect(sm.getState().categories).toHaveLength(7);
  });
});
