-- Chaves PIX:
--   • company_settings.pix_key — chave PIX da imobiliária (para cobranças ao inquilino)
--   • profiles.pix_key         — chave PIX do proprietário (para repasse)

ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS pix_key TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pix_key TEXT;
