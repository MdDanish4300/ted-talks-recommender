# TED Talks Recommendation System

## Data Quality and Preprocessing Summary

### 1. Project Overview

This report documents the data collection, exploratory data analysis, and preprocessing performed for the Personalized TED Talks Recommendation System Using Machine Learning as part of the Infosys Springboard Virtual Internship 7.0.

### 2. Dataset Overview

The dataset was obtained from Kaggle and contains TED Talks metadata and transcripts.

| Metric                                     | Result |
| ------------------------------------------ | -----: |
| TED Talks metadata records                 |  2,550 |
| Original transcript records                |  2,467 |
| Transcript records after duplicate removal |  2,464 |
| Duplicate transcript records removed       |      3 |
| TED Talks without matching transcripts     |     86 |

### 3. Data Quality Checks

**Missing values**

* Six missing values were found in the `speaker_occupation` column.
* These values were replaced with `Unknown`.
* No missing tags or empty tag lists were found.
* Eighty-six TED Talks have no matching transcript.

**Duplicate records**

* Three duplicate transcript records were removed.
* The cleaned transcript dataset contains 2,464 unique transcript URLs.

**Missing transcripts**

* Talks without matching transcripts were retained because their metadata is still available for analysis and potential recommendations.

### 4. Text Preprocessing

The following preprocessing operations were performed:

* Converted text to lowercase.
* Removed punctuation and special characters.
* Removed English stopwords.
* Normalized tags to lowercase.
* Created cleaned text columns for titles, descriptions, and transcripts.
* Calculated word counts and character counts.
* Created a `combined_text` feature using cleaned titles, descriptions, transcripts, and tags.

The `combined_text` feature provides a unified text representation for future content-based recommendation development.

### 5. Exploratory Data Analysis

#### Talk Duration

| Statistic                    |        Result |
| ---------------------------- | ------------: |
| Average duration             | 13.78 minutes |
| Median duration              | 14.13 minutes |
| Talks longer than 30 minutes |            22 |

The longer talks were retained because their durations alone do not establish that the records are incorrect.

#### Most Frequent TED Talk Tags

| Tag           | Number of Talks |
| ------------- | --------------: |
| Technology    |             727 |
| Science       |             567 |
| Global issues |             501 |
| Culture       |             486 |
| TEDx          |             450 |
| Design        |             418 |
| Business      |             348 |
| Entertainment |             299 |
| Health        |             236 |
| Innovation    |             229 |
| Society       |             224 |
| Art           |             221 |
| Social change |             218 |
| Future        |             195 |
| Communication |             191 |

Technology was the most frequent tag, followed by science. Each talk can have multiple tags, so the counts are not mutually exclusive.

### 6. Text Statistics

The processed dataset contains the following average text lengths after preprocessing:

| Feature                     |  Average |
| --------------------------- | -------: |
| Title word count            |     3.55 |
| Description word count      |    28.55 |
| Transcript word count       |   834.11 |
| Title character count       |    23.94 |
| Description character count |   209.71 |
| Transcript character count  | 5,940.33 |

These statistics describe the cleaned text and support understanding of the dataset before feature extraction.

### 7. User-Interaction Data Limitation

The available dataset does not provide individual user watch histories or user-level rating interactions suitable for constructing a user-item interaction matrix.

Therefore, a collaborative-filtering interaction matrix was not created from the available files. The text and metadata can instead support preparation for content-based recommendations.

### 8. Output Files

**Processed dataset**

`data/processed/ted_talks_processed.csv`

**Visualizations**

* `reports/figures/talk_duration_distribution.png`
* `reports/figures/top_ted_talk_tags.png`

**Notebook**

`notebooks/01_data_collection_and_eda.ipynb`

### 9. Conclusion

The dataset has undergone data-quality checks, duplicate removal, missing occupation handling, text preprocessing, feature creation, and exploratory analysis.

The processed dataset contains 2,550 TED Talks and 31 columns. These outputs form the basis for the next stages of the recommendation system, subject to completion of the remaining milestone checks.
