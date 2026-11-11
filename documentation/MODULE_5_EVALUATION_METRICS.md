# Module 5: Evaluation Metrics

## 1. Overview

Module 5 focuses on evaluating the recommendation approaches developed in Module 4 of the Personalized TED Talks Recommendation System.

The objective was to measure recommendation accuracy, relevance and ranking quality using standard information retrieval metrics.

Four evaluation metrics were implemented:
- Precision@K
- Recall@K
- Normalized Discounted Cumulative Gain (NDCG@K)
- Mean Average Precision (MAP@K)

## 2. Ground Truth Preparation

The original TED Talks dataset does not contain individual user interaction or preference data.

Therefore, the `related_talks` column was used to establish proxy relevance labels.

### Implementation

- Extracted related TED Talk slugs from the `related_talks` column.
- Matched related talk slugs against the available dataset.
- Created a Ground Truth mapping for all 2,550 TED Talks.
- Removed self-references to prevent a talk from being recommended as relevant to itself.

### Validation Results

| Validation | Result |
|---|---:|
| Total query talks | 2,550 |
| Minimum relevant talks | 1 |
| Maximum relevant talks | 6 |
| Average relevant talks | 5.8847 |
| Self-matches after cleaning | 0 |

These relationships are treated as proxy relevance labels rather than actual user preferences.

## 3. Evaluation Metrics Implementation

Four evaluation metrics were implemented using Python.

### 3.1 Precision@K

Measures the proportion of relevant talks among the top K recommendations.

### 3.2 Recall@K

Measures the proportion of all relevant talks retrieved within the top K recommendations.

### 3.3 NDCG@K

Evaluates recommendation ranking quality by considering both relevance and the position of recommended talks.

### 3.4 Mean Average Precision (MAP@K)

Measures average precision across multiple recommendation queries and evaluates ranking consistency.

All four metrics were tested using sample recommendation data before being applied to the actual recommendation models.

## 4. Recommendation Approaches Evaluated

Four recommendation approaches from Module 4 were evaluated:

1. **TF-IDF-Based Recommendation:** Uses textual similarity between TED Talks.
2. **Tag-Based Recommendation:** Uses TED Talk tag similarity.
3. **Combined Recommendation:** Combines TF-IDF and tag similarity.
4. **Experimental Recommendation:** Uses multiple feature signals.

The saved similarity matrices were loaded and validated.

Each matrix had the dimensions `(2550, 2550)` and contained no NaN or infinite values.

## 5. Evaluation Methodology

- Generated the top 5 recommendations for each TED Talk.
- Excluded the original query talk from its recommendations.
- Used talk slugs to match recommendations with Ground Truth.
- Calculated all four evaluation metrics for each recommendation approach.
- Averaged metric scores across all 2,550 queries.
- Compared the results to identify the strongest-performing approach.

## 6. Evaluation Results

The following results were obtained:

| Recommendation Model | Precision@5 | Recall@5 | NDCG@5 | MAP@5 |
|---|---:|---:|---:|---:|
| TF-IDF | 0.4394 | 0.3685 | 0.4931 | 0.3693 |
| Tag-Based | 0.1289 | 0.1098 | 0.1447 | 0.0839 |
| Combined | 0.3688 | 0.3110 | 0.4208 | 0.3030 |
| Experimental | 0.3723 | 0.3143 | 0.4230 | 0.3036 |

## 7. Visualization and Analysis

A grouped bar chart was created to compare the four recommendation approaches across all evaluation metrics.

The visualization is saved at:

`reports/recommendation_model_comparison.png`

### Key Findings

- TF-IDF achieved the highest scores across all four evaluation metrics.
- Tag-Based recommendation recorded the lowest performance.
- Combined recommendation did not outperform TF-IDF.
- Experimental recommendation performed slightly better than Combined but remained below TF-IDF.

## 8. Final Model Selection

**Selected Model: TF-IDF-Based Recommendation**

TF-IDF was selected as the preferred recommendation approach because it achieved the highest scores across all four evaluation metrics.

| Metric | Score |
|---|---:|
| Precision@5 | 0.4394 |
| Recall@5 | 0.3685 |
| NDCG@5 | 0.4931 |
| MAP@5 | 0.3693 |

The selection is based on its performance against TED's related-talk metadata.

## 9. Limitations

The evaluation has the following limitations:

1. The original dataset does not contain individual user-item interaction records.
2. TED's `related_talks` metadata is used as proxy relevance data and may not represent actual user preferences.
3. The similarity matrices were generated using the complete dataset. Therefore, the evaluation is not an independent held-out test of generalization performance.
4. The results measure agreement with TED's related-talk associations, not actual user satisfaction.

These limitations should be considered when interpreting the evaluation results.

## 10. Conclusion

Module 5 successfully implemented four evaluation metrics and applied them to four recommendation approaches.

A comparative evaluation was performed across 2,550 TED Talks.

Based on the offline evaluation results, TF-IDF-based recommendation was selected as the preferred approach.

The evaluation results, comparison visualization and final model selection details were saved in the project's reports directory.
