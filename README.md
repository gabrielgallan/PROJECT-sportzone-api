# Features

## Identity

* [x] It should be able to register a new account
* [x] It should be able to authenticate with email and password
* [x] It should be able to authenticate with GitHub
* [x] It should be able to authenticate with Google
* [x] It should be able to request a password recovery code
* [x] It should be able to reset a password using a recovery code
* [x] It should be able to get the authenticated user profile
* [ ] It should be able to update profile
* [x] It should be able to create an organization
* [x] It should be able to list user organizations (pagination)
* [x] It should be able to list pending invitations (pagination)
* [x] It should be able to accept an invitation
* [x] It should be able to decline an invitation

**As Owner**

* [x] It should be able to invite a new member
* [x] It should be able to list organization members (pagination)
* [x] It should be able to update a member role
* [x] It should be able to transfer organization ownership
* [x] It should be able to update a organization profile
* [x] It should be able to remove a member from the organization

## Notifications

* [x] It should be able to list user notifications (pagination)
* [x] It should be able to mark a notification as read
* [x] It should be able to mark all notifications as read

## Core

**As Customer**

* [x] It should be able to search courts (filters: name, address)
* [x] It should be able to search nearby courts
* [x] It should be able to get court availability time slots by date

* [x] It should be able to create a booking
* [x] It should be able to cancel a booking
* [x] It should be able to complete a booking
* [x] It should be able to confirm a booking without payment (MVP)
* [x] It should be able to list user bookings (filters: courtName, status, createdAt)
* [x] It should be able to get booking details

* [x] It should be able to get court details
* [x] It should be able to list court reviews
* [x] It should be able to review a court

**As Organization**

* [x] It should be able to get org details (courts count, members count)
* [x] It should be able to cancel a booking and refund payment
* [x] It should be able to list organization courts
* [x] It should be able to list organization bookings
* [x] It should be able to create courts
* [x] It should be able to edit courts

## TO FIX
* [x] Booking Subdomain errors handler
* [ ] Booking Subdomain test search by location feature
* [x] Booking Subdomain implement edit-court use-case

* Implement filter on lists:
* [ ] List courts
    - sports

* [ ] List user bookings
    - status
    - date range

* [ ] List organization courts
    - name
    - status

* [ ] List organization members
    - name
    - email
    - role

* [ ] List organization bookings
    - date range
    - status


## MVP backend — stage 01

The source of truth for the delivered scope, contracts, validation and remaining UI limitations is `../mvp/plans/01-backend-essencial.md`. The filter checklist above is historical; implemented filters are defined by the current OpenAPI schemas.

- New bookings are confirmed without payment. Existing pending reservations retain their expiration.
- Customer cancellation is allowed before start; organization owner cancellation before end. Owners complete confirmed bookings after end.
- Owners and organization members can read operational data; court/booking management is owner-only. Identity permissions remain unchanged.
- Scheduling uses America/Sao_Paulo, one-hour slots, a 1-hour minimum advance, 90 calendar days maximum and one active booking per customer/day.
- Court editing is partial; omitted fields are preserved. Opening-hour changes require all three fields. Pausing courts preserves reservations and their original prices.

Apply migrations explicitly to the intended database using `pnpm exec prisma migrate deploy`; provision the idempotent sports catalog with `pnpm exec prisma db seed`. No application database migration is performed automatically by this change.

Run `pnpm test:unit`. For HTTP/database tests, set `TEST_DATABASE_URL` to a disposable PostgreSQL database ending in `_test` and run `pnpm test:e2e`; never point it at the application database. Tests migrate that database and retain fixtures until the disposable database/container is removed.

Run `pnpm export:openapi` from api and `pnpm generate:api` from web to update the frontend contract. API build uses `pnpm build`, and `pnpm start` runs the ESM output.
