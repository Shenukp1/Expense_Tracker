# Centered `+` bottom dock with Overview in the top header

With five top-level screens (`Overview`, `Budgets`, `Transactions`, `Recurring`, `Savings`), we kept the symmetrical four-tab floating bottom dock flanking the centered quick-add `+` button (`Budgets`, `Transactions`, `+`, `Recurring`, `Savings`) and placed `Overview` (`/`) in the top header alongside the brand link. This keeps the four daily and planned workspaces inside mobile thumb reach with `>= 44px` touch targets while treating `Overview` as the top-left home anchor.

## Considered Options

- **Five tabs in the dock with `+` on the trailing edge:** Breaks the centered `+` symmetry and tightens tab spacing on `390px` phones.
- **Keep `Overview` in the dock and move `Transactions` to the header:** Demotes a daily workflow out of primary thumb navigation.

## Consequences

- Mobile and desktop share the same centered `+` bottom dock and upward quick-add menu, styled in Warm Obsidian colors.
- The top header carries `Overview` on the left (paired with `budget tracker` on `sm+`) and the `[person] [username] [currency]` settings link on the right across all screen sizes.
