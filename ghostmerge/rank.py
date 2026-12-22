"""Small decision forest. Inference uses only the Python standard library."""
from pathlib import Path
import json
from functools import lru_cache

NAMES = ["nearer_change", "other_change", "shared_direction", "relative_room",
         "small_change", "large_change"]


def features(base, left, right, limit, sign):
    """Orient an upper or lower bound so positive changes always approach danger."""
    room = max(0, sign * (limit - base))
    d1, d2 = sorted([sign * (left - base), sign * (right - base)], reverse=True)
    scale = max(abs(base), abs(limit), 1)
    denom = max(room, 1)
    return [d1 / denom, d2 / denom, float(d1 * d2 > 0), room / scale,
            min(abs(d1), abs(d2)) / scale, max(abs(d1), abs(d2)) / scale]


@lru_cache(maxsize=1)
def model():
    return json.loads(Path(__file__).with_name("forest.json").read_text(encoding="utf8"))


def score(base, left, right, contract):
    """Rank tests before seeing any merged results. A score is not a probability."""
    values = []
    for key, sign in [("min", -1), ("max", 1)]:
        if key not in contract:
            continue
        x = features(base, left, right, contract[key], sign)
        votes = []
        for tree in model()["trees"]:
            i = 0
            while len(tree[i]) > 1:
                feature, cut, low, high = tree[i]
                i = low if x[feature] <= cut else high
            votes.append(tree[i][0])
        values.append(sum(votes) / len(votes))
    return round(max(values), 6)
