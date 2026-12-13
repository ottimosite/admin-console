# Ottimo Admin Console

UI package for Ottimo's authenticated administrative workflows.

## Integration

- Consumed by the existing Ottimo React application at `/app/admin`.
- Uses the host application's authenticated session; it does not introduce another login system.
- Calls same-origin Netlify Functions. Server-side administrator role checks remain authoritative for every privileged action.
- Contains no API keys, service-role credentials, customer records, reports, or payment secrets.

## Scope

This repository owns the administrator interface. Netlify Functions and Supabase remain responsible for authorization, request state, audit jobs, report storage, and activity history.

The repository is a source package, not a separately hosted admin website.