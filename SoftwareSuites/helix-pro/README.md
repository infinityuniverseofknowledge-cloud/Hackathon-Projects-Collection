# HELIX PRO (experimental)

> Experimental bioinformatics prototype. Not clinically validated and not intended for production deployment, diagnosis, treatment decisions, or regulated laboratory workflows. Algorithm references are not evidence of implementation correctness or suitability.

This repository contains application, sequence-analysis, authentication, and billing scaffolding. It does not establish scientific validation, security review, privacy compliance, operational readiness, or an approved release. No live deployment, pricing, or service terms are authorized by this repository. The pricing page is a preview with disabled buttons; the server-side checkout endpoint remains reachable and has not been verified.

## Scope and current limitations

- Algorithms and source references are included for experimentation; results have not been independently validated against a comprehensive trusted reference suite.
- Authentication and Stripe integration are code scaffolding and have not received a security or operational audit.
- The included tests cover selected cases only. Passing a focused test does not establish scientific or clinical validity.
- Do not submit patient, genomic, or other sensitive data. Do not use results for diagnosis or real laboratory decisions.

## Quick start for isolated local testing

From the repository root:

    cd SoftwareSuites/helix-pro
    npm install
    cp .env.example .env.local
    npm run dev

Use only isolated test credentials and test data. The checked-in `.env.example` is intentionally blank. Do not commit `.env.local`, secrets, production credentials, or real personal/health data. Database schema commands are deliberately not part of this quick start; consult `docs/DEPLOY.md` before using any external service.

Visit http://localhost:3000

## Architecture

    app/         Next.js 14 App Router (pages + API)
    components/  UI primitives + workbench + visualizers
    lib/bio/     Sequence-analysis implementations
    lib/supabase Auth + DB clients
    lib/stripe   Billing integration scaffolding
    supabase/    Migrations + RLS policies
    tests/       Vitest and dependency-free Node tests

## Algorithm references (not validation)

The table records the methods or data sources named by the implementation. Citations are attribution, not independent verification of the code, parameterization, output quality, or suitability for a scientific use case.

| Module      | Implementation label     | Reference                  |
|-------------|--------------------------|----------------------------|
| Alignment   | Gotoh affine gap        | Gotoh 1982                 |
| Alignment   | Smith-Waterman          | Smith & Waterman 1981      |
| Scoring     | BLOSUM62 (24x24)        | Henikoff & Henikoff 1992   |
| CRISPR      | Doench 2014 on-target   | Doench et al.              |
| CRISPR      | CFD off-target          | Doench et al. 2016         |
| Primers     | SantaLucia 1998 Tm      | SantaLucia 1998            |
| Translation | 6 genetic codes + ORF   | NCBI                       |
| Structure   | Dihedral angles (IUPAC) | IUPAC convention           |
| Restriction | 30 enzymes              | REBASE                     |

The FASTQ parser's narrower supported profile and known exclusions are documented in [`docs/FASTQ-SUPPORT.md`](docs/FASTQ-SUPPORT.md).

## Illustrative pricing (unapproved; not an offer)

Values below are unverified examples from the prototype, not active prices, an offer, or a commitment to provide a service. Compliance, service levels, and enterprise terms have not been established.

| Plan       | Example value | Features shown in prototype               |
|------------|---------------|--------------------------------------------|
| Free       | 0             | 100 API calls/mo, browser tools             |
| Pro        | 29/mo         | Unlimited API, save projects, PDF/SVG export|
| Team       | 99/mo         | 5 seats, shared projects, SSO, audit log    |
| Enterprise | Unspecified   | No compliance or SLA status established     |

## Testing

Focused dependency-free FASTQ tests can be run with:

    node --test tests/embedded-fastq.test.cjs tests/fastq-parity.test.cjs
    node --test tests/safety-scope.test.cjs

The broader package scripts require the declared development dependencies and have not all been run in every environment. A passing test suite is not biological, clinical, security, or production validation.

## License

Dual: MIT for academic/open-source, Commercial for SaaS. See LICENSE.
