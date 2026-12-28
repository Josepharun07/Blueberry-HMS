# In-repo guest UI

Local Vite app on http://localhost:5174 for trying public availability, quotes, and reservation requests against this repository's API.

It is **not** the hosted guest website. Production guests use https://blueberryhillsmunnar.in from [bbh-public-site](https://github.com/Josepharun07/bbh-public-site). The Vercel staff deployment does not serve this package.

```bash
cp .env.example .env
# VITE_API_URL=http://localhost:4000
pnpm --filter @blueberry/guest-web dev
```

See the [repository README](../../README.md).
