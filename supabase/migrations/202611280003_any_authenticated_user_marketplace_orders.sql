drop policy if exists "clients request published freelancer services"
  on public.freelancer_service_order_requests;

create policy "authenticated users request published freelancer services"
  on public.freelancer_service_order_requests
  for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and buyer_id <> seller_id
    and status = 'awaiting_payment'
    and exists (
      select 1
      from public.freelancer_services service
      where service.id = freelancer_service_order_requests.service_id
        and service.seller_id = freelancer_service_order_requests.seller_id
        and service.status = 'published'
        and service.price_kes = freelancer_service_order_requests.price_kes
        and service.title = freelancer_service_order_requests.service_title
    )
  );
