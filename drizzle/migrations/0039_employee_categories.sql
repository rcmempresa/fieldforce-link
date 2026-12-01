CREATE TABLE public.employee_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  hourly_rate numeric,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_categories TO authenticated;
GRANT ALL ON public.employee_categories TO service_role;
ALTER TABLE public.employee_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage categories" ON public.employee_categories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'manager')) WITH CHECK (public.has_role(auth.uid(),'manager'));
CREATE POLICY "Staff read categories" ON public.employee_categories FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'employee'));

CREATE TABLE public.employee_category_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.employee_categories(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_category_assignments TO authenticated;
GRANT ALL ON public.employee_category_assignments TO service_role;
ALTER TABLE public.employee_category_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage category assignments" ON public.employee_category_assignments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'manager')) WITH CHECK (public.has_role(auth.uid(),'manager'));
CREATE POLICY "Own category read" ON public.employee_category_assignments FOR SELECT TO authenticated
  USING (user_id = auth.uid());