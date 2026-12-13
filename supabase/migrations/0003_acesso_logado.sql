-- Revendedora logada lê e grava as próprias linhas (o RLS limita a cada uma). Anônimo só usa as funções da oferta.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.customers, public.stock, public.partners,
  public.campaigns, public.requests, public.events to authenticated;
