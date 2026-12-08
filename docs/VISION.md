# Vision

This page is the product context for the AVE App. The Product Owner agent and
all contributors read it first. Keep it current when goals, scope or priorities
change. Feature requests and bug reports go to
[GitHub issues](https://github.com/projecttogether/ave-app/issues), the only
backlog. Domain terms follow [CONTEXT.md](../CONTEXT.md).

## Purpose

The Allianz für Verantwortungsvolle Esskultur (AVE) is an alliance of community
catering businesses (Gemeinschaftsgastronomie): canteens, cafeterias and
caterers. Its members agree on shared, measurable targets for moving their
food purchasing toward the Planetary Health Diet, with scientific support for
the indicators.

The AVE App replaces manual status-quo surveys. Members enter their operating
data once per period and immediately see their progress against the alliance
targets, compared with anonymous benchmarks. The alliance team uses the same
data for its annual report.

The app measures seven indicators:

| Indicator | Target | Source |
| --- | --- | --- |
| Plant-based food | 75% of food spending | Operating data |
| Organic food | 40% of food spending | Operating data |
| Food waste | 30% reduction against the baseline | Operating data |
| Seasonal food | 60 points | Scoring questionnaire |
| Regional food | 20 points | Scoring questionnaire |
| Fair relationships (Fairtrade bananas, cocoa, coffee) | 90% | Operating data |
| Guest satisfaction | 75 points | Scoring questionnaire |

Targets and formulas come from the released formula policy; see
[Formula reliability](formula-reliability.md).

## Users

| Group | Role | Main needs |
| --- | --- | --- |
| Kitchen staff | `basic_user` | Enter operating data and scoring answers for their assigned kitchens |
| Organization managers | `org_manager` | See all kitchens of their organization, manage kitchens and the team, answer the reflection questionnaire |
| Read-only viewers | `org_view_only`, `global_view_only` | Read results for one organization or for all organizations |
| Alliance team | `admin`, `super_admin` | Manage organizations and users, freeze reporting years, export data, edit texts, see the alliance overview |

The user interface is in German.

## Principles

- **Correct numbers first.** A missing value is unknown, not zero. Released
  formulas are versioned, and archived reports never change. The app does not
  guess baselines, split quarters into months or clean up history silently.
- **Each organization sees only its own data.** PostgreSQL enforces the
  isolation. Benchmarks need at least five organizations, so that no single
  member can be identified.
- **Transparent calculations.** Every result shows its inputs, exclusions and
  formula, and can be exported for reconciliation.
- **Low effort for kitchens.** Each kitchen chooses monthly, quarterly or
  yearly entry, and the app lists the data still missing as tasks.
- **Privacy and security by default.** Passwordless login, minimal personal
  data, audit logging and data export on request.
- **Open source.** The app is AGPL-3.0 free software on a self-hosted stack.
  The AVE name and logo are not covered by the license.

Out of scope (from [Quarterly reporting](quarterly-reporting.md)): fiscal
calendars, estimated monthly splits, cumulative year-to-date inputs and a
quarterly scoring questionnaire.

## What exists today

**For kitchens and organizations**

- Login by email code or passkey.
- Onboarding for new users.
- Operating data entry per kitchen: monthly, quarterly or yearly, with drafts,
  autosave and explicit publication; CSV import with a preview.
- Food-waste baseline per kitchen and reduction tracking.
- Annual scoring questionnaire per kitchen; reflection questionnaire per
  organization.
- Task list of missing periods and questionnaires.
- Dashboard with progress on all seven indicators, indicator detail pages,
  trends and a calculation breakdown.
- Comparison with alliance benchmarks.
- "My data": view and export datasets (readable CSV and CSV for re-import).
- Methodology page explaining every formula.
- Organization team: invite members, assign kitchens, suspend members.
- Personal settings: name, passkeys, sign out of all devices, export personal
  data.

**For the alliance team**

- Manage users, organizations and kitchens; act as a user for support.
- Alliance overview across all member organizations.
- Freeze a reporting year, which archives immutable reports.
- Data export across organizations and review of all datasets.
- Edit app texts and methodology content.
- Audit log.

## Roadmap

The GitHub issues hold the detailed backlog. This section only lists the
direction.

**Now**

- Easier login. (to confirm: scope and what is still open; the old board card
  has no description)

**Next**

- Indicator updates for the 2027 reporting year, agreed with the alliance's
  scientific partner. (to confirm: list of changes; planned as a sprint around
  January–February 2027)
- Further development of the food-waste indicator. (to confirm: what changes in
  the app)

**Later**

- Quantitative measurement for seasonal and regional food instead of the
  self-assessment questionnaire, for example with a seasonal calendar and
  supplier data. (to confirm: timing)
- A regional value creation indicator. (to confirm: whether it becomes an app
  indicator)
- Import from external systems, such as food-waste measurement systems and
  guest feedback tools. (to confirm: still wanted)
- Member portal content that moves into the app. (to confirm: which content,
  and whether it is done)

## Open questions

- Which product decisions from the old Notion board should be recorded here?
  The board holds only one card today.
- Who decides priorities, and who accepts a finished feature?
- What changes for the 2027 reporting year, and by when must they be live?
- Does the annual report need anything from the app beyond the current
  exports?
- Should new organizations outside the current members be able to use the app?
- Should the user interface support languages other than German?
