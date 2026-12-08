import assert from 'node:assert/strict';
import { extractCvText, parseCvText } from '../src/lib/cvImport.ts';

const parsed = parseCvText(`Amina Wanjiku
QA Engineer
amina@example.com
+254 712 345 678

Professional Summary
Software tester focused on accessible web products and reliable releases.

Skills
Manual testing, Cypress, SQL

Experience
QA Analyst
`);

assert.equal(parsed.name, 'Amina Wanjiku');
assert.equal(parsed.email, 'amina@example.com');
assert.equal(parsed.phone, '+254 712 345 678');
assert.equal(parsed.headline, 'QA Engineer');
assert.match(parsed.summary, /accessible web products/);
assert.deepEqual(parsed.skills, ['Manual testing', 'Cypress', 'SQL']);

const lineSeparatedSkills = parseCvText(`Skills & Expertise
• Cypress
• Playwright
Work History
`);
assert.deepEqual(lineSeparatedSkills.skills, ['Cypress', 'Playwright']);

const projects = parseCvText(`Selected Projects
Inventory app
• Built an inventory dashboard for a local retailer.
https://example.com/inventory
Open Source QA Toolkit — Created reusable API tests for community projects.
Work Experience
`);
assert.deepEqual(projects.portfolio, [
  {
    title: 'Inventory app',
    url: 'https://example.com/inventory',
    description: 'Built an inventory dashboard for a local retailer.'
  },
  {
    title: 'Open Source QA Toolkit',
    url: '',
    description: 'Created reusable API tests for community projects.'
  }
]);
assert.deepEqual(parseCvText('Summary\nExperienced QA engineer.').portfolio, []);

const cvWithPortfolioWebsite = parseCvText(`Amina Wanjiku
QA Engineer
Portfolio website
https://portfolio.example.com/
Professional Summary
Experienced QA engineer.
`);
assert.deepEqual(cvWithPortfolioWebsite.portfolio, [
  {
    title: 'Online Portfolio',
    url: 'https://portfolio.example.com/',
    description: ''
  }
]);
assert.deepEqual(parseCvText(`Amina Wanjiku
GitHub: https://github.com/aminawanjiku
Professional Summary
Experienced QA engineer.
`).portfolio, []);

const sidebarCv = parseCvText(`L A N G U A G E S
CONTACTS
PHONE : +254700000000
BACKGROUND INFORMATION
GITHUB : SAMPLEDEV
EMAIL: sample@example.com
AMINA NJERI
C U R R I C U L U M V I T A E
EDUCATION
Bachelor of Software Engineering | 2015-2019
Capstone Project: Led a team to develop a [e.g., inventory management application
using React Native and Node.js], applying the full software development lifecycle.
SOFTWARE DEVELOPER
PROFESSIONAL SUMMARY
Software engineer with experience building web applications and scalable systems.
Amina Njeri
CERTIFICATIONS
Cloud Practitioner
TECHNICAL SKILLS
Security Tools & Domains: Ethical Hacking, Incident Response (DFIR), Network Security, IAM, Cloud Security
(AWS)
RESEARCH & EXPERIENCE
Research Assistant – Data Framework
Sample University | Mar – Jun 2017
Designed and maintained a scalable real-time data platform.
Software Developer Intern | Mar – Sep 2017
Example Systems, Nairobi
Built and tested cloud-connected applications.
`);
assert.equal(sidebarCv.name, 'AMINA NJERI');
assert.equal(sidebarCv.email, 'sample@example.com');
assert.equal(sidebarCv.phone, '+254700000000');
assert.equal(sidebarCv.headline, 'SOFTWARE DEVELOPER');
assert.equal(sidebarCv.summary, 'Software engineer with experience building web applications and scalable systems.');
assert.deepEqual(sidebarCv.skills, [
  'Ethical Hacking',
  'Incident Response (DFIR)',
  'Network Security',
  'IAM',
  'Cloud Security (AWS)'
]);
assert.equal(sidebarCv.portfolio[0]?.title, 'Capstone Project');
assert.match(sidebarCv.portfolio[0]?.description || '', /inventory management application/);
assert.deepEqual(sidebarCv.workExperience.map(({ title, company, start_date, end_date }) => ({
  title, company, start_date, end_date
})), [
  {
    title: 'Research Assistant – Data Framework',
    company: 'Sample University',
    start_date: '2017-03',
    end_date: '2017-06'
  },
  {
    title: 'Software Developer Intern',
    company: 'Example Systems, Nairobi',
    start_date: '2017-03',
    end_date: '2017-09'
  }
]);

await assert.rejects(
  extractCvText(new File(['resume'], 'resume.doc', { type: 'application/msword' })),
  /supports PDF and DOCX/
);

console.log('CV import regression checks passed.');
