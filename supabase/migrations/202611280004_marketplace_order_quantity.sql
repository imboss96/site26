alter table public.freelancer_service_order_requests
  add column quantity integer not null default 1
  check (quantity between 1 and 10);

alter table public.freelancer_service_order_requests
  add constraint freelancer_service_order_requests_total_check
  check (price_kes * quantity <= 1000000);
