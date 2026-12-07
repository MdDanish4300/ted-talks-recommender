# Module 4: Recommendation Engine Implementation & Evaluation

## 1. Introduction

In this module, I implemented a recommendation engine for the Personalized TED Talks Recommendation System using Machine Learning.

The main objective was to recommend TED Talks based on their content, tags and audience rating patterns.

I implemented content-based recommendation approaches using TF-IDF, tag similarity and cosine similarity. I also experimented with combining multiple feature signals to generate recommendations.

Additionally, I prepared a training and testing workflow and saved the trained model artifacts for future reuse.

## 2. Dataset Overview

The recommendation engine uses the preprocessed TED Talks dataset generated during the previous modules.

**Dataset details:**

- Total TED Talks: 2,550
- Total original columns: 31
- Dataset file: `data/processed/ted_talks_processed.csv`

Important features used:

| Feature | Description |
|---|---|
| title | TED Talk title |
| main_speaker | Speaker's name |
| combined_text | Combined textual information |
| tags_list | TED Talk tags |
| views | Total views |
| comments | Number of comments |
| duration | Talk duration |
| ratings | Aggregate audience rating counts |

The dataset does not contain individual user IDs, watch history, clicks, likes or individual user ratings.

## 3. Recommendation Strategies

### 3.1 Content-Based Filtering

Content-based filtering recommends TED Talks based on similarities between their textual content.

I reused the TF-IDF matrix generated during Module 3 and calculated cosine similarity between TED Talks.

**Existing TF-IDF configuration:**

| Parameter | Value |
|---|---|
| max_features | 10,000 |
| stop_words | English |
| ngram_range | (1, 2) |
| min_df | 2 |
| max_df | 0.95 |
| Similarity metric | Cosine Similarity |

**TF-IDF matrix dimensions:** `(2550, 10000)`

The recommendation function identifies talks with the highest similarity scores while excluding the selected talk.

### 3.2 Tag-Based Filtering

I used the binary multi-hot encoded tag matrix generated during Module 3.

Each TED Talk is represented by its associated tags.

**Tag matrix dimensions:** `(2550, 416)`

Cosine similarity was calculated between the tag vectors to identify talks with similar topics.

### 3.3 Combined Content-Based Recommendation

I combined TF-IDF similarity and tag similarity to create the baseline recommendation approach.

**Formula:**

Combined Similarity = (0.70 × TF-IDF Similarity) + (0.30 × Tag Similarity)

The weights were selected as initial experimental values to give greater importance to textual similarity.

### 3.4 Audience Rating-Based Features

The dataset contains aggregate audience rating counts across 14 categories, including:

- Funny
- Inspiring
- Informative
- Fascinating
- Beautiful
- Persuasive
- Confusing
- Courageous

I parsed the ratings column and converted the rating categories into a numerical matrix.

**Rating matrix dimensions:** `(2550, 14)`

I applied L1 normalization to convert the rating counts into distributions. This allows comparison of audience rating patterns across talks.

Cosine similarity was then calculated to generate a rating similarity matrix.

**Rating similarity matrix dimensions:** `(2550, 2550)`

These features represent aggregate audience response patterns, not individual user preferences.

### 3.5 Experimental Multi-Feature Recommendation

I experimented with combining three similarity signals:

- TF-IDF similarity
- Tag similarity
- Audience rating similarity

**Experimental formula:**

Experimental Similarity = (0.60 × TF-IDF Similarity) + (0.25 × Tag Similarity) + (0.15 × Rating Similarity)

The weights were selected experimentally and have not been formally optimized.

This approach was retained as an experimental alternative to the baseline model.

## 4. Recommendation Engine Implementation

I implemented three recommendation functions during the project:

1. `recommend_talks()` – Generates recommendations using TF-IDF similarity.
2. `recommend_talks_by_tags()` – Generates recommendations using tag similarity.
3. `recommend_talks_combined()` – Generates recommendations using combined TF-IDF and tag similarity.

Each function:

- Accepts a selected TED Talk index.
- Calculates similarity scores.
- Excludes the selected TED Talk.
- Sorts the remaining talks by similarity.
- Returns the top recommendations with their titles, speakers and similarity scores.

I tested these functions using sample TED Talks, including:

- Do schools kill creativity? – Ken Robinson
- Averting the climate crisis – Al Gore

All three recommendation approaches generated results successfully.

## 5. Baseline and Experimental Comparison

I compared the baseline and experimental recommendation approaches using the TED Talk:

**Selected Talk:** Do schools kill creativity? – Ken Robinson

### Baseline Recommendations (70:30)

| Recommended TED Talk | Similarity Score |
|---|---:|
| Bring on the learning revolution! | 0.438323 |
| How to escape education's death valley | 0.433670 |
| Kids need structure | 0.406918 |
| Every kid needs a champion | 0.375882 |
| Kids can teach themselves | 0.357527 |

### Experimental Recommendations (60:25:15)

| Recommended TED Talk | Similarity Score |
|---|---:|
| Bring on the learning revolution! | 0.516463 |
| How to escape education's death valley | 0.514257 |
| Kids need structure | 0.469187 |
| Every kid needs a champion | 0.447414 |
| Kids can teach themselves | 0.425104 |

### Observation

Both approaches returned the same top five recommendations in the same order for this test case.

The experimental approach produced higher similarity scores because it incorporated an additional audience-rating similarity signal.

However, higher similarity scores do not necessarily indicate better recommendation quality.

Therefore, the original 70:30 approach was retained as the baseline, while the 60:25:15 approach was retained for further experimentation.

## 6. Training and Testing

To establish a training and testing workflow, I divided the dataset into training and testing subsets using an 80:20 split.

**Split configuration:**

- Training data: 80%
- Testing data: 20%
- Random state: 42

| Dataset | Number of TED Talks |
|---|---:|
| Training | 2,040 |
| Testing | 510 |
| Total | 2,550 |

### 6.1 TF-IDF Training

I fitted a new TF-IDF vectorizer using only the training dataset.

The testing dataset was transformed using the same fitted vectorizer.

**Training TF-IDF matrix:** `(2040, 10000)`

**Testing TF-IDF matrix:** `(510, 10000)`

**Vocabulary size:** 10,000

The vectorizer was trained using the following parameters:

- max_features = 10000
- stop_words = 'english'
- ngram_range = (1, 2)
- min_df = 2
- max_df = 0.95

This ensures that the testing data does not influence vocabulary learning.

### 6.2 Testing Recommendations on Unseen Talks

I selected a TED Talk from the testing dataset and generated recommendations by calculating cosine similarity against the training dataset.

**Selected testing talk:**

How the "ghost map" helped end a killer disease

**Top recommendations:**

| Recommended TED Talk | Speaker | Similarity Score |
|---|---|---:|
| Maps that show us who we are (not just where we...) | Danny Dorling | 0.277055 |
| New York -- before the City | Eric Sanderson | 0.214638 |
| A country with no water | Fahad Al-Attiya | 0.207578 |
| Making sense of maps | Aris Venetikidis | 0.197031 |
| 4 ways we can avoid a catastrophic drought | David Sedlak | 0.194121 |

**Observation:**

The system successfully generated five recommendations for a TED Talk that was excluded from the training dataset.

This verifies that the fitted TF-IDF vectorizer can transform unseen talks and that the recommendation pipeline can retrieve similar talks from the training dataset.

This is a functional pipeline test, not a measurement of personalized recommendation accuracy.

## 7. Collaborative Filtering

Collaborative filtering was considered as part of the recommendation strategy research.

However, the available TED Talks dataset does not contain individual user-interaction information.

The dataset does not provide:

- User IDs
- Individual user ratings
- Watch history
- User clicks
- Likes or other user-to-talk interactions

The existing ratings column contains aggregate audience rating counts across different categories. It does not represent individual user preferences.

Therefore, traditional collaborative filtering using matrix factorization could not be implemented reliably with the available dataset.

Instead, I implemented content-based recommendation approaches and experimented with aggregate audience-rating features.

Collaborative filtering remains a possible future improvement if suitable user-interaction data becomes available.

## 8. Model Saving and Persistence

I saved the generated feature artifacts and model configuration for future reuse.

### 8.1 Saved Feature Artifacts

Location: `data/processed/features/`

| File | Description |
|---|---|
| tfidf_matrix.npz | TF-IDF feature matrix |
| tag_matrix.npy | Binary tag feature matrix |
| tfidf_similarity.npy | TF-IDF similarity matrix |
| tag_similarity.npy | Tag similarity matrix |
| combined_similarity.npy | Baseline combined similarity matrix |
| rating_matrix.npy | Audience rating feature matrix |
| rating_matrix_normalized.npy | Normalized rating matrix |
| rating_similarity.npy | Rating similarity matrix |
| experimental_similarity.npy | Experimental multi-feature similarity matrix |
| rating_categories.pkl | Rating category names |

### 8.2 Saved Model Files

Location: `models/`

| File | Description |
|---|---|
| tfidf_vectorizer.pkl | TF-IDF vectorizer saved during Module 3 |
| trained_tfidf_vectorizer.pkl | TF-IDF vectorizer fitted on the training dataset |
| recommender_config.json | Recommendation methods, weights and parameters |

The saved artifacts were reloaded and verified successfully.

The trained TF-IDF vectorizer was also tested by transforming new sample text into a feature vector of shape `(1, 10000)`.

## 9. Hyperparameter Choices and Rationale

| Parameter | Value | Rationale |
|---|---|---|
| max_features | 10,000 | Limits vocabulary size |
| ngram_range | (1, 2) | Captures individual words and two-word phrases |
| min_df | 2 | Removes terms appearing in fewer than two documents |
| max_df | 0.95 | Removes terms appearing in more than 95% of documents |
| TF-IDF weight (baseline) | 0.70 | Gives greater importance to textual similarity |
| Tag weight (baseline) | 0.30 | Incorporates topic information |
| TF-IDF weight (experimental) | 0.60 | Maintains textual similarity as the primary signal |
| Tag weight (experimental) | 0.25 | Incorporates topic similarity |
| Rating weight (experimental) | 0.15 | Adds aggregate audience response patterns |
| Train-test split | 80:20 | Separates training and testing talks |
| Random state | 42 | Ensures reproducibility |

The combination weights were selected for initial experimentation and were not optimized using a ground-truth relevance dataset.

## 10. Limitations

The current implementation has the following limitations:

1. The dataset does not contain individual user-interaction data, preventing traditional collaborative filtering.
2. The experimental similarity weights have not been formally optimized.
3. The comparison of recommendation approaches was performed using sample TED Talks and does not establish overall recommendation quality.
4. The held-out-talk experiment verifies recommendation generation but does not measure personalized recommendation accuracy.
5. The aggregate audience rating features do not represent individual user preferences.
6. A larger evaluation using user feedback or a suitable relevance dataset is required to assess recommendation quality more thoroughly.

## 11. Future Improvements

Possible improvements include:

- Collecting user feedback and interaction data.
- Implementing collaborative filtering when suitable interaction data becomes available.
- Developing a more advanced hybrid recommendation system.
- Optimizing similarity weights using appropriate evaluation data.
- Evaluating recommendations using Precision@K, Recall@K and NDCG@K.
- Integrating the recommendation engine into a web application.

## 12. Conclusion

In Module 4, I implemented a content-based TED Talks recommendation engine using TF-IDF, tag similarity and cosine similarity.

I also developed an experimental multi-feature recommendation approach incorporating aggregate audience-rating patterns.

An 80:20 training and testing workflow was established, and the trained TF-IDF vectorizer was tested on unseen TED Talks.

The recommendation matrices, vectorizers and model configuration were saved and verified for future reuse.

Although collaborative filtering could not be implemented because individual user-interaction data was unavailable, the content-based recommendation pipeline was successfully developed and tested.

This module establishes the recommendation engine that can be further evaluated and improved in the subsequent project stages.