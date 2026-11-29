# FreshLoop — UI/UX Design Specification

## 1. Visual direction
Create a premium, modern SaaS product for real food-service teams. The interface should feel trustworthy, calm, efficient, and polished—not like a generic admin template.

Suggested visual language:
- Deep forest/evergreen as the primary brand color.
- Warm off-white or soft neutral surfaces for the main workspace.
- Muted sage and restrained amber for secondary/status accents.
- Dark charcoal text with strong contrast.
- Rounded but not overly pill-shaped cards, subtle borders, restrained shadows.
- Consistent spacing scale and typography hierarchy.
- Use icons consistently; do not rely on color alone to communicate status.

## 2. Brand
- Product name: **FreshLoop**
- Suggested tagline: **Smarter stock. Less waste.**
- Voice: clear, helpful, practical, confident, never alarmist.
- Use realistic sample data only in demo/seed mode and label it as sample data.

## 3. Main application shell
### Desktop
- Fixed or collapsible left sidebar with logo, organization switcher, primary navigation, and profile/settings at the bottom.
- Top bar with page title/breadcrumbs, global search where appropriate, notification/review indicator, and user menu.
- Main content area with consistent max-width, spacing, and responsive grids.

### Mobile/tablet
- Responsive navigation drawer or compact bottom navigation.
- Tables transform into readable stacked rows/cards where necessary.
- Forms remain usable without horizontal scrolling.
- Charts resize and retain readable labels.

## 4. Required screens
1. Public landing page: clear value proposition, product overview, feature sections, trust/safety statement, and sign-in/get-started actions.
2. Sign up/sign in/recovery.
3. Organization onboarding and invite/member management.
4. Dashboard: key inventory and waste metrics, recent activity, recorded-date review queue, and insight preview.
5. Ingredient list: search, category filters, sorting, pagination, create/edit/archive.
6. Ingredient detail: batches and stock movement history.
7. Receive stock: clear batch form with unit and operator-entered date fields.
8. Inventory: batch list, filters, locations, and movement actions permitted by role.
9. Waste log: record waste and review historical events.
10. Alerts/review queue: clearly state why an item appears and which recorded field triggered the reminder.
11. Reports: date filters, charts, tabular details, CSV export.
12. Insights: evidence-backed advisory summaries, data window, limitations, and human-review note.
13. Settings/profile/members.

## 5. Interaction states
Every data-driven screen must include:
- Initial loading skeleton.
- Empty state with a relevant next step.
- Validation errors beside the relevant fields.
- Success feedback after a confirmed server response.
- Recoverable error state with retry where appropriate.
- Disabled/loading states during submission.
- Confirmation for archive or other consequential actions.
- Permission-denied state where needed.

Never display success before the API confirms the operation. Do not use fake counters or static chart data in production views.

## 6. Dashboard content
Use metrics that can be computed accurately from persisted records, for example:
- Recorded inventory quantity (with unit/context).
- Number of active batches.
- Waste quantity for a selected period.
- Recent stock movements.
- Recorded-date items needing review.
- Most frequently logged waste categories.

Every metric needs a label, unit, period, and clear definition. Avoid combining incompatible units into a misleading total.

## 7. Accessibility
- Semantic page landmarks and heading order.
- Keyboard-accessible navigation, dialogs, menus, and tables.
- Visible focus indicators.
- Form labels and useful error announcements.
- Contrast meeting WCAG AA where practical.
- Charts accompanied by text summaries or data tables.
- Respect reduced-motion preferences.

## 8. Design quality checklist
- No inconsistent spacing, random colors, mixed icon styles, or unnecessary gradients.
- No clipped content or horizontal overflow at common viewport widths.
- Clear hierarchy and readable typography.
- Consistent table density, buttons, fields, dialogs, badges, and toasts.
- All visible controls perform a real action.
- Verify at desktop, tablet, and mobile sizes before declaring the UI complete.
