-- Campos extras para geração correta do BR Code PIX
-- pix_nome: nome do recebedor (máx 25 chars, ASCII — ex: "IMOBILIARIA DOMUS")
-- pix_cidade: cidade do recebedor (máx 15 chars, ASCII — ex: "SAO PAULO")

ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS pix_nome    TEXT,
  ADD COLUMN IF NOT EXISTS pix_cidade  TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pix_nome    TEXT,
  ADD COLUMN IF NOT EXISTS pix_cidade  TEXT;
