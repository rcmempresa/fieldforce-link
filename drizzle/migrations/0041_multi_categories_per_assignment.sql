ALTER TABLE public.employee_category_assignments DROP CONSTRAINT employee_category_assignments_user_id_key;
ALTER TABLE public.employee_category_assignments ADD CONSTRAINT employee_category_assignments_user_category_key UNIQUE (user_id, category_id);
ALTER TABLE public.work_order_assignments ADD COLUMN category_id uuid REFERENCES public.employee_categories(id) ON DELETE SET NULL;
ALTER TABLE public.work_order_assignments ADD COLUMN service_type text;