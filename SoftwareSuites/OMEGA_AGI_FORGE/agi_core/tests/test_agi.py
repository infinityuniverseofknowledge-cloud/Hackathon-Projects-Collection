import hashlib
import unittest

import numpy as np

from core.engine import AGIEngine
from learning.aha_net import AHANet
from perception.encoder import MultiModalEncoder


def _legacy_encoder_output(text, dim):
    projection_rng = np.random.RandomState(42)
    projection = projection_rng.randn(dim, dim) * 0.1
    tokens = text.lower().split()
    if not tokens:
        return np.zeros(dim)
    vectors = []
    for token in tokens:
        token_seed = int(hashlib.sha256(token.encode()).hexdigest(), 16) % (2**32)
        vectors.append(np.random.RandomState(token_seed).randn(dim))
    output = np.tanh(np.mean(vectors, axis=0) @ projection)
    return output / (np.linalg.norm(output) + 1e-9)


class AGIRegressionTests(unittest.TestCase):
    def test_cycle(self):
        agi = AGIEngine()
        result = agi.step("o que é consciência?")
        self.assertEqual(result["input"], "o que é consciência?")
        self.assertIn("thoughts", result)
        loss = agi.learn("sol", "estrela")
        self.assertTrue(np.isfinite(loss))

    def test_encoder_does_not_change_global_numpy_rng(self):
        state = np.random.get_state()
        try:
            seed = 1977
            expected = float(np.random.RandomState(seed).random_sample())
            np.random.seed(seed)
            encoder = MultiModalEncoder(dim=8)
            encoder.encode("global random state regression")
            actual = float(np.random.random())
            self.assertEqual(actual, expected)
        finally:
            np.random.set_state(state)

    def test_encoder_output_is_repeatable(self):
        text = "same deterministic token sequence"
        first = MultiModalEncoder(dim=8).encode(text)
        second = MultiModalEncoder(dim=8).encode(text)
        np.testing.assert_array_equal(first, second)

    def test_encoder_preserves_legacy_vectors(self):
        for text in ("single", "alpha beta alpha", "Unicode: café λ", "  "):
            with self.subTest(text=text):
                actual = MultiModalEncoder(dim=8).encode(text)
                expected = _legacy_encoder_output(text, dim=8)
                np.testing.assert_array_equal(actual, expected)

    def test_standalone_aha_net_does_not_change_global_numpy_rng(self):
        state = np.random.get_state()
        try:
            seed = 521
            expected = float(np.random.RandomState(seed).random_sample())
            np.random.seed(seed)
            AHANet(input_dim=8, hidden=8, output=8, heads=2, seed=123)
            actual = float(np.random.random_sample())
            self.assertEqual(actual, expected)
        finally:
            np.random.set_state(state)

    def test_default_seed_preserves_legacy_weight_sequence(self):
        rng = np.random.RandomState(42)
        rng.randn(8, 8) * 0.1  # Previous encoder projection consumed these draws.
        expected_wq = rng.randn(4, 8, 64) * np.sqrt(2.0 / 8)
        expected_wk = rng.randn(4, 8, 64) * np.sqrt(2.0 / 8)
        expected_wv = rng.randn(4, 8, 64) * np.sqrt(2.0 / 8)
        expected_wo = rng.randn(256, 8) * np.sqrt(2.0 / 256)

        brain = AGIEngine(dim=8).brain
        np.testing.assert_array_equal(brain.Wq, expected_wq)
        np.testing.assert_array_equal(brain.Wk, expected_wk)
        np.testing.assert_array_equal(brain.Wv, expected_wv)
        np.testing.assert_array_equal(brain.Wo, expected_wo)

    def test_engine_seed_is_local_and_reproducible(self):
        state = np.random.get_state()
        try:
            global_seed = 901
            expected = np.random.RandomState(global_seed).random_sample(3)
            np.random.seed(global_seed)
            first = AGIEngine(dim=8, seed=42)
            initial_projection = first.encoder.proj.copy()
            initial_wq = first.brain.Wq.copy()
            initial_wo = first.brain.Wo.copy()
            first.step("isolated random-state operation")
            first.learn("alpha", "beta")
            second = AGIEngine(dim=8, seed=42)
            different = AGIEngine(dim=8, seed=43)
            actual = np.random.random_sample(3)

            np.testing.assert_array_equal(actual, expected)
            np.testing.assert_array_equal(initial_projection, second.encoder.proj)
            np.testing.assert_array_equal(initial_wq, second.brain.Wq)
            np.testing.assert_array_equal(initial_wo, second.brain.Wo)
            self.assertFalse(np.array_equal(initial_projection, different.encoder.proj))
            self.assertFalse(np.array_equal(initial_wo, different.brain.Wo))
        finally:
            np.random.set_state(state)


if __name__ == "__main__":
    unittest.main()
