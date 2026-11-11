# Module 3: Feature Engineering and Vectorization

**Project:** Personalized TED Talks Recommendation System Using Machine Learning
**Internship:** Infosys Springboard Virtual Internship 7.0
**Module:** 3 – Feature Engineering and Vectorization
**Status:** Completed

---

## 1. Introduction

The objective of this module was to convert the preprocessed TED Talks textual data into numerical representations that can be used by machine learning algorithms.

The module focused on text vectorization, tag representation, similarity calculation, feature analysis and preparing the features required for a content-based recommendation system.

## 2. Input Data

The preprocessed dataset was loaded from:

`data/processed/ted_talks_processed.csv`

Dataset dimensions:

* Total TED Talks: 2,550
* Total dataset columns: 31
* Available transcripts: 2,464
* Talks without transcripts: 86

The existing tag matrix and tag names were also loaded.

| Feature           | Shape       |
| ----------------- | ----------- |
| Processed dataset | (2550, 31)  |
| Tag matrix        | (2550, 416) |
| Tag names         | 416         |

The `combined_text` column was selected as the primary input for TF-IDF vectorization.

## 3. Tag Representation

An existing binary multi-hot encoded tag matrix was used to represent TED Talk topics numerically.

Each row represents a TED Talk, and each column represents a unique tag.

* 1 indicates that a talk contains a particular tag.
* 0 indicates that a talk does not contain that tag.

**Results:**

* Unique tags: 416
* Active tag assignments: 19,154
* Average tags per talk: 7.51

## 4. TF-IDF Vectorization

### 4.1 Objective

TF-IDF (Term Frequency–Inverse Document Frequency) was used to convert textual information into numerical feature vectors.

It assigns importance to words based on their frequency within a document and their rarity across the collection of documents.

### 4.2 Parameter Settings

The following configuration was used:

| Parameter    | Value   |
| ------------ | ------- |
| max_features | 10000   |
| stop_words   | english |
| ngram_range  | (1, 2)  |
| min_df       | 2       |
| max_df       | 0.95    |

### 4.3 Results

The generated TF-IDF matrix had the following dimensions:

**(2550, 10000)**

The matrix contained:

* Total elements: 25,500,000
* Non-zero elements: 1,139,088
* Zero elements: 24,360,912
* Sparsity: 95.53%

A sparse matrix representation was used to store the TF-IDF features efficiently.

### 4.4 Saved Outputs

* `models/tfidf_vectorizer.pkl`
* `data/processed/features/tfidf_matrix.npz`

The saved vectorizer and matrix were successfully reloaded and verified.

## 5. TF-IDF-Based Similarity

Cosine similarity was used to measure how similar TED Talks are based on their TF-IDF representations.

The resulting similarity matrix had dimensions:

**(2550, 2550)**

The matrix was checked for symmetry and a diagonal similarity score of 1.

### Recommendation Experiment 1

Selected talk: *Do schools kill creativity?* – Ken Robinson.

Top recommendations included:

1. Bring on the learning revolution! – Ken Robinson.
2. How to escape education's death valley – Ken Robinson.
3. Nerdcore comedy – Ze Frank.

### Recommendation Experiment 2

Selected talk: *Averting the climate crisis* – Al Gore.

Top recommendations included:

1. New thinking on the climate crisis – Al Gore.
2. A climate solution where all sides can win – Ted Halstead.
3. The case for optimism on climate change – Al Gore.

A reusable recommendation function was implemented to retrieve the most similar TED Talks for a selected talk.

**Saved output:**

`data/processed/features/tfidf_similarity.npy`

## 6. Tag-Based Similarity

Cosine similarity was also calculated using the binary tag matrix.

The resulting similarity matrix had dimensions:

**(2550, 2550)**

A tag-based recommendation function was implemented.

For *Do schools kill creativity?*, the recommendations included:

* Kids need structure – Colin Powell.
* Kids can teach themselves – Sugata Mitra.
* Every kid needs a champion – Rita Pierson.

The experiment demonstrated how shared topics can help identify related TED Talks.

However, some recommendations were not closely related to the selected talk, demonstrating the limitations of relying only on tags.

**Saved output:**

`data/processed/features/tag_similarity.npy`

## 7. Combined Similarity

To combine textual information and topic information, TF-IDF similarity and tag similarity were combined.

The initial weighting configuration was:

* TF-IDF similarity: 70%
* Tag similarity: 30%

The combined similarity matrix was generated with dimensions:

**(2550, 2550)**

A recommendation function was implemented using the combined similarity scores.

### Observations

For *Do schools kill creativity?*, the combined recommendations included:

* Bring on the learning revolution! – Ken Robinson.
* How to escape education's death valley – Ken Robinson.
* Kids need structure – Colin Powell.
* Every kid needs a champion – Rita Pierson.

For *Averting the climate crisis*, recommendations included talks related to climate change and environmental solutions.

The experiments showed that combining textual and tag-based similarity can incorporate information from both sources.

The 70:30 weighting was used as an initial experimental choice and was not established through formal optimization.

**Saved output:**

`data/processed/features/combined_similarity.npy`

## 8. Feature Importance and Interpretability

### 8.1 TF-IDF Feature Importance

The top 15 TF-IDF features were extracted for *Do schools kill creativity?*

Some of the highest-scoring features were:

| Feature     | TF-IDF Score |
| ----------- | -----------: |
| education   |     0.337626 |
| laughter    |     0.284055 |
| said        |     0.172732 |
| think       |     0.169903 |
| ballet      |     0.155988 |
| dance       |     0.141671 |
| shakespeare |     0.140465 |
| creativity  |     0.133167 |

**Observation:**

Education received the highest TF-IDF score, followed by laughter. Other terms such as ballet, dance, Shakespeare and creativity also appeared among the highest-weighted features.

A horizontal bar chart was generated to visualize the top 15 features.

**Saved visualization:**

`reports/figures/tfidf_feature_importance.png`

### 8.2 Tag Frequency Analysis

The frequency of each tag was calculated across the TED Talks dataset.

The most frequent tags included:

| Tag           | Number of Talks |
| ------------- | --------------: |
| Technology    |             727 |
| Science       |             567 |
| Global Issues |             501 |
| Culture       |             486 |
| TEDx          |             450 |
| Design        |             418 |
| Business      |             348 |

**Observation:**

Technology was the most frequently occurring tag, followed by Science and Global Issues.

The existing EDA visualization `top_ted_talk_tags.png` was reused rather than creating a duplicate chart.

## 9. Similarity Visualization

A heatmap was generated using the first 10 TED Talks from the combined similarity matrix.

**Observations:**

* Diagonal values were 1.00 because each talk is identical to itself.
* Higher values indicate greater similarity between two talks.
* Lower values indicate less similarity based on the selected features.

**Saved visualization:**

`reports/figures/combined_similarity_heatmap.png`

## 10. Collaborative Filtering Investigation

The dataset was examined to determine whether collaborative filtering could be implemented.

Two potentially relevant columns were identified:

* `views`: Total views for each TED Talk.
* `ratings`: Aggregate audience feedback counts, such as Funny, Inspiring, Fascinating and Informative.

However, the dataset does not contain individual user IDs or user-to-talk interaction records.

**Conclusion:**

A genuine user-item interaction matrix could not be constructed using the available dataset.

Therefore, collaborative filtering was documented as not applicable, and the project continued with a content-based recommendation approach.

## 11. Final Deliverables

### Saved Models and Matrices

| File                      | Description                  |
| ------------------------- | ---------------------------- |
| `tfidf_vectorizer.pkl`    | Trained TF-IDF vectorizer    |
| `tfidf_matrix.npz`        | Sparse TF-IDF feature matrix |
| `tag_matrix.npy`          | Binary tag representation    |
| `tfidf_similarity.npy`    | TF-IDF similarity matrix     |
| `tag_similarity.npy`      | Tag similarity matrix        |
| `combined_similarity.npy` | Combined similarity matrix   |

### Saved Visualizations

| File                              | Description                 |
| --------------------------------- | --------------------------- |
| `tfidf_feature_importance.png`    | Top TF-IDF features         |
| `top_ted_talk_tags.png`           | Most frequent TED Talk tags |
| `combined_similarity_heatmap.png` | Combined similarity heatmap |

## 12. Conclusion

Module 3 successfully transformed the preprocessed TED Talks data into numerical representations using TF-IDF and binary tag encoding.

TF-IDF, tag-based and combined cosine similarity approaches were implemented and tested through recommendation experiments.

Feature importance, tag frequency and similarity visualizations were also generated to improve interpretability.

Collaborative filtering was investigated but not implemented because individual user interaction data was unavailable.

The outputs generated in this module provide the feature representations and similarity calculations required for the next stage of the Personalized TED Talks Recommendation System.
