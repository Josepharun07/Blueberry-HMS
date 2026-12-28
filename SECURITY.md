# Security policy

This project is a trial / coursework hotel management system. It is not PCI certified and it does not process card payments.

## How to report

Do **not** open a public GitHub issue for a vulnerability, and do not paste secrets, passwords, session cookies, or `.env` values into chat, email, or a pull request.

1. Use GitHub's private vulnerability reporting on [Josepharun07/Blueberry-HMS](https://github.com/Josepharun07/Blueberry-HMS/security/advisories/new) if it is available.
2. Otherwise contact the repository owner through a private GitHub message and wait for a reply before sharing details.

Include the affected URL or path, what you expected, what happened, and a minimal reproduction. Redact tokens and personal data.

## Please do not

- Attempt to extract guest, staff, or payment data from https://app.blueberryhillsmunnar.in or https://blueberryhillsmunnar.in
- Run destructive tests against the hosted database
- Commit `.env`, Vercel secrets, or `SUPABASE_SECRET_KEY`

## Scope

In scope: this repository, the hosted stay desk at https://app.blueberryhillsmunnar.in, and the API it serves under `/api/v1`.

The public website at https://blueberryhillsmunnar.in is a separate repository ([bbh-public-site](https://github.com/Josepharun07/bbh-public-site)). Report issues that live there against that project.

## Known limits

The README lists controls that are implemented and controls that are not (hosted card fields, MFA, WAF, SIEM, a production secret manager). Those missing controls are not vulnerabilities by themselves; a report is still welcome if a missing control lets you reach data you should not see.
