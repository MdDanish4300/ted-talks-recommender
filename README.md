# TEDWise – TED Talks Recommendation Platform

### Discover ideas worth spreading. Get recommendations worth watching.

TEDWise is a machine learning-powered TED Talk discovery and recommendation platform designed to help users explore talks and discover relevant content through textual analysis, topic tags, and audience rating features.

Built as part of the Infosys Springboard Virtual Internship 7.0, the project combines machine learning techniques with a modern web application to make TED Talk discovery more accessible and engaging.

---

## 🌐 Live Application

Explore TEDWise:

**[Launch TEDWise →](https://ted-talks-recommender.vercel.app/)**

Discover TED Talks through an interactive web application powered by machine learning-based recommendations.

## 📸 Project Preview

### Homepage

![TEDWise Homepage](screenshots/01-homepage-hero.webp)

## ✨ Key Features

- **TED Talk Discovery:** Explore a catalog of TED Talks across diverse topics.
- **Search and Browse:** Find talks using available catalog information.
- **Talk Details:** Access individual TED Talk information.
- **Content-Based Recommendations:** Discover similar talks using TF-IDF text similarity.
- **Tag-Based Recommendations:** Find related talks through topic tags.
- **Multi-Feature Recommendation:** Experiment with combined textual, tag, and audience rating similarities.
- **Interactive Web Interface:** Explore TED Talks through a React-based frontend.

## Project Overview

TED hosts thousands of talks covering diverse topics such as technology, science, education, psychology, and business.

This project aims to develop a recommendation system that helps users discover relevant TED Talks by analyzing talk metadata, transcripts, tags, and aggregate audience ratings.

The system explores content-based filtering and multi-feature similarity techniques to generate relevant recommendations.

## TEDWise Application

This repository also includes TEDWise, an interactive TED Talk discovery application built with a React frontend and FastAPI backend.

The application supports:
- TED Talk catalog browsing and search.
- Individual TED Talk details.
- TF-IDF-based recommendations.

The backend uses the processed catalog, recommendation artifacts, and pinned catalog manifest.

### Frontend Setup

From the repository root:

```bash
cd frontend
npm install
npm run dev
```

### Backend and Database

The backend is built using FastAPI and requires PostgreSQL for database operations.

Follow the backend configuration, database migration, and catalog import instructions before using the catalog API endpoints.

## Project Objectives

- Collect and analyze TED Talks metadata and transcripts.
- Perform exploratory data analysis and data preprocessing.
- Extract meaningful features from transcripts and tags.
- Develop content-based recommendation approaches.
- Incorporate aggregate audience rating features.
- Evaluate recommendation approaches using ranking metrics.
- Develop an interactive recommendation application.

## 🛠️ Technologies Used

| Category | Technologies |
|---|---|
| **Programming Language** | Python |
| **Machine Learning** | Scikit-learn, TF-IDF, NumPy, Pandas |
| **Data Visualization** | Matplotlib, Seaborn |
| **Backend** | FastAPI, Python |
| **Frontend** | React, TypeScript, Vite |
| **Database** | PostgreSQL |
| **Development Tools** | Jupyter Notebook, Git, GitHub |

## 🏗️ System Architecture

TEDWise follows a client-server architecture in which the React frontend communicates with a FastAPI backend. The backend handles application requests, interacts with PostgreSQL, and uses machine learning components to generate TED Talk recommendations.

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[FastAPI Backend]

    C --> D[PostgreSQL Database]
    C --> E[Recommendation Engine]

    E --> F[TF-IDF Vectorizer]
    E --> G[Tag-Based Similarity]
    E --> H[Recommendation Results]

    D --> C
    H --> C
    C --> B
    B --> A
```


## Project Structure

```text
personalized-ted-talks-recommender/
│
├── data/
│   ├── raw/                       # Original datasets (not tracked)
│   └── processed/                 # Processed datasets (not tracked)
│
├── notebooks/
│   ├── 01_data_collection_and_eda.ipynb
│   ├── 02_feature_engineering_vectorization.ipynb
│   ├── 03_recommendation_engine.ipynb
│   └── 04_evaluation_metrics.ipynb
│
├── documentation/
│   ├── Module_3_Feature_Engineering.md
│   ├── MODULE_4_RECOMMENDATION_ENGINE.md
│   └── MODULE_5_EVALUATION_METRICS.md
│
├── models/
│   └── recommender_config.json
│
├── reports/
│   ├── data_quality_summary.md
│   ├── final_model_selection.json
│   ├── recommendation_evaluation_results.csv
│   ├── recommendation_model_comparison.png
│   └── figures/
│
├── src/
├── requirements.txt
├── .gitignore
├── LICENSE
└── README.md
```

## Implementation Progress

### Module 1: Data Collection and Exploratory Data Analysis

- Collected TED Talks metadata and transcript datasets.
- Examined dataset structure and data quality.
- Identified missing values and duplicate records.
- Performed exploratory data analysis.
- Generated visualizations to understand dataset characteristics.

### Module 2: Data Preprocessing

- Cleaned and prepared the datasets.
- Handled missing values and duplicate records.
- Prepared textual data for feature extraction.
- Created processed datasets for subsequent machine learning tasks.

### Module 3: Feature Engineering and Vectorization

- Applied TF-IDF vectorization to combined textual features.
- Converted TED Talk tags into numerical representations.
- Generated TF-IDF and tag feature matrices.
- Computed similarity matrices.
- Implemented a weighted similarity approach.

**Baseline similarity weights:**

- TF-IDF: 70%
- Tags: 30%

### Module 4: Recommendation Engine Implementation

Implemented multiple recommendation approaches:

**1. Content-Based Recommendations**

- TF-IDF-based recommendations.
- Tag-based recommendations.
- Combined similarity recommendations.

**2. Audience Rating Features**

- Parsed aggregate audience ratings into 14 numerical categories.
- Created a rating matrix of shape (2550 × 14).
- Generated a normalized rating matrix.
- Computed rating-based similarity.

**3. Experimental Multi-Feature Recommendation**

| Feature | Weight |
|---|---:|
| TF-IDF similarity | 60% |
| Tag similarity | 25% |
| Audience rating similarity | 15% |

**4. Model Training and Testing**

- Implemented an 80:20 training/testing split.
- Training dataset: 2,040 TED Talks.
- Testing dataset: 510 TED Talks.
- Trained a TF-IDF vectorizer using training data.
- Tested recommendations on an unseen TED Talk.
- Saved and verified the trained vectorizer and model configuration.

**Important limitation:**

Traditional collaborative filtering using matrix factorization was not implemented because the available dataset does not contain individual user IDs or user-interaction records.

### Module 5: Evaluation Metrics and Model Selection

Implemented offline recommendation evaluation using:

- Precision@K
- Recall@K
- Normalized Discounted Cumulative Gain (NDCG@K)
- Mean Average Precision (MAP@K)

Evaluated four recommendation approaches across the complete catalog of 2,550 TED Talks.

**Evaluation Results (K = 5)**

| Model | Precision@5 | Recall@5 | NDCG@5 | MAP@5 |
|---|---:|---:|---:|---:|
| TF-IDF | 0.4394 | 0.3685 | 0.4931 | 0.3693 |
| Tag-Based | 0.1289 | 0.1098 | 0.1447 | 0.0839 |
| Combined | 0.3688 | 0.3110 | 0.4208 | 0.3030 |
| Experimental | 0.3723 | 0.3143 | 0.4230 | 0.3036 |

**Final Model Selection:**

TF-IDF achieved the strongest performance across all four evaluation metrics and was selected as the best-performing recommendation approach.

**Evaluation limitation:**

The evaluation uses TED's `related_talks` metadata as proxy relevance labels. These results represent agreement with existing related-talk associations and should not be interpreted as measured user satisfaction or actual personalized user preferences.

## Documentation

Detailed technical documentation for the completed project modules:

- [Module 3: Feature Engineering and Vectorization](documentation/Module_3_Feature_Engineering.md)
- [Module 4: Recommendation Engine Implementation](documentation/MODULE_4_RECOMMENDATION_ENGINE.md)
- [Module 5: Evaluation Metrics](documentation/MODULE_5_EVALUATION_METRICS.md)
- [Data Quality Summary](reports/data_quality_summary.md)

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/springboardmentor620-ai/personalized-ted-talks-recommender.git
```

### 2. Navigate to the project

```bash
cd personalized-ted-talks-recommender
```

### 3. Create a virtual environment

```bash
python -m venv .venv
```

### 4. Activate the environment

**Windows:**

```powershell
.venv\Scripts\activate
```

**Linux/macOS:**

```bash
source .venv/bin/activate
```

### 5. Install dependencies

```bash
pip install -r requirements.txt
```

### 6. Prepare the datasets

Obtain the required TED Talks metadata and transcript datasets separately and place them in the expected local data directories.

Raw datasets and generated feature artifacts are excluded from GitHub.

### 7. Run the notebooks

```bash
jupyter notebook
```

Execute the notebooks in sequence to reproduce the data collection, feature engineering, recommendation and evaluation experiments.

## Future Work

- Complete backend and frontend integration.
- Develop and deploy the interactive TEDWise recommendation application.
- Improve recommendation performance and usability.
- Explore additional personalization techniques.
- Conduct further evaluation using actual user interaction data when available.

## Internship Information

**Program:** Infosys Springboard Virtual Internship 7.0

**Project:** Personalized TED Talks Recommendation System Using Machine Learning

## Author

**Md Danish**

BCA Student | Machine Learning Enthusiast

GitHub: [@MdDanish4300](https://github.com/MdDanish4300)

## Data and Licensing

The MIT License in [LICENSE](LICENSE) covers this project's software. It does not replace or extend the terms for third-party TED content included in the datasets.

TED's published terms apply to talk transcripts and other TED content. Please review:

- [TED Talks Usage Policy](https://www.ted.com/about/our-organization/our-policies-terms/ted-talks-usage-policy)
- [TED Terms of Use](https://www.ted.com/about/our-organization/our-policies-terms/ted-com-terms-of-use)

The image mapping and thumbnail documentation records the known reuse limitations for TED image URLs.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

---

*Developed for educational and internship purposes as part of Infosys Springboard Virtual Internship 7.0.*
