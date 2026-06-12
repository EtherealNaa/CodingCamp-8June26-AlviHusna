/**
 * Tests for TransactionModule
 * Requirements: 1.1, 1.2, 1.3, 1.6
 *
 * Because app.js uses IIFEs loaded as a plain <script>, we replicate the
 * module logic directly here so Vitest can import it as an ES module.
 * The jsdom environment provides localStorage and crypto.randomUUID().
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Inline StorageModule replica (matches app.js exactly)
// ---------------------------------------------------------------------------
const KEYS = {
  transactions: 'ebv_transactions',
  budgets:      'ebv_budgets',
  categories:   'ebv_categories',
};

function makeStorageModule() {
  return {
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
}

// ---------------------------------------------------------------------------
// Inline TransactionModule factory — same logic as app.js
// ---------------------------------------------------------------------------
function makeTransactionModule(storageModule, stateModule) {
  function todayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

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

  function add(fields) {
    const { valid, errors } = validate(fields);
    if (!valid) {
      return { ok: false, errors };
    }

    const state = stateModule.getState();

    const transaction = {
      id:          crypto.randomUUID(),
      description: fields.description.trim(),
      amount:      parseFloat(fields.amount),
      category:    fields.category.trim(),
      type:        fields.type,
      date:        fields.date.trim(),
    };

    state.transactions.push(transaction);

    const saveResult = storageModule.save('ebv_transactions', state.transactions);
    if (!saveResult.ok) {
      state.transactions.pop();
      return { ok: false, errors: { _storage: 'Could not save transaction' } };
    }

    return { ok: true, transaction };
  }

  function deleteTransaction(id) {
    const state = stateModule.getState();
    const index = state.transactions.findIndex(t => t.id === id);

    if (index === -1) {
      return { ok: false, error: 'Transaction not found' };
    }

    const [removed] = state.transactions.splice(index, 1);

    const saveResult = storageModule.save('ebv_transactions', state.transactions);
    if (!saveResult.ok) {
      state.transactions.splice(index, 0, removed);
      return { ok: false, error: 'Could not save changes' };
    }

    return { ok: true };
  }

  return { validate, add, delete: deleteTransaction };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns "YYYY-MM-DD" for today (local time). */
function todayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns "YYYY-MM-DD" for tomorrow (local time). */
function tomorrowStr() {
  const now = new Date();
  now.setDate(now.getDate() + 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** A minimal valid fields object. */
function validFields(overrides = {}) {
  return {
    description: 'Lunch',
    amount:      12.5,
    category:    'Food',
    type:        'expense',
    date:        todayStr(),
    ...overrides,
  };
}

/** Build a simple in-memory state stub. */
function makeStateStub(initialTransactions = []) {
  const state = { transactions: initialTransactions };
  return { getState: () => state };
}

// ---------------------------------------------------------------------------
// validate() — unit tests
// ---------------------------------------------------------------------------

describe('TransactionModule.validate — valid inputs', () => {
  let tm;

  beforeEach(() => {
    const storage = makeStorageModule();
    const state   = makeStateStub();
    tm = makeTransactionModule(storage, state);
  });

  it('returns { valid: true, errors: {} } for a fully valid fields object', () => {
    const result = tm.validate(validFields());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it('accepts type "income"', () => {
    expect(tm.validate(validFields({ type: 'income' })).valid).toBe(true);
  });

  it('accepts type "expense"', () => {
    expect(tm.validate(validFields({ type: 'expense' })).valid).toBe(true);
  });

  it('accepts a description of exactly 1 character', () => {
    expect(tm.validate(validFields({ description: 'A' })).valid).toBe(true);
  });

  it('accepts a description of exactly 100 characters', () => {
    expect(tm.validate(validFields({ description: 'x'.repeat(100) })).valid).toBe(true);
  });

  it('accepts amount as a numeric string', () => {
    expect(tm.validate(validFields({ amount: '9.99' })).valid).toBe(true);
  });

  it('accepts today as the date', () => {
    expect(tm.validate(validFields({ date: todayStr() })).valid).toBe(true);
  });

  it('accepts a past date', () => {
    expect(tm.validate(validFields({ date: '2020-01-01' })).valid).toBe(true);
  });
});

describe('TransactionModule.validate — invalid description', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('rejects an empty description string', () => {
    const r = tm.validate(validFields({ description: '' }));
    expect(r.valid).toBe(false);
    expect(r.errors.description).toBeTruthy();
  });

  it('rejects a whitespace-only description', () => {
    const r = tm.validate(validFields({ description: '   ' }));
    expect(r.valid).toBe(false);
    expect(r.errors.description).toBeTruthy();
  });

  it('rejects a description exceeding 100 characters', () => {
    const r = tm.validate(validFields({ description: 'x'.repeat(101) }));
    expect(r.valid).toBe(false);
    expect(r.errors.description).toBeTruthy();
  });
});

describe('TransactionModule.validate — invalid amount', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('rejects amount = 0', () => {
    const r = tm.validate(validFields({ amount: 0 }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });

  it('rejects a negative amount', () => {
    const r = tm.validate(validFields({ amount: -5 }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });

  it('rejects NaN as amount', () => {
    const r = tm.validate(validFields({ amount: NaN }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });

  it('rejects Infinity as amount', () => {
    const r = tm.validate(validFields({ amount: Infinity }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });

  it('rejects an empty string amount', () => {
    const r = tm.validate(validFields({ amount: '' }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });

  it('rejects a non-numeric string amount', () => {
    const r = tm.validate(validFields({ amount: 'abc' }));
    expect(r.valid).toBe(false);
    expect(r.errors.amount).toBeTruthy();
  });
});

describe('TransactionModule.validate — invalid category', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('rejects an empty category', () => {
    const r = tm.validate(validFields({ category: '' }));
    expect(r.valid).toBe(false);
    expect(r.errors.category).toBeTruthy();
  });

  it('rejects a whitespace-only category', () => {
    const r = tm.validate(validFields({ category: '   ' }));
    expect(r.valid).toBe(false);
    expect(r.errors.category).toBeTruthy();
  });
});

describe('TransactionModule.validate — invalid type', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('rejects type "salary"', () => {
    const r = tm.validate(validFields({ type: 'salary' }));
    expect(r.valid).toBe(false);
    expect(r.errors.type).toBeTruthy();
  });

  it('rejects an empty type', () => {
    const r = tm.validate(validFields({ type: '' }));
    expect(r.valid).toBe(false);
    expect(r.errors.type).toBeTruthy();
  });

  it('rejects type "Income" (wrong case)', () => {
    const r = tm.validate(validFields({ type: 'Income' }));
    expect(r.valid).toBe(false);
    expect(r.errors.type).toBeTruthy();
  });
});

describe('TransactionModule.validate — invalid date', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('rejects a future date', () => {
    const r = tm.validate(validFields({ date: tomorrowStr() }));
    expect(r.valid).toBe(false);
    expect(r.errors.date).toBeTruthy();
  });

  it('rejects an empty date', () => {
    const r = tm.validate(validFields({ date: '' }));
    expect(r.valid).toBe(false);
    expect(r.errors.date).toBeTruthy();
  });
});

describe('TransactionModule.validate — multiple errors reported simultaneously', () => {
  let tm;

  beforeEach(() => {
    tm = makeTransactionModule(makeStorageModule(), makeStateStub());
  });

  it('reports errors for all invalid fields at once', () => {
    const r = tm.validate({ description: '', amount: -1, category: '', type: 'bad', date: '' });
    expect(r.valid).toBe(false);
    expect(Object.keys(r.errors)).toEqual(
      expect.arrayContaining(['description', 'amount', 'category', 'type', 'date'])
    );
  });
});

// ---------------------------------------------------------------------------
// add() — unit tests
// ---------------------------------------------------------------------------

describe('TransactionModule.add — success path', () => {
  let tm, storage, stateStub;

  beforeEach(() => {
    localStorage.clear();
    storage   = makeStorageModule();
    stateStub = makeStateStub([]);
    tm        = makeTransactionModule(storage, stateStub);
  });

  it('returns { ok: true, transaction } on a valid submission', () => {
    const result = tm.add(validFields());
    expect(result.ok).toBe(true);
    expect(result.transaction).toBeDefined();
  });

  it('assigns a UUID id to the transaction', () => {
    const { transaction } = tm.add(validFields());
    // UUID v4 pattern
    expect(transaction.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('stores the transaction in state', () => {
    tm.add(validFields());
    expect(stateStub.getState().transactions).toHaveLength(1);
  });

  it('persists the transaction to localStorage under ebv_transactions', () => {
    const { transaction } = tm.add(validFields({ description: 'Coffee', amount: 3 }));
    const stored = storage.load('ebv_transactions');
    expect(Array.isArray(stored)).toBe(true);
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(transaction.id);
  });

  it('coerces amount to a float', () => {
    const { transaction } = tm.add(validFields({ amount: '9.99' }));
    expect(transaction.amount).toBe(9.99);
  });

  it('trims whitespace from description', () => {
    const { transaction } = tm.add(validFields({ description: '  Lunch  ' }));
    expect(transaction.description).toBe('Lunch');
  });

  it('accumulates multiple transactions in state', () => {
    tm.add(validFields({ description: 'A' }));
    tm.add(validFields({ description: 'B' }));
    expect(stateStub.getState().transactions).toHaveLength(2);
  });
});

describe('TransactionModule.add — validation failure', () => {
  let tm;

  beforeEach(() => {
    localStorage.clear();
    tm = makeTransactionModule(makeStorageModule(), makeStateStub([]));
  });

  it('returns { ok: false, errors } when validation fails', () => {
    const result = tm.add(validFields({ amount: -10 }));
    expect(result.ok).toBe(false);
    expect(result.errors.amount).toBeTruthy();
  });

  it('does not modify state when validation fails', () => {
    const stateStub = makeStateStub([]);
    const tmLocal   = makeTransactionModule(makeStorageModule(), stateStub);
    tmLocal.add(validFields({ description: '' }));
    expect(stateStub.getState().transactions).toHaveLength(0);
  });

  it('does not write to localStorage when validation fails', () => {
    tm.add(validFields({ amount: 0 }));
    expect(localStorage.getItem('ebv_transactions')).toBeNull();
  });
});

describe('TransactionModule.add — storage failure rollback', () => {
  it('rolls back state mutation when StorageModule.save fails', () => {
    const failingStorage = {
      save: () => ({ ok: false, error: new Error('quota') }),
    };
    const stateStub = makeStateStub([]);
    const tm        = makeTransactionModule(failingStorage, stateStub);

    const result = tm.add(validFields());
    expect(result.ok).toBe(false);
    expect(result.errors._storage).toBeTruthy();
    expect(stateStub.getState().transactions).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// delete() — unit tests
// ---------------------------------------------------------------------------

describe('TransactionModule.delete — success path', () => {
  let tm, storage, stateStub;
  const existingTx = {
    id: 'tx-001', description: 'Groceries', amount: 50, category: 'Food', type: 'expense', date: '2024-06-01',
  };

  beforeEach(() => {
    localStorage.clear();
    storage   = makeStorageModule();
    stateStub = makeStateStub([{ ...existingTx }]);
    tm        = makeTransactionModule(storage, stateStub);
  });

  it('returns { ok: true } when transaction exists', () => {
    expect(tm.delete('tx-001')).toEqual({ ok: true });
  });

  it('removes the transaction from state', () => {
    tm.delete('tx-001');
    expect(stateStub.getState().transactions).toHaveLength(0);
  });

  it('persists the updated (empty) list to localStorage', () => {
    tm.delete('tx-001');
    const stored = storage.load('ebv_transactions');
    expect(stored).toEqual([]);
  });

  it('removes only the targeted transaction when multiple exist', () => {
    const other = { id: 'tx-002', description: 'Bus', amount: 2, category: 'Transport', type: 'expense', date: '2024-06-02' };
    stateStub.getState().transactions.push(other);
    tm.delete('tx-001');
    const remaining = stateStub.getState().transactions;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('tx-002');
  });
});

describe('TransactionModule.delete — transaction not found', () => {
  let tm;

  beforeEach(() => {
    localStorage.clear();
    tm = makeTransactionModule(makeStorageModule(), makeStateStub([]));
  });

  it('returns { ok: false, error: "Transaction not found" } for unknown id', () => {
    const result = tm.delete('nonexistent-id');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Transaction not found');
  });

  it('does not modify state when transaction is not found', () => {
    const stateStub = makeStateStub([]);
    const tmLocal   = makeTransactionModule(makeStorageModule(), stateStub);
    tmLocal.delete('ghost-id');
    expect(stateStub.getState().transactions).toHaveLength(0);
  });
});

describe('TransactionModule.delete — storage failure rollback', () => {
  it('re-inserts the transaction at its original index when save fails', () => {
    const tx1 = { id: 'a', description: 'A', amount: 1, category: 'Food', type: 'expense', date: '2024-01-01' };
    const tx2 = { id: 'b', description: 'B', amount: 2, category: 'Food', type: 'expense', date: '2024-01-02' };
    const tx3 = { id: 'c', description: 'C', amount: 3, category: 'Food', type: 'expense', date: '2024-01-03' };

    const failingStorage = {
      save: () => ({ ok: false, error: new Error('quota') }),
    };
    const stateStub = makeStateStub([{ ...tx1 }, { ...tx2 }, { ...tx3 }]);
    const tm        = makeTransactionModule(failingStorage, stateStub);

    // Try to delete the middle transaction
    const result = tm.delete('b');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Could not save changes');

    const transactions = stateStub.getState().transactions;
    expect(transactions).toHaveLength(3);
    expect(transactions[0].id).toBe('a');
    expect(transactions[1].id).toBe('b'); // rolled back to index 1
    expect(transactions[2].id).toBe('c');
  });
});
