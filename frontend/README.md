# TEDWise – Frontend

TEDWise is an ML-powered TED Talks discovery and recommendation platform. This repository contains the frontend application, built to provide an interactive and responsive experience for exploring TED Talks and discovering relevant content.

The frontend was developed using **React, TypeScript, Vite, and Tailwind CSS**, with an editorial design system inspired by TED's visual identity.

## Live Application

Explore TEDWise:

https://ted-talks-recommender.vercel.app/

## Features

- **Homepage:** An engaging landing page for TED Talks discovery.
- **Explore:** Browse and discover TED Talks.
- **Recommendations:** Explore recommended TED Talks.
- **My Interests:** Interface for managing interests.
- **About:** Information about the TEDWise platform.
- **Dark Mode:** Light and dark theme support.
- **Responsive Design:** Layout optimized for different screen sizes.
- **Interactive UI:** Local interaction states and rich mock data.

*Note: Some frontend interactions use mock data and local state. Actual recommendation functionality depends on backend integration.*

## Technology Stack

| Technology | Purpose |
|---|---|
| React | UI development |
| TypeScript | Type-safe JavaScript |
| Vite | Development server and build tooling |
| Tailwind CSS | Styling and responsive layouts |
| Lucide React | Icons |
| npm | Package management |

## Project Structure

```text
frontend/
│
├── .lovable/              # Lovable project configuration
├── public/                # Static assets
├── src/                   # Application source code
├── .env.example           # Environment variable example
├── .gitignore
├── package.json           # Dependencies and scripts
├── package-lock.json      # npm dependency lockfile
├── bun.lock               # Bun lockfile
├── bunfig.toml            # Bun configuration
├── components.json        # UI component configuration
├── eslint.config.js       # ESLint configuration
├── tsconfig.json          # TypeScript configuration
├── vite.config.ts         # Vite configuration
└── vitest.config.ts       # Vitest configuration
```

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/MdDanish4300/ted-talks-recommender.git
```

### 2. Navigate to the Frontend Directory

```bash
cd ted-talks-recommender/frontend
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

## Environment Configuration

For production builds, configure the backend API URL using the following environment variable:

```env
VITE_TEDWISE_API_URL=your_backend_api_url
```

Use the `.env.example` file as a reference when configuring environment variables.

Do not commit private credentials or secrets to GitHub.

## Production Build

Generate the production build:

```bash
npm run build
```

The project uses a Cloudflare-compatible worker build configuration. The generated deployment output is available in the `.output/` directory.

### Preview the Production Build

```bash
npx vite preview
```

The preview server allows you to test the generated production output locally.

### Deployment Notes

The current build configuration targets a Cloudflare-compatible worker environment rather than a static-only Vite deployment.

Before deploying, configure:

- A Cloudflare account.
- Required deployment secrets.
- Provider-specific bindings, if applicable.
- The public backend API URL.
- Backend CORS settings to allow the frontend origin.

The backend should configure `TEDWISE_CORS_ORIGINS` with the exact frontend origin when frontend and backend are hosted on different domains.

## Development

The frontend was initially created using [Lovable](https://lovable.dev).

You can continue development through the [TEDWise Lovable project](https://lovable.dev/projects/5c9b2099-870b-4181-a66c-a5455bb7e0c8).

Changes committed to the connected repository branch can synchronize with Lovable.

## Related Repository

**Main Project Repository:**  
https://github.com/MdDanish4300/ted-talks-recommender

## Author

**Md Danish**

BCA Student | Machine Learning & Software Development Enthusiast

- GitHub: https://github.com/MdDanish4300
- LinkedIn: https://www.linkedin.com/in/md-danish-7b4881322

## License

This project is licensed under the MIT License. Refer to the main repository's `LICENSE` file for details.
