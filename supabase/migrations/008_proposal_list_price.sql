-- Valor cheio do plano (Site Essencial / Profissional), exibido riscado quando o desenvolvimento sai mais barato

ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS list_price NUMERIC NOT NULL DEFAULT 0;

NOTIFY pgrst, 'reload schema';
