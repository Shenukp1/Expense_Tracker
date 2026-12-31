# Budget Tracker

Household spending plans, monthly allocations, signed rollover, and transaction tracking.

## Language

**Budget Tracker**:
A contiguous single- or multi-month spending plan that groups ordered **Month Allocations** and controls whether **Rollover** carries in from a preceding tracker.
_Avoid_: Monthly Budget, budget plan

**Month Allocation**:
One calendar month inside a **Budget Tracker**, holding a base budget, signed **Rollover**, and its **Transactions**.
_Avoid_: budget month, monthly slot

**Rollover**:
Signed surplus (`+`) or deficit (`-`) carried chronologically from the preceding **Month Allocation**'s ending balance into the next.
_Avoid_: carry-over balance, leftover

**Transaction**:
A single expense or deposit recorded against a **Month Allocation**, optionally tagged with a **Category** and note.
_Avoid_: entry, record, expense item

**Category**:
A user-owned classification assigned to a **Transaction** to group and filter household spending.
_Avoid_: tag, label, bucket
