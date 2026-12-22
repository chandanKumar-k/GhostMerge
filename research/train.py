"""Optional reproducible training and independent synthetic hold-out benchmark."""
import json
import random
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ghostmerge.rank import features, NAMES, score, model
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import roc_auc_score, average_precision_score
import sklearn


def generate(seed, groups, modes):
    rng = random.Random(seed)
    for _ in range(groups):
        # Every group represents one family of changes with 32 candidate inputs.
        a, b = rng.uniform(.12, 1.22), rng.uniform(.12, 1.22)
        mode = rng.choice(modes)
        bound = rng.choice([0, 10, 100, 500, 1000])
        sign = rng.choice([-1, 1])
        for j in range(32):
            gap = rng.randint(5, 1000)
            base = bound - sign * gap
            x = round(gap * a * rng.uniform(-.14, 1.18))
            y = round(gap * b * rng.uniform(-.14, 1.18))
            x, y = min(x, gap), min(y, gap)
            # The label is computed from an independent synthetic interaction.
            # Deployment does not have access to the mode or the merged value.
            joint = {"add": x+y, "cap": min(gap, x+y),
                     "damped": x+y-.45*x*y/gap, "boost": x+y+.35*x*y/gap,
                     "half": x+y-.5*min(x,y), "bonus": x+y+.18*min(x,y)}[mode]
            yield (base, base+sign*x, base+sign*y, bound, sign), int(joint > gap)


def train():
    training = list(generate(923, 750, ["add","add","add","damped","boost","cap"]))
    X = [features(*row) for row,y in training]
    Y = [y for row,y in training]
    classifier = RandomForestClassifier(n_estimators=19, max_depth=7, min_samples_leaf=18,
                                        random_state=7, n_jobs=1).fit(X,Y)
    trees = []
    for est in classifier.estimators_:
        t = est.tree_
        nodes = []
        for i,f in enumerate(t.feature):
            if f < 0:
                counts = t.value[i,0]
                nodes.append([round(float(counts[1]/counts.sum()),7)])
            else:
                nodes.append([int(f),round(float(t.threshold[i]),9),
                              int(t.children_left[i]),int(t.children_right[i])])
        trees.append(nodes)
    out = {"features":NAMES, "training_rows":len(Y), "seed":923, "trees":trees}
    (ROOT/"ghostmerge"/"forest.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf8")
    model.cache_clear()
    # Test on new groups, including two rules never used in training.
    validation = list(generate(345, 200, ["add","half","bonus","cap"]))
    labels = [y for r,y in validation]
    scores = [score(b,l,r,{"min" if s==-1 else "max":lim}) for (b,l,r,lim,s),_ in validation]
    first = random_first = hit = baseline = 0
    additive_hits = additive_groups = 0
    # A meaningful competing heuristic assumes the two changes simply add.
    heuristic = [s*((l-b)+(r-b))/max(abs(limit-b),1) for (b,l,r,limit,s),_ in validation]
    for start in range(0,len(labels),32):
        ids = list(range(start,start+32))
        top = sorted(ids,key=lambda i:-scores[i])[:5]
        simple = sorted(ids,key=lambda i:-heuristic[i])[:5]
        additive_hits += sum(labels[i] for i in simple)
        additive_groups += any(labels[i] for i in simple)
        first += sum(labels[i] for i in top)
        hit += any(labels[i] for i in top)
        random_first += sum(labels[i] for i in ids[:5])
        baseline += any(labels[i] for i in ids[:5])
    metrics = dict(sklearn=sklearn.__version__, training=len(Y),validation=len(labels),
                   validation_positives=sum(labels), roc_auc=round(roc_auc_score(labels,scores),4),
                   average_precision=round(average_precision_score(labels,scores),4),
                   groups=200,tests_per_group=32, budget=5,
                   additive_hits=additive_hits,additive_groups=additive_groups,
                   ranked_hits=first, original_hits=random_first, ranked_groups=hit, original_groups=baseline)
    (ROOT/"research"/"metrics.json").write_text(json.dumps(metrics,indent=2)+"\n",encoding="utf8")
    print(metrics)


if __name__ == "__main__":
    train()
