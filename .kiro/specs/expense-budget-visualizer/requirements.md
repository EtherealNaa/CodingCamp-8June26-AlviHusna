# Requirements Document

## Introduction

The Expense & Budget Visualizer is a client-side web application that enables users to track personal expenses and budgets visually. Built with plain HTML, CSS, and Vanilla JavaScript, the app stores all data in the browser's Local Storage with no server required. It provides an intuitive, minimal interface with glassmorphism aesthetics and a green sage gradient design, allowing users to add/manage transactions, set budgets per category, visualize spending trends, and view monthly summaries — all within a single-page experience.

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single income or expense entry consisting of a description, amount, category, type (income or expense), and date.
- **Category**: A label used to classify transactions (e.g., Food, Transport, Entertainment). Categories may be default or user-defined.
- **Budget**: A monthly spending limit set by the user for a specific Category.
- **Local_Storage**: The browser's built-in Web Storage API used for persisting all app data client-side.
- **Dashboard**: The main view of the App showing summary statistics, charts, and recent transactions.
- **Monthly_Summary**: A view aggregating all Transactions within a selected calendar month, grouped by Category.
- **Transaction_List**: The component displaying all recorded Transactions with sorting and filtering controls.
- **Chart**: A visual representation (bar, donut) rendered on an HTML canvas element to depict spending or budget data.
- **Category_Manager**: The UI component that allows users to create and delete custom Categories.

---

## Requirements

### Requirement 1: Transaction Management

**User Story:** As a user, I want to add, view, and delete transactions, so that I can maintain an up-to-date record of my income and expenses.

#### Acceptance Criteria

1. WHEN a user submits the transaction form with a valid description (1–100 characters), amount greater than zero, category, type (income or expense), and a date that is not in the future, THE App SHALL save the Transaction to Local_Storage and display it in the Transaction_List without a page reload.
2. WHEN a user submits the transaction form with a missing or invalid field (empty or >100-character description, amount ≤ 0 or non-numeric, no category selected, no date, or a future date), THE App SHALL display an inline validation error message adjacent to each invalid field and SHALL NOT save the Transaction; the error messages SHALL remain visible until the user corrects the field or dismisses the form.
3. WHEN a user clicks the delete button on a Transaction, THE App SHALL remove that Transaction from Local_Storage and remove it from the Transaction_List immediately without a page reload.
4. THE App SHALL display the total income, total expenses, and net balance (net balance = total income − total expenses, which may be negative) on the Dashboard, recalculating these values after every add or delete operation.
5. THE Transaction_List SHALL display each Transaction's description, amount, category, type, and date, ordered by date descending by default.
6. IF Local_Storage becomes unavailable during a save operation, THEN THE App SHALL display an inline error message informing the user that the Transaction could not be saved and SHALL NOT silently discard the data.

---

### Requirement 2: Budget Management

**User Story:** As a user, I want to set a monthly budget per category, so that I can monitor and control my spending against defined limits.

#### Acceptance Criteria

1. WHEN a user sets a budget amount greater than zero for a Category in a given month, THE App SHALL save that Budget to Local_Storage and display the budget value alongside the Category in the Dashboard.
2. WHEN a user sets a budget amount that is zero, negative, non-numeric, or empty for a Category, THE App SHALL display a validation error message adjacent to the budget input and SHALL NOT save the Budget.
3. WHILE a Category's total expenses for the current month exceed its Budget, THE App SHALL display a warning indicator — specifically a red-colored text label reading "Over Budget" and a red progress bar exceeding 100% fill — on that Category's budget row in the Dashboard.
4. WHEN a user updates an existing Budget for a Category, THE App SHALL overwrite the previous Budget value in Local_Storage and refresh the Dashboard display within 300ms.
5. IF a Category has a Budget set for the currently selected month and its total expenses are less than or equal to the Budget, THEN THE App SHALL display the remaining budget as (Budget − total expenses) alongside the Category in a positive format (e.g., "+ $X.XX remaining").
6. IF a Category has a Budget set for the currently selected month and its total expenses exceed the Budget, THEN THE App SHALL display the overspent amount as (total expenses − Budget) alongside the Category in a negative format (e.g., "− $X.XX over budget").

---

### Requirement 3: Data Visualization

**User Story:** As a user, I want to see charts representing my spending patterns, so that I can quickly understand where my money is going.

#### Acceptance Criteria

1. THE App SHALL render a donut Chart on the Dashboard showing expense distribution across Categories for the currently selected month.
2. THE App SHALL render a bar Chart on the Dashboard comparing total expenses against the Budget for each Category that has a Budget set.
3. WHEN the user adds or deletes a Transaction, THE App SHALL update all Charts on the Dashboard within 300ms of the save operation completing to reflect the current data.
4. IF no Transactions exist for the selected month, THEN THE App SHALL display an empty-state placeholder message in place of each Chart.
5. THE App SHALL render all Charts using the HTML canvas element without external charting libraries.
6. THE App SHALL default the month selector used by Charts to the current calendar month on initial load.
7. IF no Categories have a Budget set for the selected month, THEN THE App SHALL hide the budget comparison bar Chart and display a message prompting the user to set a budget.

---

### Requirement 4: Monthly Summary View

**User Story:** As a user, I want to view a summary of my income and expenses grouped by month, so that I can track financial trends over time.

#### Acceptance Criteria

1. THE App SHALL provide a month selector control (month and year) that filters all Dashboard data — Transactions, Charts, and budget comparisons — to the selected month.
2. WHEN the user changes the selected month, THE App SHALL reload the Dashboard data for the newly selected month within 300ms; IF the reload fails due to a Local_Storage read error, THEN THE App SHALL display a non-blocking error notification and retain the previously selected month.
3. THE Monthly_Summary SHALL display total income, total expenses, net balance (net balance = total income − total expenses for the selected month), and a per-Category expense breakdown listing each Category name and its total expense amount for the selected month.
4. WHEN no Transactions exist for a selected month, THE Monthly_Summary SHALL display a message indicating no data is available for that period.
5. THE App SHALL default the month selector to the current calendar month on initial load.
6. THE App SHALL restrict the month selector to a range from January of the year of the earliest recorded Transaction to the current calendar month; IF no Transactions exist, THEN the selectable range SHALL be limited to the current calendar month only.

---

### Requirement 5: Category Management

**User Story:** As a user, I want to create and manage custom expense categories, so that I can tailor the app to my personal spending habits.

#### Acceptance Criteria

1. WHEN a user submits a new category name that is non-empty, at most 50 characters, and does not already exist (case-insensitive), THE Category_Manager SHALL save the new Category to Local_Storage and add it to all category selection dropdowns immediately without a page reload.
2. WHEN a user submits a category name that is empty, exceeds 50 characters, or already exists (case-insensitive), THE Category_Manager SHALL display a validation error message adjacent to the category name input and SHALL NOT create a duplicate or invalid Category.
3. WHEN a user deletes a custom Category that has no associated Transactions, THE Category_Manager SHALL remove it from Local_Storage and from all category dropdowns immediately without a page reload.
4. IF a user attempts to delete a custom Category that has one or more associated Transactions, THEN THE Category_Manager SHALL display a confirmation dialog warning the user that all associated Transactions will also be permanently deleted; IF the user confirms, THEN THE Category_Manager SHALL delete the Category and its associated Transactions from Local_Storage; IF the user cancels, THEN THE Category_Manager SHALL close the dialog and make no changes.
5. THE App SHALL provide a set of default Categories (Food, Transport, Housing, Entertainment, Health, Education, Other) that are available on first launch; IF a user attempts to delete a default Category, THEN THE App SHALL reject the action and display an error message stating that default categories cannot be deleted.

---

### Requirement 6: Transaction Sorting and Filtering

**User Story:** As a user, I want to sort and filter my transaction list, so that I can quickly find and analyze specific transactions.

#### Acceptance Criteria

1. THE Transaction_List SHALL provide a sort control allowing the user to sort Transactions by date (newest first, oldest first), amount (highest first, lowest first), or category (A–Z alphabetical).
2. WHEN the user selects a sort option, THE Transaction_List SHALL re-render the sorted list within 200ms without reloading the page.
3. THE Transaction_List SHALL provide a filter control allowing the user to filter Transactions by Category (one specific category or all) or by type (income, expense, or all).
4. WHEN the user applies a filter, THE Transaction_List SHALL display only Transactions matching all selected filter criteria within 200ms, while preserving the currently active sort order.
5. WHEN the user resets the filter and sort controls to their default state (type = all, category = all, sort = date newest first), THE Transaction_List SHALL display all Transactions for the selected month in date-descending order within 200ms.
6. IF a filter combination produces no matching Transactions, THEN THE Transaction_List SHALL display an empty-state message (e.g., "No transactions match the selected filters") instead of a blank list.

---

### Requirement 7: Data Persistence

**User Story:** As a user, I want my data to be automatically saved and restored, so that I never lose my records when I close or refresh the browser.

#### Acceptance Criteria

1. THE App SHALL write all Transaction, Budget, and Category data to Local_Storage after every create, update, or delete operation, with no explicit save action required from the user.
2. WHEN the App loads in a browser, THE App SHALL read all Transactions, Budgets, and Categories from Local_Storage and restore the Dashboard to the state from the previous session.
3. IF Local_Storage data is corrupted, partially corrupted, or unparseable on load, THEN THE App SHALL reset to an empty default state (with default Categories only) and display a user-dismissable non-blocking notification informing the user that previous data could not be loaded.
4. THE App SHALL store all data exclusively in Local_Storage with no network requests to external servers.
5. IF a write operation to Local_Storage fails due to a storage quota being exceeded, THEN THE App SHALL display a user-dismissable error notification informing the user that data could not be saved due to insufficient storage, and SHALL NOT silently discard the data.

---

### Requirement 8: Visual Design and Responsiveness

**User Story:** As a user, I want a clean, visually appealing interface, so that the app is pleasant and intuitive to use.

#### Acceptance Criteria

1. THE App SHALL apply a glassmorphism visual style — specifically, card and panel components SHALL have semi-transparent backgrounds with a CSS backdrop-filter blur applied, and the page background element SHALL display a green sage gradient — across all UI components.
2. THE App SHALL display a responsive layout that adapts to viewport widths from 320px to 1920px without horizontal scrolling or overlapping elements.
3. THE App SHALL use a single CSS file located at `css/styles.css` and a single JavaScript file located at `js/app.js`.
4. THE App SHALL load and render the initial Dashboard view within 2 seconds on the current stable release of Chrome, Firefox, or Edge with an empty Local_Storage state.
5. WHEN a user hovers over or focuses a button or interactive control, THE App SHALL display a visible hover or focus-visible state within 100ms of the interaction; WHEN a user focuses a form input, THE App SHALL display a focus-visible ring within 100ms of the interaction.
