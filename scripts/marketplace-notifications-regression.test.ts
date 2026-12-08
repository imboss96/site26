import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612020002_marketplace_notifications.sql', 'utf8');
const server = fs.readFileSync('server.js', 'utf8');
const notificationCenter = fs.readFileSync('src/components/NotificationCenter.tsx', 'utf8');
const appContext = fs.readFileSync('src/context/AppContext.tsx', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_notification_preferences/);
assert.match(migration, /create table if not exists public\.marketplace_notification_email_outbox/);
assert.match(migration, /create unique index if not exists notifications_user_dedupe_key_idx/);
assert.match(migration, /create or replace function public\.enqueue_marketplace_notification/);
assert.match(migration, /marketplace_message_notify_recipient/);
assert.match(migration, /marketplace_order_notify_participants/);
assert.match(migration, /marketplace_delivery_notify_buyer/);
assert.match(migration, /marketplace_revision_notify_seller/);
assert.match(migration, /marketplace_cancellation_notify_other_party/);
assert.match(migration, /to_regclass\('public\.marketplace_cancellation_requests'\)/);
assert.match(migration, /marketplace_offer_notify_buyer/);
assert.match(migration, /marketplace_review_notify_seller/);
assert.match(migration, /queue_marketplace_deadline_notifications/);
assert.match(migration, /claim_marketplace_notification_email/);
assert.match(migration, /complete_marketplace_notification_email/);
assert.match(migration, /grant execute on function public\.claim_marketplace_notification_email\(\) to service_role/);
assert.match(server, /MARKETPLACE_NOTIFICATION_EMAIL_AUTOMATION_ENABLED/);
assert.match(server, /claim_marketplace_notification_email/);
assert.match(server, /complete_marketplace_notification_email/);
assert.match(notificationCenter, /marketplace_notification_preferences/);
assert.match(notificationCenter, /In-app notifications/);
assert.match(notificationCenter, /Email notifications/);
assert.match(appContext, /marketplace_entity_type/);
assert.match(appContext, /action_url/);

console.log('Marketplace notification regression checks passed.');
