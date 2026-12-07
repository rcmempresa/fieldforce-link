CREATE TABLE public.service_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.employee_categories(id) ON DELETE CASCADE,
  service_type text NOT NULL,
  regime text NOT NULL CHECK (regime IN ('labor','after')),
  reference text,
  price_excl_vat numeric NOT NULL DEFAULT 0,
  vat_rate numeric NOT NULL DEFAULT 23,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, service_type, regime)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_rates TO authenticated;
GRANT ALL ON public.service_rates TO service_role;
ALTER TABLE public.service_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage service rates" ON public.service_rates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager')) WITH CHECK (public.has_role(auth.uid(), 'manager'));
CREATE TRIGGER service_rates_updated BEFORE UPDATE ON public.service_rates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
COMMENT ON COLUMN public.employee_categories.hourly_rate IS 'DEPRECATED: replaced by service_rates';

INSERT INTO public.service_rates (category_id, service_type, regime, reference, price_excl_vat)
SELECT c.id, v.st, v.rg, v.ref, v.price FROM (VALUES
 ('Oficial Laboral','labor_official','labor','NR0754',28.5),
 ('Oficial Laboral','repair_appliances','labor','NR0758',32),
 ('Oficial Laboral','repair_industrial','labor','NR0759',32.5),
 ('Oficial Laboral','repair_refrigeration','labor','NR0760',35.5),
 ('Oficial Laboral','repair_electrical','labor','NR0761',28.5),
 ('Oficial Laboral','repair_heat_pump','labor','NR0762',32.5),
 ('Ajudante Laboral','labor_helper','labor','NR0755',23.5),
 ('Ajudante Laboral','repair_refrigeration','labor','NR0896',28.95),
 ('Ajudante Laboral','repair_electrical','labor','NR0899',23.5),
 ('Ajudante Laboral','repair_heat_pump','labor','NR0895',26.5)
) AS v(cat, st, rg, ref, price)
JOIN public.employee_categories c ON c.name = v.cat
ON CONFLICT DO NOTHING;

-- Pós-laboral: same service types, after-hours price of the matching level
INSERT INTO public.service_rates (category_id, service_type, regime, reference, price_excl_vat)
SELECT c.id, r.service_type, 'after',
  CASE WHEN c.name ILIKE 'Oficial%' THEN 'NR0915' ELSE 'NR0916' END,
  CASE WHEN c.name ILIKE 'Oficial%' THEN 36.5 ELSE 30.5 END
FROM public.service_rates r
JOIN public.employee_categories src ON src.id = r.category_id
JOIN public.employee_categories c ON c.name IN (src.name, replace(src.name,'Laboral','Apos Laboral'), replace(src.name,'Laboral','apos Laboral'))
WHERE r.regime = 'labor'
ON CONFLICT DO NOTHING;