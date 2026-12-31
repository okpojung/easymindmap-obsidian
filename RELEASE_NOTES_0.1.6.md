# 0.1.6 — calendar fixes for 2027

Syncs the calendar code with EasyMindMap Core (PRs #713, #716, #717, #718).

- **Holidays (2027)**: removed the wrong "2027-03-03 presidential election day" (the next one is 2030-03-27). Labor Day (May 1) and Constitution Day (Jul 17) are public holidays from 2026, so their substitute holidays now appear (2027-05-03, 2027-07-19).
- **Week numbers**: Monday-start weeks now follow ISO 8601 (Korean standard KS X ISO 8601). 2027-01-04 is week 1 of 2027; 2026-12-28 to 2027-01-03 is week 53 of 2026. Sunday-start weeks keep the US-style rule.
- **Calendar table**: new leading week-number column.
- **Dialog**: the week-start labels name the rule (ISO 8601 / US style) and the select no longer clips them.
- **Tables**: long cells no longer split inline color tags.
- Not ported: red text color for Sundays/holidays (needs inline color rendering). Those days are bold only; Markdown stays free of HTML tags.
- 62 regression suites pass, including new 2027 calendar checks.
