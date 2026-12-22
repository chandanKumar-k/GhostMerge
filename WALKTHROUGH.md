# Learn GhostMerge by breaking one checkout function

## Start with one order

Open the checkout report. Leave membership and coupon switched on. Before changing anything, predict the final bill for a ₹100 order.

A **branch** is a separate version of the code where a developer can work independently. Both developers started from a version that charged the full price. One changed the sale calculation. The other changed a coupon function in a different file. Git can put the two files together cleanly. The two discounts now apply to the same order.

| Version | Calculation | Result | Does the total stay at or above ₹0? |
| --- | --- | ---: | --- |
| Common base | Full price | ₹100 | Yes |
| A, membership sale | ₹100 − ₹60 | ₹40 | Yes |
| B, coupon | ₹100 − ₹50 | ₹50 | Yes |
| Trial merge | ₹100 − ₹60 − ₹50 | −₹10 | No |
| Candidate fix | Take the larger of zero and −₹10 | ₹0 | Yes |

The issue is called a **semantic conflict**. The code fits together as text. The combined behaviour violates a rule. A **contract** is the written rule we give GhostMerge. For this example, the contract says the total must be zero or greater.

**Try this now.** Click **Change input**, choose ₹125 and leave both options enabled. The discount becomes ₹75. Subtract ₹50 and the final price is exactly zero. This case passes because the boundary is inclusive. Switch off the coupon and the result becomes ₹50.

## Read the source behind the picture

Click **Code changes**. Look at the green lines in `sales.py` and `coupons.py`. Then look at the common function in `service.py`.

```python
def total(subtotal, member, coupon):
    first = sale(subtotal, member)
    second = voucher(subtotal, coupon)
    return subtotal - first - second
```

Neither developer edited `total`. Its behaviour changed because the functions it calls changed. GhostMerge uses Python's `ast` module to read the structure of the source code. It records direct calls from `service.total` to the two helpers. The resulting graph helps explain the interaction. Dynamic dispatch, indirect imports and classes can escape this simple graph. The actual execution decides the outcome.

## Understand the detector

One experiment uses **the same arguments** on four snapshots. Its central rule is simple.

```python
merge_failure = base_ok and left_ok and right_ok and not merged_ok
```

Imagine using a ₹30 order with a ₹50 coupon. Branch B already returns −₹20. Blaming the merge would be wrong. GhostMerge labels that input **Prior failure** and excludes it from the merge verdict. Try it in the live version with both switches on.

The default grid includes 16 order amounts, two membership states and two coupon states. Multiplying 16 × 2 × 2 gives 64 inputs. Five inputs fail only after the merge. They all expose the same interaction, so describe them as five failing tests for one underlying bug.

## Understand the AI

Suppose you can afford just five tests on an expensive merged system. Which five should you try first?

For ₹100, the individual discounts consume 60% and 50% of the available ₹100 before reaching zero. For ₹1,000, the changes consume 60% and only 5%. The smaller order looks riskier. These are useful signals for ordering tests.

A **decision tree** asks a series of small numeric questions. A **random forest** combines many such trees. Ours has 19 trees. Each tree contributes a score and the average sets the test order.

- The model sees the base, A and B outputs and the bounds. It never receives the actual merged result before selecting tests.
- The six features describe the relative sizes, direction and available room for the two changes. Swapping A and B leaves the score unchanged.
- **Explore edge cases** takes high-scoring grid points and tries integer midpoints next to them. For example, ₹100 and ₹105 suggest ₹102. GhostMerge runs the new cases on the three earlier snapshots and reranks them, then tests the merge.
- Full mode checks all eligible inputs regardless of score. A low score never proves a case is safe. The score is a ranking signal, not a confidence percentage.
- With only five merge tests, the checkout example finds all five failures. There are still 59 untested merge cases in that restricted run.

### What did training actually show?

The training script simulated 24,000 examples with combinations of additive, capped, reinforced and damped effects. It used 6,400 separate synthetic examples for evaluation. The evaluation contained 200 groups of 32 candidate inputs, with a budget of five merged checks per group. Each method therefore tried 1,000 inputs.

| Selection method | Failing inputs found | Groups with at least one failure found |
| --- | ---: | ---: |
| First five in generated order | 154 | 81 |
| Random forest ranking | 468 | 103 |
| Simple arithmetic ranking | 477 | 103 |

The arithmetic baseline assumes both changes add and ranks their combined movement toward the limit. It slightly outperformed the model on this dataset. The model improved on taking the first five inputs, but there is no evidence yet that it beats a well-chosen rule on real repositories. The model also needs three preliminary runs per candidate. A tight merge budget saves only work on the merged snapshot. Measuring total time on real projects is a separate experiment.

## Find the transition between a pass and a failure

Click **Run tests**, then **Find boundary**. The initial grid contains ₹120 and ₹125. With both discounts, the former fails and the latter passes. GhostMerge first checks the integer midpoint ₹122. It fails. Next it checks ₹123, which passes.

- ₹122 minus the rounded-down 60% discount of ₹73 minus the coupon of ₹50 gives −₹1.
- ₹123 minus ₹73 minus ₹50 gives ₹0.

When the search finishes, select each button in the boundary panel. Only the amount changes. The model ranks what to try, and the pass/fail transition directs the next round of checks. This distinction is useful in an interview.

## Review the repair

Click **Review fix**. The example proposes `max(0, subtotal - first - second)`. That prevents negative totals, but would the business prefer to reject the coupon instead? A developer must choose. A lower bound alone cannot settle that policy. This patch is a rule-based example, and the test run measures its effects.

The checker runs the proposed version on the same selected cases. All five failures now satisfy the bound. The other 59 return exactly the same values as before. GhostMerge leaves the Git history untouched.

## Make it your own

1. In `ghostmerge/demos.py`, find the checkout coupon value `50` and change it to `30`. Before running again, predict what happens on a ₹100 order. With a 60% discount and a ₹30 coupon, the answer should be ₹10. Restore the original value after the experiment.
2. Create a fourth example. Try an exam portal where two independent bonus rules can push a mark above 100. Decide whether to cap the mark, reject one bonus or ask for review. Define a contract and write at least one new automated test.
3. Compare the model and arithmetic baseline on a separate set of hand-written branch pairs. Include a case where a change is already broken on one branch, a clean combination and a conflict that occurs only on the merge. Keep these examples separate from training.

## Interview pitch to practise

“GhostMerge tries a Git merge without changing the working branch. It compares one Python function on the common ancestor, both branches and the trial merge. A small model prioritizes inputs, then real execution checks a developer-defined rule. In the checkout example it exposed a negative bill on five of 64 inputs. The candidate fix repaired all five and preserved the other 59. My next step is testing more real repositories and comparing ML against a simple arithmetic baseline.”

Before adding this project to your résumé, be ready to make a change live, show the test result and explain why that outcome was expected.
