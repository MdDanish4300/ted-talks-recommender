# TEDWise Talk Finder

Build the complete TEDWise Personalized TED Talks Discovery Platform frontend web application according to the attached specification document, implementing all 5 pages (Homepage, Explore, Recommendations, My Interests, and About), rich mock data, local interaction states, responsive editorial design system with TED-inspired red accents, and dark mode support.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5c9b2099-870b-4181-a66c-a5455bb7e0c8).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Commits to the repository's connected branch sync back to Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Production build

Set `VITE_TEDWISE_API_URL` to the public backend origin when building a production frontend.
The current Vite/Nitro configuration builds a `cloudflare-module` server worker and emits the
site assets and worker under `.output/`; it is not a static-only `dist` build. `npm run build`
creates the deployable output, and `npx vite preview` serves a local preview of that output.
The generated worker configuration is in `.output/server/wrangler.json`. A Cloudflare account,
deployment secrets, and any provider-specific bindings still need to be configured before
external deployment. If the frontend and API use different origins, configure the exact
frontend origin in the backend's `TEDWISE_CORS_ORIGINS` allowlist.
