# AskLit frontend hosting

The duplicate `asklit-chat` Fly app was retired on December 3, 2026. Its former
`asklit-chat.fly.dev` URLs are no longer available, and its Fly deployment
configuration has been removed.

CourtFormsOnline serves the AskLit components through its existing static
hosting. They call `https://asklit.suffolklitlab.org` directly; no separate chat
VM is required. Existing CourtFormsOnline hosting, DNS, and embedded assistants
are unchanged. Studio also provides its own published chat pages.

The generic static-export Dockerfile remains available for other hosting needs.
See `docs/asklit-integration.md` for the direct integration and the AskLit
repository's `docs/fly-hosted-deployment.md` for backend operations.
