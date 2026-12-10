-- Corrige duplicidade de organização: o slug 'domus' estava apontando para
-- uma org sem clientes (criada por seed/migration), enquanto a org real
-- (com todos os clientes e equipe cadastrados) tinha id diferente.
-- Esta migration transfere o slug 'domus' para a org correta e renomeia
-- a org seed para evitar conflito de chave única.

BEGIN;

-- 1. Renomeia a org seed para liberar o slug 'domus'
UPDATE public.organizations
SET slug = 'domus-seed'
WHERE id = '5d1059a3-6a42-44c1-be11-ea67e8225307'
  AND slug = 'domus';

-- 2. Atribui o slug 'domus' à org que tem os clientes e a equipe reais
UPDATE public.organizations
SET slug = 'domus'
WHERE id = 'c4db1d15-ca18-4cb8-9100-74bedb5742a8';

COMMIT;
