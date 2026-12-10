-- Migration: geração automática de parcelas ao ativar contrato
--
-- Quando um contrato é criado com status = 'ativo', ou tem seu status
-- alterado para 'ativo', esta trigger gera os pagamentos mensais do período
-- completo (start_date → end_date), um por mês, com vencimento no payment_day.
--
-- Se o status sair de 'ativo' para outro estado, as parcelas pendentes
-- (status = 'pendente') são removidas. Parcelas já pagas ficam intactas.
--
-- Idempotente: não duplica se a parcela do mês já existir.

CREATE OR REPLACE FUNCTION public.generate_lease_payments()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_month DATE;
  v_due   DATE;
BEGIN
  -- Gera parcelas: lease novo com status 'ativo' OU status mudou para 'ativo'
  IF NEW.status = 'ativo' AND (TG_OP = 'INSERT' OR OLD.status <> 'ativo') THEN

    v_month := date_trunc('month', NEW.start_date)::DATE;

    LOOP
      EXIT WHEN v_month > NEW.end_date;

      -- Vencimento = payment_day do mês, limitado ao último dia do mês
      v_due := LEAST(
        (v_month + make_interval(days := NEW.payment_day - 1))::DATE,
        (v_month + interval '1 month' - interval '1 day')::DATE
      );

      -- Idempotente: só insere se não existir parcela nessa data
      IF NOT EXISTS (
        SELECT 1 FROM public.payments
        WHERE lease_id = NEW.id AND due_date = v_due
      ) THEN
        INSERT INTO public.payments (lease_id, tenant_id, amount, due_date, status, description)
        VALUES (
          NEW.id,
          NEW.tenant_id,
          NEW.monthly_rent,
          v_due,
          'pendente',
          'Aluguel – ' || to_char(v_month, 'MM/YYYY')
        );
      END IF;

      v_month := (v_month + interval '1 month')::DATE;
    END LOOP;

  -- Remove parcelas pendentes se o contrato sair de 'ativo'
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'ativo' AND NEW.status <> 'ativo' THEN
    DELETE FROM public.payments
    WHERE lease_id = NEW.id AND status = 'pendente';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_generate_lease_payments ON public.leases;
CREATE TRIGGER trg_generate_lease_payments
  AFTER INSERT OR UPDATE ON public.leases
  FOR EACH ROW EXECUTE FUNCTION public.generate_lease_payments();
