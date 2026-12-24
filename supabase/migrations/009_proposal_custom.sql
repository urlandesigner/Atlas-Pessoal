-- Proposta personalizada: itens de valor livres e títulos de seção próprios (null = proposta de site)

ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS custom JSONB;

NOTIFY pgrst, 'reload schema';
