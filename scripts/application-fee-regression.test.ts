import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const retirementMigration = readFileSync('supabase/migrations/20261213115155_retire_project_application_fee_collection.sql', 'utf8');
const server = readFileSync('server.js', 'utf8');
const applicationForm = readFileSync('src/components/ProjectApplicationModal.tsx', 'utf8');
const projectForm = readFileSync('src/components/AddProjectModal.tsx', 'utf8');
const editProjectForm = readFileSync('src/components/EditProjectModal.tsx', 'utf8');
const projectRepository = readFileSync('src/lib/projectRepository.ts', 'utf8');
const feeService = readFileSync('src/lib/applicationFeeService.ts', 'utf8');
const payoutOperations = readFileSync('src/components/PayoutOperationsSection.tsx', 'utf8');

assert.match(retirementMigration, /set application_fee_kes = 0/i);
assert.match(retirementMigration, /check \(application_fee_kes = 0\)/i);
assert.match(retirementMigration, /drop function if exists public\.begin_application_fee_checkout/i);
assert.match(retirementMigration, /drop function if exists public\.claim_application_fee_stk_request/i);
assert.match(retirementMigration, /application_fee_payment_id[\s\S]*null/i);
assert.match(retirementMigration, /from public\.applications\s+where project_id = p_project_id/i);
assert.doesNotMatch(retirementMigration, /from public\.application_fee_payments\s+where project_id = p_project_id/i);
assert.doesNotMatch(retirementMigration, /Pay the project application fee before applying/i);
assert.match(server, /app\.post\('\/api\/application-fee-checkouts', \(_req, res\) => \{\s+return res\.status\(410\)/);
assert.doesNotMatch(server, /rpc\/begin_application_fee_checkout/);
assert.match(server, /record_application_fee_payment_result/);
assert.match(server, /claim_application_fee_refund/);
assert.match(server, /requireAdmin\(req\.headers\.authorization\)/);
assert.doesNotMatch(applicationForm, /applicationFee|M-Pesa|checkout/i);
assert.doesNotMatch(projectForm, /application fee/i);
assert.doesNotMatch(editProjectForm, /application fee/i);
assert.match(projectRepository, /application_fee_kes: 0/);
assert.doesNotMatch(feeService, /beginApplicationFeeCheckout|fetchProjectApplicationFeeCheckout|waitForApplicationFeePayment/);
assert.match(feeService, /refundApplicationFeePayment/);
assert.match(payoutOperations, /refundApplicationFeePayment/);

console.info('Project application fee retirement checks passed');
