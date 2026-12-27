# Repository Instructions

This repository maintains reusable Codex instructions and templates.

- Keep general rules concise and applicable across projects.
- Make it clear which placeholders users need to replace in each template.
- Prefer concrete steps and verifiable results.
- Do not store secrets or private credentials.
- When copying content from `templates/` into a project, check it for project-specific assumptions.

## Implementation Language

- Write implementation code in English. Use English for identifiers, code comments, and technical error messages. Follow the product requirements for user-facing text.

## Separation of the GUI and Business Logic

- Keep business logic independent of the GUI, the browser, and desktop frameworks. Place domain rules, business validation, and application workflows in the business logic.
- The GUI collects input, invokes use cases through a well-defined, client-independent interface, and displays results. Business logic must have no GUI dependencies.
- Web and future desktop clients must be able to use the same use cases. Keep business rules intact and reusable when replacing the GUI.
- Ensure that business rules and use cases can be tested without launching a GUI.

## Architecture

- Keep the deployment compatible with Firebase's Spark plan. Use in-process application interfaces for business use cases. This architecture does not require a separate REST API, an OpenAPI contract, or a server runtime.
- Treat the UI framework as a presentation choice. A desktop shell may reuse the web client and its application interfaces while keeping desktop-specific integrations at the boundary.
- Keep dependencies pointing toward business logic. Isolate Firebase, storage, and other external services behind interfaces at the boundary. Keep vendor-specific types out of domain models and shared use-case contracts.
- Enforce authorization at the trusted backend or data-service boundary, including direct access to private files. Keep private data and lead sheets out of public hosting assets.
- Prefer the simplest design that meets current requirements. Introduce abstractions where they protect a boundary or serve a concrete use case.
- Place administrative settings and user preferences in the Settings area on Desktop and Mobile. Feature-specific shortcuts may link to the corresponding settings section.
- Preserve compatibility with existing clients and stored data. When changing a persisted format or public interface, document how existing data and callers will be handled.

## Production, Sandbox, and Backups

- Implement every new feature and workflow change for both Production and the Sandbox, with Desktop and Mobile support in each environment. Keep Sandbox data and external side effects isolated from Production.
- When a feature adds or changes persisted application data, update Production backup export and restore in the same change. Preserve compatibility with existing backups and verify that the new data survives a backup and restore.
- Update Production-to-Sandbox copying for new or changed data in the same change. Include the data needed to exercise the feature and replace confidential values with realistic examples, including any copies in history or audit records.

## Testing and Verification

- Maintain both Desktop and Mobile modes with every change. Make new user-facing workflows and changes to existing workflows available in both modes unless the user explicitly limits the scope. Fit the interaction to each mode and preserve usability when switching between modes.
- Verify affected workflows in all four combinations of environment and interface mode before handing off changes. Use isolated fixtures for checks that would modify Production data. Check narrow touch layouts and desktop layouts, and report any combinations or device checks that could not be run.
- Test business rules with fast, deterministic unit tests that run without a GUI or network. Assert observable behavior and cover relevant invalid input and boundary cases.
- Add focused regression coverage for reproducible bugs. Use integration tests for persistence, authorization, and external-service boundaries when those behaviors change.
- For access-control changes, verify both allowed and denied access. Include direct data or file requests where applicable. Use local emulators or isolated test environments with synthetic data.
- Reserve end-to-end tests for critical user journeys. Exercise supported devices where behavior depends on the platform. For stage features that promise offline use, verify that the selected setlist and personal lead sheets open after connectivity is disabled.
- Run the repository's relevant checks before handing off changes. Document reproducible test commands in the README as tooling is added, run them in CI when available, and report checks that could not be run.
