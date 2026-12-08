import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { canAccessAdminTab } from '../src/lib/adminPermissions';
import { getSupportAttachmentError } from '../src/lib/customerSupportService';

const migration = readFileSync(path.resolve('supabase/migrations/202612070006_customer_support_chat.sql'), 'utf8');
const attachmentMigration = readFileSync(path.resolve('supabase/migrations/202612070007_customer_support_chat_attachments.sql'), 'utf8');
const assistant = readFileSync(path.resolve('src/components/CustomerAssistant.tsx'), 'utf8');
const inbox = readFileSync(path.resolve('src/components/SupportInbox.tsx'), 'utf8');
const supportService = readFileSync(path.resolve('src/lib/customerSupportService.ts'), 'utf8');
const app = readFileSync(path.resolve('src/App.tsx'), 'utf8');
const attachment = (name: string, type: string, size: number) => ({ name, type, size });

for (const level of ['super_admin', 'project_manager', 'reviewer'] as const) {
  assert.equal(canAccessAdminTab(level, 'support_inbox'), true, `${level} admins must access the support inbox.`);
}

assert.ok(migration.includes('alter table public.support_conversations enable row level security'), 'Support conversations must use RLS.');
assert.ok(migration.includes('alter table public.support_messages enable row level security'), 'Support messages must use RLS.');
assert.ok(migration.includes('conversation.customer_id = auth.uid()'), 'Customers must only message their own conversations.');
assert.ok(migration.includes('public.can_manage_support()'), 'Support inbox access must be restricted to authorized admins.');
assert.ok(migration.includes("profile.role = 'admin'"), 'Admin assignment must validate the target profile role.');
assert.ok(migration.includes('start_support_conversation'), 'Signed-in customers must create or resume a conversation through the guarded RPC.');
assert.ok(migration.includes('list_support_admins'), 'The assignment menu must use the admin-only roster RPC.');
assert.ok(migration.includes('send_support_admin_message'), 'Admin replies must use the assignment-checking RPC.');
assert.ok(migration.includes('v_assigned_admin_id <> v_admin_id'), 'Only the assigned administrator may reply to an assigned conversation.');
assert.ok(migration.includes("tablename = 'support_messages'"), 'Support messages must be enabled for realtime delivery.');
assert.ok(assistant.includes('startSupportConversation(selectedRole)'), 'Customers must be able to start an in-app support conversation.');
assert.ok(assistant.includes("sendSupportMessage(liveConversation.id, 'customer', body, files)"), 'Customer replies must persist to the support conversation.');
assert.ok(inbox.includes("sendSupportMessage(selectedConversation.id, 'admin', draft, selectedFiles)"), 'Admins must be able to reply from the inbox.');
assert.ok(inbox.includes('assignSupportConversation(selectedConversation.id'), 'Admins must be able to assign conversations to teammates.');
assert.ok(inbox.includes('setSupportConversationStatus(selectedConversation.id'), 'Admins must be able to update conversation status.');
assert.ok(app.includes('<SupportInbox />'), 'The admin application must render the support inbox tab.');
assert.ok(attachmentMigration.includes("bucket_id = 'customer-support-media'"), 'Support attachments must use the private support media bucket.');
assert.ok(attachmentMigration.includes('create policy "support participants read support media"'), 'Only support participants and admins may read support attachments.');
assert.ok(attachmentMigration.includes('create or replace function public.send_support_message'), 'Customer and admin messages with attachments must use the guarded RPC.');
assert.ok(attachmentMigration.includes('for update'), 'The message RPC must lock the conversation before checking its state and assignment.');
assert.ok(supportService.includes('.createSignedUrls(paths'), 'Private support attachments must be displayed through signed URLs.');
assert.ok(supportService.includes('SUPPORT_ATTACHMENT_MAX_FILES = 5'), 'Support attachments must enforce the five-file limit.');
assert.ok(assistant.includes('type="file"'), 'Customers must be able to select support chat attachments.');
assert.ok(inbox.includes('type="file"'), 'Admins must be able to select support chat attachments.');
assert.equal(getSupportAttachmentError([attachment('image.png', 'image/png', 1024)]), null, 'A supported small image must be accepted.');
assert.match(getSupportAttachmentError([attachment('script.exe', 'application/octet-stream', 1024)]) || '', /Choose an image/, 'Unsupported file types must be rejected.');
assert.match(getSupportAttachmentError([attachment('report.pdf', 'application/pdf', 10 * 1024 * 1024 + 1)]) || '', /10 MB/, 'Oversized documents must be rejected.');
assert.match(getSupportAttachmentError(Array.from({ length: 6 }, (_, index) => attachment(`${index}.png`, 'image/png', 1))) || '', /five files/, 'More than five attachments must be rejected.');
assert.match(getSupportAttachmentError([
  attachment('one.mp4', 'video/mp4', 30 * 1024 * 1024),
  attachment('two.mp4', 'video/mp4', 21 * 1024 * 1024)
]) || '', /total 50 MB/, 'Messages exceeding the combined attachment limit must be rejected.');

console.log('Customer support chat regression checks passed.');
