# personalized-ted-talks-recommender
Infosys Springboard project: Personalized TED Talks Recommendation System Using Machine Learning

## TEDWise application

This repository includes a TED talk discovery frontend and a FastAPI backend for catalog
search, talk details, and TF-IDF recommendations. The backend uses the checked-in processed
catalog, recommendation artifacts, and pinned catalog manifest. See [backend/README.md](backend/README.md)
for backend configuration and [frontend/README.md](frontend/README.md) for frontend setup.

From the repository root, start the frontend with:

```sh
cd frontend
npm install
npm run dev
```

The API requires a PostgreSQL database; follow the migration and catalog import steps in the
backend README before using catalog routes.

## Data and licensing

The MIT license in [LICENSE](LICENSE) covers this project's software. It does not replace or
extend the terms for third-party TED content included in the datasets. TED's published terms
apply to talk transcripts and other TED content; review the [TED Talks Usage Policy](https://www.ted.com/about/our-organization/our-policies-terms/ted-talks-usage-policy)
and [TED Terms of Use](https://www.ted.com/about/our-organization/our-policies-terms/ted-com-terms-of-use).
The image mapping and thumbnail documentation records the known reuse limitations for TED
image URLs.
