# Isolated test setup (not production deployment)

HELIX PRO is an experimental prototype. This guide does not establish production readiness, scientific or clinical validation, security/privacy compliance, or approval to publish or deploy. Do not use patient data, real genomic data, production credentials, or live payment configuration. No external project or deployment has been changed by this repository update.

## Billing safety boundary

The pricing-page buttons are disabled, but `app/api/stripe/checkout` remains directly reachable and can create a checkout session when a user is authenticated and valid Stripe price IDs are configured. The webhook currently logs database-update errors and still returns `received`. Neither path has been verified end to end here. Do not configure live billing or deploy these routes until they receive isolated test-mode, security, and failure-path review.

## 1. Environment variables

From this directory, copy the checked-in blank template:

    cp .env.example .env.local

Fill values only from isolated test projects. Keep `.env.local` private and untracked. Never commit service-role keys, Stripe secrets, or production credentials. See `../README.md` for the limited local quick start.

## 2. Supabase test project

If testing database migrations, create a separate disposable Supabase project, inspect each migration and its RLS policies, and verify the project reference before linking. The command below writes schema changes to the linked remote project; do not run it against production or a project containing personal/health data.

    npx supabase link --project-ref <isolated-test-ref>
    npx supabase db push

This repository does not verify that the schema, access policies, or application security are production-safe.

## 3. Stripe test mode only

The example plan labels, amounts, and price-ID variables in this prototype are unapproved placeholders, not an offer or financial commitment. Do not create products or configure live prices from this document. If separately authorized to test the integration, use Stripe test mode and test credentials only; never put live secrets in `.env.local` or in Git.

The webhook implementation and entitlement handling have not been security- or reliability-reviewed. A test-mode integration is not evidence of safe production billing.

## 4. Hosting

No live or public deployment is approved by this guide. Do not deploy this prototype until the scientific, security, privacy, legal, operational, and commercial reviews are complete and publication is separately authorized. A Vercel account, successful build, or hosted page would not establish those reviews.

## 5. Compliance and sensitive data

No HIPAA, SOC 2, privacy, or other compliance status is established by this code. A cloud provider's certifications or a possible business associate agreement would not, by themselves, establish application compliance. Do not process PHI or other sensitive personal/genomic data with this prototype. Independent technical, legal, and privacy review is required before any regulated use.

## Local development

    npm run dev

The full Vitest suite and TypeScript typecheck require the declared development dependencies. They were not run as part of the documentation-only validation described in the evolution checkpoint.
