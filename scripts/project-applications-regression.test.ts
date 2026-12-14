import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isProjectOpenForApplications } from '../src/lib/projectStatus';

const migration = readFileSync('supabase/migrations/202612130001_generic_project_applications.sql', 'utf8');
const projectBoard = readFileSync('src/components/ProjectBoard.tsx', 'utf8');
const projectForm = readFileSync('src/components/AddProjectModal.tsx', 'utf8');
const applicationForm = readFileSync('src/components/ProjectApplicationModal.tsx', 'utf8');
const repository = readFileSync('src/lib/projectRepository.ts', 'utf8');
const operations = readFileSync('src/components/ProjectOperationsSection.tsx', 'utf8');
const clientDashboard = readFileSync('src/components/ClientDashboard.tsx', 'utf8');
const appContext = readFileSync('src/context/AppContext.tsx', 'utf8');

assert.equal(isProjectOpenForApplications({
  status: 'active',
  slotsFilled: 1,
  slotsTotal: 2,
  deadline: '2027-01-01'
}, new Date('2026-12-13T12:00:00')), true);
assert.equal(isProjectOpenForApplications({
  status: 'active',
  slotsFilled: 2,
  slotsTotal: 2,
  deadline: '2027-01-01'
}), false);
assert.equal(isProjectOpenForApplications({
  status: 'active',
  slotsFilled: 0,
  slotsTotal: 1,
  deadline: '2026-12-12'
}, new Date('2026-12-13T12:00:00')), false);

assert.match(migration, /create or replace function public\.submit_project_application/i);
assert.match(migration, /role::text = 'tester'/i);
assert.match(migration, /p_application_fee_payment_id/i);
assert.match(migration, /guard_tester_project_application_update/i);
assert.match(repository, /rpc\('submit_project_application'/i);
assert.doesNotMatch(repository, /p_application_fee_payment_id/);
assert.match(applicationForm, /Why are you a good fit for this project/i);
assert.match(applicationForm, /Portfolio or relevant work link/i);
assert.match(applicationForm, /bg-rose-50[^"]*text-sm text-rose-800/);
assert.match(projectForm, /defaultTrack = 'general'/i);
assert.doesNotMatch(projectForm, /Quick PM Templates|Fintech QA Bounty/i);
assert.doesNotMatch(projectBoard, /New QA project applications are closed/i);
assert.match(projectBoard, /ProjectApplicationModal/);
assert.match(operations, /label: 'Applications'/);
assert.match(clientDashboard, /ProjectApplicationsSection/);
assert.match(appContext, /requiresQaProfile && !isInviteProfileComplete/);
assert.doesNotMatch(appContext, /applicationFeePaymentId/);

console.info('Project application regression checks passed');
