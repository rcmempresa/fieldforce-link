ALTER TABLE public.employee_category_assignments ADD COLUMN service_type text;
ALTER TABLE public.employee_category_assignments DROP CONSTRAINT employee_category_assignments_user_category_key;
CREATE UNIQUE INDEX employee_category_assignments_user_type_key ON public.employee_category_assignments (user_id, service_type) WHERE service_type IS NOT NULL;
CREATE UNIQUE INDEX employee_category_assignments_user_general_key ON public.employee_category_assignments (user_id, category_id) WHERE service_type IS NULL;
ALTER TABLE public.time_entries ADD COLUMN service_type text;