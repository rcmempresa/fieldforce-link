ALTER TABLE public.work_orders ADD COLUMN service_types text[] NOT NULL DEFAULT '{}';
UPDATE public.work_orders SET service_types = ARRAY[service_type::text] WHERE service_types = '{}';
ALTER TABLE public.work_orders ADD CONSTRAINT work_orders_service_types_valid CHECK (
  service_types <@ ARRAY['warranty','labor_official','labor_helper','install_ac','install_heat_pump','repair_appliances','repair_industrial','repair_refrigeration','repair_electrical','repair_heat_pump','repair','installation','maintenance']::text[]
);
CREATE OR REPLACE FUNCTION public.fill_work_order_service_types()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.service_types IS NULL OR cardinality(NEW.service_types) = 0 THEN
    NEW.service_types := ARRAY[NEW.service_type::text];
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_fill_work_order_service_types BEFORE INSERT OR UPDATE OF service_types, service_type ON public.work_orders
FOR EACH ROW EXECUTE FUNCTION public.fill_work_order_service_types();
COMMENT ON COLUMN public.work_orders.service_type IS 'DEPRECATED: replaced by service_types; kept filled for compatibility';