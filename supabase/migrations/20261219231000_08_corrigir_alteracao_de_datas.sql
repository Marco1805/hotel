-- Permite que modify_reservation (função segura, só pessoal) recalcule o total ao alterar datas.
create or replace function private.guard_financials() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if pg_trigger_depth() = 1 and coalesce(current_setting('app.fin_ok', true), '') <> '1'
     and (new.paid_total is distinct from old.paid_total or new.refunded_total is distinct from old.refunded_total or new.total is distinct from old.total) then
    raise exception 'Os valores financeiros só podem ser alterados através de pagamentos e reembolsos.' using errcode = 'P0001';
  end if;
  return new;
end $$;
-- modify_reservation: igual à versão anterior, com set_config('app.fin_ok','1',true) antes do update dos totais
-- e set_config('app.fin_ok','',true) logo depois (ver a função na base de dados).
