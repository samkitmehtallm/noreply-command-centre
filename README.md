# NOREPLY command centre
Static page in `public/`, serverless endpoints in `api/`.
Environment variables (set in Vercel, never commit): SHOPIFY_STORE (noreplystore.in), SHOPIFY_TOKEN (Admin API token, read_orders).
Costs and rates are stored in a Vercel Blob store connected to the project; `seed.json` is the starting data.
