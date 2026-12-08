# Trainluna Marketplace Roadmap

This roadmap describes the work required to evolve Trainluna into a Fiverr-style freelance services marketplace.

The implementation should proceed in vertical slices. Each phase should leave the marketplace usable before the next phase begins.

## Current foundation

The project already includes:

- Freelancer service listings.
- Categories, search, filters, sorting, favourites, and seller profiles.
- Basic, Standard, and Premium service packages.
- Service images and videos.
- Buyer-to-freelancer messaging.
- Message attachments.
- Basic order requests.
- Order quantities and multiple currencies.
- Freelancer experience rating display.
- Marketplace fee settings.

Relevant existing areas:

- `src/components/FreelancerMarketplace.tsx`
- `src/components/MessagesPage.tsx`
- `src/components/ServiceGigDetailPage.tsx`
- `src/lib/freelancerMarketplaceService.ts`
- `supabase/migrations/202611260001_freelancer_marketplace_mvp.sql`
- `supabase/migrations/202611290001_freelancer_messaging.sql`
- `supabase/migrations/202611290003_freelancer_experience_ratings.sql`

## Product principles

1. Build the complete transaction loop before adding advanced marketplace features.
2. Persist every important business event in the database.
3. Snapshot service terms, prices, fees, and delivery dates when an order is created.
4. Enforce permissions in Supabase RLS and database functions, not only in React.
5. Keep buyer, freelancer, and administrator workflows separate.
6. Make payments, refunds, payouts, and disputes auditable.
7. Do not expose private buyer, freelancer, message, or order files publicly.

## Phase 0: Stabilize the codebase

### Objectives

Make the current codebase safe to extend.

### Work

- Fix the TypeScript errors in `src/context/AppContext.tsx`.
- Fix the `missingFields` typing issue in `src/lib/projectRepository.ts`.
- Update or remove regression tests that reference deleted legacy components.
- Ensure marketplace migrations can be applied in order.
- Add a standard test command for all current marketplace checks.
- Document required Supabase, Cloudinary, email, and payment environment variables.
- Confirm `.env` remains ignored and server-only secrets are never exposed through `VITE_` variables.

### Completion criteria

- `npm run lint` passes.
- `npm run build` passes.
- Existing marketplace tests pass or are explicitly updated to reflect the current product.
- A new developer can run the application using the setup documentation.

## Phase 1: Replace order requests with real orders

### Objectives

Create a proper order domain instead of treating an order as a payment-waiting request.

### Database

Create:

- `marketplace_orders`
- `marketplace_order_events`
- `marketplace_order_requirements`

Suggested order statuses:

```text
awaiting_payment
paid
accepted
in_progress
delivered
revision_requested
completed
cancelled
disputed
refunded
```

Persist:

- Buyer ID.
- Seller ID.
- Service ID.
- Service title snapshot.
- Package tier snapshot.
- Package description snapshot.
- Price and currency snapshot.
- Quantity.
- Platform fee.
- Seller net amount.
- Delivery days and deadline.
- Included revision count.
- Requirements.
- Payment reference.
- Cancellation and dispute details.
- Created, updated, delivered, completed, and refunded timestamps.

### Application

- Replace direct order-request insertion with an order-creation service.
- Add an order detail route or view.
- Show the same order to both buyer and seller with role-specific actions.
- Add an order timeline.
- Add status transition validation.
- Record every status change in `marketplace_order_events`.

### Completion criteria

- A buyer can create one order from a service package.
- Duplicate submissions cannot create duplicate orders.
- The order contains immutable snapshots of the purchased service terms.
- Buyer and seller can see the order in their respective dashboards.
- Invalid status transitions are rejected by the database.

## Phase 2: Payments and marketplace fees

### Objectives

Allow buyers to pay securely and allow Trainluna to track the money lifecycle.

### Database

Create:

- `marketplace_payments`
- `marketplace_ledger_entries`
- `marketplace_refunds`

Suggested payment statuses:

```text
created
pending
paid
failed
expired
refunded
partially_refunded
```

### Application

- Add a marketplace checkout screen.
- Integrate the selected payment provider.
- Add payment callbacks or webhooks.
- Add idempotency keys for payment requests.
- Persist provider transaction references.
- Handle pending, failed, duplicated, and delayed callbacks.
- Calculate the platform fee when the order is created.
- Snapshot the platform fee instead of recalculating it later.
- Generate buyer receipts.
- Add payment failure recovery.

### Security

- Never trust an amount submitted by the browser.
- Verify prices and package details again on the server or database function.
- Accept payment confirmation only from a verified provider callback.
- Keep service-role credentials on the backend only.
- Make payment callbacks idempotent.

### Completion criteria

- A successful payment changes the order to `paid`.
- A failed payment does not create an active order.
- Replaying the same callback does not duplicate ledger entries.
- Buyer, platform, and seller amounts reconcile exactly.
- Payment records can be audited by administrators.

## Phase 3: Order workspace, delivery, and revisions

### Objectives

Create the main Fiverr-style work experience after payment.

### Database

Create:

- `marketplace_order_deliveries`
- `marketplace_delivery_files`
- `marketplace_revision_requests`

### UI components

Add:

- `MarketplaceOrderPage.tsx`
- `OrderTimeline.tsx`
- `OrderRequirementsPanel.tsx`
- `DeliverySubmissionPanel.tsx`
- `RevisionRequestPanel.tsx`
- `OrderFileList.tsx`

### Features

- Buyer submits or updates requirements.
- Seller sees requirements and order deadline.
- Seller uploads deliverables.
- Seller submits delivery notes.
- Buyer downloads delivery files.
- Buyer accepts the delivery.
- Buyer requests revisions.
- Revision count is enforced per package.
- Seller can request a deadline extension.
- Buyer can approve or reject an extension.
- Order deadline and late status are visible.
- Automatic completion rules are applied after the response window.

### Storage

- Use an order-specific private storage bucket.
- Store files under an order and participant-scoped path.
- Generate short-lived signed URLs.
- Validate file type, size, and ownership.
- Scan or restrict potentially dangerous file types.

### Completion criteria

- A seller can submit work.
- A buyer can accept or request a revision.
- A seller cannot submit after cancellation or completion.
- Files are visible only to order participants and authorized administrators.
- Delivery deadlines are calculated from the paid order, not the browser clock.

## Phase 4: Reviews and service ratings

### Objectives

Replace profile-only ratings with verified marketplace reviews.

### Database

Create:

- `marketplace_reviews`
- `marketplace_review_replies`
- `marketplace_review_reports`

### Features

- Buyer rates a completed order.
- Buyer writes a review.
- Review is linked to the buyer, seller, service, and order.
- Review shows a verified-order badge.
- Seller can reply once.
- Buyer can edit within a limited period.
- Admin can hide or restore reviews.
- Public service rating and review count are calculated from valid reviews.
- Freelancer profile rating is calculated separately from service rating if desired.
- Review breakdown shows one-to-five-star distribution.

### Rules

- Only the buyer of a completed order can review it.
- A cancelled, refunded, or disputed order cannot automatically create a public review.
- One order can create only one review.
- Deleted or hidden reviews must not affect public rating calculations.

### Completion criteria

- A completed order generates a review invitation.
- Duplicate reviews are blocked by a database constraint.
- Reviews appear on service and freelancer pages.
- Rating calculations are consistent across browse cards and detail pages.

## Phase 5: Custom offers

### Objectives

Allow freelancers to negotiate and sell work that does not fit a fixed service package.

### Database

Create:

- `marketplace_custom_offers`
- `marketplace_custom_offer_events`

Suggested offer statuses:

```text
draft
sent
accepted
rejected
expired
cancelled
converted_to_order
```

### Features

- Seller creates an offer from a conversation.
- Offer contains title, scope, price, currency, delivery time, and revisions.
- Offer has an expiry date.
- Buyer accepts, rejects, or requests changes.
- Seller can revise an offer.
- Accepted offers create real marketplace orders.
- The order stores an immutable copy of the accepted offer.

### Completion criteria

- An offer cannot be accepted after expiry.
- An accepted offer cannot be edited.
- One offer cannot create multiple orders.
- All offer actions appear in the conversation and audit history.

## Phase 6: Buyer and freelancer dashboards

### Buyer dashboard

- Active orders.
- Orders awaiting payment.
- Orders awaiting requirements.
- Orders in progress.
- Delivered orders.
- Revision requests.
- Completed orders.
- Cancelled and refunded orders.
- Favourites.
- Spending history.
- Receipts.

### Freelancer dashboard

- New orders.
- Orders awaiting acceptance.
- Active work.
- Upcoming deadlines.
- Delivery and revision queue.
- Completed orders.
- Earnings.
- Pending balance.
- Cleared balance.
- Service performance.
- Response rate.
- Average response time.

### Completion criteria

- Users can manage all marketplace work without relying on chat search.
- Dashboard counts match database records.
- Every dashboard action respects the user role and order ownership.

## Phase 7: Cancellations, disputes, and refunds

### Database

Create:

- `marketplace_disputes`
- `marketplace_dispute_messages`
- `marketplace_dispute_evidence`
- `marketplace_refund_events`

### Features

- Buyer cancellation request.
- Seller cancellation request.
- Mutual cancellation.
- Late-delivery cancellation.
- Buyer dispute.
- Seller dispute response.
- Evidence upload.
- Admin resolution.
- Full refund.
- Partial refund.
- Refund to marketplace balance or original payment method.
- Commission reversal.
- Chargeback record.

### Completion criteria

- Every cancellation has a reason.
- A dispute preserves messages, deliveries, files, and status history.
- Administrators can resolve disputes without editing raw database records.
- Refunds cannot be issued twice.
- Balance adjustments are ledger entries, not destructive updates.

## Phase 8: Freelancer profiles and trust

### Features

- Public freelancer profile URL.
- Professional headline.
- Biography.
- Skills.
- Languages.
- Portfolio projects.
- Certifications.
- Availability status.
- Time zone.
- Response time.
- Completed order count.
- Verified identity badge.
- Verified skills badge.
- Seller level.
- Warning, suspension, and moderation status.

Suggested levels:

```text
New Seller
Rising Seller
Top Rated
Expert Seller
```

Levels should be calculated from verified marketplace behavior such as completed orders, rating, response time, cancellation rate, and earnings—not manually entered profile data.

## Phase 9: Search and discovery

### Features

- Full-text service search.
- Search by skill and keyword.
- Search by freelancer name.
- Category and subcategory navigation.
- Price range filtering.
- Delivery-speed filtering.
- Rating filtering.
- Seller-level filtering.
- Location and time-zone filtering.
- Availability filtering.
- Trending services.
- Recently viewed services.
- Recommended services.
- Related services.
- Pagination or infinite scrolling.
- SEO-friendly public service pages.
- Shareable service links.

### Technical work

- Add database indexes for common filters.
- Add search ranking.
- Avoid loading the entire marketplace into the browser.
- Add pagination to public service RPCs.
- Track impressions, views, saves, messages, and orders.

### Implementation notes

The local implementation includes indexed full-text matching and server-side filters, paginated search URLs, deduplicated impression/view/save/message/order events, trending and recently viewed feeds, personalized and related-service RPCs, interactive service deep links, canonical share URLs, crawler-readable Vercel service pages, and a public sitemap. Apply `202612020001_marketplace_search_discovery.sql`, `202612020002_marketplace_notifications.sql`, and `202612020003_marketplace_discovery_analytics.sql` in order before enabling the discovery UI in production. Vercel must have `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or their `VITE_` equivalents); `APP_URL` is optional and defaults to `https://connectfy.tech`. Live database behavior and deployed crawler output still require verification after migration/deployment.

### Completion criteria

- Search results remain fast with thousands of services.
- Search results can be shared through URLs.
- Ranking is explainable and does not hide new freelancers permanently.
- Public service pages expose canonical metadata, structured data, and shareable interactive links.
- Impressions and engagement analytics feed discovery without exposing raw event data to clients.

## Phase 10: Notifications

### Events

- New message.
- New order.
- Payment confirmed.
- Order accepted.
- Requirements submitted.
- Delivery submitted.
- Revision requested.
- Deadline approaching.
- Order completed.
- Cancellation requested.
- Refund completed.
- New review.
- Custom offer received.
- Payout completed.

### Channels

- In-app notifications.
- Email notifications.
- Optional SMS or WhatsApp notifications.

### Technical work

- Create a notification table.
- Add notification preferences.
- Add an email outbox.
- Make email delivery retryable and idempotent.
- Add unread counts.

### Implementation notes

The Phase 10 migration reuses the existing persisted, realtime `notifications` table and adds per-user in-app/email preferences, marketplace entity links, deduplication keys, and a service-role-only retryable email outbox. Database triggers enqueue notifications for marketplace messages, paid orders, payment confirmation, order acceptance, requirement updates, deliveries, revisions, cancellations, refunds, reviews, custom offers, and completed payouts. The backend schedules deadline reminders and sends queued email only when `MARKETPLACE_NOTIFICATION_EMAIL_AUTOMATION_ENABLED=true` and a supported email provider is configured. SMS/WhatsApp notifications remain future work.

## Phase 11: Earnings and payouts

### Features

- Seller earnings ledger.
- Pending balance.
- Cleared balance.
- Platform fee breakdown.
- Refund deductions.
- Withdrawal requests.
- Payout status.
- Payout history.
- Seller receipts and statements.
- Tax and identity information.
- Currency conversion records.

### Rules

- Earnings become withdrawable only after the order clears.
- Refunds and disputes reserve the affected balance.
- Payout creation is server-only.
- Every payout is linked to ledger entries.
- Provider callbacks are idempotent.

### Current implementation status

The seller earnings ledger records paid-order earnings as pending, moves them to cleared when an order is completed, reserves funds for disputes and cancellations, and records the seller's proportional share of refunds. Balance summaries and recent ledger activity are grouped by the order's original currency; no currency conversion is performed. Sellers can generate date-range statements with opening/closing balances, export them as CSV, and print an earnings receipt for an order.

Marketplace withdrawals, payout history, tax collection, and conversion records remain deferred until payout requirements are provided. Existing marketplace checkout currently processes KES through the existing M-Pesa payment flow; accepting international currencies for settlement and international payout methods are not part of this delivery.

## Phase 12: Administration and moderation

### Admin tools

- Service approval and rejection.
- Service reports.
- User verification.
- User suspension.
- Order search.
- Payment search.
- Refund management.
- Dispute resolution.
- Review moderation.
- File moderation.
- Fee configuration.
- Category management.
- Seller-level overrides with audit logs.
- Marketplace analytics.

### Audit requirements

Record:

- Actor.
- Action.
- Target type and ID.
- Previous value.
- New value.
- Reason.
- Timestamp.

### Current implementation status

The local implementation now covers the Phase 12 workflows: audited review and service-report moderation; service approval/rejection; seller identity/skills verification, warnings, suspensions, and level overrides; order/payment search; audited dispute resolutions with cumulative refund caps; private delivery-file moderation; audited fee and category controls; and aggregate discovery/marketplace analytics. Existing published services remain live until edited, while new listings and edits to approved listings wait for approval. Category selection is database-backed, and suspended sellers are hidden from public discovery and blocked from creating new orders. Super Admin decisions require a reason and are recorded with actor, action, target, previous/new values, and timestamp.

Phase 12 is not production-complete until the migration is applied. The new operations migration is `202612030005_marketplace_admin_operations.sql`; the project owner confirmed it was applied successfully to Supabase, so Phase 12 is complete. Refund decisions update marketplace refund/accounting records; external TinyPesa refund settlement is not automated. Smoke-test the Super Admin flows and role/RLS behavior if that has not already been done.

## Phase 13: Advanced marketplace features

Build these after the core order lifecycle is stable:

- Subscriptions.
- Milestone orders.
- Hourly contracts.
- Buyer project briefs.
- Seller availability calendar.
- Promotional discounts.
- Featured services.
- Seller analytics.
- Buyer analytics.
- Referral programs.
- Mobile push notifications.
- Personalized recommendations.
- Marketplace advertising.

### Current implementation status

The view-only seller availability calendar is implemented locally: sellers can configure one weekly time window per weekday and list upcoming full days off; buyers see it on service details without booking or reservation behavior. Seller and buyer analytics are also implemented locally, with private 7/30/90-day metrics and top-service activity. Seller-enabled weekly/monthly subscriptions use manual M-Pesa renewal, locked package prices, cancellation at the end of the paid period, and a 7-day window to create renewals. Milestone and hourly contracts let buyers fund milestones one at a time through normal orders, while seller time entries require buyer approval before a one-time invoice is created. Buyer briefs are implemented locally: clients publish KES-budgeted briefs, freelancers submit proposals and message buyers, and accepting a proposal creates a standard unpaid KES marketplace order. The project owner confirmed migrations `202612030006` through `202612030010` have been applied to Supabase. Personalized recommendations are already covered by Phase 9. Phase 13 remains in progress; discounts, featured services, marketplace-specific referrals, push notifications, and advertising remain future work.

## Recommended first vertical slice

Implement this complete flow before starting advanced features:

```text
Buyer opens a service
  -> selects a package
  -> pays
  -> order becomes paid
  -> seller sees the order
  -> seller submits delivery
  -> buyer accepts delivery
  -> seller receives cleared earnings
  -> buyer leaves a review
```

## Suggested working rhythm

For each feature:

1. Create the migration.
2. Add RLS policies and database constraints.
3. Add the service-layer functions.
4. Add buyer UI.
5. Add seller UI.
6. Add administrator controls if required.
7. Add regression tests.
8. Run `npm run lint` and `npm run build`.
9. Test with separate buyer and freelancer accounts.
10. Only then begin the next feature.

## Definition of marketplace MVP

The marketplace MVP is complete when:

- A freelancer can publish a service.
- A buyer can discover and save a service.
- A buyer can message a freelancer.
- A buyer can pay for a service.
- A real order is created after payment.
- The freelancer can accept and work on the order.
- The freelancer can deliver files.
- The buyer can request revisions or accept delivery.
- The order can be cancelled or refunded safely.
- Seller earnings are recorded and paid out.
- The buyer can leave a verified review.
- Admins can resolve disputes and moderate activity.
- All sensitive actions are protected by database policies and audit records.

## Priority summary

### Must build first

1. Codebase stabilization.
2. Real order model.
3. Payments and fees.
4. Delivery and revisions.
5. Reviews.

### Build next

6. Custom offers.
7. Dashboards.
8. Cancellations and disputes.
9. Earnings and payouts.
10. Notifications.

### Build later

11. Freelancer levels and verification.
12. Advanced search and recommendations.
13. Subscriptions.
14. Milestones.
15. Advertising and advanced analytics.
