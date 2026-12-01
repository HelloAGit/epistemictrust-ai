# Tutorials

The Tutorials navigation module contains eight guided lessons based on the supplied recommendations. They cover question scoping, first packet analysis, trust scores and calibration, source inspection, uncertainty and counterfactuals, professional applications, specialist agents, and review and sharing.

The question builder combines a topic, population, outcome and period into a scoped prompt. It does not call a provider. Practice links load synthetic evidence packets directly into Evidence Studio and open a named view. Opening the Specialist agents view does not start a live run. The same production authentication and cost controls apply when the user explicitly starts an agent run.

Five downloadable packets cover remote work, association and causation, a fictional healthcare trial, a local traffic policy trial and retail order status. Every excerpt is authored fiction. Each packet has two exact claim spans, two documents and one deliberately unsupported inference. All have 90% dimension coverage before adding any reviewer history.

Knowledge checks give immediate feedback. Completion is self-marked and stored as lesson IDs in browser storage under `et_tutorial_progress_v1`. Clear tutorial progress removes those IDs. A scoped question draft stays in memory during the session.

The lessons distinguish reported confidence, a heuristic evidence index and calibration measured against reference outcomes. They describe URLs as unverified until independently retrieved and checked, reviewer profiles as self-declared, and role agreement as judgments from the configured model.

Run `npm test` to validate all tutorial packets. Run `npm run test:browser` for desktop and mobile checks of question scoping, knowledge checks, saved progress, downloads, Evidence Studio handoffs and the absence of automatic billable calls.
