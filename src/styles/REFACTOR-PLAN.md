# CSS restructuring plan

1. Preserve the original stylesheet and rule order when moving feature blocks.
2. Separate global reset and reusable primitives from HUD, build, reception, equipment, infrastructure and management rules.
3. Split the Game Lab stylesheet into its lobby, pass, inventory, store, and individual mini-game styles, preserving all nested media queries.
4. Trace mixed selectors and shared utility classes to their actual consumers, then move only genuine shared rules into common styles.
5. Build after each migration, run unit tests, and compare desktop and mobile rendering manually.

Progress: The first base stylesheet blocks and the arcade sections have been separated. Reception, rig inspector, management scorecards, inventory armory, rig sockets, Game Lab hub, puzzle HUD and game details were split in cascade order. Game Lab puzzle, inventory, hardware slots and startup error base rules are split. The identified mixed responsive blocks are split into ordered feature fragments. Arcade HUD, district, shift, building and management blocks are split. Each responsive fragment keeps its original breakpoint and position in the cascade.

Responsive fragments were moved into their feature stylesheets and the separate responsive files removed. Because this changes cross-feature cascade positions, manually compare desktop and mobile layouts.
