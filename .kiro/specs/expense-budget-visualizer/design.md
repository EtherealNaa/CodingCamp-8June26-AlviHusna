# Design Document: Expense & Budget Visualizer

## Overview

The Expense & Budget Visualizer is a purely client-side single-page application (SPA) built with plain HTML, CSS, and Vanilla JavaScript — no build tools, no frameworks, no external runtime dependencies. All data is persisted in the browser's `localStorage`. The app provides a glassmorphism aesthetic with a green sage gradient, and is fully responsive from 320 px to 1920 px.

### Key Design Principles

- **Zero dependencies**: All rendering, logic, and persistence runs entirely in the browser with no npm packages or CDN libraries.
- **Single source of truth**: `localStorage` is the persistence layer; the in-memory state object is always derived from it on load and kept in sync on every mutation.
- **Event-driven re-render**: Every mutation (add/delete transaction, set budget, add/delete category) triggers a targeted re-render of only the affected UI region, keeping the UI responsive within the 200–300 ms budget specified in the requirements.
- **Module pattern**: `js/app.js` is structured as immediately-invoked closures (IIFE modules) to keep concerns separated without a bundler.

---

## Architecture

The app follows a simple **MVC-lite** architecture entirely inside `js/app.js`:

```
┌─────────────────────────────────────────────────────────┐
│                    Browser (Single Tab)                  │
│                                                         │
│  index.html  ←──── renders once, JS mutates DOM ──────┐ │
│                                                        │ │
│  ┌─────────────────────────────────────────────────┐  │ │
│  │                   js/app.js                     │  │ │
│  │                                                 │  │ │
│  │  ┌──────────┐   ┌──────────┐   ┌────────────┐  │  │ │
│  │  │  State   │   │  Logic   │   │    UI      │  │  │ │
│  │  │ (in-mem) │◄──│ (CRUD +  │◄──│ (renderers │  │  │ │
│  │  │          │   │  filters)│   │ + handlers)│  │  │ │
│  │  └────┬─────┘   └────┬─────┘   └─────┬──────┘  │  │ │
│  │       │              │               │          │  │ │
│  │       ▼              ▼               │          │  │ │
│  │  ┌──────────────────────┐            │          │  │ │
│  │  │   Storage Module     │◄───────────┘          │  │ │
│  │  │  (localStorage r/w)  │                       │  │ │
│  │  └──────────────────────┘                       │  │ │
│  └─────────────────────────────────────────────────┘  │ │
│                                                        │ │
│  css/styles.css  ──────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

### File Structure

```
index.html          ← markup skeleton; all dynamic content injected by JS
css/
  styles.css        ← single stylesheet; glassmorphism + sage-green variables
js/
  app.js            ← single JS file; all modules as IIFE closures
```

### Module Layout Inside `app.js`

```
app.js
 ├── StorageModule    — read/write/reset localStorage; error handling
 ├── StateModule      — in-memory state; initialise from storage on load
 ├── TransactionModule— add / delete / validate transactions
 ├── BudgetModule     — set / get / validate budgets
 ├── CategoryModule   — add / delete / validate categories
 ├── FilterSortModule — filter + sort transaction arrays (pure functions)
 ├── SummaryModule    — compute totals, net balance, per-category breakdowns
 ├── ChartModule      — canvas-based donut and bar chart renderers
 └── UIModule         — DOM renderers + event listeners; wires everything together
```

---

## Components and Interfaces

### 1. Dashboard Panel

Displayed on initial load and whenever the month selector changes.

**Responsibilities:**
- Show total income, total expenses, net balance summary cards.
- Host the month selector control.
- Host the donut chart (expense distribution by category).
- Host the bar chart (actual vs. budget by category).
- Host the budget rows (remaining / over-budget status per category).

**Trigger for re-render:** any transaction add/delete, any budget set, month selector change.

### 2. Transaction Form

A modal or slide-in panel containing:
- Description input (text, 1–100 chars)
- Amount input (number, > 0)
- Category select (populated from CategoryModule)
- Type radio (income | expense)
- Date input (date, not in future)
- Submit button

Inline validation errors appear adjacent to each field. Form does not reload the page.

### 3. Transaction List

A scrollable list of transaction cards ordered by date descending (default).

**Controls:**
- Sort dropdown: Date ↓ (default), Date ↑, Amount ↓, Amount ↑, Category A–Z
- Filter dropdowns: By category (all | specific), By type (all | income | expense)
- Reset button to restore defaults

Empty-state message shown when no transactions match.

### 4. Budget Manager Panel

A table-like section on the Dashboard listing each category with a Budget set for the selected month. Each row shows:
- Category name
- Budget amount (editable input)
- Spent amount
- Remaining / over-budget label (green positive, red negative)
- Red "Over Budget" label + red progress bar when exceeded

### 5. Category Manager Panel

A settings panel containing:
- Input to add a new category name (≤ 50 chars, case-insensitive unique)
- List of custom categories each with a delete button
- Default categories listed (greyed out, no delete button)

### 6. Charts (Canvas)

Two `<canvas>` elements on the Dashboard:
- **Donut chart**: expense totals per category for selected month
- **Bar chart**: expense vs. budget per category for selected month (hidden when no budgets set)

Both charts are rendered purely with the Canvas 2D API — no Chart.js or any other library.

### 7. Month Selector

A `<input type="month">` or a pair of `<select>` elements (month + year). Restricted to the range from the earliest recorded transaction's year-month through the current calendar month. Defaults to current month on load.

---

## Data Models

### LocalStorage Keys

| Key | Value |
|-----|-------|
| `ebv_transactions` | JSON array of Transaction objects |
| `ebv_budgets` | JSON object: `{ "YYYY-MM": { "CategoryName": amount } }` |
| `ebv_categories` | JSON array of Category objects |

### Transaction Object

```js
{
  id: string,          // UUID v4 (crypto.randomUUID() or Date.now() + Math.random())
  description: string, // 1–100 chars
  amount: number,      // > 0, stored as float
  category: string,    // must match a known category name
  type: "income" | "expense",
  date: string         // ISO 8601 date "YYYY-MM-DD", not in future at time of entry
}
```

### Budget Object (nested under month key)

```js
// ebv_budgets["2025-06"]["Food"] = 500
{
  [yearMonth: string]: {           // "YYYY-MM"
    [categoryName: string]: number // > 0
  }
}
```

### Category Object

```js
{
  name: string,     // 1–50 chars, case-insensitive unique
  isDefault: boolean
}
```

### In-Memory State Shape

```js
const state = {
  transactions: Transaction[],   // all transactions, loaded from LS
  budgets: BudgetMap,            // { "YYYY-MM": { category: amount } }
  categories: Category[],        // default + custom
  selectedMonth: string,         // "YYYY-MM", defaults to current month
  sortOption: string,            // "date-desc" | "date-asc" | "amount-desc" | "amount-asc" | "category-asc"
  filterCategory: string,        // category name or "all"
  filterType: string             // "all" | "income" | "expense"
};
```

### Default Categories

On first launch (empty localStorage), the following categories are seeded:
`Food`, `Transport`, `Housing`, `Entertainment`, `Health`, `Education`, `Other`

---

## Chart Rendering Approach

All charts are rendered on `<canvas>` elements using the native Canvas 2D API (`CanvasRenderingContext2D`). No external charting libraries are used (Requirement 3.5).

### Donut Chart

```
ChartModule.drawDonut(canvas, data)
  data: [{ label: string, value: number, color: string }]

Algorithm:
  1. Compute total = sum of all values
  2. For each slice: startAngle += (value / total) * 2π
  3. ctx.arc() to draw arc; ctx.fill() each slice with assigned color
  4. Draw center circle (white fill) to create donut hole
  5. Draw legend below canvas (label + color swatch + percentage)
  6. Empty state: draw a grey circle + message if data is empty
```

### Bar Chart

```
ChartModule.drawBar(canvas, data)
  data: [{ label: string, spent: number, budget: number, color: string }]

Algorithm:
  1. Compute max Y = max(spent, budget) across all groups × 1.1 padding
  2. Draw Y-axis grid lines and labels
  3. For each category: draw two side-by-side bars (spent in sage green, budget in lighter green/grey)
  4. If spent > budget: spent bar colour changes to red
  5. Draw X-axis labels below each group
  6. Draw legend (spent colour, budget colour)
  7. Hidden/empty state: shown when no budgets are set for the month
```

### Chart Color Palette

A fixed palette of 8 colours is cycled through for category slices/bars:
```js
const CHART_COLORS = [
  '#4a7c59', '#6bab8b', '#a8d5ba', '#2d5a3d',
  '#8bc4a0', '#3d7a5a', '#c8e6d4', '#1e3d2b'
];
```

### Chart Resize Handling

Each canvas is sized via its CSS container width. On `window.resize`, a debounced handler (150 ms) re-renders both charts to avoid distortion on viewport size changes.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Transaction Storage Round-Trip

*For any* valid transaction object (non-empty description ≤ 100 chars, amount > 0, valid category, valid type, non-future date), after adding it and reading back from localStorage, the retrieved transaction SHALL be deeply equal to the one that was saved.

**Validates: Requirements 1.1, 7.1, 7.2**

---

### Property 2: Invalid Transaction Rejected

*For any* transaction submission where at least one field is invalid (empty or > 100-char description, amount ≤ 0 or non-numeric, missing category, missing date, or future date), the system SHALL not persist the transaction and the transaction list length SHALL remain unchanged.

**Validates: Requirements 1.2**

---

### Property 3: Transaction Delete Removes from Storage

*For any* non-empty transaction list, after deleting a specific transaction by its ID, that transaction SHALL no longer be present in localStorage and the transaction list length SHALL decrease by exactly one.

**Validates: Requirements 1.3**

---

### Property 4: Budget Storage Round-Trip

*For any* valid budget amount (> 0, numeric) set for any category name and any year-month string, reading that budget back from localStorage SHALL return the exact same numeric amount.

**Validates: Requirements 2.1, 7.1**

---

### Property 5: Budget Validation Rejects Invalid Amounts

*For any* budget value that is zero, negative, non-numeric (NaN, Infinity), or an empty string, the system SHALL reject the budget submission and any existing budget for that category-month pair SHALL remain unchanged.

**Validates: Requirements 2.2**

---

### Property 6: Over-Budget Status is a Function of Spend and Budget

*For any* (spent, budget) pair where both are non-negative numbers and budget > 0, the computed budget status SHALL be "over" if and only if spent > budget, the over-budget amount SHALL equal (spent − budget) in that case, and the remaining amount SHALL equal (budget − spent) otherwise. The result is the same regardless of how the same spend total was reached (one transaction vs. many transactions summing to the same amount).

**Validates: Requirements 2.3, 2.5, 2.6**

---

### Property 7: Category Name Uniqueness (Case-Insensitive)

*For any* existing category list and any attempt to add a category name that matches an existing name under case-insensitive comparison, the system SHALL reject the addition and the category list length SHALL remain unchanged.

**Validates: Requirements 5.2**

---

### Property 8: Category Storage Round-Trip

*For any* valid new category name (non-empty, ≤ 50 chars, case-insensitively unique relative to current categories), after adding it and reading back from localStorage, the category SHALL be present in the retrieved list.

**Validates: Requirements 5.1, 7.1**

---

### Property 9: Default Categories Are Undeletable

*For any* category in the set of default categories (`Food`, `Transport`, `Housing`, `Entertainment`, `Health`, `Education`, `Other`), an attempt to delete it SHALL be rejected and the category list SHALL remain unchanged.

**Validates: Requirements 5.5**

---

### Property 10: Filter Produces Only Matching Transactions

*For any* transaction array and any combination of active filter criteria (category filter, type filter, or both), every transaction in the filtered result SHALL satisfy all active criteria, and every transaction in the input that satisfies all active criteria SHALL appear in the result.

**Validates: Requirements 6.3, 6.4**

---

### Property 11: Sort Produces a Total Ordering

*For any* transaction array and any selected sort option (date-desc, date-asc, amount-desc, amount-asc, category-asc), the resulting list SHALL be a permutation of the input array and SHALL satisfy the sort predicate for every pair of adjacent elements.

**Validates: Requirements 6.1, 6.2, 1.5**

---

### Property 12: Monthly Summary Totals Are Internally Consistent

*For any* array of transactions filtered to a specific month, the computed summary SHALL satisfy: net balance = total income − total expenses; total income = sum of all income-type transaction amounts; total expenses = sum of all expense-type transaction amounts; and each category's total = sum of expense-type transaction amounts whose category matches, with no category double-counted or omitted.

**Validates: Requirements 4.3, 1.4**

---

### Property 13: Corrupted Storage Falls Back to Default State

*For any* malformed, partially malformed, or unparseable JSON string stored under any of the app's localStorage keys, on app load the system SHALL reset to a clean default state containing exactly the 7 default categories and empty transactions and budgets.

**Validates: Requirements 7.3**

---

### Property 14: Donut Chart Data Covers All Expense Categories

*For any* array of expense transactions for a selected month, the data segments produced for the donut chart SHALL sum to the total expense amount for that month and SHALL contain exactly one segment per unique expense category present in the transactions (no duplicates, no omissions).

**Validates: Requirements 3.1**

---

### Property 15: Bar Chart Data Represents All Budgeted Categories

*For any* combination of transactions and budgets for a selected month, the data produced for the bar chart SHALL contain exactly one entry per category that has a budget set for that month, with the `spent` value equaling the sum of expense transactions for that category in that month.

**Validates: Requirements 3.2**

---

### Property 16: Month Selector Range Reflects Earliest Transaction

*For any* non-empty array of transactions, the computed selectable month range SHALL have its lower bound equal to the year-month of the earliest transaction date and its upper bound equal to the current calendar month. For an empty transaction array, both bounds SHALL equal the current calendar month.

**Validates: Requirements 4.6**

---

## Error Handling

### LocalStorage Write Failures

All `localStorage.setItem` calls are wrapped in `try/catch`. If a `QuotaExceededError` (or any storage error) is thrown:
- The in-memory state is **not** mutated (rollback).
- A user-dismissable toast notification is displayed (e.g., "Could not save data — storage quota exceeded.").
- The UI reflects the pre-mutation state.

```js
function safeSave(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e };
  }
}
```

### LocalStorage Read / Corruption

On app initialisation, each key is read and parsed inside `try/catch`. If `JSON.parse` throws:
- All three keys are cleared.
- Default categories are seeded.
- A dismissable notification banner appears: "Your previous data could not be loaded and has been reset."

### Form Validation Errors

Inline error messages (`<span class="field-error">`) are inserted/removed adjacent to each form input. Errors clear as the user corrects the field (using `input` event listeners) or on form reset.

### Month Selector Change Failure

If reading from localStorage fails during a month-change event (e.g., storage becomes unavailable mid-session):
- A non-blocking toast notification is shown.
- The selected month reverts to the previously selected value.
- The Dashboard retains the previously loaded data.

### Chart Canvas Not Supported

If `canvas.getContext('2d')` returns `null`:
- An error message is rendered in the canvas's parent element.
- The rest of the Dashboard continues to function normally.

---

## Testing Strategy

### Overview

The app is plain JS with no build pipeline. Tests are written using **[Vitest](https://vitest.dev/)** (zero-config, ESM-friendly) for unit and property-based tests of pure logic, and **[fast-check](https://fast-check.dev/)** for property-based testing.

Only pure/logic functions are unit-tested directly (validation, filtering, sorting, summary calculation, storage serialization). DOM-interacting code is covered by integration/smoke tests using jsdom.

### Property-Based Tests

Each correctness property maps to a single property-based test run with a minimum of **100 iterations**. Each test is tagged with a comment referencing its design property.

Tag format: `// Feature: expense-budget-visualizer, Property N: <property_text>`

| Property | PBT Focus | Generator |
|----------|-----------|-----------|
| 1 | Transaction round-trip | Arbitrary valid Transaction objects |
| 2 | Invalid transaction rejection | Arbitrary objects violating ≥1 validation rule |
| 3 | Transaction delete removes from storage | Arbitrary non-empty transaction arrays |
| 4 | Budget round-trip | Arbitrary positive numbers, category strings, year-month strings |
| 5 | Budget validation rejects invalid | Arbitrary zero/negative/non-numeric budget values |
| 6 | Over-budget status function | Arbitrary (spent, budget) numeric pairs |
| 7 | Category name uniqueness (case-insensitive) | Arbitrary category name pairs differing only in case |
| 8 | Category storage round-trip | Arbitrary valid category names |
| 9 | Default categories are undeletable | Constant set of 7 default category names |
| 10 | Filter produces only matching transactions | Arbitrary transaction arrays + filter configs |
| 11 | Sort produces a total ordering | Arbitrary transaction arrays + sort options |
| 12 | Monthly summary totals consistency | Arbitrary month-filtered transaction arrays |
| 13 | Corrupted storage fallback | Arbitrary malformed JSON strings |
| 14 | Donut chart data covers all expense categories | Arbitrary expense transaction arrays |
| 15 | Bar chart data represents all budgeted categories | Arbitrary transaction arrays + budget maps |
| 16 | Month selector range reflects earliest transaction | Arbitrary transaction arrays with date fields |

### Unit Tests (Example-Based)

- Validation functions: at least 3 positive + 3 negative examples per function.
- `SummaryModule.computeTotals` with empty arrays, single-entry arrays, and mixed income/expense.
- `FilterSortModule` with edge cases: empty list, all-same-date, tied amounts.
- `ChartModule` color palette cycling (exactly 8 colours used cyclically).

### Integration / Smoke Tests

- App loads successfully with empty localStorage → default categories seeded, month defaults to current.
- App loads with pre-populated localStorage → all transactions, budgets, and categories restored.
- App loads with corrupted localStorage → reset notification shown, default state applied.

### Responsiveness

Manual testing checklist at: 320 px, 375 px, 768 px, 1024 px, 1440 px, 1920 px viewports. No horizontal scroll, no overlapping elements.

### Performance

A smoke test asserting that `document.readyState === 'complete'` and all summary cards are present within 2 seconds on empty localStorage (mocked timing).

---

## CSS Design Approach

### Design Language

- **Glassmorphism**: Cards and panels use `background: rgba(255,255,255,0.15)`, `backdrop-filter: blur(12px)`, `border: 1px solid rgba(255,255,255,0.3)`, `border-radius: 16px`.
- **Green Sage Gradient**: The page `<body>` background is a multi-stop linear gradient using sage green tones.
- **Typography**: System font stack; headings in a slightly darker sage, body text near-white for contrast on glass.

### CSS Custom Properties (Design Tokens)

```css
:root {
  --color-sage-dark:   #2d5a3d;
  --color-sage-mid:    #4a7c59;
  --color-sage-light:  #6bab8b;
  --color-sage-pale:   #a8d5ba;
  --color-glass-bg:    rgba(255, 255, 255, 0.15);
  --color-glass-border:rgba(255, 255, 255, 0.30);
  --blur-glass:        blur(12px);
  --radius-card:       16px;
  --radius-button:     8px;
  --shadow-card:       0 8px 32px rgba(31, 38, 135, 0.15);
  --transition-fast:   100ms ease;
  --transition-std:    200ms ease;
}
```

### Responsive Strategy

The layout uses CSS Grid at the top level:
- **≥ 1024 px**: Two-column grid — Dashboard (charts + budgets) on the left, Transaction List on the right.
- **768 px – 1023 px**: Single column; sections stack vertically.
- **< 768 px (mobile)**: Full-width single column; transaction cards become compact; charts shrink to container width.

Breakpoints are defined with `min-width` media queries only (mobile-first approach).

```css
/* Mobile first */
.app-grid { display: grid; grid-template-columns: 1fr; gap: 1.5rem; }

@media (min-width: 1024px) {
  .app-grid { grid-template-columns: 1fr 1fr; }
}
@media (min-width: 1440px) {
  .app-grid { grid-template-columns: 2fr 1fr; }
}
```

### Hover / Focus States

All interactive elements (buttons, inputs, selects) have explicit `:hover` and `:focus-visible` styles applied within `var(--transition-fast)` (100 ms) to satisfy Requirement 8.5.

```css
button:hover, button:focus-visible {
  background: var(--color-sage-light);
  outline: 2px solid var(--color-sage-pale);
  outline-offset: 2px;
  transition: var(--transition-fast);
}
input:focus-visible, select:focus-visible {
  outline: 2px solid var(--color-sage-pale);
  outline-offset: 2px;
  transition: var(--transition-fast);
}
```
