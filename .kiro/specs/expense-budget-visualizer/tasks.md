# Implementation Plan: Expense & Budget Visualizer

## Overview

Implement a fully client-side single-page application using plain HTML, CSS, and Vanilla JavaScript. The app persists all data in `localStorage` and is structured as a single `index.html`, `css/styles.css`, and `js/app.js` (IIFE module pattern). Testing uses Vitest + fast-check.

---

## Tasks

- [x] 1. Project scaffold and testing setup
  - [x] 1.1 Create `index.html` skeleton with semantic markup regions
    - Create root HTML file with `<head>` (meta charset, viewport, stylesheet link), and `<body>` containing: `.app-grid` wrapper, `#dashboard` region, `#transaction-list` region, `#category-manager` region, and two `<canvas id="donut-chart">` / `<canvas id="bar-chart">` elements
    - Add `<script src="js/app.js" defer></script>` reference
    - Link `css/styles.css`
    - _Requirements: 8.3_

  - [x] 1.2 Create `css/styles.css` with CSS custom properties and glassmorphism base styles
    - Define all CSS custom properties under `:root`: `--color-sage-dark`, `--color-sage-mid`, `--color-sage-light`, `--color-sage-pale`, `--color-glass-bg`, `--color-glass-border`, `--blur-glass`, `--radius-card`, `--radius-button`, `--shadow-card`, `--transition-fast`, `--transition-std`
    - Apply sage-green multi-stop `linear-gradient` to `body`
    - Apply glassmorphism styles to `.card` / `.panel`: `background: var(--color-glass-bg)`, `backdrop-filter: var(--blur-glass)`, `border: 1px solid var(--color-glass-border)`, `border-radius: var(--radius-card)`
    - Add `:hover` and `:focus-visible` states for all interactive elements using `var(--transition-fast)`
    - Set up mobile-first CSS Grid layout (`.app-grid`)
    - _Requirements: 8.1, 8.5_

  - [x] 1.3 Add responsive breakpoints to `css/styles.css`
    - Mobile default: `grid-template-columns: 1fr`
    - `@media (min-width: 1024px)`: `grid-template-columns: 1fr 1fr`
    - `@media (min-width: 1440px)`: `grid-template-columns: 2fr 1fr`
    - Ensure transaction cards become compact and charts shrink to container width below 768 px
    - _Requirements: 8.2_

  - [x] 1.4 Initialize Vitest + fast-check test environment
    - Create `package.json` with `"type": "module"`, Vitest dev dependency, fast-check dev dependency
    - Create `vitest.config.js` with `environment: 'jsdom'`
    - Create `tests/` directory with a placeholder `smoke.test.js` that asserts `true`
    - Verify `npx vitest --run` executes without errors
    - _Requirements: (testing infrastructure)_

- [x] 2. StorageModule — localStorage read/write/reset
  - [x] 2.1 Implement `StorageModule` IIFE in `js/app.js`
    - Expose `load(key)`: reads and JSON-parses a localStorage key; returns parsed value or `null` on parse failure
    - Expose `save(key, data)`: JSON-stringifies and writes to localStorage inside `try/catch`; returns `{ ok: true }` or `{ ok: false, error }`
    - Expose `clear()`: removes `ebv_transactions`, `ebv_budgets`, `ebv_categories`
    - Keys: `ebv_transactions`, `ebv_budgets`, `ebv_categories`
    - _Requirements: 7.1, 7.4_

  - [ ]* 2.2 Write property test for Transaction Storage Round-Trip (Property 1)
    - **Property 1: Transaction Storage Round-Trip**
    - **Validates: Requirements 1.1, 7.1, 7.2**
    - Use fast-check to generate arbitrary valid Transaction objects; save via `StorageModule.save` and read back via `StorageModule.load`; assert deep equality
    - Tag: `// Feature: expense-budget-visualizer, Property 1: Transaction Storage Round-Trip`

  - [ ]* 2.3 Write property test for Corrupted Storage Fallback (Property 13)
    - **Property 13: Corrupted Storage Falls Back to Default State**
    - **Validates: Requirements 7.3**
    - Use fast-check to generate arbitrary malformed JSON strings; seed each key with the malformed string; call app initialisation logic; assert state resets to 7 default categories and empty transactions/budgets
    - Tag: `// Feature: expense-budget-visualizer, Property 13: Corrupted Storage Fallback`

- [x] 3. StateModule — in-memory state initialisation
  - [x] 3.1 Implement `StateModule` IIFE in `js/app.js`
    - Define `state` object with shape: `{ transactions, budgets, categories, selectedMonth, sortOption, filterCategory, filterType }`
    - Expose `init()`: reads from all three localStorage keys via `StorageModule.load`; seeds default categories if `ebv_categories` is null/empty; sets `selectedMonth` to current calendar month (`YYYY-MM`); sets default `sortOption`, `filterCategory`, `filterType`
    - On JSON parse failure in any key: call `StorageModule.clear()`, re-seed defaults, queue a dismissable notification
    - Expose `getState()` returning the current state reference
    - _Requirements: 7.2, 7.3, 4.5_

- [x] 4. Checkpoint — storage and state layer
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. TransactionModule — add, delete, validate
  - [x] 5.1 Implement `TransactionModule` IIFE in `js/app.js`
    - Expose `validate(fields)`: returns `{ valid: boolean, errors: { [field]: string } }`; checks description (1–100 chars), amount (> 0, numeric), category (non-empty), type (`income`|`expense`), date (non-empty, not in future)
    - Expose `add(fields)`: calls `validate`; on failure returns error map; on success generates `id` via `crypto.randomUUID()`, pushes to `state.transactions`, calls `StorageModule.save('ebv_transactions', ...)`, returns `{ ok: true, transaction }` or `{ ok: false, errors }`
    - Expose `delete(id)`: removes transaction with matching `id` from `state.transactions`, calls `StorageModule.save`, returns `{ ok: true }` or `{ ok: false, error }`
    - _Requirements: 1.1, 1.2, 1.3, 1.6_

  - [ ]* 5.2 Write property test for Invalid Transaction Rejected (Property 2)
    - **Property 2: Invalid Transaction Rejected**
    - **Validates: Requirements 1.2**
    - Use fast-check to generate transaction objects violating at least one validation rule; call `TransactionModule.validate`; assert the result is invalid and no transaction is persisted
    - Tag: `// Feature: expense-budget-visualizer, Property 2: Invalid Transaction Rejected`

  - [ ]* 5.3 Write property test for Transaction Delete Removes from Storage (Property 3)
    - **Property 3: Transaction Delete Removes from Storage**
    - **Validates: Requirements 1.3**
    - Use fast-check to generate arbitrary non-empty transaction arrays; add all, delete one by ID; assert the deleted ID is absent in storage and list length decreased by exactly one
    - Tag: `// Feature: expense-budget-visualizer, Property 3: Transaction Delete Removes from Storage`

- [x] 6. BudgetModule — set, get, validate
  - [x] 6.1 Implement `BudgetModule` IIFE in `js/app.js`
    - Expose `validate(amount)`: returns `{ valid: boolean, error: string }`; rejects zero, negative, non-numeric, `NaN`, `Infinity`, empty string
    - Expose `set(yearMonth, category, amount)`: calls `validate`; on failure returns error; on success upserts `state.budgets[yearMonth][category]`, calls `StorageModule.save('ebv_budgets', ...)`, returns `{ ok: true }`
    - Expose `get(yearMonth, category)`: returns the stored amount or `undefined`
    - Expose `getAll(yearMonth)`: returns `{ [category]: number }` for the given month
    - _Requirements: 2.1, 2.2, 2.4_

  - [ ]* 6.2 Write property test for Budget Storage Round-Trip (Property 4)
    - **Property 4: Budget Storage Round-Trip**
    - **Validates: Requirements 2.1, 7.1**
    - Use fast-check to generate arbitrary positive numbers, category strings, and valid year-month strings; set via `BudgetModule.set` and read back via `BudgetModule.get`; assert exact numeric equality
    - Tag: `// Feature: expense-budget-visualizer, Property 4: Budget Storage Round-Trip`

  - [ ]* 6.3 Write property test for Budget Validation Rejects Invalid Amounts (Property 5)
    - **Property 5: Budget Validation Rejects Invalid Amounts**
    - **Validates: Requirements 2.2**
    - Use fast-check to generate zero, negative, NaN, Infinity, and arbitrary non-numeric strings; call `BudgetModule.validate`; assert rejection and no state mutation
    - Tag: `// Feature: expense-budget-visualizer, Property 5: Budget Validation Rejects Invalid Amounts`

- [x] 7. CategoryModule — add, delete, validate
  - [x] 7.1 Implement `CategoryModule` IIFE in `js/app.js`
    - Define `DEFAULT_CATEGORIES`: `['Food','Transport','Housing','Entertainment','Health','Education','Other']`
    - Expose `validate(name)`: returns `{ valid: boolean, error: string }`; rejects empty, > 50 chars, and names that match any existing category case-insensitively
    - Expose `add(name)`: calls `validate`; on success pushes `{ name, isDefault: false }` to `state.categories`, calls `StorageModule.save('ebv_categories', ...)`, returns `{ ok: true, category }`
    - Expose `delete(name)`: rejects deletion if `isDefault === true` (returns error); if custom category has associated transactions, returns `{ requiresConfirmation: true, affectedCount }`; on confirmed delete removes category and its transactions from state, saves both keys
    - Expose `getAll()`: returns `state.categories`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 7.2 Write property test for Category Name Uniqueness (Property 7)
    - **Property 7: Category Name Uniqueness (Case-Insensitive)**
    - **Validates: Requirements 5.2**
    - Use fast-check to generate arbitrary existing category lists and candidate names that match an existing name under case-insensitive comparison; call `CategoryModule.validate`; assert rejection and unchanged list length
    - Tag: `// Feature: expense-budget-visualizer, Property 7: Category Name Uniqueness`

  - [ ]* 7.3 Write property test for Category Storage Round-Trip (Property 8)
    - **Property 8: Category Storage Round-Trip**
    - **Validates: Requirements 5.1, 7.1**
    - Use fast-check to generate arbitrary valid new category names; add via `CategoryModule.add`; read back via `StorageModule.load('ebv_categories')`; assert the category is present
    - Tag: `// Feature: expense-budget-visualizer, Property 8: Category Storage Round-Trip`

  - [ ]* 7.4 Write property test for Default Categories Are Undeletable (Property 9)
    - **Property 9: Default Categories Are Undeletable**
    - **Validates: Requirements 5.5**
    - Iterate over the constant set of 7 default category names; call `CategoryModule.delete` for each; assert rejection and unchanged category list
    - Tag: `// Feature: expense-budget-visualizer, Property 9: Default Categories Are Undeletable`

- [x] 8. Checkpoint — business logic modules
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. FilterSortModule — pure filter and sort functions
  - [x] 9.1 Implement `FilterSortModule` IIFE in `js/app.js`
    - Expose `filter(transactions, { category, type })`: returns only transactions matching all non-"all" criteria
    - Expose `sort(transactions, sortOption)`: returns a new sorted array for options `date-desc`, `date-asc`, `amount-desc`, `amount-asc`, `category-asc`
    - Expose `applyAll(transactions, filterConfig, sortOption)`: composes `filter` then `sort`
    - All functions are pure (do not mutate input arrays)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [ ]* 9.2 Write property test for Filter Produces Only Matching Transactions (Property 10)
    - **Property 10: Filter Produces Only Matching Transactions**
    - **Validates: Requirements 6.3, 6.4**
    - Use fast-check to generate arbitrary transaction arrays and filter configs; call `FilterSortModule.filter`; assert every result element satisfies all active criteria and no qualifying element is omitted
    - Tag: `// Feature: expense-budget-visualizer, Property 10: Filter Produces Only Matching Transactions`

  - [ ]* 9.3 Write property test for Sort Produces a Total Ordering (Property 11)
    - **Property 11: Sort Produces a Total Ordering**
    - **Validates: Requirements 6.1, 6.2, 1.5**
    - Use fast-check to generate arbitrary transaction arrays and sort options; call `FilterSortModule.sort`; assert the result is a permutation of the input and the sort predicate holds for every pair of adjacent elements
    - Tag: `// Feature: expense-budget-visualizer, Property 11: Sort Produces a Total Ordering`

- [x] 10. SummaryModule — totals and per-category breakdowns
  - [x] 10.1 Implement `SummaryModule` IIFE in `js/app.js`
    - Expose `filterByMonth(transactions, yearMonth)`: returns transactions whose `date` starts with `yearMonth`
    - Expose `computeTotals(transactions)`: returns `{ totalIncome, totalExpenses, netBalance }` where `netBalance = totalIncome − totalExpenses`
    - Expose `computeCategoryBreakdown(transactions)`: returns `[{ category, total }]` for expense-type only, one entry per unique category, no duplicates or omissions
    - Expose `computeMonthRange(transactions)`: returns `{ min: "YYYY-MM", max: "YYYY-MM" }`; `min` is the year-month of the earliest transaction date; both bounds equal current month if `transactions` is empty
    - _Requirements: 4.1, 4.3, 4.4, 4.6, 1.4_

  - [ ]* 10.2 Write property test for Monthly Summary Totals Consistency (Property 12)
    - **Property 12: Monthly Summary Totals Are Internally Consistent**
    - **Validates: Requirements 4.3, 1.4**
    - Use fast-check to generate arbitrary month-filtered transaction arrays; call `SummaryModule.computeTotals` and `computeCategoryBreakdown`; assert `netBalance = totalIncome − totalExpenses`, income and expense sums are correct, and category breakdown covers all expense categories exactly once
    - Tag: `// Feature: expense-budget-visualizer, Property 12: Monthly Summary Totals Consistency`

  - [ ]* 10.3 Write property test for Month Selector Range Reflects Earliest Transaction (Property 16)
    - **Property 16: Month Selector Range Reflects Earliest Transaction**
    - **Validates: Requirements 4.6**
    - Use fast-check to generate arbitrary transaction arrays with date fields; call `SummaryModule.computeMonthRange`; assert lower bound equals year-month of earliest transaction date, upper bound equals current calendar month; assert both bounds equal current month for empty arrays
    - Tag: `// Feature: expense-budget-visualizer, Property 16: Month Selector Range Reflects Earliest Transaction`

- [ ] 11. ChartModule — canvas donut and bar chart renderers
  - [x] 11.1 Implement `ChartModule.drawDonut(canvas, data)` in `js/app.js`
    - Define `CHART_COLORS` palette: `['#4a7c59','#6bab8b','#a8d5ba','#2d5a3d','#8bc4a0','#3d7a5a','#c8e6d4','#1e3d2b']`
    - Compute total; draw each slice with `ctx.arc()` and assigned color; draw center white circle for donut hole
    - Draw legend (label + color swatch + percentage) below canvas
    - If `data` is empty: draw grey circle + empty-state message
    - If `canvas.getContext('2d')` returns `null`: render error message in parent element
    - _Requirements: 3.1, 3.4, 3.5_

  - [x] 11.2 Implement `ChartModule.drawBar(canvas, data)` in `js/app.js`
    - `data`: `[{ label, spent, budget, color }]`
    - Compute max Y with 1.1 padding; draw Y-axis grid lines and labels
    - Draw two side-by-side bars per category (spent in sage green, budget in lighter green/grey); change spent bar to red when `spent > budget`
    - Draw X-axis labels and legend
    - If `data` is empty: render hidden/empty state message
    - _Requirements: 3.2, 3.4, 3.5, 3.7_

  - [x] 11.3 Add debounced window resize handler for chart re-render
    - Implement a 150 ms debounce utility
    - On `window.resize`, re-call `ChartModule.drawDonut` and `ChartModule.drawBar` with the current state data
    - _Requirements: 8.2_

  - [ ]* 11.4 Write property test for Donut Chart Data Covers All Expense Categories (Property 14)
    - **Property 14: Donut Chart Data Covers All Expense Categories**
    - **Validates: Requirements 3.1**
    - Use fast-check to generate arbitrary arrays of expense transactions; call the data-preparation function that feeds `drawDonut`; assert segments sum to total expense amount and there is exactly one segment per unique expense category (no duplicates, no omissions)
    - Tag: `// Feature: expense-budget-visualizer, Property 14: Donut Chart Data Covers All Expense Categories`

  - [ ]* 11.5 Write property test for Bar Chart Data Represents All Budgeted Categories (Property 15)
    - **Property 15: Bar Chart Data Represents All Budgeted Categories**
    - **Validates: Requirements 3.2**
    - Use fast-check to generate arbitrary transaction arrays and budget maps for a selected month; call the data-preparation function that feeds `drawBar`; assert exactly one entry per budgeted category and `spent` equals the sum of that category's expense transactions for the month
    - Tag: `// Feature: expense-budget-visualizer, Property 15: Bar Chart Data Represents All Budgeted Categories`

- [x] 12. Checkpoint — pure logic and chart modules
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. UIModule — DOM renderers and event wiring
  - [ ] 13.1 Implement Dashboard summary card renderer in `UIModule`
    - Write `UIModule.renderSummaryCards()`: reads `SummaryModule.computeTotals` for selected month; updates `#total-income`, `#total-expenses`, `#net-balance` DOM elements
    - Write `UIModule.renderMonthSelector()`: builds month/year selector constrained to `SummaryModule.computeMonthRange`; sets default to current month
    - _Requirements: 1.4, 4.1, 4.3, 4.5, 4.6_

  - [ ] 13.2 Implement budget rows renderer in `UIModule`
    - Write `UIModule.renderBudgetRows()`: for each category with a budget in `state.selectedMonth`, render a row with category name, budget input, spent amount, remaining/over label
    - Apply green positive format (`+ $X.XX remaining`) and red negative format (`− $X.XX over budget`) with "Over Budget" label and red progress bar exceeding 100% fill when spent > budget
    - _Requirements: 2.3, 2.5, 2.6_

  - [ ]* 13.3 Write property test for Over-Budget Status is a Function of Spend and Budget (Property 6)
    - **Property 6: Over-Budget Status is a Function of Spend and Budget**
    - **Validates: Requirements 2.3, 2.5, 2.6**
    - Use fast-check to generate arbitrary `(spent, budget)` pairs where both are non-negative and budget > 0; call the budget-status computation function; assert "over" iff `spent > budget`, over-amount = `spent − budget`, remaining = `budget − spent` otherwise
    - Tag: `// Feature: expense-budget-visualizer, Property 6: Over-Budget Status is a Function of Spend and Budget`

  - [ ] 13.4 Implement transaction form and inline validation in `UIModule`
    - Render the transaction form with fields: description, amount, category select (populated from `CategoryModule.getAll`), type radio, date input
    - On `submit`: call `TransactionModule.add`; on failure render `<span class="field-error">` adjacent to each invalid field; on success clear form, call `UIModule.refresh()`
    - Clear errors on `input` events or form reset
    - _Requirements: 1.1, 1.2, 1.6_

  - [ ] 13.5 Implement transaction list renderer and delete handler in `UIModule`
    - Write `UIModule.renderTransactionList()`: reads `FilterSortModule.applyAll(state.transactions, ...)` for selected month; renders each transaction card with description, amount, category, type, date, and delete button
    - Wire delete button: call `TransactionModule.delete(id)`; on success call `UIModule.refresh()`
    - Show empty-state message when filtered list is empty
    - _Requirements: 1.3, 1.5, 6.6_

  - [ ] 13.6 Implement sort and filter controls in `UIModule`
    - Render sort dropdown (Date ↓, Date ↑, Amount ↓, Amount ↑, Category A–Z) and filter dropdowns (by category, by type)
    - On change, update `state.sortOption` / `state.filterCategory` / `state.filterType` and call `UIModule.renderTransactionList()` within 200 ms
    - Render reset button that restores defaults and calls `UIModule.renderTransactionList()`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ] 13.7 Implement category manager renderer and event handlers in `UIModule`
    - Render `#category-manager` with: new-category input, add button, list of custom categories each with delete button, default categories greyed out without delete button
    - On add: call `CategoryModule.add`; show inline error on failure; on success refresh category dropdowns across the form
    - On delete: call `CategoryModule.delete`; if `requiresConfirmation`, show native `confirm()` dialog; proceed or cancel accordingly; refresh list on success
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ] 13.8 Implement month selector change handler and chart update in `UIModule`
    - On month selector change: update `state.selectedMonth`; call `UIModule.refresh()` within 300 ms
    - `UIModule.refresh()`: calls `renderSummaryCards`, `renderBudgetRows`, `renderTransactionList`, `ChartModule.drawDonut`, `ChartModule.drawBar` with current state data; on localStorage read failure shows non-blocking toast and reverts month
    - On transaction add/delete: call `UIModule.refresh()` to update all charts within 300 ms
    - _Requirements: 3.3, 4.1, 4.2_

  - [ ] 13.9 Implement toast / notification system in `UIModule`
    - Write `UIModule.showToast(message, type)`: inserts a dismissable notification element; auto-removes after 5 s or on user dismiss
    - Use for: corrupted data reset (7.3), quota exceeded (7.5 / 1.6), month-change read failure (4.2)
    - _Requirements: 7.3, 7.5, 1.6, 4.2_

  - [ ] 13.10 Wire `UIModule.init()` at the bottom of `js/app.js`
    - Call `StateModule.init()`, then `UIModule.init()` inside a `DOMContentLoaded` listener
    - `UIModule.init()` calls all renderers, attaches all event listeners, seeds month selector, and performs initial chart draw
    - _Requirements: 7.2, 4.5, 8.4_

- [ ] 14. Checkpoint — UI wiring and full integration
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 15. Integration and smoke tests
  - [ ] 15.1 Write integration smoke test: empty localStorage initial load
    - In `tests/smoke.test.js` using jsdom: simulate app load with empty localStorage; assert default categories seeded, month selector defaults to current month, summary cards show zero values
    - _Requirements: 7.2, 4.5, 5.5_

  - [ ]* 15.2 Write integration smoke test: pre-populated localStorage restore
    - Seed localStorage with known transactions, budgets, and categories; simulate app load; assert all data restored and rendered
    - _Requirements: 7.2_

  - [ ]* 15.3 Write integration smoke test: corrupted localStorage reset
    - Seed all three localStorage keys with invalid JSON; simulate app load; assert reset notification shown and default state applied (7 default categories, empty transactions)
    - _Requirements: 7.3_

- [ ] 16. Final checkpoint — all tests pass
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at each major phase boundary
- Property tests validate universal correctness properties using fast-check (min 100 iterations each)
- Unit tests validate specific examples and edge cases
- All modules are plain IIFE closures inside `js/app.js` — no bundler required
- The `StorageModule.save` rollback pattern (no state mutation on write failure) must be respected in all mutation functions

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.1"] },
    { "id": 3, "tasks": ["5.1", "6.1", "7.1", "9.1", "10.1"] },
    { "id": 4, "tasks": ["5.2", "5.3", "6.2", "6.3", "7.2", "7.3", "7.4", "9.2", "9.3", "10.2", "10.3"] },
    { "id": 5, "tasks": ["11.1", "11.2"] },
    { "id": 6, "tasks": ["11.3", "11.4", "11.5"] },
    { "id": 7, "tasks": ["13.1", "13.2", "13.4"] },
    { "id": 8, "tasks": ["13.3", "13.5", "13.6", "13.7"] },
    { "id": 9, "tasks": ["13.8", "13.9"] },
    { "id": 10, "tasks": ["13.10"] },
    { "id": 11, "tasks": ["15.1"] },
    { "id": 12, "tasks": ["15.2", "15.3"] }
  ]
}
```
