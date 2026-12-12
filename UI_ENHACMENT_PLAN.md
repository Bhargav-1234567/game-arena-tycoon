# Gaming Zone Tycoon — Complete UI Audit and Google Stitch Design Reference Package

## 1. Objective

I am planning to redesign the complete user interface of Gaming Zone Tycoon using Google Stitch.

Your responsibility is to thoroughly inspect the existing project, identify every implemented UI element, capture screenshots, document its functionality, and prepare structured design reference data and prompts that I can provide to Google Stitch.

This is a UI discovery, documentation, and screenshot collection task, not a UI implementation task.

Do not redesign or modify the existing game UI.

## 2. Strict Discovery Rules

- Analyze the complete existing codebase before starting.
- Discover all UI components, screens, overlays, menus, modals, popovers, panels, and interactive elements.
- Do not rely exclusively on the examples mentioned in this prompt.
- Treat the existing codebase and actual running game as the source of truth.
- Do not assume functionality that does not exist.
- Do not invent UI elements or features.
- Clearly distinguish implemented, partially implemented, inaccessible, and planned features.
- If something cannot be verified, explicitly document it.
- Do not silently skip any UI element, regardless of its size or importance.
- Do not modify existing game mechanics, business logic, economy, save data, or production UI.

## 3. UI Scope

Identify and document everything that belongs to the user interface.

The following categories are examples and are not an exhaustive list. Include them only where they actually exist in the project.

### Global UI and Gameplay HUD

- Top menu
- Side menu
- Bottom menu
- Navigation controls
- Currency indicators
- Income and expense indicators
- Player information
- Level and progression indicators
- Popularity indicators
- Notifications
- Game speed and time controls
- Joystick and movement controls
- Floating action buttons
- Contextual interaction buttons
- Gameplay overlays

### Building and Placement

- Building menu
- Item categories
- Item selection
- Item cards
- Placement controls
- Rotation controls
- Removal controls
- Confirmation dialogs
- Building restrictions and warning messages
- Placement-related UI states

### Equipment and Item Management

- All available equipment categories
- Individual item cards
- Item details
- Item details modals
- Upgrade interfaces
- Equipment statistics
- Level indicators
- Purchase controls
- Equipment customization
- PC components
- Inventory
- Attach and detach interfaces
- Maintenance and repair interfaces

### Management Interfaces

- Employee management
- Employee hiring
- Employee details
- Employee upgrades
- Task assignment
- Customer-related information
- Financial management
- Revenue and expense information
- Business statistics
- Lounge management
- Tournament management
- Other management interfaces discovered in the codebase

### Game Lab

- Game Lab main screen
- Individual mini-game selection cards
- Mini-game menus
- Level selection
- Instructions
- Health and life indicators
- Reward previews
- Pause interfaces
- Success screens
- Failure screens
- Reward collection
- Reward reroll interfaces
- Mini-game-specific HUD elements

### Store and Progression

- Store
- Game purchasing interfaces
- Currency purchasing interfaces
- Reward interfaces
- Season pass
- Progression systems
- Unlocking interfaces
- Locked content
- Reward claim interfaces
- Purchase confirmations

### Supporting UI

- Settings
- Pause menu
- Loading screens
- Tutorials
- Onboarding
- Tooltips
- Toast messages
- Alerts
- Confirmation dialogs
- Error messages
- Empty states
- Dropdowns
- Tabs
- Filters
- Search inputs
- Sliders
- Progress bars
- Badges
- Labels
- Buttons
- Close buttons
- Back buttons
- Scrollable containers
- Pagination
- Context menus
- Small indicators
- Floating panels
- Any other visible UI element

Even the smallest reusable or contextual UI element must be included in the audit.

## 4. Exclusions

Do not consider the following as UI redesign targets:

- Three.js game canvas itself
- 3D models
- Characters
- Character animations
- Buildings and environments
- Equipment 3D meshes
- Lighting
- Materials
- Textures
- Camera systems
- World geometry
- Roads and surrounding environments

However, any interactive UI displayed above, inside, or alongside the 3D canvas must be included.

This includes screen-space overlays and world-space UI, such as interaction buttons, progress indicators, labels, and status indicators, where implemented.

The game canvas may remain visible in contextual screenshots to demonstrate how the UI appears during gameplay. It must not be treated as a redesign target.

## 5. Complete UI Inventory

Before capturing screenshots, create a master inventory of all discovered UI components.

Inspect:

- Application entry points
- UI component directories
- Routes
- Conditional rendering
- Modal and overlay systems
- State management
- Event-driven UI
- Feature-specific components
- Shared and reusable components
- Responsive styles
- UI rendered through Three.js, HTML, CSS, or other rendering mechanisms

Assign a unique identifier to every discovered UI component.

For each component, record:

- Unique UI ID
- Component name
- Feature category
- Source file path
- Parent component or screen
- Purpose
- How to open or trigger it
- Required game state
- Available interactions
- Available UI states
- Desktop availability
- Mobile availability
- Implementation status
- Screenshot capture status

Do not consider the audit complete until every discovered UI component has been accounted for.

## 6. Screenshot Requirements

Capture screenshots of every implemented UI element in both desktop and mobile layouts.

### Desktop

Use a representative desktop viewport, preferably 1920 × 1080, unless the existing game has a different intended desktop resolution.

### Mobile

Determine the actual supported mobile orientation and responsive behavior from the project.

Capture the UI in its intended mobile orientation.

If both landscape and portrait orientations are supported, capture both.

Record the exact viewport dimensions used for every screenshot.

Do not assume that desktop UI and mobile UI are identical.

### Screenshot Types

Where applicable, capture:

1. Full-screen contextual screenshot showing the UI within the running game.
2. Focused screenshot of the individual UI component.
3. Additional screenshots for materially different UI states.

Do not hide or alter UI elements merely to improve the appearance of screenshots.

Focused screenshots may be cropped from actual screenshots, but must accurately represent the existing UI.

### Screenshot Quality

- Save screenshots as PNG.
- Ensure text is readable.
- Avoid unnecessary compression.
- Wait for fonts, assets, and UI animations to finish loading.
- Avoid accidental clipping.
- Ensure overlays are fully visible.
- Capture scrollable interfaces in multiple sections when necessary.
- Do not miss content located below the visible viewport.
- Do not use generated mockups as substitutes for actual screenshots.

## 7. UI State Coverage

Do not capture only the default appearance of each component.

Discover and capture all materially different implemented states, where applicable:

- Default
- Open and closed
- Selected and unselected
- Enabled and disabled
- Locked and unlocked
- Affordable and unaffordable
- Available and unavailable
- Empty and populated
- Loading
- Error
- Success
- Warning
- Confirmation
- Expanded and collapsed
- Hover and active states
- Upgrade available
- Maximum upgrade level
- Insufficient currency
- Reward available
- Reward claimed
- Different active tabs
- Different item categories

These are examples, not mandatory states for every component.

Only document states that actually exist.

For repeated components with identical layouts, document the shared component and capture representative instances. Capture additional instances whenever their content, actions, layout, or appearance differs meaningfully.

Do not omit individual items from the inventory simply because they share a component.

## 8. Screenshot Automation

Prefer automated browser-based screenshot collection using Playwright or the project's existing browser testing infrastructure.

Determine the appropriate approach after inspecting the project.

The automation should:

- Launch the existing game.
- Navigate through available UI flows.
- Open menus, panels, dialogs, and overlays.
- Interact with UI controls.
- Capture desktop and mobile screenshots.
- Capture different implemented UI states.
- Save screenshots using consistent naming conventions.
- Record the result of each capture.

Use an isolated test environment or disposable save data.

Do not modify real player data or production services.

If a particular UI state cannot be reached through normal interactions, investigate whether existing development tools, test fixtures, or safe local test mechanisms can expose it.

Do not add permanent debug controls to the production game.

If temporary instrumentation is necessary, keep it isolated, document it, and ensure it does not become part of the production implementation.

If a screenshot cannot be captured, record the exact reason instead of silently skipping it.

## 9. Output Directory Structure

Create a dedicated directory at the project root:

```text
ui-design-reference/
├── README.md
├── UI-INVENTORY.md
├── UI-INVENTORY.json
├── UI-FLOWS.md
├── UI-DESIGN-AUDIT.md
├── STITCH-MASTER-PROMPT.md
├── CAPTURE-REPORT.md
│
├── screenshots/
│   ├── desktop/
│   │   └── [discovered-feature]/
│   └── mobile/
│       └── [discovered-feature]/
│
├── stitch-prompts/
│   └── [discovered-feature]/
│       ├── FEATURE-CONTEXT.md
│       ├── DESKTOP-PROMPT.md
│       └── MOBILE-PROMPT.md
│
└── scripts/
    └── [screenshot-automation-files]
```

Generate feature directories dynamically based on the actual discovered features.

Do not create fictional feature documentation.

Use a consistent screenshot naming convention:

```text
[ui-id]__[component]__[state]__[platform].png
```

## 10. Feature Documentation for Google Stitch

For every discovered feature or logically related group of UI components, create a dedicated feature context document.

Include:

### Feature Overview

- Feature name
- Purpose
- How the player accesses it
- Relationship to other game features

### Existing Functionality

- Available actions
- Displayed information
- Interactive controls
- Navigation behavior
- Relevant game states
- Existing restrictions
- Confirmation and validation behavior

### Screenshot References

- Screenshot file paths
- UI component IDs
- Platform
- Viewport dimensions
- State represented by each screenshot

### Existing Design Observations

Identify observable UI problems, where present:

- Website-like appearance
- E-commerce-like appearance
- Inconsistent styling
- Excessive whitespace
- Poor visual hierarchy
- Small touch targets
- Unnecessary visual clutter
- Inconsistent typography
- Poor mobile responsiveness
- Overlapping UI
- Difficult navigation
- Insufficient gameplay visibility

Separate verified observations from subjective design recommendations.

### Functionality Preservation

Clearly document all information, controls, interactions, and states that must remain available after redesign.

Do not allow visual redesign to accidentally remove existing functionality.

## 11. Generate Dedicated Google Stitch Prompts

Create separate desktop and mobile redesign prompts for each discovered feature.

Each prompt must be self-contained and usable independently in Google Stitch when accompanied by its referenced screenshots.

Every prompt must include:

- Game context
- Feature purpose
- Screenshot references
- Existing UI structure
- Actual functionality
- Required information
- Available actions
- UI states
- Existing design problems
- Responsive requirements
- Visual redesign requirements
- Functionality preservation requirements
- Expected design output

Do not generate generic prompts that simply request a modern UI.

Each prompt must explain the actual feature sufficiently for Google Stitch to produce a meaningful redesign.

## 12. Global Design Direction for Stitch

Gaming Zone Tycoon is a 3D gaming-zone management and simulator game.

The redesigned UI should:

- Look like a professionally developed simulator or tycoon game.
- Avoid looking like an e-commerce website, SaaS application, ERP system, or administrative dashboard.
- Establish a consistent game-specific visual identity.
- Use visually engaging but readable typography.
- Maintain clear visual hierarchy.
- Use recognizable gaming-style icons, panels, buttons, and indicators.
- Provide appropriate visual feedback for interactive elements.
- Clearly distinguish selected, locked, disabled, and available states.
- Prioritize mobile usability.
- Maintain desktop usability.
- Preserve visibility of the gameplay environment wherever appropriate.
- Use reusable design components.
- Maintain consistency across every feature.
- Remain practical to implement using the project's existing frontend technology.

Do not arbitrarily impose a specific color palette, visual theme, or artistic direction.

Google Stitch should propose a coherent visual direction based on the existing game, screenshots, and provided requirements.

## 13. Master Stitch Prompt

Create `STITCH-MASTER-PROMPT.md`.

This document should establish the shared design context for the entire game.

Include:

- Verified game overview
- Implemented game features
- Core gameplay flow
- Existing UI architecture
- Supported platforms and orientations
- Common UI components
- Global navigation patterns
- Shared design requirements
- Responsive design requirements
- Functionality preservation rules
- Design consistency requirements
- Recommended reusable design system components
- Instructions for interpreting feature-specific prompts

The master prompt should establish a consistent design language that can be reused when redesigning individual features in Google Stitch.

## 14. UI Navigation and Interaction Flows

Create `UI-FLOWS.md` documenting the actual navigation and interaction relationships between UI components.

Include:

- Entry points
- Parent and child screens
- Menu navigation
- Modal opening and closing behavior
- Purchase flows
- Upgrade flows
- Inventory flows
- Reward flows
- Other discovered feature-specific flows

Use Mermaid diagrams where they improve clarity.

Only document verified flows.

## 15. Final Coverage Report

Create `CAPTURE-REPORT.md` containing:

- Total discovered UI components
- Total discovered feature groups
- Total identified UI states
- Desktop screenshots captured
- Mobile screenshots captured
- Successfully documented components
- Partially documented components
- Components that could not be captured
- Missing screenshots
- Reasons for missing screenshots
- Responsive issues discovered
- Generated Stitch prompts
- Any assumptions or limitations

Cross-check the final screenshot collection against the master UI inventory.

Every discovered component must have an explicit capture and documentation status.

Do not claim complete coverage if any UI elements or states remain unverified.

## 16. Execution Order

Execute the task in the following order:

1. Inspect the complete codebase.
2. Identify the actual game architecture and UI rendering mechanisms.
3. Discover all implemented UI components.
4. Create the master UI inventory.
5. Identify navigation flows and required game states.
6. Prepare screenshot automation.
7. Capture desktop screenshots.
8. Capture mobile screenshots.
9. Capture additional UI states.
10. Cross-check screenshot coverage against the inventory.
11. Generate feature-specific documentation.
12. Generate the master Google Stitch prompt.
13. Generate feature-specific desktop and mobile Stitch prompts.
14. Generate the final coverage report.
15. Verify the complete output directory.

## 17. Final Instructions

This task is not complete simply because the major screens have been captured.

Small buttons, contextual overlays, tooltips, notifications, confirmation dialogs, nested modals, individual item interfaces, and conditionally rendered UI are equally important.

Do not redesign the UI.

Do not implement new features.

Do not change existing game behavior.

Do not invent missing functionality.

Do not stop after creating a plan. Execute the discovery, screenshot collection, documentation, and prompt generation.

If any technical blocker prevents execution, document the blocker, complete all unaffected work, and clearly explain what remains incomplete.

The final deliverable must be a comprehensive, organized, screenshot-based UI reference package that allows Google Stitch to redesign Gaming Zone Tycoon feature by feature without losing existing functionality.


## Token and Quota Optimization !!!!IMPORTANT!!!!!!

- Exclude node_modules, build outputs, dependencies, binary assets, 3D models, textures and unrelated files from codebase analysis.
- Use targeted file searches instead of repeatedly reading the entire codebase.
- Create and maintain a persistent UI inventory.
- Use Playwright scripts for bulk screenshot capture instead of manually performing every interaction through AI tool calls.
- Save screenshots directly to disk.
- Do not load every captured screenshot into the AI context. Inspect representative screenshots and investigate failed or visually inconsistent captures.
- Reuse existing discoveries and documentation.
- Avoid duplicate analysis across desktop and mobile.
- Generate documentation directly into the requested files instead of printing it in the conversation.
- Maintain a progress file named PROGRESS.md so another session or model can resume the operation without repeating completed work.
- Prioritize complete UI coverage and accuracy while minimizing unnecessary token consumption.