import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeGoogleFormsUrl } from '../src/lib/googleForms';

assert.equal(
  normalizeGoogleFormsUrl('https://docs.google.com/forms/d/e/example/viewform'),
  'https://docs.google.com/forms/d/e/example/viewform'
);
assert.equal(normalizeGoogleFormsUrl('https://forms.gle/example'), 'https://forms.gle/example');
assert.equal(normalizeGoogleFormsUrl('http://docs.google.com/forms/d/example/viewform'), null);
assert.equal(normalizeGoogleFormsUrl('https://example.com/forms/d/example/viewform'), null);
assert.equal(normalizeGoogleFormsUrl(''), null);

const projectType = readFileSync('src/types.ts', 'utf8');
const projectRepository = readFileSync('src/lib/projectRepository.ts', 'utf8');
const projectBoard = readFileSync('src/components/ProjectBoard.tsx', 'utf8');
const addProjectModal = readFileSync('src/components/AddProjectModal.tsx', 'utf8');
const editProjectModal = readFileSync('src/components/EditProjectModal.tsx', 'utf8');
const applicationsSection = readFileSync('src/components/ProjectApplicationsSection.tsx', 'utf8');
const migration = readFileSync('supabase/migrations/20261213123100_project_application_form_opens.sql', 'utf8');

assert.match(projectType, /applicationFormUrl\?: string/);
assert.match(projectRepository, /applicationFormUrl: project\.applicationFormUrl/);
assert.match(projectRepository, /recordProjectApplicationFormOpen/);
assert.match(projectBoard, /target="_blank"/);
assert.match(projectBoard, /noopener noreferrer/);
assert.match(projectBoard, /Form opened · submission not confirmed/);
assert.match(addProjectModal, /Google Form application link \(optional\)/);
assert.match(editProjectModal, /Google Form application link \(optional\)/);
assert.match(applicationsSection, /unique form open/);
assert.match(applicationsSection, /Check the linked Google Form or response sheet/);
assert.match(applicationsSection, /inviteTesterToProject/);
assert.match(applicationsSection, /Send invite emails/);
assert.match(applicationsSection, /alreadyAccepted/);
assert.match(migration, /enable row level security/i);
assert.match(migration, /primary key \(project_id, tester_id\)/i);
assert.match(migration, /Freelancers record their own Google Form opens/);

console.log('Project application form checks passed');
