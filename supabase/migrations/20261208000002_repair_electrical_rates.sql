-- Adicionar taxas para Reparação de instalações elétricas (repair_electrical)
-- Preço s/IVA: 28,50€ | IVA: 22% (Madeira) | Total c/IVA: 34,77€
-- Categorias: apenas Oficial e Ajudante
-- Regime laboral/pós-laboral determinado automaticamente pelo horário de início da OT

-- Limpar rates existentes para este serviço (caso existam)
DELETE FROM service_rates WHERE service_type = 'repair_electrical';

-- Oficial — laboral
INSERT INTO service_rates (category_id, service_type, regime, reference, price_excl_vat, vat_rate)
SELECT id, 'repair_electrical', 'labor', NULL, 28.50, 22
FROM employee_categories WHERE name = 'Oficial' AND active = true;

-- Oficial — pós-laboral (mesmo preço, regime determinado pelo horário)
INSERT INTO service_rates (category_id, service_type, regime, reference, price_excl_vat, vat_rate)
SELECT id, 'repair_electrical', 'after', NULL, 28.50, 22
FROM employee_categories WHERE name = 'Oficial' AND active = true;

-- Ajudante — laboral
INSERT INTO service_rates (category_id, service_type, regime, reference, price_excl_vat, vat_rate)
SELECT id, 'repair_electrical', 'labor', NULL, 28.50, 22
FROM employee_categories WHERE name = 'Ajudante' AND active = true;

-- Ajudante — pós-laboral
INSERT INTO service_rates (category_id, service_type, regime, reference, price_excl_vat, vat_rate)
SELECT id, 'repair_electrical', 'after', NULL, 28.50, 22
FROM employee_categories WHERE name = 'Ajudante' AND active = true;

-- Verificar resultado
SELECT sr.id, ec.name AS categoria, sr.service_type, sr.regime, sr.price_excl_vat, sr.vat_rate
FROM service_rates sr
JOIN employee_categories ec ON ec.id = sr.category_id
WHERE sr.service_type = 'repair_electrical'
ORDER BY ec.name, sr.regime;
