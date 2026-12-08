-- Adicionar estado 'paused' ao enum work_order_status
-- Necessário para OTs pausadas (falta de material, enviado para oficina, etc.)
ALTER TYPE public.work_order_status ADD VALUE IF NOT EXISTS 'paused';
