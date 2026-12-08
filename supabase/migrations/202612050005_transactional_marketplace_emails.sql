-- Transactional email events for organization jobs, moderated services, and unanswered chats.

create or replace function public.notify_job_application_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.job_listings%rowtype;
begin
  select * into v_job
  from public.job_listings
  where id = new.job_id;
  if not found then return new; end if;

  if tg_op = 'INSERT' then
    perform public.enqueue_marketplace_notification(
      new.applicant_id,
      'job_application:' || new.id::text || ':submitted:applicant',
      'job_application_received',
      'Job application received',
      'Your application for ' || v_job.title || ' at ' || v_job.organization_name || ' was submitted.',
      'job_application', new.id, '/'
    );
    perform public.enqueue_marketplace_notification(
      v_job.organization_id,
      'job_application:' || new.id::text || ':submitted:organization',
      'job_application_received',
      'New job application',
      new.candidate_name || ' applied for ' || v_job.title || '.',
      'job_application', new.id, '/'
    );
    return new;
  end if;

  if old.status is distinct from new.status then
    if new.status = 'approved' then
      perform public.enqueue_marketplace_notification(
        new.applicant_id,
        'job_application:' || new.id::text || ':approved',
        'job_application_approved',
        'You received a job offer',
        'Your application for ' || v_job.title || ' at ' || v_job.organization_name || ' was approved. Review and respond to the offer in Trainluna.',
        'job_application', new.id, '/'
      );
    elsif new.status = 'rejected' then
      perform public.enqueue_marketplace_notification(
        new.applicant_id,
        'job_application:' || new.id::text || ':rejected',
        'job_application_rejected',
        'Application update',
        'The hiring team has completed its review of your application for ' || v_job.title || ' at ' || v_job.organization_name || '.',
        'job_application', new.id, '/'
      );
    elsif new.status = 'shortlisted' then
      perform public.enqueue_marketplace_notification(
        new.applicant_id,
        'job_application:' || new.id::text || ':shortlisted',
        'job_application_shortlisted',
        'Your application was shortlisted',
        'Your application for ' || v_job.title || ' at ' || v_job.organization_name || ' has been shortlisted.',
        'job_application', new.id, '/'
      );
    elsif new.status = 'accepted' then
      perform public.enqueue_marketplace_notification(
        v_job.organization_id,
        'job_application:' || new.id::text || ':accepted:organization',
        'job_offer_accepted',
        'Job offer accepted',
        new.candidate_name || ' accepted the offer for ' || v_job.title || '.',
        'job_application', new.id, '/'
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists job_application_transactional_notifications on public.job_applications;
create trigger job_application_transactional_notifications
  after insert or update of status on public.job_applications
  for each row execute function public.notify_job_application_events();

create or replace function public.notify_freelancer_service_moderation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.moderation_status is distinct from new.moderation_status
    and new.moderation_status in ('approved', 'rejected') then
    perform public.enqueue_marketplace_notification(
      new.seller_id,
      'service_moderation:' || new.id::text || ':' || new.moderation_status || ':' || coalesce(new.moderated_at::text, new.updated_at::text),
      case when new.moderation_status = 'approved' then 'service_approved' else 'service_rejected' end,
      case when new.moderation_status = 'approved' then 'Your service was approved' else 'Your service needs changes' end,
      case when new.moderation_status = 'approved'
        then 'Your service, ' || new.title || ', has been approved and published.'
        else 'Your service, ' || new.title || ', was not approved. Admin feedback: ' || coalesce(new.moderation_reason, 'Please review your listing and contact support if you need help.')
      end,
      'service', new.id, '/?marketplace=1&marketplaceView=my-services'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists freelancer_service_moderation_notifications on public.freelancer_services;
create trigger freelancer_service_moderation_notifications
  after update of moderation_status on public.freelancer_services
  for each row execute function public.notify_freelancer_service_moderation();

create index if not exists freelancer_service_conversations_last_message_idx
  on public.freelancer_service_conversations (last_message_at desc);

create or replace function public.queue_unanswered_marketplace_message_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message record;
  v_count integer := 0;
begin
  for v_message in
    with latest_messages as (
      select distinct on (message.conversation_id)
        message.id, message.conversation_id, message.sender_id, message.created_at,
        conversation.buyer_id, conversation.seller_id, conversation.service_title
      from public.freelancer_service_messages message
      join public.freelancer_service_conversations conversation
        on conversation.id = message.conversation_id
       and conversation.last_message_at <= now() - interval '1 hour'
      order by message.conversation_id, message.created_at desc, message.id desc
    )
    select * from latest_messages
    where created_at <= now() - interval '1 hour'
  loop
    if v_message.sender_id = v_message.buyer_id then
      perform public.enqueue_marketplace_notification(
        v_message.seller_id,
        'message:' || v_message.id::text || ':unanswered:1h',
        'marketplace_message_reminder',
        'A buyer is waiting for your reply',
        'You have an unanswered message about ' || v_message.service_title || '.',
        'conversation', v_message.conversation_id,
        '/?marketplace=1&marketplaceView=orders'
      );
    elsif v_message.sender_id = v_message.seller_id then
      perform public.enqueue_marketplace_notification(
        v_message.buyer_id,
        'message:' || v_message.id::text || ':unanswered:1h',
        'marketplace_message_reminder',
        'A freelancer is waiting for your reply',
        'You have an unanswered message about ' || v_message.service_title || '.',
        'conversation', v_message.conversation_id,
        '/?marketplace=1&marketplaceView=orders'
      );
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.notify_job_application_events() from public, anon, authenticated;
revoke all on function public.notify_freelancer_service_moderation() from public, anon, authenticated;
revoke all on function public.queue_unanswered_marketplace_message_reminders() from public, anon, authenticated;
grant execute on function public.queue_unanswered_marketplace_message_reminders() to service_role;

notify pgrst, 'reload schema';
