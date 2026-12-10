-- Torna buyer_id e seller_id opcionais na tabela sales.
-- A venda pode ser registrada antes de o comprador ser cadastrado no sistema.
ALTER TABLE public.sales
  ALTER COLUMN buyer_id DROP NOT NULL,
  ALTER COLUMN seller_id DROP NOT NULL;
