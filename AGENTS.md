# Project architecture rules

- Specialized maintenance report types use dedicated React forms and PDF generators while persisting type-specific editable data in existing JSON fields; this keeps each form maintainable without breaking existing reports.
- Store each report's selected logo in its existing JSON payload and render it through the shared PDF logo helper; this preserves old reports without a database change.
- Work order titles are generated from the linked equipment (with AC indoor/outdoor unit via work_order_equipments.unit_part); a manual subject is only used when no equipment is selected, so lists can show the equipment being repaired.
- Completed-work-order emails attach the OT sheet plus every maintenance report PDF of that OT, downloaded server-side; keeps clients receiving the full documentation.
- Equipments carry a category (equipments.category) matching maintenance report types; report forms list only the OT's equipment of their category, so one OT can hold several equipments and produce one report per equipment.
- Keep completion dialog actions outside the scrolling form body and use page scrolling for employee order lists on mobile; prevents completion controls from being clipped on small screens.
- Maintenance contracts generate their OTs through SECURITY DEFINER RPCs (create_contract_work_order, decide_contract); the next OT is only created after a manager decides on the completed one, so contracts never auto-spawn unattended work.
- Agent write actions validate inputs and resolve unique role-filtered profiles and OT references before mutation; OT creation relies on the existing reference trigger to avoid collisions.
- Agent client creation uses the Auth lifecycle for profiles, idempotent approved client role assignment and compensating account deletion on persistence failure; this avoids duplicate roles and partial accounts.
- Agent equipment history resolves a unique equipment and reads reports through its linked work orders, as reports have no equipment foreign key; ambiguous searches require an equipment ID rather than silently selecting a machine.
- Equipment manuals and frequent faults are keyed by normalized brand+model (src/lib/equipmentModelKey.ts), not by equipment id, so knowledge is shared across identical machines of every client.
- AI fault diagnosis runs in the sugerir-verificacoes edge function via @lovable.dev/ai-gateway, authorizing through get_equipment_history; keeps prompts and history access server-side.
- Notification emails resolve recipients via profiles.notification_email when set, falling back to the auth login email; this redirects notices without changing anyone's login.
- Quote emails are sent by the send-quote-email edge function (manager-only, PDF generated client-side and attached), which logs to email_logs and marks the quote sent; keeps Resend credentials server-side.
- Quote PDFs are drawn by supabase/functions/_shared/quotePdf.ts for both the Quotes page and the empregado-digital assistant (enviar_orcamento sends by email and/or WhatsApp); one layout avoids divergence.
- "Sem material" is an explicit flag on work_orders (missing_material_since/note), set atomically by the pause_work_order RPC or manager set_missing_material and cleared by triggers; never infer it from the last time entry, which proved unreliable.
- Only service-role email senders may insert email_logs, and attachment storage INSERT policies must bind owner_id to auth.uid(); this prevents forged delivery records and uploads claiming another user's ownership without changing existing file paths.
- Technicians lose all read access to OTs once status is completed, invoiced or awaiting_purchase_order (wo_is_open in RLS and can_access_work_order); their own stats come from my_hours_since/my_completed_count RPCs so counters survive.

- Agent technician-status writes update only an existing assignment after unique OT/profile resolution; they never alter time entries or the global OT status, keeping status metadata separate from time accounting.
- Blocked days in profile_unavailabilities count as busy in getBusyEmployeeIds; pickers show blocked technicians disabled with the reason (blockLabel) and SlotDateTimePicker disables days blocked for the chosen technicians; specific days are stored as one-day rows. One source keeps calendar, slots and pickers consistent.
- Every save that sets an OT date with technicians re-checks profile_unavailabilities via checkBlockedTechs (src/lib/unavailability.ts) and stops with the reason; the UI's cached blocks reload via realtime/focus, so a stale page can never assign a blocked technician.
- Only profile_unavailabilities rows with status 'approved' block technicians (app, pickers, agent); employees insert their own requests as 'pending' and managers decide via review_unavailability RPC, so a request never blocks scheduling before approval.
- OT service types live in work_orders.service_types (text[], list in src/lib/serviceTypes.ts); the deprecated service_type enum stays filled via legacyServiceType and a trigger fills service_types from it, so contracts RPCs and old readers keep working.
- Employee categories live in employee_categories (with nullable hourly_rate for future costing) and manager-only employee_category_assignments, never on profiles, because profiles are user-editable.
