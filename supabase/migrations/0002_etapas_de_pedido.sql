-- Etapas de pedido iguais às do app (order_paid / order_refunded).
alter table public.events drop constraint events_stage_check;
alter table public.events add constraint events_stage_check
  check (stage in ('view', 'click', 'conversation', 'order_paid', 'order_refunded'));
drop index public.events_order_once;
create unique index events_order_once on public.events (owner, order_origin, external_order_id)
  where stage = 'order_paid' and external_order_id is not null;
