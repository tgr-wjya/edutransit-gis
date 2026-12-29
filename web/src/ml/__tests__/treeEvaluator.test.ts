import { describe, expect, it } from 'vitest';
import artifactJson from '../../../public/data/model_artifact.json';
import type { ModelArtifact } from '../../types/geo';
import { extractFeatureVector, predictAndExplain } from '../treeEvaluator';
import fixturesJson from './parity_fixtures.json';

interface ParityFixtureCase {
  kode_kec: string;
  x: number[];
  predicted_class: number;
  probabilities: number[];
  base_probabilities: number[];
  contributions: number[][];
}

interface ParityFixtureFile {
  n_cases: number;
  max_sklearn_diff: number;
  feature_names: string[];
  cases: ParityFixtureCase[];
}

const artifact = artifactJson as unknown as ModelArtifact;
const fixtures = fixturesJson as unknown as ParityFixtureFile;

describe('TypeScript Random Forest evaluator parity with scikit-learn', () => {
  it('matches Python scikit-learn probabilities and Saabas attributions across all 299 sub-districts', () => {
    expect(fixtures.n_cases).toBe(299);
    expect(fixtures.feature_names).toEqual(artifact.feature_names);

    let maxProbDiff = 0;
    let maxContribDiff = 0;

    for (const testCase of fixtures.cases) {
      const result = predictAndExplain(artifact, testCase.x);

      expect(result.predictedClass).toBe(testCase.predicted_class);

      for (let c = 0; c < artifact.n_classes; c++) {
        const probDiff = Math.abs(result.probabilities[c] - testCase.probabilities[c]);
        if (probDiff > maxProbDiff) maxProbDiff = probDiff;

        const baseDiff = Math.abs(result.baseProbabilities[c] - testCase.base_probabilities[c]);
        expect(baseDiff).toBeLessThan(1e-10);

        let sumContrib = 0;
        for (let f = 0; f < artifact.feature_names.length; f++) {
          const cDiff = Math.abs(result.contributions[f][c] - testCase.contributions[f][c]);
          if (cDiff > maxContribDiff) maxContribDiff = cDiff;
          sumContrib += result.contributions[f][c];
        }

        // Exact Saabas additivity guarantee
        expect(Math.abs(result.baseProbabilities[c] + sumContrib - result.probabilities[c])).toBeLessThan(
          1e-10,
        );
      }
    }

    expect(maxProbDiff).toBeLessThan(1e-10);
    expect(maxContribDiff).toBeLessThan(1e-10);
  });

  it('rejects mismatched feature vector lengths', () => {
    expect(() => predictAndExplain(artifact, [1, 2])).toThrow(/Expected feature vector/);
  });

  it('extracts ordered feature vectors safely', () => {
    const vec = extractFeatureVector(artifact, {
      dist_ind_m: 1500,
      camp_dens: 0.1,
      toll_density: 320,
      sma_grad: 4100,
      area_km2: 32.5,
    });
    expect(vec).toHaveLength(artifact.feature_names.length);
    expect(vec[artifact.feature_names.indexOf('sma_grad')]).toBe(4100);
  });
});
