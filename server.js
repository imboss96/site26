import dotenv from 'dotenv';
import express from 'express';
import crypto from 'node:crypto';
import {
  buildLegacySheetEmailHtml,
  buildLegacySheetEmailText,
  LEGACY_SHEET_EMAIL_SUBJECT
} from './src/lib/legacySheetEmail.js';
import {
  buildProjectApprovalEmailHtml,
  buildProjectApprovalEmailSubject,
  buildProjectApprovalEmailText
} from './src/lib/projectApprovalEmail.js';
import { appendSlackFooterHtml, appendSlackFooterText } from './src/lib/emailSlackFooter.js';
import {
  buildProfileHelpWhatsAppUrl,
  CONNECTFY_SUPPORT_PHONE
} from './src/lib/profileSupportContacts.js';
import { PROJECT_CONSENT_URL } from './src/lib/projectConsent.js';
import { getNextPlatformPayDate } from './src/lib/platformPayDate.js';
import { buildEmployeeContractPdf } from './src/lib/employeeContractPdf.js';
import { EmailProviderHttpError, sendWithEmailProviderFailover } from './src/lib/emailProviderFailover.js';
import { getMissingTesterProfileFields } from './src/lib/testerProfileCompleteness.js';
import marketplaceServiceSeo from './api/marketplace-service-seo.js';
import marketplaceSitemap from './api/marketplace-sitemap.js';
import nodemailer from 'nodemailer';

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '/etc/connectfy-email.env' });
dotenv.config({ path: '.env.local' });
dotenv.config();

const app = express();
const preferredPort = Number(process.env.PORT || 3002);
const host = process.env.HOST || '127.0.0.1';
const adminEmailTypes = new Set(['application_request', 'invite', 'accepted', 'rejected', 'declined', 'utest_update_required', 'legacy_sheet_reapply', 'applause_follow_up', 'employee_welcome', 'profile_update_request']);
const APPLAUSE_SUPPORT_SLACK_LINK = 'https://app.slack.com/client/T0C8FU34030/C0C82GD0NMV';
const CONNECTFY_SLACK_INVITE_URL = 'https://join.slack.com/t/connectfyopsworkspace/shared_invite/zt-4goo1bcpv-A7Sr2a8OnDhmMx0dqVvyRA';
const SLACK_DOWNLOAD_URL = 'https://slack.com/downloads';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);
const createHttpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://trainluna.com',
  'https://www.trainluna.com',
  'https://connectf.tech',
  'https://www.connectf.tech',
  ...(process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)
];

const buildHtml = (payload) => {
  const projectLink = payload.projectLink || payload.actionUrl || 'https://trainluna.com';
  if (payload.type === 'application_request') {
    const projectTitle = escapeHtml(payload.projectTitle || 'the project');
    const projectCompany = escapeHtml(payload.projectCompany || 'Trainluna');
    const safeLink = escapeHtml(/^https?:\/\//i.test(projectLink) ? projectLink : 'https://trainluna.com');
    return `<div style="margin:0;padding:24px 12px;background:#f4f6f8;font-family:Arial,sans-serif;color:#202124;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;"><div style="padding:18px 24px;background:#080808;color:#fff;font-size:20px;font-weight:700;">Trainluna</div><div style="padding:24px;"><p>Hello ${escapeHtml(payload.toName || 'there')},</p><h1 style="font-size:21px;">You’re invited to apply</h1><p style="line-height:1.7;">${projectCompany} is accepting applications for <strong>${projectTitle}</strong>. Review the project details and submit your application if you’re interested.</p><p style="line-height:1.7;">Your application and any required screener answers must be completed by you. Trainluna will submit the screener automatically after you submit an eligible application.</p><p style="margin:24px 0;"><a href="${safeLink}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#007AFF;color:#fff;text-decoration:none;font-weight:700;">Review project and apply</a></p><p>If the button does not work, open this link: <a href="${safeLink}">${safeLink}</a></p><p>Best,<br>Trainluna Team</p></div></div></div>`;
  }
  if (payload.type === 'profile_update_request') {
    const safeLink = escapeHtml(/^https?:\/\//i.test(projectLink) ? projectLink : 'https://trainluna.com');
    const safeWhatsAppLink = escapeHtml(buildProfileHelpWhatsAppUrl(payload.toEmail));
    const safeSlackInviteLink = escapeHtml(CONNECTFY_SLACK_INVITE_URL);
    const missingFields = Array.isArray(payload.missingFields) ? payload.missingFields : [];
    const fieldList = missingFields.length
      ? `<ul style="line-height:1.8;">${missingFields.map((field) => `<li>${escapeHtml(field)}</li>`).join('')}</ul>`
      : '<p>Review your tester profile and make sure your details are up to date.</p>';
    return `<div style="margin:0;padding:24px 12px;background:#f4f6f8;font-family:Arial,sans-serif;color:#202124;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;"><div style="padding:18px 24px;background:#080808;color:#fff;font-size:20px;font-weight:700;">Trainluna</div><div style="padding:24px;"><p>Hello ${escapeHtml(payload.toName || 'there')},</p><h1 style="font-size:21px;">Please complete your tester profile</h1><p style="line-height:1.7;">Some information needed to assess eligibility for current Trainluna projects is missing or invalid in your profile:</p>${fieldList}<p style="line-height:1.7;">Please sign in and update these details. Completing your profile helps us assess project eligibility, but does not guarantee selection for a project.</p><p style="margin:24px 0;"><a href="${safeLink}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#007AFF;color:#fff;text-decoration:none;font-weight:700;">Update my profile</a></p><p>For uTest ID, uTest email, legal name, and date of birth, open Profile &amp; Fleet and choose uTest Partner Details. Update your phone number and country in Personal Information.</p><div style="margin:24px 0;padding:16px;border:1px solid #dbeafe;border-radius:10px;background:#f8fbff;"><p style="margin:0 0 12px;font-weight:700;">Need help? Contact Trainluna through any of these channels:</p><p style="margin:0 0 12px;"><a href="${safeWhatsAppLink}" style="display:inline-block;padding:11px 16px;border-radius:8px;background:#25D366;color:#fff;text-decoration:none;font-weight:700;">Message us on WhatsApp</a></p><p style="margin:0 0 8px;">Call us: <a href="tel:${CONNECTFY_SUPPORT_PHONE}" style="color:#0056D6;font-weight:700;">${CONNECTFY_SUPPORT_PHONE}</a></p><p style="margin:0 0 8px;">Join us on Slack: <a href="${safeSlackInviteLink}" style="color:#0056D6;font-weight:700;">Trainluna Ops workspace</a></p><p style="margin:0;">Email: <a href="mailto:support@trainluna.com" style="color:#0056D6;">support@trainluna.com</a></p></div><p>Best,<br>Trainluna Team</p></div></div></div>`;
  }
  if (payload.type === 'employee_welcome') {
    const safeLink = escapeHtml(/^https?:\/\//i.test(projectLink) ? projectLink : 'https://trainluna.com');
    const isContract = ['contract', 'contract_update'].includes(payload.employeeEmailPurpose);
    const isContractUpdate = payload.employeeEmailPurpose === 'contract_update';
    const isPayUpdate = payload.employeeEmailPurpose === 'pay_update' || isContractUpdate;
    const hasContractAttachment = Boolean(payload.contractPdfAttached);
    const heading = isContract
      ? isContractUpdate ? 'Your draft employment terms were updated' : 'Your draft employment terms'
      : isPayUpdate ? 'Your pay details were updated' : 'Welcome to the team';
    const body = isContract
      ? 'Your draft employment terms are attached as a PDF for your records and legal review. The document is not a signed or final employment agreement.'
      : isPayUpdate
      ? 'Your job title or compensation settings have changed. Sign in to Trainluna to review your current employee details. Your set pay rate is reviewed every two weeks, and any revisions are based on your performance.'
      : 'We’re glad to have you working with Trainluna. Your set pay rate is reviewed every two weeks, and any revisions are based on your performance. We’ll communicate any changes to you.';
    const preview = isContract
      ? 'Your draft employment terms PDF is attached for legal review.'
      : isPayUpdate ? 'Your Trainluna employee pay details were updated.' : 'Welcome to the Trainluna team. Here is how your pay rate is reviewed.';
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#0B132B;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preview}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fa;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #dce5ef;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:22px 28px;background-color:#0B132B;border-bottom:4px solid #00A3E0;">
                <span style="font-size:22px;line-height:28px;font-weight:700;letter-spacing:.2px;color:#ffffff;">Trainluna</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 28px 20px;">
                <p style="margin:0 0 12px;font-size:16px;line-height:24px;color:#334155;">Hello ${escapeHtml(payload.toName || 'there')},</p>
                <h1 style="margin:0 0 18px;font-size:26px;line-height:34px;color:#0B132B;">${heading}</h1>
                <p style="margin:0 0 22px;font-size:16px;line-height:26px;color:#334155;">${body}</p>
                ${hasContractAttachment && !isContract ? '<p style="margin:0 0 22px;font-size:15px;line-height:24px;color:#334155;">A draft copy of your employment terms is attached for legal review. It is not a signed agreement.</p>' : ''}
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px;background-color:#E3F4F5;border-left:4px solid #00A3E0;border-radius:6px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:14px;line-height:22px;color:#0B132B;"><strong style="color:#0056D6;">Pay review schedule</strong><br>Your set pay rate is reviewed fortnightly (every two weeks) based on performance.</td>
                  </tr>
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px;">
                  <tr>
                    <td align="center" style="border-radius:7px;background-color:#007AFF;">
                      <a href="${safeLink}" style="display:inline-block;padding:13px 20px;border:1px solid #007AFF;border-radius:7px;font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;">Open Trainluna</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:14px;line-height:22px;color:#475569;">If you have questions, contact <a href="mailto:support@trainluna.com" style="color:#0056D6;text-decoration:underline;">support@trainluna.com</a>.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;">
                <p style="margin:0;font-size:12px;line-height:19px;color:#64748b;">Best regards,<br><strong style="color:#0B132B;">Trainluna Team</strong></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }
  if (payload.type === 'applause_follow_up') {
    const messages = {
      settings_video: {
        subject: 'Action required: upload your uTest settings video',
        heading: 'Please upload your settings video',
        body: `Our records show that your settings video is still missing for <strong>${escapeHtml(payload.projectTitle || 'your project')}</strong>. Please sign in to your uTest account and upload the required video so your account is ready for the project.`
      },
      project_completion: {
        subject: 'Reminder: complete your project tasks',
        heading: 'Please complete your project tasks',
        body: `Please finish the remaining tasks for <strong>${escapeHtml(payload.projectTitle || 'your project')}</strong> by the project deadline. Completing the required work and approval steps is necessary for consideration in the upcoming payment cycle; payment remains subject to the project terms and approval.`
      },
      consent_signature: {
        subject: 'Action required: sign your project consent form',
        heading: 'Please sign your consent form',
        body: `Our records show that a consent form has been sent for <strong>${escapeHtml(payload.projectTitle || 'your project')}</strong>. Please review and sign it promptly using the link below. A signed consent form is required to continue with the project.`
      }
    };
    const message = messages[payload.applauseFollowUpKind];
    if (!message) throw new Error('Unsupported Applause follow-up email kind.');
    const safeLink = escapeHtml(/^https?:\/\//i.test(projectLink) ? projectLink : 'https://trainluna.com');
    const safeConsentLink = escapeHtml(PROJECT_CONSENT_URL);
    const consentCallToAction = payload.applauseFollowUpKind === 'consent_signature'
      ? `<p style="margin:24px 0;"><a href="${safeConsentLink}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#0b5cff;color:#fff;text-decoration:none;font-weight:700;">Open and sign your consent form</a></p><p>If the button does not work, open this link: <a href="${safeConsentLink}">${safeConsentLink}</a></p>`
      : '';
    const slackInviteUrl = escapeHtml(CONNECTFY_SLACK_INVITE_URL);
    const slackDownloadUrl = escapeHtml(SLACK_DOWNLOAD_URL);
    return `<div style="margin:0;padding:24px 12px;background:#f4f6f8;font-family:Arial,sans-serif;color:#202124;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;"><div style="padding:18px 24px;background:#080808;color:#fff;font-size:20px;font-weight:700;">Trainluna</div><div style="padding:24px;"><p>Hello ${escapeHtml(payload.toName || 'there')},</p><h1 style="font-size:21px;">${message.heading}</h1><p style="line-height:1.7;">${message.body}</p>${consentCallToAction}<p style="margin:24px 0;"><a href="${safeLink}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#007AFF;color:#fff;text-decoration:none;font-weight:700;">Open Trainluna</a></p><div style="margin:20px 0;padding:16px;border-radius:10px;background:#f8fafc;"><h2 style="margin:0 0 8px;font-size:16px;">Join us on Slack for real-time communication</h2><p style="margin:0 0 12px;line-height:1.6;">Download the Slack app, then join the Trainluna Ops workspace so you can receive project updates and contact the team in real time.</p><p style="margin:0 0 10px;"><a href="${slackDownloadUrl}" style="color:#007f95;font-weight:700;">Download Slack</a></p><p style="margin:0;"><a href="${slackInviteUrl}" style="color:#007f95;font-weight:700;">Join the Trainluna Ops Slack workspace</a></p></div><p style="color:#475569;">If you need assistance, contact <a href="mailto:support@trainluna.com">support@trainluna.com</a>.</p><p>Best regards,<br>Trainluna Team</p></div></div></div>`;
  }
  if (payload.type === 'sheet_consent_pending') {
    const greeting = 'Hello tester,';
    const projectTitle = escapeHtml(payload.projectTitle || 'your project');
    const amount = Number(payload.projectAmount || 0);
    const payout = Number.isFinite(amount) ? `$${amount.toFixed(2)} USD` : 'your approved payout';
    const lockDate = escapeHtml(payload.projectLockDate || 'To be confirmed');
    const slackInviteUrl = escapeHtml(CONNECTFY_SLACK_INVITE_URL);
    const slackDownloadUrl = escapeHtml(SLACK_DOWNLOAD_URL);
    return `<div style="margin:0;padding:24px 12px;background:#f4f6f8;font-family:Arial,sans-serif;color:#202124;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;"><div style="padding:18px 24px;background:#080808;color:#fff;font-size:20px;font-weight:700;">Trainluna</div><div style="padding:24px;"><p>${greeting}</p><h1 style="font-size:21px;">You’re one step away from claiming your payout</h1><p>Complete the remaining consent step for <strong>${projectTitle}</strong> to claim your payout of <strong>${payout}</strong>.</p><p><strong>This project locks on ${lockDate}.</strong> Please hurry so you have time to finish your testing.</p><p>Join us on Slack for real-time project communication. Download the Slack app and join the Trainluna Ops workspace:</p><p><a href="${slackDownloadUrl}">Download Slack</a> · <a href="${slackInviteUrl}">Join the Trainluna Ops workspace</a></p><p>For support, find us in Slack: <a href="${APPLAUSE_SUPPORT_SLACK_LINK}" style="color:#007f95;font-weight:700;">Find us in Slack</a></p><p style="margin:24px 0;"><a href="${APPLAUSE_SUPPORT_SLACK_LINK}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#4A154B;color:#fff;text-decoration:none;font-weight:700;">Open Slack support</a></p><p>Best,<br>Trainluna Team</p></div></div></div>`;
  }
  if (payload.type === 'sheet_project_approved') {
    const name = escapeHtml(payload.toName || 'there');
    const title = escapeHtml(payload.projectTitle || 'your project');
    const company = escapeHtml(payload.projectCompany || 'Trainluna');
    const amount = Number(payload.approvedAmount || 0);
    const amountLine = Number.isFinite(amount) && amount > 0
      ? `<p style="margin:0 0 12px;"><strong>Approved amount:</strong> $${amount.toFixed(2)} USD</p>`
      : '';
    const sentDate = escapeHtml(payload.expectedPaymentDate || 'To be confirmed');
    const deadline = payload.projectDeadline
      ? `<p style="margin:0 0 16px;"><strong>Deadline:</strong> ${escapeHtml(payload.projectDeadline)}</p>`
      : '';
    const logoUrl = escapeHtml(new URL('/trainluna-logo.svg', process.env.APP_URL || 'https://trainluna.com').toString());
    return `<div style="margin:0;padding:24px 12px;background:#f1f3f5;font-family:Arial,Helvetica,sans-serif;color:#10213b;"><div style="max-width:560px;margin:0 auto;background:#fff;"><div style="padding:10px 18px;background:#080808;"><img src="${logoUrl}" width="112" height="62" alt="Trainluna" style="display:block;width:112px;height:62px;object-fit:contain;background:#fff;border-radius:3px;"></div><div style="height:8px;background:#00a6bd;font-size:0;line-height:0;">&nbsp;</div><div style="padding:20px 18px 24px;font-size:13px;line-height:1.55;"><p style="margin:0 0 16px;">Hi ${name},</p><p style="margin:0 0 16px;">Your project completion has been approved. Thank you for completing <strong>${title}</strong> with ${company}.</p><p style="margin:0 0 12px;font-weight:700;">${title}</p><p style="margin:0 0 16px;color:#334155;">${escapeHtml(payload.projectDescription || 'Your project completion has been confirmed.')}</p>${deadline}<div style="margin:16px 0;padding:14px 16px;background:#f8fafc;border-left:3px solid #00a6bd;color:#172b4d;">${amountLine}<p style="margin:0 0 12px;"><strong>Expected payment date:</strong> ${sentDate}</p><p style="margin:0;">Your payment will be sent to the payment profile linked to your Trainluna account. Please make sure your payment details are up to date.</p></div><p style="margin:0 0 16px;">You can sign in to Trainluna to review your project and payment details.</p><p style="margin:0 0 16px;"><a href="${escapeHtml(projectLink)}" style="color:#007f95;font-weight:700;">Open your Trainluna account</a></p><p style="margin:0 0 14px;">Thanks,<br>The Trainluna Team</p><p style="margin:0;color:#64748b;font-size:11px;">Need help? Contact support@trainluna.com.</p></div><div style="height:8px;background:#00a6bd;font-size:0;line-height:0;">&nbsp;</div></div></div>`;
  }
  if (payload.type === 'legacy_sheet_reapply') {
    return buildLegacySheetEmailHtml(payload.toName, projectLink, payload.supportEmail);
  }
  if (payload.type === 'invite') return buildProjectApprovalEmailHtml({ ...payload, projectLink });
  if (payload.type === 'application') {
    const fields = [
      ['Application reference', payload.applicationReference],
      ['Applicant', payload.applicantFullName],
      ['Country', payload.applicantCountry],
      ['Device', payload.applicantDevice || payload.applicantSmartphone],
      ['uTest ID', payload.uTestId],
      ['uTest email', payload.uTestEmail],
      ['Submitted', payload.submittedAt]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim());
    const details = fields.map(([label, value]) =>
      `<tr><td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e8eef5;">${escapeHtml(label)}</td><td style="padding:9px 0;color:#172b4d;font-weight:600;text-align:right;border-bottom:1px solid #e8eef5;">${escapeHtml(value)}</td></tr>`
    ).join('');
    const projectTitle = escapeHtml(payload.projectTitle || 'Project opportunity');
    const projectCompany = escapeHtml(payload.projectCompany || 'Trainluna');
    const projectDescription = String(payload.projectDescription || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    const projectDeadline = String(payload.projectDeadline || '').trim();
    const safeName = escapeHtml(payload.toName || 'Tester');
    const safeLink = /^https?:\/\//i.test(projectLink) ? escapeHtml(projectLink) : 'https://trainluna.com';
    return `<div style="margin:0;padding:28px 16px;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#172b4d;"><div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;"><div style="padding:18px 28px;background:#0b1b35;color:#fff;font-size:18px;font-weight:700;letter-spacing:.2px;">Trainluna</div><div style="padding:28px;"><p style="margin:0 0 12px;font-size:15px;">Hello ${safeName},</p><h1 style="margin:0 0 12px;font-size:23px;line-height:1.3;color:#10213b;">Application received</h1><p style="margin:0 0 22px;font-size:14px;line-height:1.7;color:#475569;">Thank you for applying to <strong>${projectTitle}</strong>${projectCompany ? ` with ${projectCompany}` : ''}. Your application has been submitted successfully and is now under review.</p>${projectDescription ? `<div style="margin:0 0 20px;"><h2 style="margin:0 0 7px;font-size:15px;color:#10213b;">About this project</h2><p style="margin:0;font-size:13px;line-height:1.7;color:#475569;">${escapeHtml(projectDescription)}</p></div>` : ''}${projectDeadline ? `<p style="margin:0 0 18px;font-size:13px;color:#475569;"><strong>Application deadline:</strong> ${escapeHtml(projectDeadline)}</p>` : ''}${details ? `<div style="margin:22px 0;padding:16px 18px;border:1px solid #e5ebf3;border-radius:10px;background:#f8fafc;"><h2 style="margin:0 0 8px;font-size:14px;color:#10213b;">Application details</h2><table role="presentation" style="width:100%;border-collapse:collapse;font-size:13px;">${details}</table></div>` : ''}<p style="margin:0 0 22px;font-size:13px;line-height:1.7;color:#475569;">Our team will review your application and contact you if you are selected. You can view the project and check for updates in your Trainluna account.</p><div style="text-align:center;margin:26px 0;"><a href="${safeLink}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0b5cff;color:#fff;text-decoration:none;font-size:14px;font-weight:700;">View project</a></div><p style="margin:0;font-size:12px;line-height:1.7;color:#64748b;">Questions? Contact <a href="mailto:${escapeHtml(payload.supportEmail || 'support@trainluna.com')}" style="color:#0b5cff;text-decoration:none;">${escapeHtml(payload.supportEmail || 'support@trainluna.com')}</a>.</p><p style="margin:20px 0 0;font-size:13px;color:#475569;">Best regards,<br><strong>The Trainluna Team</strong></p></div></div></div>`;
  }
  if (payload.type === 'submission_approved') {
    return `<div style="margin:0;padding:24px;background:#f6f9fc;font-family:Arial,sans-serif;color:#10213b;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #dfeaf5;border-radius:12px;padding:24px;"><p>Hello ${escapeHtml(payload.toName || 'Tester')},</p><h2>Your project submission has been approved</h2><p>Your work, “${escapeHtml(payload.submissionTitle)}”, for <strong>${escapeHtml(payload.projectTitle)}</strong> has been approved.</p><p style="font-size:18px;font-weight:700;color:#047857;">$${Number(payload.approvedAmount || 0).toFixed(2)} has been credited to your Trainluna wallet.</p><p>You can sign in to view your wallet and submission details.</p><p>Best,<br>Trainluna Team</p></div></div>`;
  }
  const projectTitle = payload.projectTitle || 'Trainluna project';
  const projectCompany = payload.projectCompany || 'Trainluna';
  const deadline = payload.projectDeadline ? `Deadline: ${payload.projectDeadline}` : 'Deadline: To be confirmed';
  const description = String(payload.projectDescription || 'No summary provided yet.').replace(/\s+/g, ' ').trim().slice(0, 260);
  const resources = Array.isArray(payload.projectResources)
    ? payload.projectResources.filter((resource) => resource && /^https?:\/\//i.test(resource.url)).slice(0, 4)
    : [];
  const consentLink = resources[0]?.url || '';
  const isLegacySheetReapply = payload.type === 'legacy_sheet_reapply';
  const applicationDetails = payload.type === 'utest_update_required'
    ? `<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:12px;padding:16px 18px;margin:20px 0;"><strong style="color:#9a4d00;">Action required</strong><p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:#7c2d12;">Thank you for your interest in this project. We cannot move forward with your current application because the project requires a valid uTest account created within the last 7 days. Please create a new uTest account at <a href="https://www.utest.com/signup" style="color:#0b5cff;font-weight:700;">uTest account registration</a>, then return to Trainluna and reapply using the new account's uTest ID and email. Your application has been reopened for reapplication while the project is accepting applicants. Watch the setup guide here: <a href="https://www.youtube.com/watch?v=F_XmEVQZaHc" style="color:#0b5cff;font-weight:700;">https://www.youtube.com/watch?v=F_XmEVQZaHc</a></p></div>`
    : '';
  const type = payload.type === 'invite' ? 'invite' : payload.type || 'application';
  const actionLabel = type === 'invite' ? 'Accept Invite' : type === 'utest_update_required' ? 'Return to Project & Reapply' : isLegacySheetReapply ? 'Open Trainluna' : 'Open Project';
  const greetingText = type === 'invite'
    ? `You have been invited to work on the live opportunity with ${projectCompany}.`
    : type === 'accepted'
      ? `Your invitation for the live opportunity with ${projectCompany} has been accepted.`
      : type === 'utest_update_required'
        ? `Thank you for your interest in ${projectCompany}'s project. We cannot move forward with your current application because this project requires a valid uTest account created within the last 7 days.`
        : isLegacySheetReapply
          ? 'Thank you for showing interest in our project. This opportunity requires a valid uTest account created within the last seven days. Based on the information provided, we are unable to proceed with your current uTest account for this project.'
        : `Your project update from ${projectCompany} is ready.`;
  const safeToName = String(payload.toName || 'there').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  return `
    <div style="margin:0;padding:16px;background:#f6f9fc;font-family:Arial,sans-serif;color:#10213b;">
      <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #dfeaf5;border-radius:12px;overflow:hidden;">
        <div style="padding:20px;">
          <p style="margin:0 0 18px;font-size:14px;line-height:1.5;">Hello ${isLegacySheetReapply ? safeToName : payload.toName || 'there'},</p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#334155;">${greetingText}</p>
          <h2 style="margin:0 0 8px;font-size:16px;color:#10213b;">Project Overview</h2>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#334155;">${description}</p>
          ${consentLink ? `<p style="margin:0 0 18px;font-size:14px;"><a href="${consentLink}" style="color:#0b5cff;font-weight:700;">Submit Your Consent Here</a></p>` : ''}
          <p style="margin:0 0 20px;font-size:14px;font-weight:700;color:#10213b;">${deadline}</p>
          ${applicationDetails}
          ${isLegacySheetReapply ? `<div style="background:#f8fbff;border:1px solid #dbeafe;border-radius:12px;padding:16px 18px;margin:20px 0;"><strong>What to do next</strong><p style="margin:10px 0 0;font-size:13px;line-height:1.7;color:#334155;">Please create a new uTest account, then return to Trainluna and apply for the project again using your new uTest ID and email address.</p><p style="margin:12px 0 0;font-size:13px;"><a href="https://www.utest.com/signup" style="color:#0b5cff;font-weight:700;">Create a uTest account</a></p></div>` : ''}
          ${isLegacySheetReapply ? '' : `<p style="font-size:14px;line-height:1.7;color:#334155;"><strong>${type === 'utest_update_required' ? 'Next steps:' : 'What happens next:'}</strong> ${type === 'utest_update_required' ? 'Create a new uTest account, then use the button below to return to the project and submit a new application with your new account details.' : type === 'invite' ? 'Use the button below to sign in and accept the invitation. If any tester details are missing from your profile, you will be asked to complete them before your project workspace opens.' : 'Our team will review your application. If selected, you will receive an invitation with the project instructions. Please keep your uTest account and email accessible.'}</p>`}
          <div style="text-align:center;margin:0 0 22px;"><a href="${projectLink}" style="display:inline-block;background:#0b5cff;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700;font-size:13px;">${actionLabel}</a></div>
          <p style="margin:0;font-size:14px;line-height:1.5;color:#334155;">Best,<br>Trainluna Team</p>
          <p style="font-size:13px;line-height:1.7;color:#64748b;">Need help? Contact ${payload.supportEmail || 'support@trainluna.com'}. Trainluna will never ask for your password or payment details.</p>
        </div>
      </div>
    </div>
  `;
};

const buildText = (payload) => {
  const projectLink = payload.projectLink || payload.actionUrl || 'https://trainluna.com';
  if (payload.type === 'application_request') {
    return [
      `Hello ${payload.toName || 'there'},`,
      '',
      `${payload.projectCompany || 'Trainluna'} is accepting applications for ${payload.projectTitle || 'a project opportunity'}. Review the project details and apply if you are interested.`,
      '',
      'You must complete your application and any required screener answers yourself. Trainluna will submit the screener automatically after you submit an eligible application.',
      '',
      `Review project and apply: ${projectLink}`,
      '',
      'Best,',
      'Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'profile_update_request') {
    const missingFields = Array.isArray(payload.missingFields) ? payload.missingFields : [];
    return [
      `Hello ${payload.toName || 'there'},`,
      '',
      'Some information needed to assess eligibility for current Trainluna projects is missing or invalid in your tester profile:',
      ...missingFields.map((field) => `- ${field}`),
      '',
      'Please sign in and update these details. Completing your profile helps us assess project eligibility, but does not guarantee selection for a project.',
      'For uTest ID, uTest email, legal name, and date of birth, open Profile & Fleet and choose uTest Partner Details. Update your phone number and country in Personal Information.',
      '',
      `Update your profile: ${projectLink}`,
      'Need help? Contact Trainluna through any of these channels:',
      `WhatsApp: ${buildProfileHelpWhatsAppUrl(payload.toEmail)}`,
      `Call: ${CONNECTFY_SUPPORT_PHONE}`,
      `Slack: ${CONNECTFY_SLACK_INVITE_URL}`,
      'Email: support@trainluna.com.',
      '',
      'Best,',
      'Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'employee_welcome') {
    if (['contract', 'contract_update'].includes(payload.employeeEmailPurpose)) {
      return [
        `Hello ${payload.toName || 'there'},`,
        '',
        'Your draft employment terms are attached as a PDF for your records and legal review.',
        'The document is a draft only. It is not a signed or final employment agreement.',
        'Your set pay rate is reviewed every two weeks, and any revisions are based on your performance.',
        '',
        `Open Trainluna: ${projectLink}`,
        'If you have questions, contact support@trainluna.com.',
        '',
        'Best regards,',
        'Trainluna Team'
      ].join('\n');
    }
    if (payload.employeeEmailPurpose === 'pay_update') {
      return [
        `Hello ${payload.toName || 'there'},`,
        '',
        'Your job title or compensation settings have changed. Sign in to Trainluna to review your current employee details.',
        'Your set pay rate is reviewed every two weeks, and any revisions are based on your performance.',
        '',
        `Open Trainluna: ${projectLink}`,
        'If you have questions, contact support@trainluna.com.',
        '',
        'Best regards,',
        'Trainluna Team'
      ].join('\n');
    }
    return [
      `Hello ${payload.toName || 'there'},`,
      '',
      'Welcome to the Trainluna team.',
      ...(payload.contractPdfAttached
        ? ['', 'A draft copy of your employment terms is attached for legal review. It is not a signed agreement.']
        : []),
      'Your set pay rate is reviewed every two weeks, and revisions are based on your performance. Any changes will be communicated to you.',
      '',
      `Open Trainluna: ${projectLink}`,
      'If you have questions, contact support@trainluna.com.',
      '',
      'Best regards,',
      'Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'applause_follow_up') {
    const messages = {
      settings_video: {
        subject: 'Action required: upload your uTest settings video',
        body: `Our records show that your settings video is still missing for ${payload.projectTitle || 'your project'}. Please sign in to your uTest account and upload the required video so your account is ready for the project.`
      },
      project_completion: {
        subject: 'Reminder: complete your project tasks',
        body: `Please finish the remaining tasks for ${payload.projectTitle || 'your project'} by the project deadline. Completing the required work and approval steps is necessary for consideration in the upcoming payment cycle; payment remains subject to the project terms and approval.`
      },
      consent_signature: {
        subject: 'Action required: sign your project consent form',
        body: `Our records show that a consent form has been sent for ${payload.projectTitle || 'your project'}. Please review and sign it promptly using the link below. A signed consent form is required to continue with the project.`
      }
    };
    const message = messages[payload.applauseFollowUpKind];
    if (!message) throw new Error('Unsupported Applause follow-up email kind.');
    return [
      `Hello ${payload.toName || 'there'},`,
      '',
      message.body,
      '',
      ...(payload.applauseFollowUpKind === 'consent_signature'
        ? ['Open and sign your consent form:', PROJECT_CONSENT_URL, '']
        : []),
      `Open Trainluna: ${projectLink}`,
      'Join the Trainluna Ops workspace on Slack for real-time project communication:',
      `Download Slack: ${SLACK_DOWNLOAD_URL}`,
      `Join the workspace: ${CONNECTFY_SLACK_INVITE_URL}`,
      'If you need assistance, contact support@trainluna.com.',
      '',
      'Best regards,',
      'Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'sheet_consent_pending') {
    const amount = Number(payload.projectAmount || 0);
    const payout = Number.isFinite(amount) ? `$${amount.toFixed(2)} USD` : 'your approved payout';
    return [
      'Hello tester,',
      '',
      `You are one step away from claiming your payout of ${payout}.`,
      `Please complete the remaining consent step for ${payload.projectTitle || 'your project'}.`,
      `The project locks on ${payload.projectLockDate || 'a date to be confirmed'}; please hurry so you have time to finish your testing.`,
      'Download Slack and join the Trainluna Ops workspace for real-time project communication:',
      `Download Slack: ${SLACK_DOWNLOAD_URL}`,
      `Join the workspace: ${CONNECTFY_SLACK_INVITE_URL}`,
      '',
      'For support, find us in Slack:',
      APPLAUSE_SUPPORT_SLACK_LINK,
      '',
      'Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'sheet_project_approved') {
    return [
      `Hello ${payload.toName || 'there'},`,
      '',
      `Your ${payload.projectTitle || 'project'} completion has been approved. We confirmed it from the uTest project records for ${payload.projectCompany || 'Trainluna'}.`,
      Number(payload.approvedAmount) > 0 ? `Approved amount: $${Number(payload.approvedAmount).toFixed(2)} USD.` : '',
      `Expected payment date: ${payload.expectedPaymentDate || 'To be confirmed'}.`,
      'Payment will be sent to the payment profile linked to your Trainluna account. Please make sure your payment details are up to date.',
      payload.projectDescription || '',
      payload.projectDeadline ? `Project deadline: ${payload.projectDeadline}` : '',
      '',
      `Open Trainluna: ${projectLink}`,
      'Questions? Contact support@trainluna.com.',
      '',
      'Best,',
      'Trainluna Team'
    ].filter(Boolean).join('\n');
  }
  if (payload.type === 'legacy_sheet_reapply') {
    return buildLegacySheetEmailText(payload.toName, projectLink, payload.supportEmail);
  }
  if (payload.type === 'invite') return buildProjectApprovalEmailText({ ...payload, projectLink });
  if (payload.type === 'application') {
    const fields = [
      ['Application reference', payload.applicationReference],
      ['Applicant', payload.applicantFullName],
      ['Country', payload.applicantCountry],
      ['Device', payload.applicantDevice || payload.applicantSmartphone],
      ['uTest ID', payload.uTestId],
      ['uTest email', payload.uTestEmail],
      ['Submitted', payload.submittedAt]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim());
    const projectDescription = String(payload.projectDescription || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    return [
      `Hello ${payload.toName || 'Tester'},`,
      '',
      'APPLICATION RECEIVED',
      '',
      `Thank you for applying to ${payload.projectTitle || 'the project'}${payload.projectCompany ? ` with ${payload.projectCompany}` : ''}. Your application has been submitted successfully and is now under review.`,
      ...(projectDescription ? ['', 'ABOUT THIS PROJECT', projectDescription] : []),
      ...(payload.projectDeadline ? ['', `Application deadline: ${payload.projectDeadline}`] : []),
      ...(fields.length ? ['', 'APPLICATION DETAILS', ...fields.map(([label, value]) => `${label}: ${value}`)] : []),
      '',
      'Our team will review your application and contact you if you are selected. You can view the project and check for updates in your Trainluna account.',
      '',
      `View project: ${projectLink}`,
      `Questions? Contact ${payload.supportEmail || 'support@trainluna.com'}.`,
      '',
      'Best regards,',
      'The Trainluna Team'
    ].join('\n');
  }
  if (payload.type === 'submission_approved') {
    return [
      `Hello ${payload.toName || 'Tester'},`,
      '',
      `Your project submission "${payload.submissionTitle}" for "${payload.projectTitle}" has been approved.`,
      `$${Number(payload.approvedAmount || 0).toFixed(2)} has been credited to your Trainluna wallet.`,
      '',
      'Sign in to Trainluna to view your wallet and submission details.',
      '',
      'Best,',
      'Trainluna Team'
    ].join('\n');
  }
  const projectCompany = payload.projectCompany || 'Trainluna';
  const deadline = payload.projectDeadline ? `Deadline: ${payload.projectDeadline}` : 'Deadline: To be confirmed';
  const description = String(payload.projectDescription || 'No summary provided yet.').replace(/\s+/g, ' ').trim().slice(0, 260);
  const resources = Array.isArray(payload.projectResources) ? payload.projectResources.slice(0, 4) : [];
  const consentLink = resources[0]?.url || '';
  const isLegacySheetReapply = payload.type === 'legacy_sheet_reapply';
  const applicationSummary = payload.type === 'utest_update_required'
    ? `Action required:\nThank you for your interest in this project. We cannot move forward with your current application because the project requires a valid uTest account created within the last 7 days. Please create a new uTest account, then return to Trainluna and reapply using the new account's uTest ID and email. Your application has been reopened for reapplication while the project is accepting applicants.`
    : '';

  return [
    `Hello ${payload.toName || 'Tester'},`,
    payload.type === 'utest_update_required'
      ? `Thank you for your interest in ${projectCompany}'s project. We cannot move forward with your current application because this project requires a valid uTest account created within the last 7 days.`
      : isLegacySheetReapply
        ? 'Thank you for showing interest in our project. This opportunity requires a valid uTest account created within the last seven days. Based on the information provided, we are unable to proceed with your current uTest account for this project.'
      : `You have been invited to work on the live opportunity with ${projectCompany}.`,
    '',
    payload.type === 'utest_update_required'
      ? 'Please create a new uTest account at https://www.utest.com/signup, then use the project link below to reapply with your new uTest ID and email.'
      : isLegacySheetReapply
        ? 'Please create a new uTest account, then return to Trainluna and apply for the project again using your new uTest ID and email address.\nCreate a uTest account: https://www.utest.com/signup'
      : 'Project Overview',
    description,
    '',
    consentLink ? `Submit Your Consent Here: ${consentLink}` : '',
    deadline,
    applicationSummary,
    payload.type === 'invite' ? 'Use the link below to sign in and accept the invitation. Any missing uTest ID, legal name, date of birth, email, or phone details can be completed on the secure Trainluna form before your workspace opens.' : '',
    '',
    payload.type === 'invite'
      ? `Accept Invite: ${projectLink}`
      : payload.type === 'utest_update_required'
      ? `Return to the project and reapply: ${projectLink}`
      : isLegacySheetReapply
        ? `Open Trainluna: ${projectLink}`
      : `Open Project: ${projectLink}`,
    `Support: ${payload.supportEmail || 'support@trainluna.com'}`,
    'Trainluna will never ask for your password or payment details.',
    '',
    'Best,',
    'Trainluna Team'
  ].join('\n');
};

const projectEmailSubject = (payload, type) => type === 'invite'
  ? buildProjectApprovalEmailSubject(payload.projectTitle)
  : type === 'application_request'
    ? `Now accepting applications: ${payload.projectTitle || 'Trainluna project'}`
  : type === 'profile_update_request'
    ? 'Action requested: complete your Trainluna tester profile'
  : type === 'employee_welcome'
    ? payload.employeeEmailPurpose === 'contract_update'
      ? 'Your updated draft employment terms from Trainluna'
      : payload.employeeEmailPurpose === 'contract'
        ? 'Your draft employment terms from Trainluna'
        : payload.employeeEmailPurpose === 'pay_update'
          ? 'Your Trainluna pay details were updated'
          : 'Welcome to the Trainluna team'
  : type === 'application'
    ? `Application received: ${payload.projectTitle || 'Trainluna project'}`
  : type === 'applause_follow_up'
    ? ({
      settings_video: 'Action required: upload your uTest settings video',
      project_completion: 'Reminder: complete your project tasks',
      consent_signature: 'Action required: sign your project consent form'
    })[payload.applauseFollowUpKind] || 'Project follow-up'
  : type === 'submission_approved'
    ? `Project submission approved: ${payload.projectTitle || 'Trainluna project'}`
  : type === 'sheet_project_approved'
    ? `Project completion approved: ${payload.projectTitle || 'Trainluna project'}`
  : type === 'sheet_consent_pending'
    ? `Action required: complete your consent step for ${payload.projectTitle || 'your project'}`
  : type === 'accepted'
    ? `Invite Accepted: ${payload.projectTitle || 'Project Update'}`
    : type === 'rejected'
      ? `Application Update: ${payload.projectTitle || 'Project Review'}`
      : type === 'declined'
        ? `Invite Declined: ${payload.projectTitle || 'Project Update'}`
        : type === 'utest_update_required'
          ? `Action Required: Create a new uTest account and reapply for ${payload.projectTitle || 'your application'}`
          : type === 'legacy_sheet_reapply'
            ? LEGACY_SHEET_EMAIL_SUBJECT
            : `Application Received: ${payload.projectTitle || 'Project Review'}`;

const hasBrevoEmailProvider = () => Boolean(process.env.BREVO_API_KEY);
const hasMailjetEmailProvider = () => Boolean(process.env.MAILJET_API_KEY && process.env.MAILJET_API_SECRET);
const hasSenderEmailProvider = () => Boolean(process.env.SENDER_SMTP_USER && process.env.SENDER_SMTP_PASSWORD);
const hasEmailProvider = () => hasBrevoEmailProvider() || hasMailjetEmailProvider() || hasSenderEmailProvider();

const sendEmailThroughProvider = async (payload, type, provider) => {
  let toEmail = String(payload.toEmail || '').trim();
  let toName = String(payload.toName || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) throw new Error('Invalid recipient email');
  if (!toName) throw new Error('Recipient name is required');

  const projectLink = payload.projectLink || payload.actionUrl || 'https://trainluna.com';
  const isMarketplaceNotification = type === 'marketplace_notification';
  const subject = isMarketplaceNotification
    ? String(payload.subject || 'Trainluna marketplace update').replace(/[\r\n]+/g, ' ').slice(0, 200)
    : projectEmailSubject(payload, type);
  const htmlContent = isMarketplaceNotification
    ? appendSlackFooterHtml(
      `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1e293b;">` +
      `<h1 style="font-size:21px;">${escapeHtml(payload.subject || 'Marketplace update')}</h1>` +
      `<p style="line-height:1.7;">Hello ${escapeHtml(payload.toName || 'there')},</p>` +
      `<p style="line-height:1.7;">${escapeHtml(payload.message || '')}</p>` +
      `<p style="margin:24px 0;"><a href="${escapeHtml(projectLink)}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#007AFF;color:#fff;text-decoration:none;font-weight:700;">Open Trainluna</a></p>` +
      `<p>Best,<br>Trainluna Team</p></div>`
    )
    : appendSlackFooterHtml(buildHtml({ ...payload, type, projectLink }));
  const textContent = isMarketplaceNotification
    ? appendSlackFooterText(`Hello ${payload.toName || 'there'},\n\n${payload.message || ''}\n\nOpen Trainluna: ${projectLink}\n\nTrainluna Team`)
    : appendSlackFooterText(buildText({ ...payload, type, projectLink }));
  let endpoint;
  let headers;
  let requestPayload;

  if (provider === 'brevo') {
    const brevoApiKey = process.env.BREVO_API_KEY;
    if (!brevoApiKey) throw new Error('BREVO_API_KEY is not configured.');
    endpoint = 'https://api.brevo.com/v3/smtp/email';
    headers = {
      'Content-Type': 'application/json',
      'api-key': brevoApiKey,
      Accept: 'application/json'
    };
    requestPayload = {
      sender: { name: 'Trainluna', email: process.env.BREVO_SENDER_EMAIL || 'admin@trainluna.com' },
      to: [{ email: toEmail, name: toName }],
      subject,
      htmlContent,
      textContent
    };
    if (type === 'employee_welcome' && Array.isArray(payload.emailAttachments) && payload.emailAttachments.length) {
      requestPayload.attachment = payload.emailAttachments;
    }
  } else if (provider === 'mailjet') {
    const mailjetApiKey = process.env.MAILJET_API_KEY;
    const mailjetApiSecret = process.env.MAILJET_API_SECRET;
    if (!mailjetApiKey || !mailjetApiSecret) throw new Error('MAILJET_API_KEY and MAILJET_API_SECRET are required.');
    endpoint = 'https://api.mailjet.com/v3.1/send';
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${mailjetApiKey}:${mailjetApiSecret}`).toString('base64')}`
    };
    const message = {
      From: {
        Email: process.env.MAILJET_SENDER_EMAIL || process.env.BREVO_SENDER_EMAIL || 'admin@trainluna.com',
        Name: process.env.MAILJET_SENDER_NAME || 'Trainluna'
      },
      To: [{ Email: toEmail, Name: toName }],
      Subject: subject,
      HTMLPart: htmlContent,
      TextPart: textContent
    };
    if (type === 'employee_welcome' && Array.isArray(payload.emailAttachments) && payload.emailAttachments.length) {
      message.Attachments = payload.emailAttachments.map((attachment) => ({
        ContentType: attachment.contentType || 'application/octet-stream',
        Filename: attachment.name,
        Base64Content: attachment.content
      }));
    }
    requestPayload = { Messages: [message] };
  } else {
    const smtpUser = process.env.SENDER_SMTP_USER;
    const smtpPassword = process.env.SENDER_SMTP_PASSWORD;
    if (!smtpUser || !smtpPassword) {
      throw new Error('SENDER_SMTP_USER and SENDER_SMTP_PASSWORD are required.');
    }
    const transport = nodemailer.createTransport({
      host: 'smtp.sender.net',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: smtpUser, pass: smtpPassword },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000
    });
    try {
      const result = await transport.sendMail({
        from: {
          name: process.env.SENDER_SENDER_NAME || 'Trainluna',
          address: process.env.SENDER_SENDER_EMAIL || process.env.BREVO_SENDER_EMAIL || 'admin@trainluna.com'
        },
        to: { name: toName, address: toEmail },
        subject,
        html: htmlContent,
        text: textContent,
        attachments: type === 'employee_welcome' && Array.isArray(payload.emailAttachments)
          ? payload.emailAttachments.map((attachment) => ({
            filename: attachment.name,
            content: Buffer.from(attachment.content, 'base64'),
            contentType: attachment.contentType || 'application/octet-stream'
          }))
          : []
      });
      if (!Array.isArray(result.accepted) || result.accepted.length === 0) {
        throw new Error('Sender SMTP did not confirm recipient acceptance.');
      }
      return { subject, messageId: result.messageId || null, provider };
    } catch (error) {
      const responseCode = Number(error?.responseCode);
      const responseText = String(error?.response || error?.message || '');
      if (responseCode >= 400 && responseCode < 600) {
        throw new EmailProviderHttpError(provider, responseCode, responseText);
      }
      throw error;
    } finally {
      transport.close();
    }
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(requestPayload)
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new EmailProviderHttpError(provider, response.status, responseText);
  }

  let result = {};
  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(`${provider} returned an invalid success response.`);
    }
  }
  if (provider === 'mailjet' && result.Messages?.[0]?.Status !== 'success') {
    throw new Error('Mailjet did not confirm email acceptance.');
  }
  const messageId = provider === 'brevo'
    ? result.messageId || null
    : result.Messages?.[0]?.To?.[0]?.MessageID || null;
  return { subject, messageId, provider };
};

const sendEmailWithFailover = async (payload, type) => {
  const preferredProvider = process.env.EMAIL_PRIMARY_PROVIDER || 'brevo';
  const availableProviders = {
    brevo: hasBrevoEmailProvider(),
    mailjet: hasMailjetEmailProvider(),
    sender: hasSenderEmailProvider()
  };
  return sendWithEmailProviderFailover({
    preferredProvider,
    availableProviders,
    send: (provider) => sendEmailThroughProvider(payload, type, provider),
    onFailover: (primary, fallback) => {
      console.warn(`${primary} rejected an email because of a sending limit; retrying through ${fallback}.`);
    }
  });
};

const supabaseServiceUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const outboxWorkerEnabled = process.env.PROJECT_INVITATION_EMAIL_AUTOMATION_ENABLED === 'true'
  && Boolean(supabaseServiceUrl && supabaseServiceRoleKey && hasEmailProvider());
const marketplaceNotificationWorkerEnabled = Boolean(supabaseServiceUrl && supabaseServiceRoleKey);
const marketplaceNotificationEmailWorkerEnabled = process.env.MARKETPLACE_NOTIFICATION_EMAIL_AUTOMATION_ENABLED === 'true'
  && marketplaceNotificationWorkerEnabled
  && hasEmailProvider();
let outboxWorkerBusy = false;
let marketplaceNotificationWorkerBusy = false;
let paypalPayoutPollBusy = false;
let cachedKesRate = null;
let cachedNowPaymentsCurrencies = null;
const nowPaymentsReconcileAttempts = new Map();

const callSupabaseRest = async (path, options = {}) => {
  if (!supabaseServiceUrl || !supabaseServiceRoleKey) {
    throw new Error('Payment backend is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  const response = await fetch(`${supabaseServiceUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase request failed (${response.status}): ${text}`);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Supabase returned an invalid payment response.');
  }
};

const getNowPaymentsConfiguration = () => {
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;
  const payoutCurrency = String(process.env.NOWPAYMENTS_PAYOUT_CURRENCY || '').trim().toLowerCase();
  const callbackUrl = String(process.env.NOWPAYMENTS_IPN_CALLBACK_URL || '').trim();
  if (!apiKey || !ipnSecret || !payoutCurrency || !callbackUrl) {
    throw createHttpError(503, 'Crypto checkout is not configured yet. Please use M-Pesa.');
  }
  if (!/^[a-z0-9]+$/.test(payoutCurrency)) {
    throw createHttpError(503, 'Crypto checkout has an invalid payout-currency setting.');
  }
  let callback;
  try {
    callback = new URL(callbackUrl);
  } catch {
    throw createHttpError(503, 'Crypto checkout has an invalid payment-notification URL.');
  }
  if (callback.protocol !== 'https:') {
    throw createHttpError(503, 'Crypto payment notifications require a public HTTPS URL.');
  }
  return { apiKey, ipnSecret, payoutCurrency, callbackUrl };
};

const requestNowPayments = async (path, { method = 'GET', body } = {}) => {
  const { apiKey } = getNowPaymentsConfiguration();
  let response;
  let text;
  let requestStage = 'connect';
  try {
    response = await fetch(`https://api.nowpayments.io/v1${path}`, {
      method,
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000)
    });
    requestStage = 'read-response';
    text = await response.text();
  } catch (error) {
    console.error('NOWPayments API connection failed.', {
      path,
      stage: requestStage,
      name: error?.name || 'Error',
      code: error?.cause?.code || error?.code || null
    });
    throw createHttpError(502, 'The crypto payment provider could not be reached. Please try again.');
  }
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw createHttpError(502, 'The crypto payment provider returned an invalid response.');
    }
  }
  if (!response.ok) {
    console.error('NOWPayments API request failed.', { status: response.status, path });
    throw createHttpError(502, 'The crypto payment provider could not process the request. Please try again.');
  }
  return payload;
};

const getNowPaymentsUsdtCurrencies = async () => {
  getNowPaymentsConfiguration();
  if (cachedNowPaymentsCurrencies && Date.now() < cachedNowPaymentsCurrencies.expiresAt) {
    return cachedNowPaymentsCurrencies.currencies;
  }

  const availableResponse = await requestNowPayments('/merchant/coins');
  const availableCodes = Array.isArray(availableResponse?.currencies)
    ? availableResponse.currencies
      .map(currency => typeof currency === 'string' ? currency : currency?.code)
      .filter(code => typeof code === 'string')
      .map(code => code.toLowerCase())
    : [];
  const codes = [...new Set(availableCodes.filter(code => /^usdt[a-z0-9]*$/.test(code)))];
  const currencies = (await Promise.all(codes.map(async code => {
    try {
      const { payoutCurrency } = getNowPaymentsConfiguration();
      const minimumQuery = new URLSearchParams({
        currency_from: code,
        currency_to: payoutCurrency,
        fiat_equivalent: 'usd',
        is_fixed_rate: 'true',
        is_fee_paid_by_user: 'false'
      });
      const minimum = await requestNowPayments(`/min-amount?${minimumQuery.toString()}`);
      const minimumUsd = Number(minimum?.fiat_equivalent);
      if (!Number.isFinite(minimumUsd) || minimumUsd <= 0) return null;
      const knownLabels = {
        usdt: 'USDT (Omni)',
        usdttrc20: 'USDT (TRON TRC20)',
        usdterc20: 'USDT (Ethereum ERC20)',
        usdtbsc: 'USDT (BNB Smart Chain)',
        usdtmatic: 'USDT (Polygon)',
        usdtsol: 'USDT (Solana)',
        usdtarb: 'USDT (Arbitrum)',
        usdtop: 'USDT (Optimism)',
        usdtton: 'USDT (TON)'
      };
      const networkLabel = knownLabels[code]
        ? knownLabels[code].replace(/^USDT \(|\)$/g, '')
        : code.slice(4).toUpperCase();
      return {
        code,
        label: knownLabels[code] || `USDT (${networkLabel || 'network'})`,
        network: networkLabel || 'network',
        minimum_usd: minimumUsd
      };
    } catch (error) {
      console.warn('NOWPayments USDT network is unavailable for Luna Points checkout.', {
        currency: code,
        message: error instanceof Error ? error.message : 'Provider request failed.'
      });
      return null;
    }
  }))).filter(Boolean);
  if (codes.length > 0 && currencies.length === 0) {
    throw createHttpError(502, 'USDT payment minimums could not be verified. Please try again or use M-Pesa.');
  }

  cachedNowPaymentsCurrencies = { currencies, expiresAt: Date.now() + 60 * 1000 };
  return currencies;
};

const sortNowPaymentsPayload = value => {
  if (Array.isArray(value)) return value.map(sortNowPaymentsPayload);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((sorted, key) => {
    sorted[key] = sortNowPaymentsPayload(value[key]);
    return sorted;
  }, {});
};

const isValidNowPaymentsSignature = (payload, signature) => {
  const { ipnSecret } = getNowPaymentsConfiguration();
  if (typeof signature !== 'string' || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = crypto.createHmac('sha512', ipnSecret)
    .update(JSON.stringify(sortNowPaymentsPayload(payload)))
    .digest();
  const received = Buffer.from(signature, 'hex');
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

const getAuthUser = async (authorization) => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error('Payment backend is missing Supabase public authentication configuration.');
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: authorization }
  });
  if (!response.ok) throw new Error('Your session is invalid or has expired. Sign in again.');
  return response.json();
};

const requireAdmin = async (authorization) => {
  if (!authorization) throw new Error('Sign in as an administrator to manage payouts.');
  const user = await getAuthUser(authorization);
  const profiles = await callSupabaseRest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role`);
  if (!Array.isArray(profiles) || profiles[0]?.role !== 'admin') {
    throw new Error('Only administrators can manage payouts.');
  }
  return user;
};

const callSlackApi = async (method, payload) => {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error('Slack status notifications are not configured. Set SLACK_BOT_TOKEN on the backend.');
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    const error = new Error(`Slack ${method} failed: ${result.error || `HTTP ${response.status}`}`);
    error.slackCode = result.error || `http_${response.status}`;
    throw error;
  }
  return result;
};

const slackSafeText = (value, fallback = 'Not provided') => {
  const text = String(value || '').trim();
  return (text || fallback).slice(0, 1500).replace(/@/g, '@\u200b');
};

const sendApplauseProjectStatusSlackDms = async (projectId) => {
  const projectRows = await callSupabaseRest(
    `projects?id=eq.${encodeURIComponent(projectId)}&select=id,title&limit=1`
  );
  const project = Array.isArray(projectRows) ? projectRows[0] : null;
  if (!project) throw new Error('Project not found.');

  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    if (offset >= 5000) {
      const extraRows = await callSupabaseRest(
        `project_applause_status?project_id=eq.${encodeURIComponent(projectId)}&select=status&limit=1`,
        { headers: { Range: '5000-5000' } }
      );
      if (Array.isArray(extraRows) && extraRows.length) {
        throw new Error('This project has more than 5,000 sheet rows. Narrow the synced sheet before sending Slack updates.');
      }
      break;
    }
    const page = await callSupabaseRest(
      `project_applause_status?project_id=eq.${encodeURIComponent(projectId)}&select=status,tester_email,google_email,consent_name,id_scan_status,issues&order=source_key.asc&limit=${pageSize}`,
      { headers: { Range: `${offset}-${offset + pageSize - 1}` } }
    );
    if (!Array.isArray(page)) throw new Error('Unable to load project status rows for Slack updates.');
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  const recipients = new Map();
  let missingEmail = 0;
  for (const row of rows) {
    const email = String(row.google_email || '').trim() || String(row.tester_email || '').trim();
    if (!email) {
      missingEmail += 1;
      continue;
    }
    const normalizedEmail = email.toLowerCase();
    if (!recipients.has(normalizedEmail)) recipients.set(normalizedEmail, row);
  }

  const summary = { sent: 0, notFound: 0, missingEmail, failed: 0 };
  for (const [email, row] of recipients) {
    try {
      let member;
      try {
        member = await callSlackApi('users.lookupByEmail', { email });
      } catch (error) {
        if (error?.slackCode === 'users_not_found') {
          summary.notFound += 1;
          continue;
        }
        throw error;
      }
      const conversation = await callSlackApi('conversations.open', { users: member.user.id });
      const text = [
        `Project status update: ${slackSafeText(project.title, 'Project')}`,
        `Status: ${slackSafeText(row.status)}`,
        `Consent: ${slackSafeText(row.consent_name)}`,
        `ID scan: ${slackSafeText(row.id_scan_status)}`,
        `Issues: ${slackSafeText(row.issues, 'None reported')}`
      ].join('\n');
      await callSlackApi('chat.postMessage', {
        channel: conversation.channel.id,
        text,
        mrkdwn: false,
        link_names: false,
        parse: 'none'
      });
      summary.sent += 1;
    } catch (error) {
      summary.failed += 1;
      console.error('Unable to deliver a project status Slack DM.', {
        slackCode: error?.slackCode || 'request_failed'
      });
    }
  }
  return summary;
};

const getUsdKesRate = async () => {
  if (cachedKesRate && Date.now() - cachedKesRate.fetchedAt < 15 * 60 * 1000) return cachedKesRate;
  const response = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Exchange-rate service failed (${response.status}).`);
  const data = await response.json();
  const rate = Number(data?.rates?.KES);
  const updateUnix = Number(data?.time_last_update_unix);
  if (data?.result !== 'success' || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(updateUnix)) {
    throw new Error('Exchange-rate service returned an invalid USD/KES quote.');
  }
  cachedKesRate = {
    rate,
    rates: data.rates,
    source: 'ExchangeRate-API (open.er-api.com)',
    quotedAt: new Date(updateUnix * 1000).toISOString(),
    fetchedAt: Date.now(),
    expiresAt: new Date(Number(data.time_next_update_unix) * 1000).toISOString()
  };
  return cachedKesRate;
};

// Quotes what a marketplace order costs in KES. M-Pesa can only collect whole shillings, so
// foreign-currency orders are converted at the current rate and rounded up.
const quoteMarketplaceOrderInKes = async (order) => {
  const subtotal = Number(order.subtotal_amount);
  if (!Number.isFinite(subtotal) || subtotal <= 0) throw createHttpError(400, 'This order has no payable amount.');
  if (order.currency === 'KES') return { kesAmount: Math.round(subtotal), exchangeRate: null, quotedAt: null };
  const activePurchases = await callSupabaseRest(
    `luna_point_purchases?user_id=eq.${encodeURIComponent(user.id)}&status=in.(pending,initiating)`
      + `&hold_expires_at=gt.${encodeURIComponent(new Date().toISOString())}`
      + '&select=id,points,price_usd,amount_kes,exchange_rate,status,hold_expires_at,failure_reason&order=created_at.desc&limit=1'
  );
  if (Array.isArray(activePurchases) && activePurchases.length) {
    return res.status(202).json({ ok: true, purchase: activePurchases[0] });
  }
  const quote = await getUsdKesRate();
  const sourcePerUsd = order.currency === 'USD' ? 1 : Number(quote.rates?.[order.currency]);
  if (!Number.isFinite(sourcePerUsd) || sourcePerUsd <= 0) {
    throw createHttpError(502, `No exchange rate is available to convert ${order.currency} to KES.`);
  }
  const exchangeRate = quote.rate / sourcePerUsd;
  const kesAmount = Math.max(1, Math.ceil(Number((subtotal * exchangeRate).toFixed(6))));
  if (kesAmount > 1000000) throw createHttpError(400, `This order converts to KES ${kesAmount.toLocaleString('en-KE')}, which is above the KES 1,000,000 M-Pesa checkout limit.`);
  return { kesAmount, exchangeRate, quotedAt: quote.quotedAt };
};

const fetchBuyerMarketplaceOrder = async (orderId, buyerId) => {
  const orders = await callSupabaseRest(
    `marketplace_orders?id=eq.${encodeURIComponent(orderId)}&buyer_id=eq.${encodeURIComponent(buyerId)}`
      + '&select=id,currency,subtotal_amount,status&limit=1'
  );
  if (!Array.isArray(orders) || orders.length !== 1) throw createHttpError(404, 'Marketplace order was not found.');
  return orders[0];
};

const normalizeKenyanPhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  const normalized = digits.startsWith('0') ? `254${digits.slice(1)}` : digits.startsWith('254') ? digits : '';
  if (!/^254[17]\d{8}$/.test(normalized)) {
    throw new Error('Enter a valid Kenyan Safaricom mobile number, for example 0712345678 or +254712345678.');
  }
  return normalized;
};

const getMpesaConfiguration = () => {
  const required = [
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET',
    'MPESA_SECURITY_CREDENTIAL',
    'MPESA_INITIATOR_NAME',
    'MPESA_SHORTCODE',
    'MPESA_CALLBACK_BASE_URL',
    'MPESA_CALLBACK_TOKEN'
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw createHttpError(
      503,
      `Safaricom B2C configuration is incomplete: ${missing.join(', ')}. Configure these server environment variables and restart the payment backend.`
    );
  }
  let callbackBaseUrl;
  try {
    callbackBaseUrl = new URL(process.env.MPESA_CALLBACK_BASE_URL);
  } catch {
    throw createHttpError(503, 'MPESA_CALLBACK_BASE_URL must be a valid HTTPS URL. Update the payment backend configuration.');
  }
  if (callbackBaseUrl.protocol !== 'https:') {
    throw createHttpError(503, 'MPESA_CALLBACK_BASE_URL must use HTTPS. Update the payment backend configuration.');
  }
  const baseUrl = process.env.MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
  return { baseUrl, callbackBaseUrl: callbackBaseUrl.toString().replace(/\/$/, '') };
};

const getTinyPesaConfiguration = async () => {
  let saved = null;
  try {
    const response = await callSupabaseRest('rpc/get_marketplace_tinypesa_secret', { method: 'POST', body: '{}' });
    const raw = typeof response === 'string' ? response : response?.get_marketplace_tinypesa_secret;
    if (raw) saved = JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('Supabase request failed (404)')) {
      console.error('Unable to read TinyPesa settings from Supabase Vault:', message);
      throw createHttpError(503, 'Unable to load TinyPesa credentials from secure settings storage.');
    }
  }
  const configurationValues = saved || {
    username: process.env.TINYPESA_USERNAME,
    linkApiKey: process.env.TINYPESA_LINK_API_KEY,
    callbackToken: process.env.TINYPESA_CALLBACK_TOKEN,
    apiUrl: process.env.TINYPESA_API_URL
  };
  const required = ['username', 'linkApiKey', 'callbackToken'];
  const missing = required.filter((key) => !configurationValues[key]);
  if (missing.length) throw createHttpError(503, 'TinyPesa collection is not configured. Ask a Super Admin to add TinyPesa credentials in Marketplace Settings.');
  if (configurationValues.callbackToken.length < 32) throw createHttpError(503, 'The TinyPesa callback token must contain at least 32 characters.');
  let apiUrl;
  try {
    apiUrl = new URL(configurationValues.apiUrl || 'https://api.tinypesa.com/api/v1');
  } catch {
    throw createHttpError(503, 'TINYPESA_API_URL must be a valid HTTPS URL.');
  }
  if (apiUrl.protocol !== 'https:' || apiUrl.username || apiUrl.password || apiUrl.search || apiUrl.hash) {
    throw createHttpError(503, 'TINYPESA_API_URL must be an HTTPS base URL without credentials, query, or fragment.');
  }
  return {
    apiUrl: apiUrl.toString().replace(/\/$/, ''),
    username: configurationValues.username,
    linkApiKey: configurationValues.linkApiKey,
    callbackToken: configurationValues.callbackToken
  };
};

const requestTinyPesa = async (path, { method = 'GET', body } = {}) => {
  const configuration = await getTinyPesaConfiguration();
  const url = new URL(`${configuration.apiUrl}${path}`);
  url.searchParams.set('username', configuration.username);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Apikey: configuration.linkApiKey
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown connection error';
    throw createHttpError(502, `Unable to reach TinyPesa: ${message}`);
  }
  const text = await response.text();
  let providerBody = {};
  try {
    providerBody = text ? JSON.parse(text) : {};
  } catch {
    throw createHttpError(502, 'TinyPesa returned an invalid JSON response.');
  }
  if (!response.ok) {
    const message = providerBody.message || providerBody.detail || text || 'TinyPesa rejected the request.';
    const error = createHttpError(502, `TinyPesa request failed (${response.status}): ${message}`);
    error.providerRejected = true;
    throw error;
  }
  return providerBody;
};

const getMpesaAccessToken = async (baseUrl) => {
  const credentials = Buffer.from(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`).toString('base64');
  let response;
  try {
    response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${credentials}` },
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown connection error';
    throw createHttpError(502, `Unable to reach the Safaricom token service: ${message}`);
  }
  const text = await response.text();
  if (!response.ok) throw createHttpError(502, `Safaricom token request failed (${response.status}): ${text}`);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw createHttpError(502, 'Safaricom returned an invalid access-token response.');
  }
  if (!body.access_token) throw createHttpError(502, 'Safaricom token response did not include an access token.');
  return body.access_token;
};

const getPayPalConfiguration = () => {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('PayPal is not configured. Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET on the backend.');
  }
  const environment = (process.env.PAYPAL_ENV || 'sandbox').toLowerCase();
  if (environment !== 'sandbox' && environment !== 'live') {
    throw new Error('PAYPAL_ENV must be either sandbox or live.');
  }
  return {
    clientId,
    clientSecret,
    apiBaseUrl: environment === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
    approvalOrigin: environment === 'live' ? 'https://www.paypal.com' : 'https://www.sandbox.paypal.com'
  };
};

const getPayPalAccessToken = async (configuration) => {
  const credentials = Buffer.from(`${configuration.clientId}:${configuration.clientSecret}`).toString('base64');
  const response = await fetch(`${configuration.apiBaseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15000)
  });
  const responseText = await response.text();
  let body;
  try {
    body = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error('PayPal returned an invalid access-token response.');
  }
  if (!response.ok || !body.access_token) {
    throw new Error(`PayPal authentication failed (${response.status}): ${body.error_description || responseText}`);
  }
  return body.access_token;
};

const callPayPalApi = async (configuration, accessToken, path, options = {}) => {
  const response = await fetch(`${configuration.apiBaseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    signal: options.signal || AbortSignal.timeout(20000)
  });
  const responseText = await response.text();
  let body = {};
  if (responseText) {
    try {
      body = JSON.parse(responseText);
    } catch {
      throw new Error(`PayPal returned an invalid response (${response.status}).`);
    }
  }
  return { response, body, responseText };
};

const getPayPalApprovalUrl = (configuration, links) => {
  const approvalLink = Array.isArray(links)
    ? links.find(link => ['approve', 'payer-action'].includes(String(link?.rel || '').toLowerCase()))
    : null;
  if (!approvalLink?.href) throw createHttpError(502, 'PayPal did not return an approval link.');
  let approvalUrl;
  try {
    approvalUrl = new URL(approvalLink.href);
  } catch {
    throw createHttpError(502, 'PayPal returned an invalid approval link.');
  }
  if (approvalUrl.origin !== configuration.approvalOrigin) {
    throw createHttpError(502, 'PayPal returned an untrusted approval link.');
  }
  return approvalUrl.toString();
};

const isValidCallbackToken = (providedToken, configuredToken) => {
  const receivedToken = String(providedToken || '');
  if (!configuredToken || !receivedToken) return false;
  const expected = Buffer.from(configuredToken);
  const received = Buffer.from(receivedToken);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

const isValidMpesaCallback = (providedToken) => isValidCallbackToken(providedToken, process.env.MPESA_CALLBACK_TOKEN || '');
const isValidTinyPesaCallback = async (providedToken) => {
  try {
    const configuration = await getTinyPesaConfiguration();
    return isValidCallbackToken(providedToken, configuration.callbackToken);
  } catch {
    return false;
  }
};

const buildMpesaCallbackUrl = (baseUrl, endpoint) => {
  const url = new URL(`${baseUrl}/api/mpesa/b2c/${endpoint}`);
  url.searchParams.set('token', process.env.MPESA_CALLBACK_TOKEN);
  return url.toString();
};

const updatePayoutCallback = async (body, timedOut) => {
  const result = body?.Result || body?.result;
  const conversationId = result?.ConversationID || result?.conversationId;
  if (!conversationId) {
    console.error('Safaricom callback did not include a conversation ID.');
    return;
  }
  const rows = await callSupabaseRest(`payout_requests?safaricom_conversation_id=eq.${encodeURIComponent(conversationId)}&status=eq.processing&select=id`);
  if (!Array.isArray(rows) || rows.length === 0) {
    console.warn('Safaricom callback did not match a processing payout.', { conversationId });
    return;
  }
  const resultCode = Number(result?.ResultCode ?? result?.resultCode);
  const succeeded = !timedOut && resultCode === 0;
  const parameters = result?.ResultParameters?.ResultParameter || [];
  const parameterValue = (name) => parameters.find((item) => item.Key === name)?.Value;
  const updates = {
    status: succeeded ? 'completed' : 'failed',
    completed_at: succeeded ? new Date().toISOString() : null,
    failure_reason: succeeded ? null : String(result?.ResultDesc || result?.resultDesc || (timedOut ? 'Safaricom B2C request timed out; contact support before retrying.' : 'Safaricom reported a failed payout.')).slice(0, 1000),
    safaricom_transaction_id: parameterValue('TransactionReceipt') || result?.TransactionID || null,
    safaricom_result: body,
    updated_at: new Date().toISOString()
  };

  await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(rows[0].id)}&status=eq.processing`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(updates)
  });
  console.info('Safaricom payout callback recorded.', { payoutId: rows[0].id, succeeded });
};

const updateTinyPesaApplicationFeePaymentCallback = async (body) => {
  const callback = body?.Body?.stkCallback || body?.stkCallback || body;
  const tinyPesaId = String(callback?.TinyPesaID || '');
  const externalReference = String(callback?.ExternalReference || '');
  const resultCode = Number(callback?.ResultCode);
  if (!tinyPesaId || !externalReference || !Number.isInteger(resultCode)) {
    throw new Error('TinyPesa application-fee callback is missing its transaction identifiers or result code.');
  }
  const rows = await callSupabaseRest(
    `application_fee_payments?provider_external_reference=eq.${encodeURIComponent(externalReference)}`
      + '&select=id,amount_kes,phone_number,tinypesa_request_id&limit=1'
  );
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('TinyPesa callback does not match an application-fee checkout.');
  }
  const payment = rows[0];
  if (payment.tinypesa_request_id && payment.tinypesa_request_id !== tinyPesaId) {
    throw new Error('TinyPesa callback request ID does not match the application-fee checkout.');
  }

  const status = await requestTinyPesa(`/express/get_status/${encodeURIComponent(externalReference)}/`);
  if (String(status.id || '') !== tinyPesaId
    || String(status.external_reference || '') !== externalReference
    || !Number.isInteger(Number(status.amount))
    || typeof status.is_complete !== 'boolean') {
    throw new Error('TinyPesa transaction status does not match the application-fee checkout.');
  }
  if (resultCode === 0 && !status.is_complete) {
    throw new Error('TinyPesa has not confirmed this payment yet.');
  }

  const result = await callSupabaseRest('rpc/record_application_fee_payment_result', {
    method: 'POST',
    body: JSON.stringify({
      p_tinypesa_id: tinyPesaId,
      p_external_reference: externalReference,
      p_merchant_request_id: status.merchant_request_id || null,
      p_result_code: status.is_complete ? 0 : resultCode,
      p_amount_kes: Number(status.amount),
      p_receipt: status.ref_no ? String(status.ref_no) : null,
      p_phone_number: String(status.msisdn || ''),
      p_callback_payload: { webhook: body, verified_status: status }
    })
  });
  console.info('TinyPesa application-fee callback recorded.', {
    paymentId: result?.id,
    status: result?.status
  });
};

const updateTinyPesaJobPayoutVerificationCallback = async (body) => {
  const callback = body?.Body?.stkCallback || body?.stkCallback || body;
  const tinyPesaId = String(callback?.TinyPesaID || '');
  const externalReference = String(callback?.ExternalReference || '');
  const resultCode = Number(callback?.ResultCode);
  if (!tinyPesaId || !externalReference || !Number.isInteger(resultCode)) {
    throw new Error('TinyPesa payout-verification callback is missing its transaction identifiers or result code.');
  }
  const rows = await callSupabaseRest(
    `job_payout_verification_payments?provider_external_reference=eq.${encodeURIComponent(externalReference)}`
      + '&select=id,amount_kes,phone_number,tinypesa_request_id&limit=1'
  );
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('TinyPesa callback does not match a payout-verification checkout.');
  }
  const payment = rows[0];
  if (payment.tinypesa_request_id && payment.tinypesa_request_id !== tinyPesaId) {
    throw new Error('TinyPesa request ID does not match the payout-verification checkout.');
  }
  const status = await requestTinyPesa(`/express/get_status/${encodeURIComponent(externalReference)}/`);
  if (String(status.id || '') !== tinyPesaId
    || String(status.external_reference || '') !== externalReference
    || !Number.isInteger(Number(status.amount))
    || typeof status.is_complete !== 'boolean') {
    throw new Error('TinyPesa transaction status does not match the payout-verification checkout.');
  }
  if (resultCode === 0 && !status.is_complete) {
    throw new Error('TinyPesa has not confirmed this payout-verification payment yet.');
  }
  const payerPhone = status.msisdn ? normalizeKenyanPhone(status.msisdn) : '';
  const result = await callSupabaseRest('rpc/record_job_payout_verification_result', {
    method: 'POST',
    body: JSON.stringify({
      p_tinypesa_id: tinyPesaId,
      p_external_reference: externalReference,
      p_result_code: status.is_complete ? 0 : resultCode,
      p_amount_kes: Number(status.amount),
      p_receipt: status.ref_no ? String(status.ref_no) : null,
      p_phone_number: payerPhone,
      p_callback_payload: { webhook: body, verified_status: status }
    })
  });
  console.info('TinyPesa job payout-verification callback recorded.', {
    paymentId: result?.id,
    status: result?.status
  });
};

const updateTinyPesaMarketplacePaymentCallback = async (body) => {
  const callback = body?.Body?.stkCallback || body?.stkCallback || body;
  const tinyPesaId = String(callback?.TinyPesaID || '');
  const externalReference = String(callback?.ExternalReference || '');
  const resultCode = Number(callback?.ResultCode);
  if (!tinyPesaId || !externalReference || !Number.isInteger(resultCode)) {
    throw new Error('TinyPesa marketplace callback is missing its transaction identifiers or result code.');
  }
  const rows = await callSupabaseRest(
    `marketplace_payments?provider_external_reference=eq.${encodeURIComponent(externalReference)}`
      + '&select=id,amount_kes,phone_number,tinypesa_request_id&limit=1'
  );
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('TinyPesa callback does not match a marketplace payment.');
  }
  const payment = rows[0];
  if (payment.tinypesa_request_id && payment.tinypesa_request_id !== tinyPesaId) {
    throw new Error('TinyPesa callback request ID does not match the marketplace payment.');
  }

  const status = await requestTinyPesa(`/express/get_status/${encodeURIComponent(externalReference)}/`);
  if (String(status.id || '') !== tinyPesaId
    || String(status.external_reference || '') !== externalReference
    || !Number.isInteger(Number(status.amount))
    || typeof status.is_complete !== 'boolean') {
    throw new Error('TinyPesa transaction status does not match the marketplace payment.');
  }
  if (resultCode === 0 && !status.is_complete) {
    throw new Error('TinyPesa has not confirmed this marketplace payment yet.');
  }

  const result = await callSupabaseRest('rpc/record_marketplace_payment_result', {
    method: 'POST',
    body: JSON.stringify({
      p_tinypesa_id: tinyPesaId,
      p_external_reference: externalReference,
      p_result_code: status.is_complete ? 0 : resultCode,
      p_amount_kes: Number(status.amount),
      p_receipt: status.ref_no ? String(status.ref_no) : null,
      p_phone_number: String(status.msisdn || ''),
      p_callback_payload: { webhook: body, verified_status: status, result_code: resultCode }
    })
  });
  console.info('TinyPesa marketplace payment callback recorded.', {
    paymentId: result?.id,
    status: result?.status
  });
};

const extractTinyPesaMpesaReceipt = (...payloads) => {
  const receiptKeys = new Set([
    'refno',
    'mpesareceipt',
    'mpesareceiptno',
    'mpesareceiptnumber',
    'receipt',
    'receiptno',
    'receiptnumber',
    'transactioncode',
    'transid'
  ]);
  const findReceipt = (value, depth = 0) => {
    if (!value || typeof value !== 'object' || depth > 12) return null;
    if (Array.isArray(value)) {
      for (const item of value) {
        const receipt = findReceipt(item, depth + 1);
        if (receipt) return receipt;
      }
      return null;
    }

    for (const [key, item] of Object.entries(value)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z]/g, '');
      if (receiptKeys.has(normalizedKey) && (typeof item === 'string' || typeof item === 'number')) {
        const receipt = String(item).trim();
        if (receipt) return receipt;
      }
    }
    for (const item of Object.values(value)) {
      const receipt = findReceipt(item, depth + 1);
      if (receipt) return receipt;
    }
    return null;
  };

  for (const payload of payloads) {
    const receipt = findReceipt(payload);
    if (receipt) return receipt;
  }
  return null;
};

const updateTinyPesaLunaPointPurchaseCallback = async (body) => {
  const callback = body?.Body?.stkCallback || body?.stkCallback || body;
  const tinyPesaId = String(callback?.TinyPesaID || '');
  const externalReference = String(callback?.ExternalReference || '');
  const resultCode = Number(callback?.ResultCode);
  if (!tinyPesaId || !externalReference || !Number.isInteger(resultCode)) {
    throw new Error('TinyPesa Luna Points callback is missing its transaction identifiers or result code.');
  }
  const rows = await callSupabaseRest(
    `luna_point_purchases?provider_external_reference=eq.${encodeURIComponent(externalReference)}`
      + '&select=id,amount_kes,phone_number,tinypesa_request_id&limit=1'
  );
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('TinyPesa callback does not match a Luna Points purchase.');
  }
  const purchase = rows[0];
  if (purchase.tinypesa_request_id && purchase.tinypesa_request_id !== tinyPesaId) {
    throw new Error('TinyPesa request ID does not match this Luna Points purchase.');
  }

  const status = await requestTinyPesa(`/express/get_status/${encodeURIComponent(externalReference)}/`);
  if (String(status.id || '') !== tinyPesaId
    || String(status.external_reference || '') !== externalReference
    || !Number.isInteger(Number(status.amount))
    || Number(status.amount) !== Number(purchase.amount_kes)
    || normalizeKenyanPhone(status.msisdn) !== purchase.phone_number
    || typeof status.is_complete !== 'boolean') {
    throw new Error('TinyPesa transaction status does not match this Luna Points purchase.');
  }
  if (resultCode === 0 && !status.is_complete) {
    throw new Error('TinyPesa has not confirmed this Luna Points payment yet.');
  }

  const result = await callSupabaseRest('rpc/record_luna_point_purchase_result', {
    method: 'POST',
    body: JSON.stringify({
      p_purchase_id: purchase.id,
      p_tinypesa_id: tinyPesaId,
      p_result_code: status.is_complete ? 0 : resultCode,
      p_amount_kes: Number(status.amount),
      p_receipt: status.is_complete ? extractTinyPesaMpesaReceipt(status, body) : null,
      p_callback_payload: { webhook: body, verified_status: status, result_code: resultCode }
    })
  });
  const mpesaReceipt = status.is_complete ? extractTinyPesaMpesaReceipt(status, body) : null;
  console.info('TinyPesa Luna Points purchase callback recorded.', {
    purchaseId: result?.id,
    status: result?.status
  });
  return { mpesa_receipt: mpesaReceipt };
};

const tinyPesaReconcileAttempts = new Map();
const reconcileTinyPesaCheckout = async (kind, payment) => {
  const isPaidLunaPurchaseMissingReceipt = kind === 'luna_points'
    && payment?.status === 'paid'
    && !payment.mpesa_receipt;
  if (!payment
    || (payment.status !== 'pending' && !isPaidLunaPurchaseMissingReceipt)
    || !payment.tinypesa_request_id
    || !payment.provider_external_reference) return null;
  const key = `${kind}:${payment.id}`;
  const lastAttemptAt = tinyPesaReconcileAttempts.get(key) || 0;
  if (Date.now() - lastAttemptAt < 10000) return;
  tinyPesaReconcileAttempts.set(key, Date.now());
  if (tinyPesaReconcileAttempts.size > 500) {
    for (const [entry, attemptedAt] of tinyPesaReconcileAttempts) {
      if (Date.now() - attemptedAt > 10 * 60 * 1000) tinyPesaReconcileAttempts.delete(entry);
    }
  }

  try {
    const reference = payment.provider_external_reference;
    const status = await requestTinyPesa(`/express/get_status/${encodeURIComponent(reference)}/`);
    const amountKes = Number(status.amount);
    if (String(status.id || '') !== String(payment.tinypesa_request_id)
      || String(status.external_reference || '') !== reference
      || !Number.isFinite(amountKes)
      || !Number.isInteger(amountKes)
      || amountKes !== Number(payment.amount_kes)
      || status.is_complete !== true) return;

    const successCallback = { Body: { stkCallback: {
      TinyPesaID: status.id,
      ExternalReference: reference,
      ResultCode: 0
    } } };
    if (kind === 'marketplace') await updateTinyPesaMarketplacePaymentCallback(successCallback);
    else if (kind === 'application_fee') await updateTinyPesaApplicationFeePaymentCallback(successCallback);
    else if (kind === 'job_payout_verification') await updateTinyPesaJobPayoutVerificationCallback(successCallback);
    else if (kind === 'luna_points') return await updateTinyPesaLunaPointPurchaseCallback(successCallback);
  } catch (error) {
    console.warn(`TinyPesa ${kind} status reconciliation failed:`, error instanceof Error ? error.message : error);
  }
  return null;
};

const updateApplicationFeeRefundCallback = async (body, timedOut) => {
  const result = body?.Result || body?.result;
  const conversationId = result?.ConversationID || result?.conversationId;
  if (!conversationId) throw new Error('Safaricom application-fee refund callback did not include a conversation ID.');
  const resultCode = Number(result?.ResultCode ?? result?.resultCode);
  const parameters = result?.ResultParameters?.ResultParameter || [];
  const parameterValue = (name) => parameters.find((item) => item.Key === name)?.Value;
  await callSupabaseRest('rpc/record_application_fee_refund_result', {
    method: 'POST',
    body: JSON.stringify({
      p_conversation_id: String(conversationId),
      p_succeeded: !timedOut && resultCode === 0,
      p_timed_out: timedOut,
      p_callback_payload: body,
      p_failure_reason: timedOut
        ? 'Safaricom refund timed out; reconcile the transfer before retrying.'
        : String(result?.ResultDesc || result?.resultDesc || 'Safaricom reported a failed refund.'),
      p_transaction_id: parameterValue('TransactionReceipt') || result?.TransactionID || null
    })
  });
};

const callOutboxRpc = async (functionName, body) => {
  const response = await fetch(`${supabaseServiceUrl}/rest/v1/rpc/${functionName}`, {
    method: 'POST',
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase ${functionName} failed (${response.status}): ${responseText}`);
  }
  if (!responseText) return null;
  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`Supabase ${functionName} returned an invalid response.`);
  }
};

const processOneProjectEmail = async () => {
  const claimed = await callOutboxRpc('claim_project_email_outbox', {});
  const job = Array.isArray(claimed) ? claimed[0] : null;
  if (!job) return false;

  try {
    if (job.payload?.type !== 'invite' || !job.payload?.applicationId || !job.payload?.projectId) {
      throw new Error('Outbox item has an invalid approval email payload.');
    }

    const projectLink = new URL(process.env.APP_URL || 'https://trainluna.com');
    projectLink.searchParams.set('project', job.payload.projectId);
    projectLink.searchParams.set('application', job.payload.applicationId);
    projectLink.searchParams.set('accept', '1');

    const result = await sendEmailWithFailover({
      ...job.payload,
      actionUrl: projectLink.toString(),
      projectLink: projectLink.toString(),
      supportEmail: 'support@trainluna.com'
    }, 'invite');
    await callOutboxRpc('complete_project_email_outbox', {
      p_outbox_id: job.id,
      p_succeeded: true,
      p_provider_message_id: result.messageId,
      p_error: null
    });
    console.info('Project approval email delivered.', { outboxId: job.id, subject: result.subject });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown project email delivery error';
    try {
      await callOutboxRpc('complete_project_email_outbox', {
        p_outbox_id: job.id,
        p_succeeded: false,
        p_provider_message_id: null,
        p_error: message
      });
    } catch (completionError) {
      console.error('Unable to record project approval email delivery failure:', completionError);
      throw completionError;
    }
    console.error('Project approval email delivery failed; retry policy applied.', {
      outboxId: job.id,
      attemptCount: job.attempt_count,
      error: message
    });
  }
  return true;
};

const processOneMarketplaceNotificationEmail = async () => {
  const claimed = await callOutboxRpc('claim_marketplace_notification_email', {});
  const job = Array.isArray(claimed) ? claimed[0] : null;
  if (!job) return false;

  try {
    if (!job.id || !job.recipient_email || !job.recipient_name || !job.subject || !job.action_url) {
      throw new Error('Marketplace notification email has an invalid outbox payload.');
    }

    const appUrl = new URL(process.env.APP_URL || 'https://trainluna.com');
    const actionUrl = new URL(job.action_url, appUrl);
    if (actionUrl.origin !== appUrl.origin) {
      throw new Error('Marketplace notification action URL must use the configured application origin.');
    }

    const result = await sendEmailWithFailover({
      type: 'marketplace_notification',
      toEmail: job.recipient_email,
      toName: job.recipient_name,
      subject: job.subject,
      message: job.message || '',
      actionUrl: actionUrl.toString(),
      projectLink: actionUrl.toString()
    }, 'marketplace_notification');
    await callOutboxRpc('complete_marketplace_notification_email', {
      p_outbox_id: job.id,
      p_succeeded: true,
      p_provider_message_id: result.messageId,
      p_error: null
    });
    console.info('Marketplace notification email delivered.', {
      outboxId: job.id,
      subject: result.subject
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown marketplace notification email delivery error';
    try {
      await callOutboxRpc('complete_marketplace_notification_email', {
        p_outbox_id: job.id,
        p_succeeded: false,
        p_provider_message_id: null,
        p_error: message
      });
    } catch (completionError) {
      console.error('Unable to record marketplace notification email delivery failure:', completionError);
      throw completionError;
    }
    console.error('Marketplace notification email delivery failed; retry policy applied.', {
      outboxId: job.id,
      attemptCount: job.attempt_count,
      error: message
    });
  }
  return true;
};

const pollMarketplaceNotificationWorker = async () => {
  if (!marketplaceNotificationWorkerEnabled || marketplaceNotificationWorkerBusy) return;
  marketplaceNotificationWorkerBusy = true;
  try {
    try {
      await callOutboxRpc('queue_marketplace_deadline_notifications', {});
    } catch (error) {
      console.error('Marketplace deadline notification scheduling failed.', error);
    }

    try {
      await callOutboxRpc('queue_unanswered_marketplace_message_reminders', {});
    } catch (error) {
      console.error('Unanswered marketplace message reminder scheduling failed.', error);
    }

    if (!marketplaceNotificationEmailWorkerEnabled) return;
    for (;;) {
      const emailProcessed = await processOneMarketplaceNotificationEmail();
      if (!emailProcessed) break;
    }
  } catch (error) {
    console.error('Marketplace notification worker failed.', error);
  } finally {
    marketplaceNotificationWorkerBusy = false;
  }
};

const processOneApplauseApprovalEmail = async () => {
  const claimed = await callOutboxRpc('claim_project_applause_approval_email', {});
  const job = Array.isArray(claimed) ? claimed[0] : null;
  if (!job) return false;

  try {
    if (!job.id || !job.project_id || !job.profile_id || !job.recipient_email || !job.recipient_name) {
      throw new Error('Applause completion approval email has an invalid outbox payload.');
    }
    const projectLink = new URL(process.env.APP_URL || 'https://trainluna.com');
    projectLink.searchParams.set('project', job.project_id);
    const result = await sendEmailWithFailover({
      type: 'sheet_project_approved',
      toEmail: job.recipient_email,
      toName: job.recipient_name,
      projectTitle: job.project_title,
      projectCompany: job.project_company,
      approvedAmount: Number(job.approved_amount || 0),
      expectedPaymentDate: getNextPlatformPayDate(job.created_at),
      projectDescription: job.project_description,
      projectDeadline: job.project_deadline,
      actionUrl: projectLink.toString(),
      projectLink: projectLink.toString(),
      supportEmail: 'support@trainluna.com'
    }, 'sheet_project_approved');
    await callOutboxRpc('complete_project_applause_approval_email', {
      p_outbox_id: job.id,
      p_succeeded: true,
      p_provider_message_id: result.messageId,
      p_error: null
    });
    console.info('Applause project completion approval email delivered.', {
      outboxId: job.id,
      projectId: job.project_id,
      profileId: job.profile_id,
      subject: result.subject
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Applause approval email delivery error';
    try {
      await callOutboxRpc('complete_project_applause_approval_email', {
        p_outbox_id: job.id,
        p_succeeded: false,
        p_provider_message_id: null,
        p_error: message
      });
    } catch (completionError) {
      console.error('Unable to record Applause approval email delivery failure:', completionError);
      throw completionError;
    }
    console.error('Applause approval email delivery failed; retry policy applied.', {
      outboxId: job.id,
      projectId: job.project_id,
      profileId: job.profile_id,
      attemptCount: job.attempt_count,
      error: message
    });
  }
  return true;
};

const processOneApplauseConsentReminderEmail = async () => {
  const claimed = await callOutboxRpc('claim_project_applause_consent_reminder_email', {});
  const job = Array.isArray(claimed) ? claimed[0] : null;
  if (!job) return false;

  try {
    if (!job.id || !job.project_id || !job.recipient_email || !job.recipient_name) {
      throw new Error('Applause consent reminder email has an invalid outbox payload.');
    }
    const result = await sendEmailWithFailover({
      type: 'sheet_consent_pending',
      toEmail: job.recipient_email,
      toName: job.recipient_name,
      externalRecipient: Boolean(job.external_recipient),
      projectTitle: job.project_title,
      projectAmount: Number(job.project_amount || 0),
      projectLockDate: job.project_lock_date,
      supportEmail: 'support@trainluna.com'
    }, 'sheet_consent_pending');
    await callOutboxRpc('complete_project_applause_consent_reminder_email', {
      p_outbox_id: job.id,
      p_succeeded: true,
      p_provider_message_id: result.messageId,
      p_error: null
    });
    console.info('Applause consent pending reminder delivered.', {
      outboxId: job.id,
      projectId: job.project_id,
      profileId: job.profile_id,
      subject: result.subject
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Applause consent reminder delivery error';
    await callOutboxRpc('complete_project_applause_consent_reminder_email', {
      p_outbox_id: job.id,
      p_succeeded: false,
      p_provider_message_id: null,
      p_error: message
    });
    console.error('Applause consent reminder delivery failed; retry policy applied.', {
      outboxId: job.id,
      projectId: job.project_id,
      profileId: job.profile_id,
      attemptCount: job.attempt_count,
      error: message
    });
  }
  return true;
};

const pollProjectEmailOutbox = async () => {
  if (!outboxWorkerEnabled || outboxWorkerBusy) return;
  outboxWorkerBusy = true;
  let projectEmailQueueAvailable = true;
  let applauseEmailQueueAvailable = true;
  let consentReminderQueueAvailable = true;
  try {
    while (true) {
      let processedProjectEmail = false;
      let processedApplauseEmail = false;
      let processedConsentReminderEmail = false;
      if (projectEmailQueueAvailable) {
        try {
          processedProjectEmail = await processOneProjectEmail();
        } catch (error) {
          projectEmailQueueAvailable = false;
          console.error('Project application email queue poll failed; other email queues will continue.', error);
        }
      }
      if (applauseEmailQueueAvailable) {
        try {
          processedApplauseEmail = await processOneApplauseApprovalEmail();
        } catch (error) {
          applauseEmailQueueAvailable = false;
          console.error('Applause approval email queue poll failed; other email queues will continue.', error);
        }
      }
      if (consentReminderQueueAvailable) {
        try {
          processedConsentReminderEmail = await processOneApplauseConsentReminderEmail();
        } catch (error) {
          consentReminderQueueAvailable = false;
          console.error('Applause consent reminder queue poll failed; other email queues will continue.', error);
        }
      }
      if (!processedProjectEmail && !processedApplauseEmail && !processedConsentReminderEmail) break;
    }
  } finally {
    outboxWorkerBusy = false;
  }
};

const pollPayPalPayouts = async () => {
  if (!process.env.PAYPAL_CLIENT_ID
    || !process.env.PAYPAL_CLIENT_SECRET
    || !process.env.SUPABASE_URL
    || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (paypalPayoutPollBusy) return;
  paypalPayoutPollBusy = true;
  try {
    const payouts = await callSupabaseRest(
      'payout_requests?method=eq.PayPal&status=eq.processing&paypal_payout_batch_id=not.is.null&select=id,paypal_payout_batch_id'
    );
    if (!Array.isArray(payouts) || payouts.length === 0) return;

    const configuration = getPayPalConfiguration();
    const accessToken = await getPayPalAccessToken(configuration);
    for (const payout of payouts) {
      try {
        const { response, body } = await callPayPalApi(
          configuration,
          accessToken,
          `/v1/payments/payouts/${encodeURIComponent(payout.paypal_payout_batch_id)}?fields=items&page=1&page_size=100`
        );
        if (!response.ok) {
          console.error('Unable to reconcile PayPal payout batch; payout remains processing.', {
            payoutId: payout.id,
            batchId: payout.paypal_payout_batch_id,
            status: response.status,
            response: body
          });
          continue;
        }

        const batchStatus = body?.batch_header?.batch_status;
        const item = body?.items?.[0];
        const itemStatus = item?.transaction_status;
        let finalStatus = null;
        if (itemStatus === 'SUCCESS') finalStatus = 'completed';
        else if (['FAILED', 'RETURNED', 'BLOCKED', 'REFUNDED'].includes(itemStatus)
          || ['DENIED', 'CANCELED'].includes(batchStatus)) finalStatus = 'failed';

        if (!finalStatus) continue;
        await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.processing`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            status: finalStatus,
            completed_at: finalStatus === 'completed' ? new Date().toISOString() : null,
            failure_reason: finalStatus === 'failed'
              ? `PayPal payout ${itemStatus || batchStatus || 'failed'}.`
              : null,
            paypal_result: body,
            updated_at: new Date().toISOString()
          })
        });
      } catch (error) {
        console.error('Unable to reconcile PayPal payout; payout remains processing.', {
          payoutId: payout.id,
          batchId: payout.paypal_payout_batch_id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  } catch (error) {
    console.error('PayPal payout reconciliation poll failed:', error);
  } finally {
    paypalPayoutPollBusy = false;
  }
};

app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && (allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  next();
});

app.get('/api/marketplace-service-seo', (req, res) => marketplaceServiceSeo(req, res));
app.get('/api/marketplace-sitemap', (req, res) => marketplaceSitemap(req, res));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'connectfy-email-backend',
    approvalEmailOutbox: outboxWorkerEnabled ? 'enabled' : 'disabled',
    slackStatusDms: process.env.SLACK_BOT_TOKEN ? 'configured' : 'disabled',
    paypalPayouts: process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET
      ? (process.env.PAYPAL_ENV || 'sandbox').toLowerCase()
      : 'disabled'
  });
});

app.post('/api/admin/applause-status-slack-dms', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) {
      return res.status(401).json({ ok: false, message: 'Sign in as an administrator before sending Slack status updates.' });
    }
    try {
      await requireAdmin(authorization);
    } catch (authError) {
      const message = authError instanceof Error ? authError.message : 'Unable to verify administrator access.';
      const status = /invalid|expired|sign in/i.test(message) ? 401 : 403;
      return res.status(status).json({ ok: false, message });
    }
    const projectId = String(req.body?.projectId || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return res.status(400).json({ ok: false, message: 'A valid project ID is required.' });
    }
    if (!process.env.SLACK_BOT_TOKEN) {
      return res.status(503).json({ ok: false, message: 'Slack status DMs are not configured. Set SLACK_BOT_TOKEN on the backend.' });
    }
    const result = await sendApplauseProjectStatusSlackDms(projectId);
    return res.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to send Slack status updates.';
    console.error('Unable to send project status Slack DMs:', error);
    return res.status(500).json({ ok: false, message });
  }
});

app.get('/api/mpesa/quote', async (req, res) => {
  try {
    const usdAmount = Number(req.query.usdAmount);
    if (!Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 100000) {
      return res.status(400).json({ ok: false, message: 'Enter a valid USD amount for the exchange-rate quote.' });
    }
    const rate = await getUsdKesRate();
    return res.json({
      usdAmount: Number(usdAmount.toFixed(2)),
      kesAmount: Math.round(usdAmount * rate.rate),
      exchangeRate: rate.rate,
      source: rate.source,
      quotedAt: rate.quotedAt,
      expiresAt: rate.expiresAt
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to get the current USD/KES quote.';
    console.error('Unable to quote M-Pesa payout:', error);
    return res.status(502).json({ ok: false, message });
  }
});

app.post('/api/marketplace-payments', async (req, res) => {
  let claimedPaymentId = null;
  let stkDispatchStarted = false;
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in before paying for a marketplace order.' });
    const user = await getAuthUser(authorization);
    const orderId = String(req.body?.orderId || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
      return res.status(400).json({ ok: false, message: 'A valid marketplace order ID is required.' });
    }
    const phoneNumber = normalizeKenyanPhone(req.body?.phoneNumber);
    const order = await fetchBuyerMarketplaceOrder(orderId, user.id);
    const quote = order.status === 'awaiting_payment'
      ? await quoteMarketplaceOrderInKes(order)
      : { kesAmount: null, exchangeRate: null, quotedAt: null };
    const checkoutResult = await callSupabaseRest('rpc/begin_marketplace_payment', {
      method: 'POST',
      body: JSON.stringify({
        p_order_id: orderId,
        p_buyer_id: user.id,
        p_phone_number: phoneNumber,
        p_amount_kes: quote.kesAmount,
        p_exchange_rate: quote.exchangeRate,
        p_rate_quoted_at: quote.quotedAt
      })
    });
    let payment = Array.isArray(checkoutResult) ? checkoutResult[0] : checkoutResult;
    if (!payment?.id) throw new Error('Unable to create the marketplace payment.');
    if (payment.status !== 'pending' || payment.tinypesa_request_id) {
      return res.status(202).json({ ok: true, payment: {
        id: payment.id,
        status: payment.status,
        amount_kes: payment.amount_kes,
        failure_reason: payment.failure_reason
      } });
    }

    const claimToken = crypto.randomUUID();
    const claimed = await callSupabaseRest('rpc/claim_marketplace_payment_stk_request', {
      method: 'POST',
      body: JSON.stringify({ p_payment_id: payment.id, p_claim_token: claimToken })
    });
    payment = Array.isArray(claimed) ? claimed[0] : claimed;
    if (payment.status !== 'initiating' || payment.checkout_claim_token !== claimToken) {
      return res.status(202).json({ ok: true, payment: {
        id: payment.id,
        status: payment.status,
        amount_kes: payment.amount_kes,
        failure_reason: payment.failure_reason
      } });
    }
    claimedPaymentId = payment.id;

    await getTinyPesaConfiguration();
    stkDispatchStarted = true;
    const providerBody = await requestTinyPesa('/express/initialize/', {
      method: 'POST',
      body: {
        amount: payment.amount_kes,
        msisdn: phoneNumber,
        account_no: payment.provider_external_reference
      }
    });
    if (providerBody.success !== true) {
      const message = providerBody.message || providerBody.detail || 'TinyPesa rejected the marketplace payment request.';
      await callSupabaseRest(`marketplace_payments?id=eq.${encodeURIComponent(payment.id)}&status=eq.initiating`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'failed', failure_reason: String(message).slice(0, 1000), callback_payload: providerBody, updated_at: new Date().toISOString() })
      });
      return res.status(502).json({ ok: false, message: `TinyPesa rejected the payment request: ${message}` });
    }

    const tinyPesaId = String(providerBody.request_id || '');
    if (!tinyPesaId) {
      return res.status(502).json({ ok: false, message: 'TinyPesa accepted the payment request but returned no reconciliation ID. Do not retry; contact support.' });
    }
    await callSupabaseRest(`marketplace_payments?id=eq.${encodeURIComponent(payment.id)}&status=eq.initiating&checkout_claim_token=eq.${encodeURIComponent(claimToken)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'pending', tinypesa_request_id: tinyPesaId, updated_at: new Date().toISOString() })
    });
    return res.status(202).json({ ok: true, payment: { id: payment.id, status: 'pending', amount_kes: payment.amount_kes } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start marketplace payment.';
    if (claimedPaymentId && !stkDispatchStarted) {
      try {
        await callSupabaseRest(`marketplace_payments?id=eq.${encodeURIComponent(claimedPaymentId)}&status=eq.initiating`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'failed', failure_reason: message.slice(0, 1000), updated_at: new Date().toISOString() })
        });
      } catch (cleanupError) {
        console.error('Unable to release failed marketplace payment checkout:', cleanupError);
      }
    }
    console.error('Marketplace payment checkout could not be started:', error);
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.get('/api/marketplace-payment-quotes/:orderId', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in before paying for a marketplace order.' });
    const user = await getAuthUser(authorization);
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
      return res.status(400).json({ ok: false, message: 'A valid marketplace order ID is required.' });
    }
    const order = await fetchBuyerMarketplaceOrder(orderId, user.id);
    const quote = await quoteMarketplaceOrderInKes(order);
    return res.json({
      ok: true,
      quote: { currency: order.currency, amount: Number(order.subtotal_amount), ...quote }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to quote the marketplace payment.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.get('/api/marketplace-payments/:id', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in to check the marketplace payment.' });
    const user = await getAuthUser(authorization);
    const paymentId = String(req.params.id || '');
    const payments = await callSupabaseRest(
      `marketplace_payments?id=eq.${encodeURIComponent(paymentId)}&select=id,order_id,status,amount_kes,failure_reason,mpesa_receipt,created_at,paid_at,provider_external_reference,tinypesa_request_id&limit=1`
    );
    if (!Array.isArray(payments) || payments.length !== 1) return res.status(404).json({ ok: false, message: 'Marketplace payment not found.' });
    const payment = payments[0];
    const orders = await callSupabaseRest(
      `marketplace_orders?id=eq.${encodeURIComponent(payment.order_id)}&select=buyer_id,seller_id&limit=1`
    );
    const order = Array.isArray(orders) ? orders[0] : null;
    if (!order || ![order.buyer_id, order.seller_id].includes(user.id)) return res.status(404).json({ ok: false, message: 'Marketplace payment not found.' });
    await reconcileTinyPesaCheckout('marketplace', payment);
    const refreshedPayments = await callSupabaseRest(
      `marketplace_payments?id=eq.${encodeURIComponent(paymentId)}&select=id,order_id,status,amount_kes,failure_reason,mpesa_receipt,created_at,paid_at&limit=1`
    );
    if (!Array.isArray(refreshedPayments) || refreshedPayments.length !== 1) return res.status(404).json({ ok: false, message: 'Marketplace payment not found.' });
    return res.json({ ok: true, payment: refreshedPayments[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to check marketplace payment.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/tinypesa/stk/marketplace', async (req, res) => {
  if (!await isValidTinyPesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateTinyPesaMarketplacePaymentCallback(req.body);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process TinyPesa marketplace callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/tinypesa/stk/job-payout-verification', async (req, res) => {
  if (!await isValidTinyPesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateTinyPesaJobPayoutVerificationCallback(req.body);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process TinyPesa job payout-verification callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/tinypesa/stk/luna-points', async (req, res) => {
  if (!await isValidTinyPesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateTinyPesaLunaPointPurchaseCallback(req.body);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process TinyPesa Luna Points callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/nowpayments/luna-points/ipn', async (req, res) => {
  try {
    if (!isValidNowPaymentsSignature(req.body, req.headers['x-nowpayments-sig'])) {
      return res.status(401).json({ ok: false, message: 'Invalid crypto payment notification signature.' });
    }
    const paymentId = String(req.body?.payment_id || '');
    const orderId = String(req.body?.order_id || '');
    if (!paymentId || !orderId) {
      return res.status(400).json({ ok: false, message: 'Crypto payment notification is missing its identifiers.' });
    }
    const rows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(orderId)}`
        + `&payment_method=eq.crypto&crypto_payment_id=eq.${encodeURIComponent(paymentId)}`
        + '&select=id,user_id,points,price_usd,payment_method,status,crypto_payment_id,crypto_pay_currency,crypto_network,crypto_pay_amount&limit=1'
    );
    if (!Array.isArray(rows) || rows.length !== 1) {
      return res.status(404).json({ ok: false, message: 'Crypto notification does not match a Luna Points purchase.' });
    }

    const verifiedPayment = await requestNowPayments(`/payment/${encodeURIComponent(paymentId)}`);
    const result = await recordVerifiedNowPaymentsStatus(rows[0], verifiedPayment, {
      webhook: req.body,
      verified_payment: verifiedPayment
    });
    console.info('NOWPayments Luna Points notification processed.', {
      purchaseId: result?.id,
      status: result?.status
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Unable to process NOWPayments Luna Points notification:', error);
    return res.status(error?.statusCode || 500).json({ ok: false, message: 'Crypto payment notification could not be processed.' });
  }
});

app.post('/api/job-payout-verification-checkouts', async (req, res) => {
  let claimedPaymentId = null;
  let stkDispatchStarted = false;
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in before verifying your payout phone.' });
    const user = await getAuthUser(authorization);
    const applicationId = String(req.body?.applicationId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(applicationId)) {
      return res.status(400).json({ ok: false, message: 'A valid approved job application is required.' });
    }
    const phoneNumber = normalizeKenyanPhone(req.body?.phoneNumber);
    const checkout = await callSupabaseRest('rpc/begin_job_payout_verification_checkout', {
      method: 'POST',
      body: JSON.stringify({
        p_application_id: applicationId,
        p_applicant_id: user.id,
        p_phone_number: phoneNumber,
        p_credit_terms_accepted: req.body?.creditTermsAccepted === true
      })
    });
    let payment = Array.isArray(checkout) ? checkout[0] : checkout;
    if (!payment?.id) throw new Error('Unable to create a payout-verification checkout.');
    const checkoutResponse = () => ({
      id: payment.id,
      status: payment.status,
      amount_kes: payment.amount_kes,
      failure_reason: payment.failure_reason
    });
    if (payment.status !== 'pending' || payment.tinypesa_request_id) {
      return res.status(202).json({ ok: true, checkout: checkoutResponse() });
    }

    const claimToken = crypto.randomUUID();
    const claimed = await callSupabaseRest('rpc/claim_job_payout_verification_stk_request', {
      method: 'POST',
      body: JSON.stringify({ p_payment_id: payment.id, p_claim_token: claimToken })
    });
    payment = Array.isArray(claimed) ? claimed[0] : claimed;
    if (payment.status !== 'initiating' || payment.stk_claim_token !== claimToken) {
      return res.status(202).json({ ok: true, checkout: checkoutResponse() });
    }
    claimedPaymentId = payment.id;
    await getTinyPesaConfiguration();
    const externalReference = `JPV${String(payment.id).replace(/-/g, '')}`;
    const referenceRows = await callSupabaseRest(
      `job_payout_verification_payments?id=eq.${encodeURIComponent(payment.id)}&status=eq.initiating&stk_claim_token=eq.${encodeURIComponent(claimToken)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ provider_external_reference: externalReference, updated_at: new Date().toISOString() })
      }
    );
    if (!Array.isArray(referenceRows) || referenceRows.length !== 1) {
      throw new Error('Unable to prepare the TinyPesa verification transaction reference.');
    }
    stkDispatchStarted = true;
    const providerBody = await requestTinyPesa('/express/initialize/', {
      method: 'POST',
      body: { amount: payment.amount_kes, msisdn: phoneNumber, account_no: externalReference }
    });
    if (providerBody.success !== true) {
      const message = providerBody.message || providerBody.detail || 'TinyPesa rejected the payment request.';
      await callSupabaseRest(`job_payout_verification_payments?id=eq.${encodeURIComponent(payment.id)}&status=eq.initiating`, {
        method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'failed', hold_expires_at: null, failure_reason: String(message).slice(0, 1000), callback_payload: providerBody, updated_at: new Date().toISOString() })
      });
      await callSupabaseRest(`job_applications?id=eq.${encodeURIComponent(applicationId)}&applicant_id=eq.${encodeURIComponent(user.id)}&payout_verification_status=eq.pending`, {
        method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ payout_verification_status: 'failed', updated_at: new Date().toISOString() })
      });
      return res.status(502).json({ ok: false, message: `TinyPesa rejected the verification payment: ${message}` });
    }
    const tinyPesaId = String(providerBody.request_id || '');
    if (!tinyPesaId) {
      console.error('TinyPesa accepted a job payout-verification request without a request ID.', { paymentId: payment.id });
      return res.status(502).json({ ok: false, message: 'TinyPesa accepted the request but returned no reconciliation ID. Do not retry; contact support.' });
    }
    await callSupabaseRest(`job_payout_verification_payments?id=eq.${encodeURIComponent(payment.id)}&status=eq.initiating`, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'pending', tinypesa_request_id: tinyPesaId, updated_at: new Date().toISOString() })
    });
    return res.status(202).json({ ok: true, checkout: { id: payment.id, status: 'pending', amount_kes: payment.amount_kes } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start payout verification.';
    let cleanupMessage = '';
    if (claimedPaymentId && (!stkDispatchStarted || error?.providerRejected)) {
      try {
        await callSupabaseRest(`job_payout_verification_payments?id=eq.${encodeURIComponent(claimedPaymentId)}&status=eq.initiating`, {
          method: 'PATCH', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'failed', hold_expires_at: null, failure_reason: message.slice(0, 1000), updated_at: new Date().toISOString() })
        });
      } catch (cleanupError) {
        cleanupMessage = ' Checkout cleanup failed; the temporary hold will expire automatically.';
        console.error('Unable to release failed job payout-verification checkout:', cleanupError);
      }
    }
    console.error('Job payout verification checkout could not be started:', error);
    return res.status(error?.statusCode || 400).json({ ok: false, message: `${message}${cleanupMessage}` });
  }
});

app.get('/api/job-payout-verification-checkouts/:id', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in to check payout verification.' });
    const user = await getAuthUser(authorization);
    const rows = await callSupabaseRest(
      `job_payout_verification_payments?id=eq.${encodeURIComponent(req.params.id)}&applicant_id=eq.${encodeURIComponent(user.id)}&select=id,status,amount_kes,failure_reason,provider_external_reference,tinypesa_request_id&limit=1`
    );
    if (!Array.isArray(rows) || rows.length !== 1) return res.status(404).json({ ok: false, message: 'Payout-verification checkout not found.' });
    await reconcileTinyPesaCheckout('job_payout_verification', rows[0]);
    const refreshedRows = await callSupabaseRest(
      `job_payout_verification_payments?id=eq.${encodeURIComponent(req.params.id)}&applicant_id=eq.${encodeURIComponent(user.id)}&select=id,status,amount_kes,failure_reason&limit=1`
    );
    if (!Array.isArray(refreshedRows) || refreshedRows.length !== 1) return res.status(404).json({ ok: false, message: 'Payout-verification checkout not found.' });
    return res.json({ ok: true, checkout: refreshedRows[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to check payout verification.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/application-fee-checkouts', (_req, res) => {
  return res.status(410).json({
    ok: false,
    message: 'Project applications are free. Application-fee payments have been discontinued.'
  });
});

const LUNA_POINT_PACKAGES = [
  { id: 'starter', name: 'Starter Pack', points: 50, priceUsd: 0.50 },
  { id: 'value', name: 'Value Pack', points: 150, priceUsd: 1.25, badge: 'Best value' },
  { id: 'pro', name: 'Pro Pack', points: 500, priceUsd: 4.00 },
  { id: 'max', name: 'Max Pack', points: 1000, priceUsd: 7.50 }
];

const requireLunaPointsTester = async authorization => {
  if (!authorization) throw createHttpError(401, 'Sign in before buying Luna Points.');
  const user = await getAuthUser(authorization);
  const profiles = await callSupabaseRest(
    `profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`
  );
  if (!Array.isArray(profiles) || profiles[0]?.role !== 'tester') {
    throw createHttpError(403, 'Luna Points can only be purchased by freelancer accounts.');
  }
  return user;
};

const getLunaPointCryptoOptions = async () => {
  const currencies = await getNowPaymentsUsdtCurrencies();
  return currencies;
};

const toLunaPointClientPurchase = purchase => ({
  id: purchase.id,
  points: purchase.points,
  price_usd: purchase.price_usd,
  amount_kes: purchase.amount_kes,
  exchange_rate: purchase.exchange_rate,
  status: purchase.status,
  hold_expires_at: purchase.hold_expires_at,
  failure_reason: purchase.failure_reason,
  provider_external_reference: purchase.provider_external_reference,
  mpesa_receipt: purchase.mpesa_receipt,
  payment_method: purchase.payment_method,
  crypto_payment_id: purchase.crypto_payment_id,
  crypto_pay_currency: purchase.crypto_pay_currency,
  crypto_network: purchase.crypto_network,
  crypto_pay_amount: purchase.crypto_pay_amount,
  crypto_pay_address: purchase.crypto_pay_address,
  crypto_payin_extra_id: purchase.crypto_payin_extra_id,
  crypto_payment_status: purchase.crypto_payment_status,
  paypal_order_id: purchase.paypal_order_id,
  paypal_approval_url: purchase.paypal_approval_url
});

const recordVerifiedNowPaymentsStatus = async (purchase, payment, callbackPayload) => {
  const paymentId = String(payment?.payment_id || '');
  const paymentStatus = String(payment?.payment_status || '').toLowerCase();
  const orderId = String(payment?.order_id || '');
  const priceAmount = Number(payment?.price_amount);
  const priceCurrency = String(payment?.price_currency || '').toLowerCase();
  const payCurrency = String(payment?.pay_currency || '').toLowerCase();
  const payAmount = Number(payment?.pay_amount);
  const actuallyPaidValue = payment?.actually_paid;
  const actuallyPaid = actuallyPaidValue === null || actuallyPaidValue === undefined
    ? null
    : Number(actuallyPaidValue);

  if (!paymentId || paymentId !== purchase.crypto_payment_id
    || orderId !== purchase.id
    || priceCurrency !== 'usd'
    || !Number.isFinite(priceAmount)
    || Math.abs(priceAmount - Number(purchase.price_usd)) > 0.001
    || payCurrency !== String(purchase.crypto_pay_currency || '').toLowerCase()
    || !Number.isFinite(payAmount)
    || Math.abs(payAmount - Number(purchase.crypto_pay_amount)) > 0.00000001
    || (actuallyPaid !== null && !Number.isFinite(actuallyPaid))) {
    throw createHttpError(400, 'The crypto provider response does not match this Luna Points purchase.');
  }

  const result = await callSupabaseRest('rpc/record_luna_point_crypto_result', {
    method: 'POST',
    body: JSON.stringify({
      p_purchase_id: purchase.id,
      p_payment_id: paymentId,
      p_order_id: orderId,
      p_payment_status: paymentStatus,
      p_price_amount: priceAmount,
      p_price_currency: priceCurrency,
      p_pay_currency: payCurrency,
      p_pay_amount: payAmount,
      p_actually_paid: actuallyPaid,
      p_callback_payload: callbackPayload
    })
  });
  return Array.isArray(result) ? result[0] : result;
};

const reconcileNowPaymentsLunaPurchase = async purchase => {
  if (purchase?.payment_method !== 'crypto'
    || !purchase.crypto_payment_id
    || ['paid', 'failed', 'expired'].includes(purchase.status)) return null;
  const now = Date.now();
  for (const [paymentId, attemptedAt] of nowPaymentsReconcileAttempts) {
    if (now - attemptedAt > 60000) nowPaymentsReconcileAttempts.delete(paymentId);
  }
  const lastAttempt = nowPaymentsReconcileAttempts.get(purchase.crypto_payment_id) || 0;
  if (now - lastAttempt < 10000) return null;
  if (!nowPaymentsReconcileAttempts.has(purchase.crypto_payment_id)
    && nowPaymentsReconcileAttempts.size >= 1000) {
    const oldestPaymentId = nowPaymentsReconcileAttempts.keys().next().value;
    if (oldestPaymentId) nowPaymentsReconcileAttempts.delete(oldestPaymentId);
  }
  nowPaymentsReconcileAttempts.set(purchase.crypto_payment_id, now);
  const payment = await requestNowPayments(`/payment/${encodeURIComponent(purchase.crypto_payment_id)}`);
  return recordVerifiedNowPaymentsStatus(purchase, payment, { source: 'authenticated-status-check' });
};

app.get('/api/luna-points/packages', async (req, res) => {
  const currency = typeof req.query.currency === 'string' ? req.query.currency.trim().toUpperCase() : 'USD';
  if (!/^[A-Z]{3}$/.test(currency)) {
    return res.status(400).json({ ok: false, message: 'Choose a valid display currency.' });
  }

  try {
    let exchangeRate = 1;
    let exchangeRateAt = null;
    if (currency !== 'USD') {
      const quote = await getUsdKesRate();
      exchangeRate = Number(quote.rates?.[currency]);
      exchangeRateAt = quote.quotedAt;
      if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
        return res.status(502).json({ ok: false, message: `No exchange rate is available for ${currency}.` });
      }
    }

    return res.json({
      ok: true,
      currency,
      exchange_rate: exchangeRate,
      exchange_rate_at: exchangeRateAt,
      packages: LUNA_POINT_PACKAGES.map(({ id, name, points, priceUsd, badge }) => ({
        id,
        name,
        points,
        price_usd: priceUsd,
        price_local: priceUsd * exchangeRate,
        badge: badge || null
      }))
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Currency rates could not be loaded.';
    console.error('Luna Points display-currency quote could not be loaded:', error);
    return res.status(502).json({ ok: false, message });
  }
});

app.get('/api/luna-points/crypto-options', async (req, res) => {
  try {
    await requireLunaPointsTester(req.headers.authorization);
    const packageId = typeof req.query.packageId === 'string' ? req.query.packageId : '';
    const pointPackage = LUNA_POINT_PACKAGES.find(item => item.id === packageId);
    if (!pointPackage) {
      return res.status(400).json({ ok: false, message: 'Choose a valid Luna Points package.' });
    }

    const currencies = await getLunaPointCryptoOptions();
    return res.json({
      ok: true,
      currencies: currencies.map(currency => ({
        ...currency,
        available_for_package: currency.minimum_usd <= pointPackage.priceUsd
      }))
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Crypto payment options could not be loaded.';
    console.error('NOWPayments options could not be loaded for Luna Points:', error);
    return res.status(error?.statusCode || 502).json({ ok: false, message });
  }
});

app.post('/api/luna-points/purchases', async (req, res) => {
  let claimedPurchaseId = null;
  let stkDispatchStarted = false;
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in before buying Luna Points.' });
    const user = await getAuthUser(authorization);
    const profiles = await callSupabaseRest(
      `profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`
    );
    if (!Array.isArray(profiles) || profiles[0]?.role !== 'tester') {
      return res.status(403).json({ ok: false, message: 'Luna Points can only be purchased by freelancer accounts.' });
    }
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId : '';
    const pointPackage = LUNA_POINT_PACKAGES.find(item => item.id === packageId);
    if (!pointPackage) {
      return res.status(400).json({ ok: false, message: 'Choose a valid Luna Points package.' });
    }
    const phoneNumber = normalizeKenyanPhone(req.body?.phoneNumber);
    const quote = await getUsdKesRate();
    const amountKes = Math.max(1, Math.ceil(pointPackage.priceUsd * quote.rate));
    const purchaseResponse = await callSupabaseRest('rpc/begin_luna_point_purchase', {
      method: 'POST',
      body: JSON.stringify({
        p_user_id: user.id,
        p_points: pointPackage.points,
        p_price_usd: pointPackage.priceUsd,
        p_amount_kes: amountKes,
        p_exchange_rate: quote.rate,
        p_exchange_rate_source: quote.source,
        p_exchange_rate_at: quote.quotedAt,
        p_phone_number: phoneNumber
      })
    });
    let purchase = Array.isArray(purchaseResponse) ? purchaseResponse[0] : purchaseResponse;
    if (!purchase?.id) throw new Error('Unable to create the Luna Points purchase.');
    if (purchase.payment_method !== 'mpesa') {
      return res.status(409).json({
        ok: false,
        message: `A ${purchase.payment_method === 'paypal' ? 'PayPal' : 'crypto'} payment is already pending. Complete it or wait for it to expire before starting M-Pesa checkout.`
      });
    }
    if (purchase.status === 'initiating' || purchase.tinypesa_request_id) {
      return res.status(202).json({ ok: true, purchase });
    }

    const claimToken = crypto.randomUUID();
    const claimedResponse = await callSupabaseRest('rpc/claim_luna_point_purchase_stk', {
      method: 'POST',
      body: JSON.stringify({ p_purchase_id: purchase.id, p_claim_token: claimToken })
    });
    purchase = Array.isArray(claimedResponse) ? claimedResponse[0] : claimedResponse;
    if (purchase.status !== 'initiating' || purchase.stk_claim_token !== claimToken) {
      return res.status(202).json({ ok: true, purchase });
    }
    claimedPurchaseId = purchase.id;

    await getTinyPesaConfiguration();
    stkDispatchStarted = true;
    const providerBody = await requestTinyPesa('/express/initialize/', {
      method: 'POST',
      body: {
        amount: purchase.amount_kes,
        msisdn: phoneNumber,
        account_no: purchase.provider_external_reference
      }
    });
    if (providerBody.success !== true) {
      const message = providerBody.message || providerBody.detail || 'TinyPesa rejected the payment request.';
      await callSupabaseRest(`luna_point_purchases?id=eq.${encodeURIComponent(purchase.id)}&status=eq.initiating`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          status: 'failed',
          failure_reason: String(message).slice(0, 1000),
          callback_payload: providerBody,
          updated_at: new Date().toISOString()
        })
      });
      return res.status(502).json({ ok: false, message: `TinyPesa rejected the payment request: ${message}` });
    }

    const tinyPesaId = String(providerBody.request_id || '');
    if (!tinyPesaId) {
      console.error('TinyPesa accepted a Luna Points purchase without a request ID.', { purchaseId: purchase.id });
      return res.status(502).json({ ok: false, message: 'TinyPesa accepted the payment request but returned no reconciliation ID. Do not retry; contact support.' });
    }
    await callSupabaseRest(`luna_point_purchases?id=eq.${encodeURIComponent(purchase.id)}&status=eq.initiating`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        status: 'pending',
        tinypesa_request_id: tinyPesaId,
        updated_at: new Date().toISOString()
      })
    });
    return res.status(202).json({
      ok: true,
      purchase: {
        id: purchase.id,
        points: purchase.points,
        price_usd: purchase.price_usd,
        amount_kes: purchase.amount_kes,
        exchange_rate: purchase.exchange_rate,
        status: 'pending',
        hold_expires_at: purchase.hold_expires_at
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start the Luna Points payment.';
    let cleanupMessage = '';
    if (claimedPurchaseId && !stkDispatchStarted) {
      try {
        await callSupabaseRest(`luna_point_purchases?id=eq.${encodeURIComponent(claimedPurchaseId)}&status=eq.initiating`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            status: 'failed',
            failure_reason: message.slice(0, 1000),
            updated_at: new Date().toISOString()
          })
        });
      } catch (cleanupError) {
        cleanupMessage = ' Checkout cleanup failed; the temporary hold will expire automatically.';
        console.error('Unable to release failed Luna Points checkout:', cleanupError);
      }
    }
    console.error('Luna Points checkout could not be started:', error);
    return res.status(error?.statusCode || 400).json({ ok: false, message: `${message}${cleanupMessage}` });
  }
});

app.post('/api/luna-points/crypto-purchases', async (req, res) => {
  let claimedPurchaseId = null;
  let claimToken = null;
  let providerRequestStarted = false;
  try {
    const user = await requireLunaPointsTester(req.headers.authorization);
    const { callbackUrl } = getNowPaymentsConfiguration();
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId : '';
    const pointPackage = LUNA_POINT_PACKAGES.find(item => item.id === packageId);
    if (!pointPackage) {
      return res.status(400).json({ ok: false, message: 'Choose a valid Luna Points package.' });
    }
    const payCurrency = typeof req.body?.payCurrency === 'string' ? req.body.payCurrency.trim().toLowerCase() : '';
    const currencies = await getNowPaymentsUsdtCurrencies();
    const currencyOption = currencies.find(currency => currency.code === payCurrency);
    if (!currencyOption) {
      return res.status(400).json({ ok: false, message: 'Choose a USDT network currently enabled for crypto checkout.' });
    }
    if (currencyOption.minimum_usd > pointPackage.priceUsd) {
      return res.status(400).json({
        ok: false,
        message: 'This USDT network has a minimum above this package price. Choose another network or payment method.'
      });
    }

    const activePurchases = await callSupabaseRest(
      `luna_point_purchases?user_id=eq.${encodeURIComponent(user.id)}`
        + '&status=in.(pending,initiating)'
        + `&hold_expires_at=gt.${encodeURIComponent(new Date().toISOString())}`
        + '&select=payment_method,points,price_usd,crypto_pay_currency&order=created_at.desc&limit=1'
    );
    if (Array.isArray(activePurchases) && activePurchases.length) {
      const activePurchase = activePurchases[0];
      if (activePurchase.payment_method !== 'crypto'
        || Number(activePurchase.points) !== pointPackage.points
        || Number(activePurchase.price_usd) !== pointPackage.priceUsd
        || activePurchase.crypto_pay_currency !== payCurrency) {
        return res.status(409).json({
          ok: false,
          message: 'Another Luna Points purchase is already pending. Complete it or wait for it to expire before choosing another payment.'
        });
      }
    }

    const purchaseResponse = await callSupabaseRest('rpc/begin_luna_point_crypto_purchase', {
      method: 'POST',
      body: JSON.stringify({
        p_user_id: user.id,
        p_points: pointPackage.points,
        p_price_usd: pointPackage.priceUsd,
        p_pay_currency: payCurrency
      })
    });
    let purchase = Array.isArray(purchaseResponse) ? purchaseResponse[0] : purchaseResponse;
    if (!purchase?.id || purchase.payment_method !== 'crypto') {
      throw new Error('Unable to create the Luna Points crypto purchase.');
    }
    if (purchase.crypto_payment_id) {
      return res.json({ ok: true, purchase: toLunaPointClientPurchase(purchase) });
    }

    claimToken = crypto.randomUUID();
    const claimedResponse = await callSupabaseRest('rpc/claim_luna_point_crypto_purchase', {
      method: 'POST',
      body: JSON.stringify({ p_purchase_id: purchase.id, p_claim_token: claimToken })
    });
    purchase = Array.isArray(claimedResponse) ? claimedResponse[0] : claimedResponse;
    if (purchase.status !== 'initiating' || purchase.crypto_claim_token !== claimToken) {
      return res.status(202).json({ ok: true, purchase: toLunaPointClientPurchase(purchase) });
    }
    claimedPurchaseId = purchase.id;

    providerRequestStarted = true;
    const providerPayment = await requestNowPayments('/payment', {
      method: 'POST',
      body: {
        price_amount: pointPackage.priceUsd,
        price_currency: 'usd',
        pay_currency: payCurrency,
        ipn_callback_url: callbackUrl,
        order_id: purchase.id,
        order_description: `${pointPackage.name} - ${pointPackage.points} Luna Points`,
        is_fixed_rate: true,
        is_fee_paid_by_user: false
      }
    });
    const paymentId = String(providerPayment?.payment_id || '');
    const payAddress = String(providerPayment?.pay_address || '');
    const payAmount = Number(providerPayment?.pay_amount);
    if (!paymentId || !payAddress || !Number.isFinite(payAmount) || payAmount <= 0
      || String(providerPayment?.order_id || '') !== purchase.id
      || String(providerPayment?.pay_currency || '').toLowerCase() !== payCurrency
      || String(providerPayment?.price_currency || '').toLowerCase() !== 'usd'
      || Math.abs(Number(providerPayment?.price_amount) - pointPackage.priceUsd) > 0.001) {
      console.error('NOWPayments created an incomplete or mismatched Luna Points payment.', {
        purchaseId: purchase.id,
        paymentId: paymentId || null
      });
      throw createHttpError(502, 'The crypto provider response could not be verified. Do not send funds; contact support if this purchase remains pending.');
    }

    const savedResponse = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(purchase.id)}`
        + `&status=eq.initiating&crypto_claim_token=eq.${encodeURIComponent(claimToken)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          crypto_payment_id: paymentId,
          crypto_network: String(currencyOption.network || providerPayment.network || ''),
          crypto_pay_amount: payAmount,
          crypto_pay_address: payAddress,
          crypto_payin_extra_id: providerPayment.payin_extra_id || null,
          crypto_payment_status: String(providerPayment.payment_status || 'waiting').toLowerCase(),
          status: 'pending',
          updated_at: new Date().toISOString()
        })
      }
    );
    const savedPurchase = Array.isArray(savedResponse) ? savedResponse[0] : null;
    if (!savedPurchase?.crypto_payment_id) {
      throw createHttpError(502, 'The crypto payment was created but could not be saved safely. Do not send funds; contact support.');
    }
    return res.status(201).json({ ok: true, purchase: toLunaPointClientPurchase(savedPurchase) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start the crypto payment.';
    if (claimedPurchaseId && claimToken && !providerRequestStarted) {
      try {
        await callSupabaseRest(
          `luna_point_purchases?id=eq.${encodeURIComponent(claimedPurchaseId)}`
            + `&status=eq.initiating&crypto_claim_token=eq.${encodeURIComponent(claimToken)}`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({
              status: 'failed',
              failure_reason: message.slice(0, 1000),
              updated_at: new Date().toISOString()
            })
          }
        );
      } catch (cleanupError) {
        console.error('Unable to release failed Luna Points crypto checkout:', cleanupError);
      }
    }
    console.error('Luna Points crypto checkout could not be started:', error);
    const safeMessage = providerRequestStarted
      ? 'Crypto checkout could not be safely confirmed. Do not send funds unless payment details are shown; contact support if the purchase remains pending.'
      : message;
    const statusCode = message.includes('Another Luna Points purchase')
      ? 409
      : error?.statusCode || 502;
    return res.status(statusCode).json({ ok: false, message: safeMessage });
  }
});

app.post('/api/luna-points/paypal-purchases', async (req, res) => {
  try {
    const user = await requireLunaPointsTester(req.headers.authorization);
    const configuration = getPayPalConfiguration();
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId : '';
    const pointPackage = LUNA_POINT_PACKAGES.find(item => item.id === packageId);
    if (!pointPackage) {
      return res.status(400).json({ ok: false, message: 'Choose a valid Luna Points package.' });
    }

    const origin = req.headers.origin;
    const isLocalOrigin = typeof origin === 'string'
      && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
    if (!origin || (!allowedOrigins.includes(origin) && !isLocalOrigin)) {
      return res.status(400).json({ ok: false, message: 'PayPal checkout must be started from an approved app origin.' });
    }
    const accessToken = await getPayPalAccessToken(configuration);
    const appReturnUrl = new URL('/', origin);

    const purchaseResponse = await callSupabaseRest('rpc/begin_luna_point_paypal_purchase', {
      method: 'POST',
      body: JSON.stringify({
        p_user_id: user.id,
        p_points: pointPackage.points,
        p_price_usd: pointPackage.priceUsd
      })
    });
    const purchase = Array.isArray(purchaseResponse) ? purchaseResponse[0] : purchaseResponse;
    if (!purchase?.id || purchase.payment_method !== 'paypal') {
      throw new Error('Unable to create the Luna Points PayPal purchase.');
    }

    if (purchase.paypal_order_id && purchase.paypal_approval_url) {
      return res.json({
        ok: true,
        purchase: toLunaPointClientPurchase(purchase),
        approvalUrl: getPayPalApprovalUrl(configuration, [{ rel: 'approve', href: purchase.paypal_approval_url }])
      });
    }

    const returnUrl = new URL(appReturnUrl);
    returnUrl.searchParams.set('paypal', 'return');
    returnUrl.searchParams.set('purchaseId', purchase.id);
    const cancelUrl = new URL(appReturnUrl);
    cancelUrl.searchParams.set('paypal', 'cancel');
    cancelUrl.searchParams.set('purchaseId', purchase.id);
    const requestId = `LPO${String(purchase.id).replace(/-/g, '')}`;
    const createOrderResult = await callPayPalApi(configuration, accessToken, '/v2/checkout/orders', {
      method: 'POST',
      headers: {
        'PayPal-Request-Id': requestId,
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: purchase.id,
          custom_id: purchase.id,
          description: `${pointPackage.name} - ${pointPackage.points} Luna Points`,
          amount: { currency_code: 'USD', value: pointPackage.priceUsd.toFixed(2) }
        }],
        application_context: {
          brand_name: 'Trainluna',
          user_action: 'PAY_NOW',
          return_url: returnUrl.toString(),
          cancel_url: cancelUrl.toString()
        }
      })
    });
    if (!createOrderResult.response.ok) {
      throw createHttpError(502, `PayPal could not start checkout (${createOrderResult.response.status}). Retry shortly.`);
    }
    const createdOrder = createOrderResult.body;
    const orderId = typeof createdOrder?.id === 'string' ? createdOrder.id : '';
    if (!orderId) {
      throw createHttpError(502, 'PayPal did not return an order ID. Retry shortly.');
    }
    const verifiedOrderResult = await callPayPalApi(
      configuration,
      accessToken,
      `/v2/checkout/orders/${encodeURIComponent(orderId)}`
    );
    if (!verifiedOrderResult.response.ok) {
      throw createHttpError(502, `PayPal order verification failed (${verifiedOrderResult.response.status}). Retry shortly.`);
    }
    const order = verifiedOrderResult.body;
    const orderUnits = Array.isArray(order?.purchase_units) ? order.purchase_units : [];
    if (order?.id !== orderId || order.intent !== 'CAPTURE' || orderUnits.length !== 1
      || orderUnits[0]?.reference_id !== purchase.id
      || orderUnits[0]?.custom_id !== purchase.id
      || orderUnits[0]?.amount?.currency_code !== 'USD'
      || Number(orderUnits[0]?.amount?.value).toFixed(2) !== pointPackage.priceUsd.toFixed(2)) {
      console.error('PayPal created a mismatched Luna Points order.', {
        purchaseId: purchase.id,
        orderId,
        intentMatches: order?.intent === 'CAPTURE',
        unitCount: orderUnits.length,
        referenceIdMatches: orderUnits[0]?.reference_id === purchase.id,
        customIdMatches: orderUnits[0]?.custom_id === purchase.id,
        amountCurrency: orderUnits[0]?.amount?.currency_code || null,
        amountMatches: Number(orderUnits[0]?.amount?.value).toFixed(2) === pointPackage.priceUsd.toFixed(2)
      });
      throw createHttpError(502, 'PayPal returned an order that does not match this Luna Points package.');
    }
    const approvalUrl = getPayPalApprovalUrl(configuration, createdOrder.links || order.links);
    const savedRows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(purchase.id)}`
        + `&user_id=eq.${encodeURIComponent(user.id)}&payment_method=eq.paypal&status=in.(pending,initiating)`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          paypal_order_id: orderId,
          paypal_approval_url: approvalUrl,
          updated_at: new Date().toISOString()
        })
      }
    );
    let savedPurchase = Array.isArray(savedRows) ? savedRows[0] : null;
    if (!savedPurchase) {
      const currentRows = await callSupabaseRest(
        `luna_point_purchases?id=eq.${encodeURIComponent(purchase.id)}`
          + `&user_id=eq.${encodeURIComponent(user.id)}&payment_method=eq.paypal`
          + '&select=id,payment_method,paypal_order_id,paypal_approval_url,status&limit=1'
      );
      savedPurchase = Array.isArray(currentRows) ? currentRows[0] : null;
    }
    if (savedPurchase?.paypal_order_id !== orderId || savedPurchase?.paypal_approval_url !== approvalUrl) {
      console.error('PayPal order could not be saved to its Luna Points purchase.', { purchaseId: purchase.id, orderId });
      throw createHttpError(502, 'PayPal checkout could not be safely prepared. Do not approve a payment; retry shortly.');
    }
    return res.status(201).json({
      ok: true,
      purchase: { ...toLunaPointClientPurchase(purchase), paypal_order_id: orderId, paypal_approval_url: approvalUrl },
      approvalUrl
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start PayPal checkout.';
    console.error('Luna Points PayPal checkout could not be started:', error);
    const statusCode = message.includes('Another Luna Points purchase') ? 409 : error?.statusCode || 502;
    return res.status(statusCode).json({ ok: false, message });
  }
});

app.post('/api/luna-points/paypal-purchases/:id/capture', async (req, res) => {
  try {
    const user = await requireLunaPointsTester(req.headers.authorization);
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : '';
    const purchaseRows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}`
        + `&user_id=eq.${encodeURIComponent(user.id)}&payment_method=eq.paypal`
        + '&select=id,user_id,points,price_usd,status,hold_expires_at,paypal_order_id,paypal_capture_id,paypal_approval_url&limit=1'
    );
    const purchase = Array.isArray(purchaseRows) ? purchaseRows[0] : null;
    if (!purchase) return res.status(404).json({ ok: false, message: 'PayPal Luna Points purchase not found.' });
    if (!orderId || orderId !== purchase.paypal_order_id) {
      return res.status(400).json({ ok: false, message: 'PayPal order does not match this Luna Points purchase.' });
    }
    if (purchase.status === 'paid') {
      return res.json({ ok: true, purchase: toLunaPointClientPurchase(purchase) });
    }
    if (!['pending', 'initiating'].includes(purchase.status)) {
      return res.status(409).json({ ok: false, message: 'This Luna Points purchase is no longer active.' });
    }

    const configuration = getPayPalConfiguration();
    const accessToken = await getPayPalAccessToken(configuration);
    const orderPath = `/v2/checkout/orders/${encodeURIComponent(orderId)}`;
    let orderResult = await callPayPalApi(configuration, accessToken, orderPath);
    if (!orderResult.response.ok) {
      throw createHttpError(502, `PayPal order verification failed (${orderResult.response.status}).`);
    }
    if (orderResult.body?.status === 'APPROVED') {
      await callSupabaseRest('rpc/claim_luna_point_paypal_capture', {
        method: 'POST',
        body: JSON.stringify({ p_purchase_id: purchase.id, p_order_id: orderId })
      });
      try {
        const captureResult = await callPayPalApi(configuration, accessToken, `${orderPath}/capture`, {
          method: 'POST',
          headers: { 'PayPal-Request-Id': `LPC${String(purchase.id).replace(/-/g, '')}` },
          body: '{}'
        });
        if (!captureResult.response.ok) {
          console.error('PayPal capture response was not successful; reconciling order status.', {
            purchaseId: purchase.id,
            orderId,
            status: captureResult.response.status
          });
        }
      } catch (captureError) {
        console.error('PayPal capture response was ambiguous; reconciling order status.', { purchaseId: purchase.id, orderId, error: captureError });
      }
      orderResult = await callPayPalApi(configuration, accessToken, orderPath);
      if (!orderResult.response.ok) {
        throw createHttpError(502, `PayPal payment status could not be verified (${orderResult.response.status}). Retry the confirmation.`);
      }
    }
    if (orderResult.body?.status === 'COMPLETED') {
      await callSupabaseRest('rpc/claim_luna_point_paypal_capture', {
        method: 'POST',
        body: JSON.stringify({ p_purchase_id: purchase.id, p_order_id: orderId })
      });
    }

    const order = orderResult.body;
    const orderUnits = Array.isArray(order?.purchase_units) ? order.purchase_units : [];
    const paymentUnit = orderUnits.length === 1 ? orderUnits[0] : null;
    const captures = Array.isArray(paymentUnit?.payments?.captures) ? paymentUnit.payments.captures : [];
    const capture = captures.length === 1 ? captures[0] : null;
    const captureAmount = Number(capture?.amount?.value);
    if (order?.id !== orderId || order.intent !== 'CAPTURE' || order.status !== 'COMPLETED'
      || paymentUnit?.reference_id !== purchase.id
      || paymentUnit?.custom_id !== purchase.id
      || paymentUnit?.amount?.currency_code !== 'USD'
      || Number(paymentUnit?.amount?.value).toFixed(2) !== Number(purchase.price_usd).toFixed(2)
      || capture?.status !== 'COMPLETED'
      || !capture?.id
      || capture?.amount?.currency_code !== 'USD'
      || !Number.isFinite(captureAmount)
      || captureAmount.toFixed(2) !== Number(purchase.price_usd).toFixed(2)) {
      console.error('PayPal completed order did not match its Luna Points purchase.', {
        purchaseId: purchase.id,
        orderId,
        orderStatus: order?.status || null
      });
      return res.status(409).json({
        ok: false,
        message: 'PayPal has not confirmed the exact USD payment for this purchase. No Luna Points were added.'
      });
    }

    const recorded = await callSupabaseRest('rpc/record_luna_point_paypal_result', {
      method: 'POST',
      body: JSON.stringify({
        p_purchase_id: purchase.id,
        p_order_id: orderId,
        p_capture_id: capture.id,
        p_capture_status: capture.status,
        p_amount: captureAmount,
        p_currency: capture.amount.currency_code
      })
    });
    const resultPurchase = Array.isArray(recorded) ? recorded[0] : recorded;
    return res.json({ ok: true, purchase: toLunaPointClientPurchase(resultPurchase) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PayPal payment could not be confirmed.';
    console.error('Luna Points PayPal capture could not be confirmed:', error);
    return res.status(error?.statusCode || 502).json({ ok: false, message });
  }
});

app.post('/api/luna-points/purchases/:id/cancel', async (req, res) => {
  try {
    const user = await requireLunaPointsTester(req.headers.authorization);
    const purchaseRows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}`
        + `&user_id=eq.${encodeURIComponent(user.id)}`
        + '&select=id,user_id,payment_method,points,price_usd,status,hold_expires_at,paypal_order_id,paypal_capture_started_at&limit=1'
    );
    const purchase = Array.isArray(purchaseRows) ? purchaseRows[0] : null;
    if (!purchase) return res.status(404).json({ ok: false, message: 'Luna Points purchase not found.' });
    if (purchase.status === 'paid') {
      return res.status(409).json({ ok: false, message: 'A completed Luna Points purchase cannot be cancelled.' });
    }
    if (!['pending', 'initiating'].includes(purchase.status)) {
      return res.json({ ok: true, purchase: toLunaPointClientPurchase(purchase) });
    }

    if (purchase.payment_method === 'paypal' && purchase.paypal_order_id) {
      if (purchase.paypal_capture_started_at) {
        return res.status(409).json({
          ok: false,
          message: 'PayPal payment confirmation is in progress. Refresh the purchase status before trying again.'
        });
      }

      const configuration = getPayPalConfiguration();
      const accessToken = await getPayPalAccessToken(configuration);
      const orderResult = await callPayPalApi(
        configuration,
        accessToken,
        `/v2/checkout/orders/${encodeURIComponent(purchase.paypal_order_id)}`
      );
      if (!orderResult.response.ok) {
        throw createHttpError(502, `PayPal order status could not be verified (${orderResult.response.status}); the purchase was not cancelled.`);
      }

      const order = orderResult.body;
      const orderUnits = Array.isArray(order?.purchase_units) ? order.purchase_units : [];
      const paymentUnit = orderUnits.length === 1 ? orderUnits[0] : null;
      if (order?.id !== purchase.paypal_order_id
        || order.intent !== 'CAPTURE'
        || paymentUnit?.reference_id !== purchase.id
        || paymentUnit?.custom_id !== purchase.id
        || paymentUnit?.amount?.currency_code !== 'USD'
        || Number(paymentUnit?.amount?.value).toFixed(2) !== Number(purchase.price_usd).toFixed(2)) {
        return res.status(409).json({
          ok: false,
          message: 'PayPal order details do not match this purchase; it was not cancelled.'
        });
      }
      const captures = Array.isArray(paymentUnit?.payments?.captures) ? paymentUnit.payments.captures : [];
      if (order.status === 'COMPLETED' || captures.some(capture => capture?.status === 'COMPLETED')) {
        return res.status(409).json({
          ok: false,
          message: 'PayPal has completed this payment. Continue checkout to confirm it and receive your points.'
        });
      }
    }

    const cancelledRows = await callSupabaseRest('rpc/cancel_luna_point_purchase', {
      method: 'POST',
      body: JSON.stringify({ p_purchase_id: purchase.id, p_user_id: user.id })
    });
    const cancelledPurchase = Array.isArray(cancelledRows) ? cancelledRows[0] : cancelledRows;
    return res.json({ ok: true, purchase: toLunaPointClientPurchase(cancelledPurchase) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Luna Points purchase could not be cancelled.';
    console.error('Luna Points purchase could not be cancelled:', error);
    return res.status(error?.statusCode || 500).json({ ok: false, message });
  }
});

app.get('/api/luna-points/purchases/:id', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in to check the Luna Points purchase.' });
    const user = await getAuthUser(authorization);
    const rows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}&user_id=eq.${encodeURIComponent(user.id)}`
        + '&select=id,points,price_usd,amount_kes,exchange_rate,status,hold_expires_at,failure_reason,provider_external_reference,tinypesa_request_id,mpesa_receipt,payment_method,crypto_payment_id,crypto_pay_currency,crypto_network,crypto_pay_amount,crypto_pay_address,crypto_payin_extra_id,crypto_payment_status,paypal_order_id,paypal_approval_url&limit=1'
    );
    if (!Array.isArray(rows) || rows.length !== 1) {
      return res.status(404).json({ ok: false, message: 'Luna Points purchase not found.' });
    }
    let reconciliation = null;
    if (rows[0].payment_method === 'crypto') {
      await reconcileNowPaymentsLunaPurchase(rows[0]);
      if (['pending', 'initiating'].includes(rows[0].status)
        && Date.parse(rows[0].hold_expires_at) <= Date.now()) {
        await callSupabaseRest(
          `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}&user_id=eq.${encodeURIComponent(user.id)}`
            + '&status=in.(pending,initiating)',
          {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({
              status: 'expired',
              failure_reason: 'The crypto checkout expired before completion.',
              updated_at: new Date().toISOString()
            })
          }
        );
      }
    } else if (rows[0].payment_method === 'mpesa') {
      reconciliation = await reconcileTinyPesaCheckout('luna_points', rows[0]);
    } else if (rows[0].payment_method === 'paypal'
      && ['pending', 'initiating'].includes(rows[0].status)
      && Date.parse(rows[0].hold_expires_at) <= Date.now()) {
      await callSupabaseRest(
        `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}&user_id=eq.${encodeURIComponent(user.id)}`
          + '&payment_method=eq.paypal&status=in.(pending,initiating)',
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            status: 'expired',
            failure_reason: 'The PayPal checkout expired before completion.',
            updated_at: new Date().toISOString()
          })
        }
      );
    }
    const refreshedRows = await callSupabaseRest(
      `luna_point_purchases?id=eq.${encodeURIComponent(req.params.id)}&user_id=eq.${encodeURIComponent(user.id)}`
        + '&select=id,points,price_usd,amount_kes,exchange_rate,status,hold_expires_at,failure_reason,mpesa_receipt,provider_external_reference,callback_payload,payment_method,crypto_payment_id,crypto_pay_currency,crypto_network,crypto_pay_amount,crypto_pay_address,crypto_payin_extra_id,crypto_payment_status,paypal_order_id,paypal_approval_url&limit=1'
    );
    if (!Array.isArray(refreshedRows) || refreshedRows.length !== 1) {
      return res.status(404).json({ ok: false, message: 'Luna Points purchase not found.' });
    }
    const purchase = refreshedRows[0];
    const { callback_payload: callbackPayload, ...purchaseResponse } = purchase;
    return res.json({
      ok: true,
      purchase: {
        ...purchaseResponse,
        mpesa_receipt: purchaseResponse.mpesa_receipt
          || extractTinyPesaMpesaReceipt(callbackPayload)
          || reconciliation?.mpesa_receipt
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to check Luna Points purchase status.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.get('/api/application-fee-checkouts/:id', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in to check the application fee payment.' });
    const user = await getAuthUser(authorization);
    const rows = await callSupabaseRest(
      `application_fee_payments?id=eq.${encodeURIComponent(req.params.id)}&tester_id=eq.${encodeURIComponent(user.id)}&select=id,status,amount_kes,hold_expires_at,failure_reason,provider_external_reference,tinypesa_request_id&limit=1`
    );
    if (!Array.isArray(rows) || rows.length !== 1) {
      return res.status(404).json({ ok: false, message: 'Application fee checkout not found.' });
    }
    await reconcileTinyPesaCheckout('application_fee', rows[0]);
    const refreshedRows = await callSupabaseRest(
      `application_fee_payments?id=eq.${encodeURIComponent(req.params.id)}&tester_id=eq.${encodeURIComponent(user.id)}&select=id,status,amount_kes,hold_expires_at,failure_reason&limit=1`
    );
    if (!Array.isArray(refreshedRows) || refreshedRows.length !== 1) return res.status(404).json({ ok: false, message: 'Application fee checkout not found.' });
    return res.json({ ok: true, checkout: refreshedRows[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to check M-Pesa payment status.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.get('/api/application-fee-checkouts', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in to check the application fee payment.' });
    const user = await getAuthUser(authorization);
    const projectId = String(req.query.projectId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return res.status(400).json({ ok: false, message: 'A valid project ID is required.' });
    }
    const rows = await callSupabaseRest(
      `application_fee_payments?project_id=eq.${encodeURIComponent(projectId)}&tester_id=eq.${encodeURIComponent(user.id)}&status=in.(pending,initiating,paid,applied)&select=id,status,amount_kes,hold_expires_at,failure_reason,provider_external_reference,tinypesa_request_id&order=created_at.desc&limit=1`
    );
    let checkout = Array.isArray(rows)
      ? rows.find((row) => row.status === 'paid' || row.status === 'applied' || Date.parse(row.hold_expires_at) > Date.now()) || null
      : null;
    if (checkout) {
      await reconcileTinyPesaCheckout('application_fee', checkout);
      const refreshedRows = await callSupabaseRest(
        `application_fee_payments?id=eq.${encodeURIComponent(checkout.id)}&tester_id=eq.${encodeURIComponent(user.id)}&select=id,status,amount_kes,hold_expires_at,failure_reason&limit=1`
      );
      checkout = Array.isArray(refreshedRows) ? refreshedRows[0] || null : null;
    }
    return res.json({ ok: true, checkout });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to check TinyPesa payment status.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/tinypesa/stk/application-fee', async (req, res) => {
  if (!await isValidTinyPesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateTinyPesaApplicationFeePaymentCallback(req.body);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process TinyPesa application-fee callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

// A single TinyPesa link/IPN can point here during local testing. Route the
// webhook to the checkout type using the server-generated external reference.
app.post('/api/tinypesa/webhook', async (req, res) => {
  if (!await isValidTinyPesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  const callback = req.body?.Body?.stkCallback || req.body?.stkCallback || req.body;
  const reference = String(callback?.ExternalReference || '');
  try {
    if (reference.startsWith('JPV')) await updateTinyPesaJobPayoutVerificationCallback(req.body);
    else if (reference.startsWith('CF')) await updateTinyPesaApplicationFeePaymentCallback(req.body);
    else if (reference.startsWith('MKT-')) await updateTinyPesaMarketplacePaymentCallback(req.body);
    else if (reference.startsWith('LP')) await updateTinyPesaLunaPointPurchaseCallback(req.body);
    else return res.status(400).json({ ResultCode: 1, ResultDesc: 'Unknown payment reference' });
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process TinyPesa webhook:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

const requireMarketplaceSuperAdmin = async (authorization) => {
  if (!authorization) throw createHttpError(401, 'Sign in as a Super Admin to manage TinyPesa settings.');
  const user = await getAuthUser(authorization);
  const profiles = await callSupabaseRest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role,admin_access_level&limit=1`);
  if (!Array.isArray(profiles) || profiles[0]?.role !== 'admin' || profiles[0]?.admin_access_level !== 'super_admin') {
    throw createHttpError(403, 'Only Super Admins can manage TinyPesa credentials.');
  }
  return user;
};

const getStoredTinyPesaSettings = async () => {
  const response = await callSupabaseRest('rpc/get_marketplace_tinypesa_secret', { method: 'POST', body: '{}' });
  const raw = typeof response === 'string' ? response : response?.get_marketplace_tinypesa_secret;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { throw new Error('Stored TinyPesa settings are invalid.'); }
};

app.get('/api/admin/tinypesa-settings', async (req, res) => {
  try {
    await requireMarketplaceSuperAdmin(req.headers.authorization);
    const stored = await getStoredTinyPesaSettings();
    const fromEnvironment = !stored && Boolean(process.env.TINYPESA_USERNAME && process.env.TINYPESA_LINK_API_KEY && process.env.TINYPESA_CALLBACK_TOKEN);
    const settings = stored || (fromEnvironment ? {
      username: process.env.TINYPESA_USERNAME,
      apiUrl: process.env.TINYPESA_API_URL || 'https://api.tinypesa.com/api/v1'
    } : null);
    return res.json({
      ok: true,
      configured: Boolean(settings?.username && (stored?.linkApiKey || fromEnvironment) && (stored?.callbackToken || fromEnvironment)),
      username: settings?.username || '',
      apiUrl: settings?.apiUrl || 'https://api.tinypesa.com/api/v1',
      source: stored ? 'settings' : fromEnvironment ? 'environment' : 'none'
    });
  } catch (error) {
    return res.status(error?.statusCode || 400).json({ ok: false, message: error instanceof Error ? error.message : 'Unable to load TinyPesa settings.' });
  }
});

app.put('/api/admin/tinypesa-settings', async (req, res) => {
  try {
    await requireMarketplaceSuperAdmin(req.headers.authorization);
    const current = await getStoredTinyPesaSettings();
    const username = String(req.body?.username || '').trim() || current?.username || process.env.TINYPESA_USERNAME || '';
    const linkApiKey = String(req.body?.linkApiKey || '').trim() || current?.linkApiKey || process.env.TINYPESA_LINK_API_KEY || '';
    const callbackToken = String(req.body?.callbackToken || '').trim() || current?.callbackToken || process.env.TINYPESA_CALLBACK_TOKEN || '';
    const apiUrlValue = String(req.body?.apiUrl || '').trim() || current?.apiUrl || process.env.TINYPESA_API_URL || 'https://api.tinypesa.com/api/v1';
    if (!username || username.length > 200) throw createHttpError(400, 'Enter a valid TinyPesa username.');
    if (!linkApiKey || linkApiKey.length > 2000) throw createHttpError(400, 'Enter a valid TinyPesa API key.');
    if (callbackToken.length < 32 || callbackToken.length > 2000) throw createHttpError(400, 'The callback token must contain 32 to 2,000 characters.');
    let apiUrl;
    try { apiUrl = new URL(apiUrlValue); } catch { throw createHttpError(400, 'TinyPesa API URL must be a valid HTTPS URL.'); }
    if (apiUrl.protocol !== 'https:' || apiUrl.username || apiUrl.password || apiUrl.search || apiUrl.hash) {
      throw createHttpError(400, 'TinyPesa API URL must be an HTTPS base URL without credentials, query, or fragment.');
    }
    const settings = { username, linkApiKey, callbackToken, apiUrl: apiUrl.toString().replace(/\/$/, '') };
    await callSupabaseRest('rpc/set_marketplace_tinypesa_secret', {
      method: 'POST',
      body: JSON.stringify({ p_secret: JSON.stringify(settings) })
    });
    return res.json({ ok: true, configured: true, username, apiUrl: settings.apiUrl, source: 'settings' });
  } catch (error) {
    return res.status(error?.statusCode || 400).json({ ok: false, message: error instanceof Error ? error.message : 'Unable to save TinyPesa settings.' });
  }
});

app.get('/api/admin/application-fee-payments', async (req, res) => {
  try {
    await requireAdmin(req.headers.authorization);
    const rows = await callSupabaseRest(
      'application_fee_payments?select=id,project_id,tester_id,amount_kes,phone_number,status,refund_status,mpesa_receipt,created_at,refund_failure_reason'
      + '&order=created_at.desc&limit=200'
    );
    const testerIds = [...new Set((rows || []).map((row) => row.tester_id).filter(Boolean))];
    const projectIds = [...new Set((rows || []).map((row) => row.project_id).filter(Boolean))];
    const profiles = testerIds.length
      ? await callSupabaseRest(`profiles?id=in.(${testerIds.join(',')})&select=id,name,email`)
      : [];
    const projects = projectIds.length
      ? await callSupabaseRest(`projects?id=in.(${projectIds.join(',')})&select=id,title`)
      : [];
    const profilesById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const projectsById = new Map((projects || []).map((project) => [project.id, project]));
    return res.json({
      ok: true,
      payments: (rows || []).map((row) => ({
        ...row,
        tester_name: profilesById.get(row.tester_id)?.name || 'Tester',
        tester_email: profilesById.get(row.tester_id)?.email || '',
        project_title: projectsById.get(row.project_id)?.title || 'Project'
      }))
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load application fee payments.';
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/admin/application-fee-payments/:id/refund', async (req, res) => {
  let refundClaimed = false;
  let dispatchStarted = false;
  let paymentId = req.params.id;
  try {
    const admin = await requireAdmin(req.headers.authorization);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId)) {
      return res.status(400).json({ ok: false, message: 'A valid application fee payment ID is required.' });
    }
    const transactionRef = `APPFEE-REF-${crypto.randomUUID()}`;
    const claimed = await callSupabaseRest('rpc/claim_application_fee_refund', {
      method: 'POST',
      body: JSON.stringify({
        p_payment_id: paymentId,
        p_admin_id: admin.id,
        p_transaction_ref: transactionRef
      })
    });
    const payment = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!payment?.id) throw new Error('Unable to claim this application fee refund.');
    refundClaimed = true;

    const configuration = getMpesaConfiguration();
    const accessToken = await getMpesaAccessToken(configuration.baseUrl);
    dispatchStarted = true;
    const result = await fetch(`${configuration.baseUrl}/mpesa/b2c/v1/paymentrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        InitiatorName: process.env.MPESA_INITIATOR_NAME,
        SecurityCredential: process.env.MPESA_SECURITY_CREDENTIAL,
        CommandID: process.env.MPESA_B2C_COMMAND_ID || 'BusinessPayment',
        Amount: payment.amount_kes,
        PartyA: process.env.MPESA_SHORTCODE,
        PartyB: normalizeKenyanPhone(payment.phone_number),
        Remarks: `Application fee refund ${transactionRef}`.slice(0, 100),
        QueueTimeOutURL: buildMpesaCallbackUrl(configuration.callbackBaseUrl, 'application-fee-refund/timeout'),
        ResultURL: buildMpesaCallbackUrl(configuration.callbackBaseUrl, 'application-fee-refund/result'),
        Occasion: transactionRef.slice(0, 100)
      }),
      signal: AbortSignal.timeout(25000)
    });
    const responseText = await result.text();
    let responseBody = {};
    try {
      responseBody = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error('Safaricom returned an invalid refund response. The refund remains processing for reconciliation.');
    }
    if (!result.ok) {
      await callSupabaseRest(`application_fee_payments?id=eq.${encodeURIComponent(paymentId)}&refund_status=eq.processing`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          refund_status: 'failed',
          refund_failure_reason: `Safaricom rejected the refund (${result.status}): ${responseText}`.slice(0, 1000),
          refund_callback_payload: responseBody,
          updated_at: new Date().toISOString()
        })
      });
      return res.status(502).json({ ok: false, message: `Safaricom rejected the refund: ${responseBody.errorMessage || responseText}` });
    }
    if (!responseBody.ConversationID || !responseBody.OriginatorConversationID) {
      return res.status(502).json({ ok: false, message: 'Safaricom accepted the refund request but returned no reconciliation IDs. The refund remains processing; do not retry.' });
    }
    await callSupabaseRest(`application_fee_payments?id=eq.${encodeURIComponent(paymentId)}&refund_status=eq.processing`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        refund_conversation_id: responseBody.ConversationID,
        refund_originator_conversation_id: responseBody.OriginatorConversationID,
        refund_callback_payload: responseBody,
        updated_at: new Date().toISOString()
      })
    });
    return res.json({ ok: true, status: 'processing' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to refund the application fee.';
    if (refundClaimed) {
      if (dispatchStarted) {
        console.error('M-Pesa application-fee refund outcome is ambiguous; reconcile before retrying.', { paymentId, error: message });
        return res.status(502).json({ ok: false, message: `${message} The refund may be processing; verify it with Safaricom before retrying.` });
      }
      await callSupabaseRest(`application_fee_payments?id=eq.${encodeURIComponent(paymentId)}&refund_status=eq.processing`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          refund_status: 'failed',
          refund_failure_reason: message.slice(0, 1000),
          updated_at: new Date().toISOString()
        })
      });
    }
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/payout-requests', async (req, res) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) return res.status(401).json({ ok: false, message: 'Sign in before requesting a payout.' });
    const user = await getAuthUser(authorization);
    const amount = Number(req.body?.amount);
    const method = req.body?.method;
    const destinationAccount = String(req.body?.destinationAccount || '').trim();
    if (!Number.isFinite(amount) || amount < 10 || amount > 100000) {
      return res.status(400).json({ ok: false, message: 'Payout amount must be between USD 10 and USD 100,000.' });
    }
    const supportedMethods = ['PayPal', 'Safaricom M-Pesa'];
    if (!supportedMethods.includes(method)) return res.status(400).json({ ok: false, message: 'Unsupported payout method.' });
    if (!destinationAccount) return res.status(400).json({ ok: false, message: 'Enter your payout destination.' });
    if (method === 'PayPal' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destinationAccount)) {
      return res.status(400).json({ ok: false, message: 'Enter a valid PayPal recipient email address.' });
    }

    let rate = null;
    let phone = destinationAccount;
    let kesAmount = null;
    if (method === 'Safaricom M-Pesa') {
      phone = normalizeKenyanPhone(destinationAccount);
      rate = await getUsdKesRate();
      kesAmount = Math.round(amount * rate.rate);
    }
    const transactionRef = `PAY-${crypto.randomUUID()}`;
    const result = await callOutboxRpc('create_payout_request', {
      p_tester_id: user.id,
      p_amount: Number(amount.toFixed(2)),
      p_method: method,
      p_destination_account: phone,
      p_transaction_ref: transactionRef,
      p_exchange_rate: rate?.rate ?? null,
      p_kes_amount: kesAmount,
      p_exchange_rate_source: rate?.source ?? null,
      p_exchange_rate_at: rate?.quotedAt ?? null
    });
    return res.status(201).json({ ok: true, payout: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create this payout request.';
    console.error('Payout request rejected:', error);
    return res.status(400).json({ ok: false, message });
  }
});

app.get('/api/admin/payout-requests', async (req, res) => {
  try {
    await requireAdmin(req.headers.authorization);
    const payouts = await callSupabaseRest(
      'payout_requests?status=eq.pending&select=id,tester_id,amount,method,destination_account,status,transaction_ref,requested_at,currency,exchange_rate,exchange_rate_source,exchange_rate_at,kes_amount'
      + '&order=requested_at.asc'
    );
    const testerIds = [...new Set((payouts || []).map((payout) => payout.tester_id).filter(Boolean))];
    const profiles = testerIds.length
      ? await callSupabaseRest(`profiles?id=in.(${testerIds.map(encodeURIComponent).join(',')})&select=id,name,email,profile_data`)
      : [];
    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const results = (payouts || []).map((payout) => ({
      ...payout,
      tester: profileById.get(payout.tester_id) || null
    }));
    return res.json({ ok: true, payouts: results });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load payout requests.';
    return res.status(400).json({ ok: false, message });
  }
});

app.get('/api/admin/applause-approval-emails', async (req, res) => {
  try {
    await requireAdmin(req.headers.authorization);
    const requestedLimit = Number(req.query.limit ?? 100);
    const requestedOffset = Number(req.query.offset ?? 0);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200
      || !Number.isInteger(requestedOffset) || requestedOffset < 0) {
      return res.status(400).json({ ok: false, message: 'Invalid email log page request.' });
    }

    const filters = [];
    if (typeof req.query.projectId === 'string' && req.query.projectId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.query.projectId)) {
        return res.status(400).json({ ok: false, message: 'Invalid project filter.' });
      }
      filters.push(`project_id=eq.${encodeURIComponent(req.query.projectId)}`);
    }
    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all') {
      if (!['pending', 'processing', 'sent', 'failed'].includes(req.query.status)) {
        return res.status(400).json({ ok: false, message: 'Invalid email status filter.' });
      }
      filters.push(`status=eq.${encodeURIComponent(req.query.status)}`);
    }

    const query = [
      'select=id,project_id,profile_id,source_key,recipient_email,recipient_name,project_title,project_company,status,attempt_count,provider_message_id,last_error,created_at,updated_at,sent_at',
      'order=created_at.desc',
      `limit=${requestedLimit + 1}`,
      `offset=${requestedOffset}`,
      ...filters
    ].join('&');
    const rows = await callSupabaseRest(`project_applause_approval_email_outbox?${query}`);
    const hasMore = Array.isArray(rows) && rows.length > requestedLimit;
    return res.json({
      ok: true,
      emails: Array.isArray(rows) ? rows.slice(0, requestedLimit) : [],
      hasMore
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load approval email history.';
    console.error('Unable to load admin Applause approval email history:', error);
    return res.status(400).json({ ok: false, message });
  }
});

app.get('/api/admin/applause-consent-reminder-emails', async (req, res) => {
  try {
    await requireAdmin(req.headers.authorization);
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return res.status(400).json({ ok: false, message: 'A valid project is required to load consent reminder email history.' });
    }

    const rows = await callSupabaseRest(
      `project_applause_consent_reminder_email_outbox?project_id=eq.${encodeURIComponent(projectId)}`
      + '&select=id,project_id,profile_id,external_recipient,queued_by,source_key,recipient_email,recipient_name,project_title,status,attempt_count,provider_message_id,last_error,created_at,updated_at,sent_at'
      + '&order=created_at.desc&limit=1000'
    );
    return res.json({ ok: true, emails: Array.isArray(rows) ? rows : [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load consent reminder email history.';
    console.error('Unable to load admin Applause consent reminder email history:', error);
    return res.status(400).json({ ok: false, message });
  }
});

app.post('/api/admin/payout-requests/:id/approve', async (req, res) => {
  let payout;
  let dispatchClaimed = false;
  try {
    const admin = await requireAdmin(req.headers.authorization);
    const payoutId = req.params.id;
    const rows = await callSupabaseRest(
      `payout_requests?id=eq.${encodeURIComponent(payoutId)}&status=eq.pending&select=*`
    );
    if (!Array.isArray(rows) || rows.length !== 1) {
      return res.status(409).json({ ok: false, message: 'This payout is no longer pending review.' });
    }
    payout = rows[0];
    if (payout.method === 'PayPal') {
      const configuration = getPayPalConfiguration();
      const accessToken = await getPayPalAccessToken(configuration);
      const senderBatchId = `CF${crypto.createHash('sha256').update(payout.id).digest('hex').slice(0, 28)}`;
      const claimed = await callSupabaseRest(
        `payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.pending&select=id`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            status: 'processing',
            approved_by: admin.id,
            approved_at: new Date().toISOString(),
            failure_reason: null,
            updated_at: new Date().toISOString()
          })
        }
      );
      if (!Array.isArray(claimed) || claimed.length !== 1) {
        return res.status(409).json({ ok: false, message: 'This payout has already been approved by another admin.' });
      }
      dispatchClaimed = true;

      const { response, body, responseText } = await callPayPalApi(
        configuration,
        accessToken,
        '/v1/payments/payouts',
        {
          method: 'POST',
          headers: { 'PayPal-Request-Id': senderBatchId },
          body: JSON.stringify({
            sender_batch_header: {
              sender_batch_id: senderBatchId,
              email_subject: 'Your Trainluna payout is on its way',
              email_message: 'Trainluna has sent your approved tester payout.'
            },
            items: [{
              recipient_type: 'EMAIL',
              amount: { value: Number(payout.amount).toFixed(2), currency: 'USD' },
              receiver: payout.destination_account,
              note: `Trainluna tester payout ${payout.transaction_ref}`.slice(0, 400),
              sender_item_id: String(payout.transaction_ref || payout.id).slice(0, 30)
            }]
          })
        }
      );

      if (!response.ok) {
        if (response.status >= 500) {
          console.error('PayPal payout submission response is ambiguous; payout remains processing.', {
            payoutId: payout.id,
            senderBatchId,
            status: response.status,
            response: body
          });
          return res.status(502).json({
            ok: false,
            status: 'processing',
            message: 'PayPal did not return a definitive result. The payout remains processing; verify it in PayPal before retrying.'
          });
        }
        await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.processing`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            status: 'failed',
            failure_reason: `PayPal rejected the payout (${response.status}): ${responseText}`.slice(0, 1000),
            paypal_result: body,
            updated_at: new Date().toISOString()
          })
        });
        dispatchClaimed = false;
        return res.status(502).json({
          ok: false,
          status: 'failed',
          message: `PayPal rejected the payout: ${body?.message || body?.name || responseText}`
        });
      }

      const batchId = body?.batch_header?.payout_batch_id;
      if (!batchId) {
        console.error('PayPal accepted a payout without returning a batch ID; payout remains processing.', {
          payoutId: payout.id,
          senderBatchId,
          response: body
        });
        return res.status(502).json({
          ok: false,
          status: 'processing',
          message: 'PayPal accepted the request but returned no reconciliation ID. The payout remains processing; do not resend it.'
        });
      }
      await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.processing`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          paypal_payout_batch_id: batchId,
          paypal_result: body,
          updated_at: new Date().toISOString()
        })
      });
      return res.status(202).json({ ok: true, status: 'processing', paypalBatchId: batchId });
    }

    if (payout.method !== 'Safaricom M-Pesa') {
      return res.status(400).json({ ok: false, message: 'Unsupported payout method.' });
    }

    const approvedKesAmount = Number(req.body?.approvedKesAmount);
    if (!Number.isInteger(approvedKesAmount) || approvedKesAmount < 1 || approvedKesAmount > 1000000000) {
      return res.status(400).json({ ok: false, message: 'Confirm a valid whole-number payout amount in KES.' });
    }
    const { baseUrl, callbackBaseUrl } = getMpesaConfiguration();
    const accessToken = await getMpesaAccessToken(baseUrl);
    const callbackUpdates = {
      status: 'processing',
      approved_kes_amount: approvedKesAmount,
      approved_by: admin.id,
      approved_at: new Date().toISOString(),
      failure_reason: null,
      updated_at: new Date().toISOString()
    };
    const claimed = await callSupabaseRest(
      `payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.pending&select=id`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(callbackUpdates)
      }
    );
    if (!Array.isArray(claimed) || claimed.length !== 1) {
      return res.status(409).json({ ok: false, message: 'This payout has already been approved by another admin.' });
    }
    dispatchClaimed = true;

    const result = await fetch(`${baseUrl}/mpesa/b2c/v1/paymentrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        InitiatorName: process.env.MPESA_INITIATOR_NAME,
        SecurityCredential: process.env.MPESA_SECURITY_CREDENTIAL,
        CommandID: process.env.MPESA_B2C_COMMAND_ID || 'BusinessPayment',
        Amount: approvedKesAmount,
        PartyA: process.env.MPESA_SHORTCODE,
        PartyB: normalizeKenyanPhone(payout.destination_account),
        Remarks: `Trainluna payout ${payout.transaction_ref}`.slice(0, 100),
        QueueTimeOutURL: buildMpesaCallbackUrl(callbackBaseUrl, 'timeout'),
        ResultURL: buildMpesaCallbackUrl(callbackBaseUrl, 'result'),
        Occasion: payout.transaction_ref.slice(0, 100)
      }),
      signal: AbortSignal.timeout(25000)
    });
    const responseText = await result.text();
    let responseBody = {};
    try {
      responseBody = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error('Safaricom returned an invalid B2C response. The payout was left processing for reconciliation.');
    }
    if (!result.ok) {
      await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.processing`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          status: 'failed',
          failure_reason: `Safaricom rejected the B2C request (${result.status}): ${responseText}`.slice(0, 1000),
          safaricom_result: responseBody,
          updated_at: new Date().toISOString()
        })
      });
      return res.status(502).json({ ok: false, message: `Safaricom rejected the payout request: ${responseBody.errorMessage || responseText}` });
    }

    const conversationId = responseBody.ConversationID;
    const originatorConversationId = responseBody.OriginatorConversationID;
    if (!conversationId || !originatorConversationId) {
      console.error('Safaricom accepted a payout without returning conversation identifiers.', { payoutId: payout.id });
      return res.status(502).json({ ok: false, message: 'Safaricom accepted the request but returned no reconciliation IDs. The payout remains processing; do not resend it.' });
    }
    await callSupabaseRest(`payout_requests?id=eq.${encodeURIComponent(payout.id)}&status=eq.processing`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        safaricom_conversation_id: conversationId,
        safaricom_originator_conversation_id: originatorConversationId,
        safaricom_result: responseBody,
        updated_at: new Date().toISOString()
      })
    });
    return res.json({ ok: true, status: 'processing', conversationId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to approve payout.';
    if (dispatchClaimed && payout) {
      console.error('Safaricom B2C outcome is ambiguous; payout remains processing for reconciliation.', {
        payoutId: payout.id,
        error: message
      });
      const provider = payout.method === 'PayPal' ? 'PayPal' : 'Safaricom';
      return res.status(502).json({ ok: false, message: `${provider} did not return a definitive response. The payout remains processing; verify it with the provider before retrying.` });
    }
    console.error('Payout approval failed:', error);
    return res.status(error?.statusCode || 400).json({ ok: false, message });
  }
});

app.post('/api/mpesa/b2c/result', async (req, res) => {
  if (!isValidMpesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updatePayoutCallback(req.body, false);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process Safaricom B2C result callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/mpesa/b2c/timeout', async (req, res) => {
  if (!isValidMpesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updatePayoutCallback(req.body, true);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process Safaricom B2C timeout callback:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/mpesa/b2c/application-fee-refund/result', async (req, res) => {
  if (!isValidMpesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateApplicationFeeRefundCallback(req.body, false);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process Safaricom application-fee refund result:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/mpesa/b2c/application-fee-refund/timeout', async (req, res) => {
  if (!isValidMpesaCallback(req.query.token)) {
    return res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized callback' });
  }
  try {
    await updateApplicationFeeRefundCallback(req.body, true);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('Unable to process Safaricom application-fee refund timeout:', error);
    return res.status(500).json({ ResultCode: 1, ResultDesc: 'Callback processing failed' });
  }
});

app.post('/api/project-email', async (req, res) => {
  try {
    const payload = req.body || {};
    delete payload.emailAttachments;
    delete payload.contractAttachmentFilename;
    delete payload.contractPdfAttached;

    const type = payload.type || 'application';
    let toEmail = String(payload.toEmail || '').trim();
    let toName = String(payload.toName || '').trim();
    let contractAttachmentFilename;

    const requestType = type === 'utest_update_required' ? 'utest_update_required' : type;
    const supportedTypes = ['application', 'application_request', 'invite', 'accepted', 'rejected', 'declined', 'utest_update_required', 'legacy_sheet_reapply', 'submission_approved', 'applause_follow_up', 'employee_welcome', 'profile_update_request'];

    if (!supportedTypes.includes(requestType)) {
      return res.status(400).json({ ok: false, message: `Unsupported email type: ${requestType}` });
    }

    if (requestType === 'applause_follow_up'
      && !['settings_video', 'project_completion', 'consent_signature'].includes(payload.applauseFollowUpKind)) {
      return res.status(400).json({ ok: false, message: 'Choose a supported Applause follow-up email.' });
    }

    if (adminEmailTypes.has(requestType) || requestType === 'submission_approved' || requestType === 'application') {
      const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
      const authorization = req.headers.authorization;
      if (!authorization) {
        return res.status(401).json({ ok: false, message: 'Sign in to your account before sending this email.' });
      }
      if (!supabaseUrl || !supabaseAnonKey) {
        return res.status(500).json({ ok: false, message: 'Email backend is missing SUPABASE_URL or SUPABASE_ANON_KEY configuration.' });
      }

      const authResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
        headers: { apikey: supabaseAnonKey, Authorization: authorization }
      });
      if (!authResponse.ok) {
        return res.status(401).json({ ok: false, message: 'Your admin session is invalid or has expired. Please sign in again.' });
      }

      const user = await authResponse.json();
      const roleResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role,admin_access_level,email,name`, {
        headers: { apikey: supabaseAnonKey, Authorization: authorization }
      });
      if (!roleResponse.ok) {
        return res.status(403).json({ ok: false, message: 'Unable to verify your admin access.' });
      }
      const profiles = await roleResponse.json();
      if (!Array.isArray(profiles) || !profiles[0]) {
        return res.status(403).json({ ok: false, message: 'Unable to verify your account access.' });
      }

      if (requestType === 'employee_welcome') {
        const requester = profiles[0];
        if (requester.role !== 'admin' || requester.admin_access_level !== 'super_admin') {
          return res.status(403).json({ ok: false, message: 'Only Super Admins can send employee welcome emails.' });
        }

        const employeeProfileId = String(payload.employeeProfileId || '').trim();
        if (!employeeProfileId) {
          return res.status(400).json({ ok: false, message: 'The employee account is required.' });
        }
        if (payload.employeeEmailPurpose !== undefined
          && !['welcome', 'pay_update', 'contract', 'contract_update'].includes(payload.employeeEmailPurpose)) {
          return res.status(400).json({ ok: false, message: 'Choose a supported employee email purpose.' });
        }
        const restBase = `${supabaseUrl.replace(/\/$/, '')}/rest/v1`;
        const restHeaders = { apikey: supabaseAnonKey, Authorization: authorization };
        const [employeeResponse, employeeProfileResponse] = await Promise.all([
          fetch(`${restBase}/hr_employees?profile_id=eq.${encodeURIComponent(employeeProfileId)}&select=profile_id,job_title,department,employment_type,employment_status,hire_date,compensation_type,compensation_rate,compensation_currency,pay_frequency`, { headers: restHeaders }),
          fetch(`${restBase}/profiles?id=eq.${encodeURIComponent(employeeProfileId)}&select=id,name,email`, { headers: restHeaders })
        ]);
        if (!employeeResponse.ok || !employeeProfileResponse.ok) {
          return res.status(403).json({ ok: false, message: 'Unable to verify the HR employee account.' });
        }
        const [employeeRows, employeeProfiles] = await Promise.all([
          employeeResponse.json(), employeeProfileResponse.json()
        ]);
        const employee = Array.isArray(employeeRows)
          ? employeeRows.find((row) => row.profile_id === employeeProfileId)
          : null;
        const employeeProfile = employeeProfiles[0];
        if (!employee
          || !employeeProfile || !employeeProfile.email) {
          return res.status(404).json({ ok: false, message: 'The linked employee account or email could not be found.' });
        }
        payload.toEmail = employeeProfile.email;
        payload.toName = employeeProfile.name || employeeProfile.email.split('@')[0];
        toEmail = payload.toEmail;
        toName = payload.toName;
        if (['welcome', 'contract', 'contract_update'].includes(payload.employeeEmailPurpose)) {
          const pdf = await buildEmployeeContractPdf({ employee, profile: employeeProfile });
          const safeName = String(employeeProfile.name || 'employee')
            .normalize('NFKD')
            .replace(/[^a-zA-Z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .toLowerCase() || 'employee';
          contractAttachmentFilename = `connectfy-draft-employment-terms-${safeName}.pdf`;
          payload.emailAttachments = [{
            name: contractAttachmentFilename,
            content: pdf.toString('base64'),
            contentType: 'application/pdf'
          }];
          payload.contractPdfAttached = true;
        }
      } else if (requestType === 'profile_update_request') {
        const requester = profiles[0];
        if (requester.role !== 'admin' || !['super_admin', 'project_manager'].includes(requester.admin_access_level)) {
          return res.status(403).json({ ok: false, message: 'Only project managers and super admins can send profile update requests.' });
        }
        const testerId = String(payload.testerId || '').trim();
        if (!testerId) return res.status(400).json({ ok: false, message: 'The tester account is required.' });
        const restBase = `${supabaseUrl.replace(/\/$/, '')}/rest/v1`;
        const restHeaders = { apikey: supabaseAnonKey, Authorization: authorization };
        const [testerResponse, detailsResponse] = await Promise.all([
          fetch(`${restBase}/profiles?id=eq.${encodeURIComponent(testerId)}&role=eq.tester&select=id,name,email,country,profile_data`, { headers: restHeaders }),
          fetch(`${restBase}/application_utest_details?tester_id=eq.${encodeURIComponent(testerId)}&select=full_name,utest_id,utest_email,date_of_birth,phone_number,country`, { headers: restHeaders })
        ]);
        if (!testerResponse.ok || !detailsResponse.ok) {
          return res.status(403).json({ ok: false, message: 'Unable to verify the tester profile details.' });
        }
        const [testerRows, detailsRows] = await Promise.all([testerResponse.json(), detailsResponse.json()]);
        const tester = testerRows[0];
        if (!tester || !tester.email) {
          return res.status(404).json({ ok: false, message: 'The registered tester or email could not be found.' });
        }
        const missingFields = getMissingTesterProfileFields(tester, detailsRows);
        if (missingFields.length === 0) {
          return res.status(409).json({ ok: false, message: 'This tester profile already has the required information.' });
        }
        const profileLink = new URL(process.env.APP_URL || 'https://trainluna.com');
        profileLink.search = '';
        profileLink.searchParams.set('settings', 'utest');
        profileLink.hash = '';
        payload.toEmail = tester.email;
        payload.toName = tester.name || tester.email.split('@')[0];
        payload.missingFields = missingFields;
        payload.actionUrl = profileLink.toString();
        payload.projectLink = profileLink.toString();
        toEmail = payload.toEmail;
        toName = payload.toName;
      } else if (requestType === 'application_request') {
        const requester = profiles[0];
        if (requester.role !== 'admin' || !['super_admin', 'project_manager'].includes(requester.admin_access_level)) {
          return res.status(403).json({ ok: false, message: 'Only project managers and super admins can send application requests.' });
        }
        const projectId = String(payload.projectId || '').trim();
        const testerId = String(payload.testerId || '').trim();
        if (!projectId || !testerId) {
          return res.status(400).json({ ok: false, message: 'Project and tester IDs are required.' });
        }
        const restBase = `${supabaseUrl.replace(/\/$/, '')}/rest/v1`;
        const restHeaders = { apikey: supabaseAnonKey, Authorization: authorization };
        const [projectResponse, testerResponse, applicationResponse] = await Promise.all([
          fetch(`${restBase}/projects?id=eq.${encodeURIComponent(projectId)}&select=id,title,company,short_description,deadline,category,status,slots_total,slots_filled`, { headers: restHeaders }),
          fetch(`${restBase}/profiles?id=eq.${encodeURIComponent(testerId)}&role=eq.tester&select=id,name,email`, { headers: restHeaders }),
          fetch(`${restBase}/applications?tester_id=eq.${encodeURIComponent(testerId)}&select=id&limit=1`, { headers: restHeaders })
        ]);
        if (!projectResponse.ok || !testerResponse.ok || !applicationResponse.ok) {
          return res.status(403).json({ ok: false, message: 'Unable to verify the project, tester, or application history.' });
        }
        const [projectRows, testerRows, applicationRows] = await Promise.all([
          projectResponse.json(), testerResponse.json(), applicationResponse.json()
        ]);
        const project = projectRows[0];
        const tester = testerRows[0];
        if (!project || !tester || !tester.email) {
          return res.status(404).json({ ok: false, message: 'The project or registered tester could not be found.' });
        }
        if (applicationRows.length > 0) {
          return res.status(409).json({ ok: false, message: 'This tester already has a project application and is not eligible for a first-application request.' });
        }
        if (String(project.status || 'active').toLowerCase() !== 'active'
          || Number(project.slots_total) <= 0
          || Number(project.slots_filled || 0) >= Number(project.slots_total)) {
          return res.status(409).json({ ok: false, message: 'This project is not currently accepting applications.' });
        }
        const applicationLink = new URL(process.env.APP_URL || 'https://trainluna.com');
        applicationLink.search = '';
        applicationLink.searchParams.set('project', project.id);
        applicationLink.searchParams.set('apply', '1');
        applicationLink.hash = '';
        payload.toEmail = tester.email;
        payload.toName = tester.name || tester.email.split('@')[0];
        payload.projectTitle = project.title;
        payload.projectCompany = project.company || 'Trainluna';
        payload.projectDescription = project.short_description || '';
        payload.projectDeadline = project.deadline || '';
        payload.projectCategory = project.category || '';
        payload.actionUrl = applicationLink.toString();
        payload.projectLink = applicationLink.toString();
      } else if (requestType === 'applause_follow_up') {
        const requester = profiles[0];
        if (requester.role !== 'admin'
          || !['super_admin', 'project_manager'].includes(requester.admin_access_level)) {
          return res.status(403).json({ ok: false, message: 'Only project managers and super admins can send Applause follow-up emails.' });
        }
        const projectId = String(payload.projectId || '');
        const sourceKey = String(payload.sourceKey || '');
        if (!projectId || !sourceKey) {
          return res.status(400).json({ ok: false, message: 'Project and Applause row identifiers are required.' });
        }
        const expectedStatuses = {
          settings_video: 'ready for settings check',
          project_completion: 'in progress',
          consent_signature: 'consent form sent'
        };
        const expectedStatus = expectedStatuses[payload.applauseFollowUpKind];
        const restBase = `${supabaseUrl.replace(/\/$/, '')}/rest/v1`;
        const restHeaders = { apikey: supabaseAnonKey, Authorization: authorization };
        const [statusResponse, projectResponse] = await Promise.all([
          fetch(`${restBase}/project_applause_status?project_id=eq.${encodeURIComponent(projectId)}&source_key=eq.${encodeURIComponent(sourceKey)}&select=status,tester_email,google_email`, { headers: restHeaders }),
          fetch(`${restBase}/projects?id=eq.${encodeURIComponent(projectId)}&select=title`, { headers: restHeaders })
        ]);
        if (!statusResponse.ok || !projectResponse.ok) {
          return res.status(403).json({ ok: false, message: 'Unable to verify the Applause row and project.' });
        }
        const [statusRows, projectRows] = await Promise.all([statusResponse.json(), projectResponse.json()]);
        const statusRow = statusRows[0];
        const project = projectRows[0];
        const acceptedEmails = [statusRow?.tester_email, statusRow?.google_email]
          .map((email) => String(email || '').trim().toLowerCase())
          .filter(Boolean);
        if (!statusRow || String(statusRow.status || '').trim().toLowerCase() !== expectedStatus
          || !acceptedEmails.includes(toEmail.toLowerCase())) {
          return res.status(400).json({ ok: false, message: 'The recipient or project status no longer matches this follow-up. Sync the sheet and try again.' });
        }
        if (!project) {
          return res.status(404).json({ ok: false, message: 'The project could not be found.' });
        }
        payload.projectTitle = project.title;
      } else if (requestType === 'submission_approved') {
        const projectId = String(payload.projectId || '');
        const submissionId = String(payload.submissionId || '');
        const testerId = String(payload.testerId || '');
        if (!projectId || !submissionId || !testerId) {
          return res.status(400).json({ ok: false, message: 'Submission, project, and tester IDs are required.' });
        }

        const restHeaders = { apikey: supabaseAnonKey, Authorization: authorization };
        const restBase = `${supabaseUrl.replace(/\/$/, '')}/rest/v1`;
        const [projectResponse, submissionResponse, testerResponse] = await Promise.all([
          fetch(`${restBase}/projects?id=eq.${encodeURIComponent(projectId)}&select=id,client_id,title`, { headers: restHeaders }),
          fetch(`${restBase}/submissions?id=eq.${encodeURIComponent(submissionId)}&project_id=eq.${encodeURIComponent(projectId)}&tester_id=eq.${encodeURIComponent(testerId)}&status=eq.approved&select=id,title,bounty_earned`, { headers: restHeaders }),
          fetch(`${restBase}/profiles?id=eq.${encodeURIComponent(testerId)}&select=id,name,email,role`, { headers: restHeaders })
        ]);
        if (!projectResponse.ok || !submissionResponse.ok || !testerResponse.ok) {
          return res.status(403).json({ ok: false, message: 'Unable to verify the approved submission details.' });
        }
        const [projectRows, submissionRows, testerRows] = await Promise.all([
          projectResponse.json(), submissionResponse.json(), testerResponse.json()
        ]);
        const project = projectRows[0];
        const submission = submissionRows[0];
        const tester = testerRows[0];
        const requester = profiles[0];
        const isProjectOwner = requester.role === 'client' && project?.client_id === user.id;
        if (requester.role !== 'admin' && !isProjectOwner) {
          return res.status(403).json({ ok: false, message: 'Only the project owner or an administrator can send this approval email.' });
        }
        if (!project || !submission || !tester || !['tester', 'admin'].includes(tester.role) || !tester.email) {
          return res.status(404).json({ ok: false, message: 'The approved submission or tester email could not be found.' });
        }

        payload.toEmail = tester.email;
        payload.toName = tester.name || tester.email.split('@')[0];
        toEmail = payload.toEmail;
        toName = payload.toName;
        payload.projectTitle = project.title;
        payload.submissionTitle = submission.title;
        payload.approvedAmount = Number(submission.bounty_earned);
      } else if (requestType === 'application') {
        const requester = profiles[0];
        const requesterEmail = String(requester.email || '').trim();
        if (!requesterEmail || requesterEmail.toLowerCase() !== toEmail.toLowerCase()) {
          return res.status(403).json({ ok: false, message: 'Application confirmations can only be sent to your account email address.' });
        }
        payload.toEmail = requesterEmail;
        payload.toName = requester.name || requesterEmail.split('@')[0];
        toEmail = payload.toEmail;
        toName = payload.toName;
      } else if (profiles[0].role !== 'admin') {
        return res.status(403).json({ ok: false, message: 'Only administrators can send this email.' });
      }
    }

    if (!hasEmailProvider()) {
      return res.status(500).json({ ok: false, message: 'Configure BREVO_API_KEY, both MAILJET_API_KEY and MAILJET_API_SECRET, or SENDER_SMTP_USER and SENDER_SMTP_PASSWORD.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      return res.status(400).json({ ok: false, message: 'Invalid recipient email' });
    }
    if (!toName) {
      return res.status(400).json({ ok: false, message: 'Recipient name is required' });
    }

    const result = await sendEmailWithFailover(payload, requestType);
    return res.json({
      ok: true,
      emailType: requestType,
      subject: result.subject,
      emailProvider: result.provider,
      ...(contractAttachmentFilename ? { attachmentFilename: contractAttachmentFilename } : {}),
      ...(result.messageId && { messageId: result.messageId })
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ ok: false, message });
  }
});

if (outboxWorkerEnabled) {
  console.info('Project approval email outbox worker enabled.');
  setInterval(() => void pollProjectEmailOutbox(), 5000);
  void pollProjectEmailOutbox();
} else {
  console.info('Automatic project invitation emails are disabled; admins can send invitations manually.');
}

if (marketplaceNotificationWorkerEnabled) {
  console.info(marketplaceNotificationEmailWorkerEnabled
    ? 'Marketplace notification worker enabled, including retryable email delivery.'
    : 'Marketplace deadline notifications enabled; automatic notification emails are disabled.');
  setInterval(() => void pollMarketplaceNotificationWorker(), 30000);
  void pollMarketplaceNotificationWorker();
} else {
  console.warn('Marketplace notification worker is disabled; configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
}

setInterval(() => void pollPayPalPayouts(), 30000);
void pollPayPalPayouts();

const expireApplicationFeeCheckouts = async () => {
  if (!supabaseServiceUrl || !supabaseServiceRoleKey) return;
  try {
    const expiredCount = await callSupabaseRest('rpc/expire_application_fee_checkouts', {
      method: 'POST',
      body: '{}'
    });
    if (Number(expiredCount) > 0) {
      console.info('Expired unpaid M-Pesa application-fee slot holds.', { count: Number(expiredCount) });
    }
  } catch (error) {
    console.error('Unable to expire M-Pesa application-fee slot holds:', error);
  }
};
setInterval(() => void expireApplicationFeeCheckouts(), 30000);
void expireApplicationFeeCheckouts();

const startServer = (portToUse = preferredPort) => {
  const server = app.listen(portToUse, host, () => {
    console.log(`Email backend running on http://${host}:${portToUse}`);
  });

  server.on('error', (error) => {
    if (error && error.code === 'EADDRINUSE' && portToUse < preferredPort + 20) {
      const nextPort = portToUse + 1;
      console.warn(`Port ${portToUse} is busy. Retrying on ${nextPort}...`);
      startServer(nextPort);
      return;
    }

    throw error;
  });
};

startServer();
