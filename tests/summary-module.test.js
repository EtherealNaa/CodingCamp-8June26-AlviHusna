/**
 * Tests for SummaryModule
 * Requirements: 4.1, 4.3, 4.4, 4.6, 1.4
 *
 * Because app.js uses IIFEs loaded as a plain <script>, we replicate the
 * SummaryModule logic directly here so Vitest can import it as an ES module.
 */

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---------------------------------------------------------------------------
// Inline SummaryModule replica (matches app.js exactly)
// ---------------------------------------------------------------------------
function makeSummaryModule(currentYearMonthOverride = null) {
  function _currentYearMonth() {
    if (currentYearMonthOverride) return currentYearMonthOverride;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function filterByMonth(transactions, yearMonth) {
    return transactions.filter(t => t.date.startsWith(yearMonth));
  }

  function computeTotals(transactions) {
    let totalIncome   = 0;
    let totalExpenses = 0;
    for (const t of transactions) {
      if (t.type === 'income')  totalIncome   += t.amount;
      else if (t.type === 'expense') totalExpenses += t.amount;
    }
    return { totalIncome, totalExpenses, netBalance: totalIncome - totalExpenses };
  }

  function computeCategoryBreakdown(transactions) {
    const map = {};
    for (const t of transactions) {
      if (t.type !== 'expense') continue;
      if (map[t.category] === undefined) map[t.category] = 0;
      map[t.category] += t.amount;
    }
    return Object.entries(map).map(([category, total]) => ({ category, total }));
  }

  function computeMonthRange(transactions) {
    const max = _currentYearMonth();
    if (!transactions || transactions.length === 0) return { min: max, max };
    let earliestDate = transactions[0].date;
    for (let i = 1; i < transactions.length; i++) {
      if (transactions[i].date < earliestDate) earliestDate = transactions[i].date;
    }
    const min = earliestDate.slice(0, 7);
    return { min, max };
  }

  return { filterByMonth, computeTotals, computeCategoryBreakdown, computeMonthRange };
}

// Use a fixed "current month" so tests are deterministic
const FIXED_MONTH = '2025-06';
const SM = makeSummaryModule(FIXED_MONTH);

// ---------------------------------------------------------------------------
// Helpers / fixtures
// ---------------------------------------------------------------------------

/** Build a minimal transaction object. */
function tx(overrides = {}) {
  return {
    id:          'id-1',
    description: 'Test',
    amount:      10,
    category:    'Food',
    type:        'expense',
    date:        '2025-06-15',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// filterByMonth
// ---------------------------------------------------------------------------

describe('SummaryModule.filterByMonth', () => {
  it('returns only transactions for the given month', () => {
    const transactions = [
      tx({ date: '2025-06-01' }),
      tx({ date: '2025-07-01' }),
      tx({ date: '2025-06-30' }),
    ];
    const result = SM.filterByMonth(transactions, '2025-06');
    expect(result).toHaveLength(2);
    result.forEach(t => expect(t.date.startsWith('2025-06')).toBe(true));
  });

  it('returns an empty array when no transactions match', () => {
    const transactions = [tx({ date: '2025-05-01' }), tx({ date: '2025-07-01' })];
    expect(SM.filterByMonth(transactions, '2025-06')).toHaveLength(0);
  });

  it('returns all transactions when all match the month', () => {
    const transactions = [tx({ date: '2025-06-01' }), tx({ date: '2025-06-20' })];
    expect(SM.filterByMonth(transactions, '2025-06')).toHaveLength(2);
  });

  it('returns an empty array for an empty input', () => {
    expect(SM.filterByMonth([], '2025-06')).toHaveLength(0);
  });

  it('does not mutate the original array', () => {
    const transactions = [tx({ date: '2025-06-01' })];
    const original = [...transactions];
    SM.filterByMonth(transactions, '2025-06');
    expect(transactions).toEqual(original);
  });
});

// ---------------------------------------------------------------------------
// computeTotals
// ---------------------------------------------------------------------------

describe('SummaryModule.computeTotals', () => {
  it('returns zeros for an empty array', () => {
    expect(SM.computeTotals([])).toEqual({ totalIncome: 0, totalExpenses: 0, netBalance: 0 });
  });

  it('sums only income transactions into totalIncome', () => {
    const transactions = [
      tx({ type: 'income', amount: 100 }),
      tx({ type: 'income', amount: 50  }),
    ];
    const { totalIncome, totalExpenses } = SM.computeTotals(transactions);
    expect(totalIncome).toBe(150);
    expect(totalExpenses).toBe(0);
  });

  it('sums only expense transactions into totalExpenses', () => {
    const transactions = [
      tx({ type: 'expense', amount: 30 }),
      tx({ type: 'expense', amount: 20 }),
    ];
    const { totalIncome, totalExpenses } = SM.computeTotals(transactions);
    expect(totalIncome).toBe(0);
    expect(totalExpenses).toBe(50);
  });

  it('computes netBalance = totalIncome − totalExpenses', () => {
    const transactions = [
      tx({ type: 'income',  amount: 200 }),
      tx({ type: 'expense', amount: 80  }),
    ];
    const { netBalance } = SM.computeTotals(transactions);
    expect(netBalance).toBe(120);
  });

  it('returns a negative netBalance when expenses exceed income', () => {
    const transactions = [
      tx({ type: 'income',  amount: 50  }),
      tx({ type: 'expense', amount: 150 }),
    ];
    const { netBalance } = SM.computeTotals(transactions);
    expect(netBalance).toBe(-100);
  });

  it('handles a single income transaction', () => {
    const { totalIncome, totalExpenses, netBalance } = SM.computeTotals([tx({ type: 'income', amount: 75 })]);
    expect(totalIncome).toBe(75);
    expect(totalExpenses).toBe(0);
    expect(netBalance).toBe(75);
  });
});

// ---------------------------------------------------------------------------
// computeCategoryBreakdown
// ---------------------------------------------------------------------------

describe('SummaryModule.computeCategoryBreakdown', () => {
  it('returns an empty array for empty input', () => {
    expect(SM.computeCategoryBreakdown([])).toEqual([]);
  });

  it('returns an empty array when there are only income transactions', () => {
    expect(SM.computeCategoryBreakdown([tx({ type: 'income' })])).toEqual([]);
  });

  it('returns one entry per unique category for expenses', () => {
    const transactions = [
      tx({ type: 'expense', category: 'Food',      amount: 20 }),
      tx({ type: 'expense', category: 'Transport', amount: 15 }),
      tx({ type: 'expense', category: 'Food',      amount: 10 }),
    ];
    const result = SM.computeCategoryBreakdown(transactions);
    expect(result).toHaveLength(2);
  });

  it('sums amounts correctly for each category', () => {
    const transactions = [
      tx({ type: 'expense', category: 'Food',      amount: 20 }),
      tx({ type: 'expense', category: 'Transport', amount: 15 }),
      tx({ type: 'expense', category: 'Food',      amount: 10 }),
    ];
    const result = SM.computeCategoryBreakdown(transactions);
    const food      = result.find(r => r.category === 'Food');
    const transport = result.find(r => r.category === 'Transport');
    expect(food.total).toBe(30);
    expect(transport.total).toBe(15);
  });

  it('excludes income transactions from the breakdown', () => {
    const transactions = [
      tx({ type: 'income',  category: 'Food', amount: 500 }),
      tx({ type: 'expense', category: 'Food', amount: 25  }),
    ];
    const result = SM.computeCategoryBreakdown(transactions);
    expect(result).toHaveLength(1);
    expect(result[0].total).toBe(25);
  });

  it('does not produce duplicate category entries', () => {
    const transactions = [
      tx({ type: 'expense', category: 'Food', amount: 10 }),
      tx({ type: 'expense', category: 'Food', amount: 20 }),
      tx({ type: 'expense', category: 'Food', amount: 30 }),
    ];
    const result = SM.computeCategoryBreakdown(transactions);
    expect(result).toHaveLength(1);
    expect(result[0].total).toBe(60);
  });
});

// ---------------------------------------------------------------------------
// computeMonthRange
// ---------------------------------------------------------------------------

describe('SummaryModule.computeMonthRange', () => {
  it('returns { min: currentMonth, max: currentMonth } for an empty array', () => {
    expect(SM.computeMonthRange([])).toEqual({ min: FIXED_MONTH, max: FIXED_MONTH });
  });

  it('returns { min: currentMonth, max: currentMonth } for null input', () => {
    expect(SM.computeMonthRange(null)).toEqual({ min: FIXED_MONTH, max: FIXED_MONTH });
  });

  it('sets max to the current calendar month regardless of transaction dates', () => {
    const { max } = SM.computeMonthRange([tx({ date: '2023-01-15' })]);
    expect(max).toBe(FIXED_MONTH);
  });

  it('sets min to the earliest transaction year-month', () => {
    const transactions = [
      tx({ date: '2025-03-10' }),
      tx({ date: '2024-11-01' }),
      tx({ date: '2025-06-05' }),
    ];
    const { min } = SM.computeMonthRange(transactions);
    expect(min).toBe('2024-11');
  });

  it('handles a single transaction', () => {
    const { min, max } = SM.computeMonthRange([tx({ date: '2025-01-20' })]);
    expect(min).toBe('2025-01');
    expect(max).toBe(FIXED_MONTH);
  });

  it('uses the month portion of the earliest date (not full date)', () => {
    const transactions = [tx({ date: '2023-07-31' }), tx({ date: '2024-01-01' })];
    const { min } = SM.computeMonthRange(transactions);
    expect(min).toBe('2023-07');
  });
});

// ---------------------------------------------------------------------------
// Property-Based Tests
// Validates: Requirements 4.3, 1.4 (Property 12)
// ---------------------------------------------------------------------------

describe('SummaryModule — Property 12: Monthly summary totals are internally consistent', () => {
  /**
   * Validates: Requirements 4.3, 1.4
   *
   * For any array of transactions:
   *  - netBalance = totalIncome − totalExpenses
   *  - totalIncome = sum of all income-type amounts
   *  - totalExpenses = sum of all expense-type amounts
   *  - each category breakdown total = sum of expense amounts for that category
   *  - no category double-counted or omitted
   */
  it('netBalance = totalIncome − totalExpenses for arbitrary transaction arrays', () => {
    // Feature: expense-budget-visualizer, Property 12: Monthly summary totals consistency
    const arbTransaction = fc.record({
      id:          fc.string(),
      description: fc.string(),
      amount:      fc.float({ min: Math.fround(0.01), max: Math.fround(1_000_000), noNaN: true }),
      category:    fc.constantFrom('Food', 'Transport', 'Housing', 'Health'),
      type:        fc.constantFrom('income', 'expense'),
      date:        fc.constantFrom('2025-06-01', '2025-06-15', '2025-06-30'),
    });

    fc.assert(
      fc.property(fc.array(arbTransaction, { minLength: 0, maxLength: 50 }), (transactions) => {
        const { totalIncome, totalExpenses, netBalance } = SM.computeTotals(transactions);

        // Core invariant: net = income - expenses
        expect(Math.abs(netBalance - (totalIncome - totalExpenses))).toBeLessThan(1e-9);

        // totalIncome is the exact sum of income amounts
        const expectedIncome = transactions
          .filter(t => t.type === 'income')
          .reduce((s, t) => s + t.amount, 0);
        expect(Math.abs(totalIncome - expectedIncome)).toBeLessThan(1e-9);

        // totalExpenses is the exact sum of expense amounts
        const expectedExpenses = transactions
          .filter(t => t.type === 'expense')
          .reduce((s, t) => s + t.amount, 0);
        expect(Math.abs(totalExpenses - expectedExpenses)).toBeLessThan(1e-9);
      }),
      { numRuns: 200 }
    );
  });

  it('category breakdown covers all expense categories with correct totals (no duplicates, no omissions)', () => {
    // Feature: expense-budget-visualizer, Property 12: Monthly summary totals consistency
    const CATEGORIES = ['Food', 'Transport', 'Housing', 'Health', 'Entertainment'];
    const arbTransaction = fc.record({
      id:          fc.string(),
      description: fc.string(),
      amount:      fc.float({ min: Math.fround(0.01), max: Math.fround(10_000), noNaN: true }),
      category:    fc.constantFrom(...CATEGORIES),
      type:        fc.constantFrom('income', 'expense'),
      date:        fc.constant('2025-06-01'),
    });

    fc.assert(
      fc.property(fc.array(arbTransaction, { minLength: 0, maxLength: 50 }), (transactions) => {
        const breakdown = SM.computeCategoryBreakdown(transactions);
        const expenseOnly = transactions.filter(t => t.type === 'expense');

        // Determine expected categories from expense transactions
        const expectedCategories = [...new Set(expenseOnly.map(t => t.category))];

        // No duplicates: each category appears exactly once
        const breakdownCategories = breakdown.map(b => b.category);
        expect(breakdownCategories.length).toBe(new Set(breakdownCategories).size);

        // No omissions: all expense categories appear in breakdown
        expectedCategories.forEach(cat => {
          expect(breakdownCategories).toContain(cat);
        });

        // No extra entries: breakdown only contains categories from expenses
        breakdownCategories.forEach(cat => {
          expect(expectedCategories).toContain(cat);
        });

        // Correct totals: each entry total matches the sum of its expense transactions
        breakdown.forEach(({ category, total }) => {
          const expected = expenseOnly
            .filter(t => t.category === category)
            .reduce((s, t) => s + t.amount, 0);
          expect(Math.abs(total - expected)).toBeLessThan(1e-9);
        });
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property-Based Tests
// Validates: Requirements 4.6 (Property 16)
// ---------------------------------------------------------------------------

describe('SummaryModule — Property 16: Month selector range reflects earliest transaction', () => {
  /**
   * Validates: Requirements 4.6
   *
   * For any non-empty array of transactions, computeMonthRange should return
   * the earliest transaction's year-month as min and the current month as max.
   * For an empty array, both bounds equal the current calendar month.
   */
  it('min equals year-month of earliest transaction date for non-empty arrays', () => {
    // Feature: expense-budget-visualizer, Property 16: Month selector range reflects earliest transaction
    const FIXED = '2025-06';
    const SM_FIXED = makeSummaryModule(FIXED);

    // Generate year-month strings in range 2020-01 to 2025-06
    const arbYearMonth = fc.tuple(
      fc.integer({ min: 2020, max: 2025 }),
      fc.integer({ min: 1,    max: 12  })
    ).map(([y, mo]) => `${y}-${String(mo).padStart(2, '0')}`);

    const arbDate = arbYearMonth.map(ym => `${ym}-15`);

    const arbTransaction = fc.record({
      id:       fc.string(),
      amount:   fc.float({ min: Math.fround(1), max: Math.fround(100), noNaN: true }),
      category: fc.constant('Food'),
      type:     fc.constant('expense'),
      date:     arbDate,
    });

    fc.assert(
      fc.property(fc.array(arbTransaction, { minLength: 1, maxLength: 30 }), (transactions) => {
        const { min, max } = SM_FIXED.computeMonthRange(transactions);

        // max is always the fixed current month
        expect(max).toBe(FIXED);

        // min is the year-month of the earliest date
        const earliestDate = transactions.reduce(
          (earliest, t) => (t.date < earliest ? t.date : earliest),
          transactions[0].date
        );
        expect(min).toBe(earliestDate.slice(0, 7));
      }),
      { numRuns: 200 }
    );
  });

  it('both min and max equal the current month for an empty transactions array', () => {
    // Feature: expense-budget-visualizer, Property 16: Month selector range reflects earliest transaction
    const FIXED = '2025-06';
    const SM_FIXED = makeSummaryModule(FIXED);

    const { min, max } = SM_FIXED.computeMonthRange([]);
    expect(min).toBe(FIXED);
    expect(max).toBe(FIXED);
  });
});
