import assert from 'node:assert/strict';
import fs from 'node:fs';
import { formatProjectEmailType, requiresAdminSession, requiresAuthenticatedSession } from '../src/lib/emailService';
import {
  buildProjectApprovalEmailHtml,
  buildProjectApprovalEmailSubject,
  buildProjectApprovalEmailText
} from '../src/lib/projectApprovalEmail.js';
import {
  buildLegacySheetEmailHtml,
  buildLegacySheetEmailText,
  LEGACY_SHEET_EMAIL_INSTRUCTIONS,
  LEGACY_SHEET_EMAIL_INTRO,
  LEGACY_SHEET_EMAIL_SUBJECT
} from '../src/lib/legacySheetEmail.js';
import {
  appendSlackFooterHtml,
  appendSlackFooterText,
  CONNECTFY_SLACK_INVITE_URL,
  CONNECTFY_SLACK_SUPPORT_URL
} from '../src/lib/emailSlackFooter.js';
import { getNextPlatformPayDate } from '../src/lib/platformPayDate.js';
import { getMissingTesterProfileFields } from '../src/lib/testerProfileCompleteness.js';

assert.equal(CONNECTFY_SLACK_INVITE_URL, 'https://join.slack.com/t/connectfyopsworkspace/shared_invite/zt-4goo1bcpv-A7Sr2a8OnDhmMx0dqVvyRA');
assert.match(appendSlackFooterHtml('<div>approval</div>'), new RegExp(CONNECTFY_SLACK_INVITE_URL));
assert.match(appendSlackFooterHtml('<div>approval</div>'), new RegExp(CONNECTFY_SLACK_SUPPORT_URL));
assert.equal(appendSlackFooterHtml(`<div>${CONNECTFY_SLACK_INVITE_URL}</div>`), `<div>${CONNECTFY_SLACK_INVITE_URL}</div>`);
assert.match(appendSlackFooterText('Reminder'), new RegExp(CONNECTFY_SLACK_INVITE_URL));
assert.match(appendSlackFooterText('Reminder'), new RegExp(CONNECTFY_SLACK_SUPPORT_URL));
assert.equal(appendSlackFooterText(CONNECTFY_SLACK_INVITE_URL), CONNECTFY_SLACK_INVITE_URL);

assert.equal(getNextPlatformPayDate('2026-10-14T12:00:00Z'), 'October 15, 2026');
assert.equal(getNextPlatformPayDate('2026-10-14T22:00:00Z'), 'October 31, 2026');
assert.equal(getNextPlatformPayDate('2026-10-15T12:00:00Z'), 'October 31, 2026');
assert.equal(getNextPlatformPayDate('2026-10-30T12:00:00Z'), 'October 31, 2026');
assert.equal(getNextPlatformPayDate('2026-10-31T12:00:00Z'), 'November 15, 2026');
assert.equal(getNextPlatformPayDate('2026-02-28T12:00:00Z'), 'March 15, 2026');
assert.equal(getNextPlatformPayDate('2028-02-28T12:00:00Z'), 'February 29, 2028');
assert.equal(getNextPlatformPayDate('2028-02-29T12:00:00Z'), 'March 15, 2028');

assert.equal(formatProjectEmailType('application'), 'application');
assert.equal(formatProjectEmailType('invite'), 'invite');
assert.equal(formatProjectEmailType('accepted'), 'accepted');
assert.equal(formatProjectEmailType('rejected'), 'rejected');
assert.equal(formatProjectEmailType('declined'), 'declined');
assert.equal(formatProjectEmailType('utest_update_required'), 'utest_update_required');
assert.equal(formatProjectEmailType('legacy_sheet_reapply'), 'legacy_sheet_reapply');
assert.equal(formatProjectEmailType('profile_update_request'), 'profile_update_request');
assert.equal(formatProjectEmailType('unknown' as any), 'application');
assert.equal(requiresAdminSession('invite'), true);
assert.equal(requiresAdminSession('accepted'), true);
assert.equal(requiresAdminSession('rejected'), true);
assert.equal(requiresAdminSession('declined'), true);
assert.equal(requiresAdminSession('utest_update_required'), true);
assert.equal(requiresAdminSession('legacy_sheet_reapply'), true);
assert.equal(requiresAdminSession('profile_update_request'), true);
assert.equal(requiresAdminSession('application'), false);
assert.equal(requiresAuthenticatedSession('application'), true);
assert.equal(requiresAuthenticatedSession('accepted'), true);
assert.equal(requiresAuthenticatedSession('declined'), true);

const approvalEmailPayload = {
  toName: '<Taylor>',
  projectTitle: 'Project Sunset',
  projectCompany: 'Trainluna',
  projectCategory: 'QA testing',
  projectDescription: 'Test the new mobile application.',
  projectDeadline: 'Nov 30, 2026',
  actionUrl: 'https://trainluna.com/?project=project-1',
  supportEmail: 'support@trainluna.com'
};
const approvalEmailHtml = buildProjectApprovalEmailHtml(approvalEmailPayload);
const approvalEmailText = buildProjectApprovalEmailText(approvalEmailPayload);
assert.equal(buildProjectApprovalEmailSubject(approvalEmailPayload.projectTitle), 'Congratulations! Approved for Project Sunset');
assert.match(approvalEmailHtml, /Congratulations! Your application has been approved/);
assert.match(approvalEmailHtml, /Hi &lt;Taylor&gt;/);
assert.match(approvalEmailHtml, /&lt;Taylor&gt;/);
assert.match(approvalEmailHtml, /background:#080808/);
assert.match(approvalEmailHtml, /background:#00a6bd/);
assert.match(approvalEmailHtml, /Accept your project invitation/);
assert.match(approvalEmailText, /Your application has been approved/);
assert.match(approvalEmailText, /Deadline: Nov 30, 2026/);
assert.match(approvalEmailText, /https:\/\/trainluna\.com\/\?project=project-1/);
assert.doesNotMatch(buildProjectApprovalEmailHtml({ ...approvalEmailPayload, actionUrl: 'javascript:alert(1)' }), /href="javascript:/);

const serverSource = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const projectEmailAutomationMigration = fs.readFileSync(
  new URL('../supabase/migrations/202610220011_disable_automatic_project_emails.sql', import.meta.url),
  'utf8'
);
const edgeSource = fs.readFileSync(new URL('../supabase/functions/project-email/index.ts', import.meta.url), 'utf8');
const emailLogMigration = fs.readFileSync(new URL('../supabase/migrations/202610030001_legacy_sheet_email_log.sql', import.meta.url), 'utf8');
const crmSource = fs.readFileSync(new URL('../src/components/CRMSection.tsx', import.meta.url), 'utf8');
const projectOperationsSource = fs.readFileSync(new URL('../src/components/ProjectOperationsSection.tsx', import.meta.url), 'utf8');
const projectParticipantsSource = fs.readFileSync(new URL('../src/components/ProjectParticipantsSection.tsx', import.meta.url), 'utf8');
const onboardingSource = fs.readFileSync(new URL('../src/components/LegacyOnboardingSection.tsx', import.meta.url), 'utf8');
const legacyResponseMigration = fs.readFileSync(new URL('../supabase/migrations/202610030002_legacy_sheet_responses.sql', import.meta.url), 'utf8');
const emailServiceSource = fs.readFileSync(new URL('../src/lib/emailService.ts', import.meta.url), 'utf8');
const appContextSource = fs.readFileSync(new URL('../src/context/AppContext.tsx', import.meta.url), 'utf8');
const approvalFunctionSource = appContextSource.slice(
  appContextSource.indexOf('const approveApplication = async'),
  appContextSource.indexOf('const requestUtestAccountUpdate = async')
);
const payoutBackendSource = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const payoutUiSource = fs.readFileSync(new URL('../src/components/PayoutOperationsSection.tsx', import.meta.url), 'utf8');
const profileRequestsSource = fs.readFileSync(new URL('../src/components/ProfileInformationRequestsSection.tsx', import.meta.url), 'utf8');

assert.deepEqual(getMissingTesterProfileFields({}), [
  'uTest ID',
  'uTest email',
  'legal name',
  'date of birth',
  'phone number',
  'country'
]);
assert.deepEqual(getMissingTesterProfileFields({
  country: 'Kenya',
  profile_data: {
    testerProfile: {
      uTestId: '3000001',
      uTestEmail: 'tester@example.com',
      legalName: 'Taylor Tester',
      dateOfBirth: '1990-01-01',
      phone: '+254 712 345 678',
      country: 'Kenya'
    }
  }
}), []);
assert.deepEqual(getMissingTesterProfileFields({}, [{
  utest_id: '3000001',
  utest_email: 'tester@example.com',
  full_name: 'Taylor Tester',
  date_of_birth: '1990-01-01',
  phone_number: '+254 712 345 678',
  country: 'Kenya'
}]), []);
assert.deepEqual(getMissingTesterProfileFields({
  profile_data: { testerProfile: { dateOfBirth: 'not-a-date', phone: '123', uTestEmail: 'invalid' } }
}), ['uTest ID', 'uTest email', 'legal name', 'date of birth', 'phone number', 'country']);

assert.match(serverSource, /valid uTest account created within the last 7 days/i);
assert.match(edgeSource, /valid uTest account created within the last 7 days/i);
assert.match(serverSource, /return to Trainluna and reapply/i);
assert.match(edgeSource, /return to Trainluna and reapply/i);
assert.match(serverSource, /https:\/\/www\.utest\.com\/signup/);
assert.match(edgeSource, /https:\/\/www\.utest\.com\/signup/);
assert.match(serverSource, /Only administrators can send this email/);
assert.match(edgeSource, /Only administrators can send this email/);
assert.match(serverSource, /adminEmailTypes\.has\(requestType\)/);
assert.match(edgeSource, /adminEmailTypes\.has\(type\)/);
assert.match(serverSource, /requestType === 'application_request'[\s\S]*?already has a project application[\s\S]*?applicationLink\.searchParams\.set\('apply', '1'\)/);
assert.match(edgeSource, /type === 'application_request'[\s\S]*?already has a project application[\s\S]*?applicationLink\.searchParams\.set\('apply', '1'\)/);
assert.match(serverSource.replace(/\s+/g, ' '), /requestType === 'application_request'[\s\S]*?already has a project application/);
assert.match(serverSource, /You must complete your application and any required screener answers yourself/);
assert.match(edgeSource, /You must complete your application and any required screener answers yourself/);
assert.match(emailServiceSource, /'application_request'[\s\S]*requiresAdminSession/);
assert.match(emailServiceSource, /'profile_update_request'[\s\S]*requiresAdminSession/);
assert.match(profileRequestsSource, /type: 'profile_update_request'/);
assert.match(profileRequestsSource, /Email selected/);
assert.match(serverSource, /requestType === 'profile_update_request'[\s\S]*getMissingTesterProfileFields/);
assert.match(edgeSource, /type === 'profile_update_request'[\s\S]*getMissingTesterProfileFields/);
assert.match(serverSource, /Please complete your tester profile/);
assert.match(edgeSource, /Please complete your tester profile/);
assert.doesNotMatch(serverSource, /Application confirmation is missing required submitted details/);
assert.match(fs.readFileSync(new URL('../src/components/MassInviteSection.tsx', import.meta.url), 'utf8'), /sendProjectEmail\([\s\S]*?type: 'application_request'/);
assert.match(fs.readFileSync(new URL('../src/components/MassInviteSection.tsx', import.meta.url), 'utf8'), /Request applications \(/);
assert.match(fs.readFileSync(new URL('../src/lib/projectRepository.ts', import.meta.url), 'utf8'), /fetchApplicationTesterIdsFromSupabase[\s\S]*?\.range\(from, from \+ pageSize - 1\)/);
assert.match(serverSource, /requestType === 'application'[\s\S]*?Application confirmations can only be sent to your account email address/);
assert.match(edgeSource, /type === 'application'[\s\S]*?Application confirmations can only be sent to your account email address/);
assert.match(serverSource, /Email backend is missing SUPABASE_URL or SUPABASE_ANON_KEY configuration/);
assert.match(edgeSource, /Email backend is missing SUPABASE_URL or SUPABASE_ANON_KEY configuration/);
assert.match(emailServiceSource, /response\.status === 401 && requiresSession/);
assert.match(emailServiceSource, /supabase\.auth\.refreshSession\(\)/);
assert.match(serverSource, /buildLegacySheetEmailHtml/);
assert.match(edgeSource, /buildLegacySheetEmailHtml/);
assert.match(serverSource, /buildProjectApprovalEmailHtml/);
assert.match(edgeSource, /buildProjectApprovalEmailHtml/);
assert.match(serverSource, /appendSlackFooterHtml\(buildHtml/);
assert.match(edgeSource, /appendSlackFooterHtml\(buildHtml/);
assert.match(serverSource, /expectedPaymentDate: getNextPlatformPayDate\(job\.created_at\)/);
assert.match(serverSource, /claim_project_email_outbox/);
assert.match(serverSource, /complete_project_email_outbox/);
assert.match(serverSource, /Project approval email outbox worker enabled/);
assert.match(serverSource, /https:\/\/app\.slack\.com\/client\/T0C8FU34030\/C0C82GD0NMV/);
assert.match(serverSource, /For support, find us in Slack/);
assert.match(serverSource, />Find us in Slack<\/a>/);
assert.doesNotMatch(serverSource, /wa\.me|WhatsApp support link/);
assert.doesNotMatch(appContextSource, /triggerProjectEmail\('application'/);
assert.doesNotMatch(appContextSource, /triggerProjectEmail\('accepted'/);
assert.doesNotMatch(approvalFunctionSource, /triggerProjectEmail\(/);
assert.match(approvalFunctionSource, /const inviteHistory = app\.inviteHistory \|\| \[\]/);
assert.match(appContextSource, /triggerProjectEmail\('invite', projectId, testerId/);
assert.match(appContextSource, /triggerProjectEmail\('invite', app\.projectId, app\.testerId/);
assert.match(serverSource, /PROJECT_INVITATION_EMAIL_AUTOMATION_ENABLED === 'true'/);
assert.match(projectEmailAutomationMigration, /drop trigger if exists applications_enqueue_project_approval_email/i);
assert.match(projectEmailAutomationMigration, /where status in \('pending', 'processing'\)/i);
assert.doesNotMatch(projectEmailAutomationMigration, /invite_history\s*=\s*coalesce/i);
assert.match(fs.readFileSync(new URL('../src/components/AdminProjectManager.tsx', import.meta.url), 'utf8'), /\{app\.lastInviteSentAt \? 'Resend Invite' : 'Send Invite'\}/);
assert.match(payoutBackendSource, /\/api\/mpesa\/b2c\/result/);
assert.match(payoutBackendSource, /\/api\/admin\/payout-requests\/:id\/approve/);
assert.match(payoutBackendSource, /Safaricom B2C configuration is incomplete/);
assert.match(payoutBackendSource, /createHttpError\(\s*503,/);
assert.match(payoutBackendSource, /return res\.status\(error\?\.statusCode \|\| 400\)/);
assert.match(payoutBackendSource, /MPESA_CALLBACK_TOKEN/);
assert.match(payoutBackendSource, /Safaricom B2C outcome is ambiguous/);
assert.match(payoutUiSource, /Approve & send via M-Pesa/);
assert.match(serverSource, /emailType: requestType/);
assert.match(edgeSource, /emailType: payload\.type/);
assert.equal(LEGACY_SHEET_EMAIL_SUBJECT, 'Action required: Create a new uTest account and reapply');
assert.match(buildLegacySheetEmailHtml('Taylor Tester', 'https://trainluna.com'), /Hello Taylor Tester/);
assert.ok(buildLegacySheetEmailHtml('Taylor Tester', 'https://trainluna.com').includes(LEGACY_SHEET_EMAIL_INTRO));
assert.ok(buildLegacySheetEmailText('Taylor Tester', 'https://trainluna.com').includes(LEGACY_SHEET_EMAIL_INSTRUCTIONS));
assert.match(buildLegacySheetEmailHtml('<Taylor>', 'javascript:alert(1)'), /Hello &lt;Taylor&gt;/);
assert.doesNotMatch(buildLegacySheetEmailHtml('Taylor Tester', 'javascript:alert(1)'), /href="javascript:/);
assert.match(emailLogMigration, /create table public\.legacy_sheet_email_log/);
assert.match(emailLogMigration, /using \(public\.is_admin\(\)\)/);
assert.match(crmSource, /\.insert\(\{/);
assert.match(crmSource, /legacy_sheet_email_log/);
assert.match(crmSource, /project_id: projectId \|\| null/);
assert.match(projectOperationsSource, /EmailHistorySection key=\{selectedProject\.id\} projectId/);
assert.match(projectOperationsSource, /ProjectParticipantsSection key=\{selectedProject\.id\}/);
assert.match(crmSource, /Sync responses to Trainluna/);
assert.match(legacyResponseMigration, /create table public\.legacy_sheet_responses/);
assert.match(legacyResponseMigration, /using \(public\.is_admin\(\)\)/);
assert.match(onboardingSource, /matched_profile_id/);
assert.match(onboardingSource, /Consent needs review/);
assert.match(onboardingSource, /Tester details need confirmation/);
assert.match(onboardingSource, /responseQuery = responseQuery\.eq\('project_id', projectId\)/);
assert.match(projectOperationsSource, /LegacyOnboardingSection key=\{selectedProject\.id\} projectId/);
assert.match(projectParticipantsSource, /from\('applications'\)/);
assert.match(projectParticipantsSource, /from\('legacy_sheet_responses'\)/);
assert.match(projectParticipantsSource, /normalizeUtestId/);
assert.match(projectParticipantsSource, /Only identical, non-empty uTest IDs are merged/);
assert.match(projectParticipantsSource, /Select visible sheet emails/);
assert.match(projectParticipantsSource, /Send eligibility email/);
assert.match(projectParticipantsSource, /from\('legacy_sheet_email_log'\)/);
assert.match(projectParticipantsSource, /project_id: projectId/);
assert.match(projectParticipantsSource, /sendProjectEmail\(/);
assert.match(projectParticipantsSource, /Check email status/);
assert.match(crmSource, /Project Participants/);
assert.match(crmSource, /from\('project_applause_status'\)/);
assert.match(crmSource, /from\('legacy_sheet_responses'\)/);
assert.match(crmSource, /Website application/);
assert.match(crmSource, /normalizedUtestId\(utestId\)/);
assert.match(crmSource, /Rows without uTest IDs remain distinct/);

console.log('email stage regression checks passed');
