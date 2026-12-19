"""
Codificador multimodal: transforma texto (e futuramente áudio/imagem)
em vetores densos via hashing semântico + projeção.
"""
import numpy as np
import hashlib

class MultiModalEncoder:
    def __init__(self, dim=128, seed=42, rng=None):
        self.dim = dim
        self._rng = rng if rng is not None else np.random.RandomState(seed)
        self.proj = self._rng.randn(dim, dim) * 0.1

    def _hash_embed(self, token):
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        token_seed = int.from_bytes(digest[-4:], byteorder="big")
        token_rng = np.random.RandomState(token_seed)
        return token_rng.randn(self.dim)

    def encode(self, text: str) -> np.ndarray:
        tokens = text.lower().split()
        if not tokens:
            return np.zeros(self.dim)
        vecs = np.array([self._hash_embed(t) for t in tokens])
        mean = vecs.mean(axis=0)
        out = np.tanh(mean @ self.proj)
        return out / (np.linalg.norm(out) + 1e-9)
