# Quick Create and evolutionary search

Quick Create adds a simpler way to search the same physical set. The existing advanced generator, inventory editor, color workflows, shared-stock allocations, calibration, gallery and exports remain available.

## Choose a build

Enter the exact number of pieces per construction and how many different constructions to return. Parts, legal colors, orientations and support placements are sampled automatically from the enabled inventory. Each result must have the requested piece count and a different geometry; paint changes alone do not create another structure.

The results are independent alternatives by default. A result does not permanently consume the set. In shared-inventory mode the quick search uses the enabled stock left after existing reservations. The advanced shared-inventory workflow remains the way to allocate several constructions for simultaneous building.

The optional preference controls say what to favor. Each weight can be set independently from 0 to 100. They are relative influences and do not need to add to 100. A zero weight disables that preference. For example, increasing Height while lowering Width asks the search to favor taller forms over spread-out forms, within the same inventory, size and physical limits.

When every preference is zero, the search uses a seeded random/diverse selection mode. Randomized search does not assign equal probability to every conceivable arrangement: physical feasibility, stock, the decoder and evolutionary selection intentionally bias which combinations are explored.

| Preference | What it rewards |
|---|---|
| Height | Greater overall height within the configured workspace limit |
| Width | Greater horizontal spread within the workspace limit |
| Stacking | Elevated pieces and cohesion of a conservative supporting-parent tree, helping distinguish a build from loose pieces spread over the table; it does not count every possible physical contact |
| Shape variety | Use of different available geometric types |
| Symmetry | Geometric agreement under reflection, without making symmetry a mandatory constraint |
| Novelty | Forms that differ from other candidates considered in this run |
| Stability | More planar support margin above the mandatory minimum |

Preferences rank feasible candidates. They cannot override the exact count, physical stock, collision rules, release simulation, robustness trials or assembly checks. A high Height weight is not a guarantee of the tallest possible construction. If the search cannot verify the requested number within its budget, it keeps verified results and reports the shortfall.

## How evolution differs from random restarts

A genome describes choices that affect the actual construction, including part selection, order, orientation and support placement. A population begins with different randomized genomes. Selection favors better candidates according to the chosen weights; crossover combines parent choices, mutation changes choices and new random immigrants keep the population from collapsing onto one family. Elites preserve useful discoveries. Candidate geometry is deduplicated independently of paint.

Inventory, collision-free placement, downward insertion and loaded-ancestor checks screen every decoded prefix. The existing planar static solver must also pass before a candidate enters the parent population, archive or fitness selection. A real one-second release probe then rejects persistent motion-limit violations and divergence before selection. It does not reject merely because a short probe has not yet settled, and it is never an acceptance certificate. Its settled poses also receive a conservative original-order prefix insertion check, which prunes layouts that the unchanged swept-envelope assembler cannot certify after contact compression. This is a generation heuristic, not proof of physical impossibility. Positive and negative geometry results are cached. A diverse bounded shortlist receives the full current physical and assembly validation. Only complete accepted proofs enter the accepted gallery. Every chosen planning generation runs before proof selection. After planning is complete, expensive proof attempts stop when the requested number has passed or the retry ceiling is reached.

The quick sampler currently grows upright supporting-parent trees. Boxes and upright cylinders can serve as sampled bearing parents; arches, triangles and half-discs remain available as top or ground pieces. This is a conservative generation heuristic, not a claim that every other physical arrangement is impossible. The advanced generator and editor retain their existing construction and validation capabilities. Arbitrary tilted assemblies and all possible multi-support or interlocking arrangements are outside the quick sampler's search space.

Quick, Balanced and Thorough are effort budgets rather than guarantees. More generations explore more descendants; more physical checks can establish more accepted results but are substantially more expensive because every forward assembly prefix is released independently. The exact seed and configuration are retained with results for replay. A new unlocked run uses a new seed; locking the seed repeats the same randomized choices under unchanged inputs.

Fitness features are bounded from zero to one before applying the relative weights. Height and horizontal span use saturating normalizations, so one measurement in millimeters cannot overwhelm the other preferences. Symmetry checks mirrored geometry with orientation; novelty ignores paint and includes composition and form descriptors. Proof candidates suppress near-identical layout families and require meaningful descriptor separation. The full-proof ceiling scales with the requested result count; it is a retry limit, not permission to accept fewer pieces or skip a gate.

The first implementation supports pause and cancellation at safe candidate/validation boundaries and retains completed results. A cancelled numerical validation may finish its current check before stopping. It does not claim resumable evolutionary checkpoints or exhaustive enumeration of all possible constructions.

## Configuration selection and limits

The recommended starting point is Quick discovery with balanced preference weights. This complete configuration reached the requested three 25-piece constructions in the prospective verification run:

| Setting | Default |
|---|---|
| Population | 8 genomes |
| Planning generations | 3, up to 24 proposals before duplicate/rejection handling |
| Parent selection | Tournament of 3 |
| Elites | 1 per generation |
| New random immigrants | 2 per later generation, 25% of the population |
| Crossover probability | 85% per offspring |
| Mutation probability | 28% per slot, with additional mutation opportunities for global placement traits |
| Motion rejection probe | 1 simulated second; only irreversible motion maxima/divergence reject |
| Full-proof retry ceiling | The larger of 3 and twice the requested result count, capped at 100; the default three-result request has a ceiling of 6 and stops as soon as three pass |
| Default relative weights | Height 20, Width 10, Stacking 20, Shape variety 15, Symmetry 5, Novelty 20, Stability 10 |

Balanced remains available for deeper refinement: 12 genomes over 6 generations, a base full-proof ceiling of 6 and two attempts per requested result. Thorough uses 20 genomes over 10 generations and up to three attempts per requested result, with a base ceiling of 10 and the same overall cap. More planning and proof opportunities are not promises of more accepted results. Quick retains genuine crossover and mutation while keeping a larger proportion of fresh random immigrants and spending less time refining one lineage.

The recommendation is an empirical default for this inventory and implementation, not a universal or global optimum. User weights change the objective; there is no single configuration that is optimal for every preference. Benchmark reports distinguish planning-only candidate quality from actual eight-gate physical acceptance. Reproducible commands and executed results are maintained alongside this document in the evolution benchmark JSON files.

The prior random contact sampler was measured with 24 attempts for each of seeds 11, 42 and 137, at both requested sizes. The following are real inventory/static planning checks, not full physical acceptance:

| Pieces | Attempts | Complete placements | Static screens passed | Approximate screening time per attempt | Mean largest contact component among static survivors |
|---|---:|---:|---:|---:|---:|
| 25 | 72 | 71 | 40 | 170 ms | 34% of pieces |
| 50 | 72 | 53 | 11 | 206 ms | 29% of pieces |

These measurements show why exact count alone does not make a coherent construction: a candidate can contain many pieces while distributing them across several separate contact groups. They motivate the stacking/cohesion preference and preserving several different promising families before spending time on full simulation. This baseline used the original 400 mm horizontal limits. Quick Create derives a minimum 400 mm workspace that grows with piece count, so this is diagnostic evidence rather than a controlled claim of speedup or acceptance-rate improvement over the final sampler. Timings describe this workspace under concurrent development, not a guaranteed runtime on another computer. The complete candidate records are in `evolution-benchmark-baseline.json`.

Reproduce this baseline with `node scripts/benchmark-evolution.mjs --baseline`. Planning-only evolutionary comparisons use `--plan`; actual default-physics proof runs use `--full`. Each mode labels its evidence scope in the generated JSON. `--counts`, `--seeds`, `--efforts`, `--population`, `--generations`, `--physics-budget`, `--results`, `--weights` and `--out` allow the tested configuration to be made explicit. Planning mode never labels a candidate physically accepted.

## Executed physical verification

The prospective release 1.0.1 run used exact count 25, target three, seed 42, Quick effort, the weights above and a six-attempt full-proof ceiling. It completed in **234.6 seconds, about 3.9 minutes**, with **three accepted constructions from five new full proofs and no reuse of prior full proofs**. Each result used exactly 25 physical pieces and passed all eight unchanged gates, three 10-second robustness trials and all 25 assembly prefixes released for 10 seconds each. The run produced 24 proposals, performed 21 one-second probes, rejected three early motion failures and five probe-settled insertion failures, and retained 13 unique viable plans. It executed seven crossovers, 76 mutations and four new immigrants.

The accepted constructions were 135 mm, 90 mm and 150 mm high. One was a generation-two immigrant; the other two were crossover-and-mutation descendants from generations three and two. Both inherited improvement and fresh random exploration therefore contributed to the result. The full evidence is retained in `examples/evolution-25-quick-proof.json` and the canonical `examples/evolution-25-proof.json`.

This measured success supports Quick discovery with the six-attempt ceiling as the practical starting configuration for the default three-build request. The final default change merely selects that same tested effort and ceiling; it does not alter the sampler, physical settings or gates. Three attempts alone would have returned only two builds in this run. The result does not establish that Quick universally outperforms Balanced: the earlier experiments also used a less selective planning screen, so their timings are not a controlled comparison of effort alone.

| Release verification | Requested | Actual new full proofs | Accepted | Observed wall time |
|---|---:|---:|---:|---:|
| Quick 1.0.1, 25 pieces | 3 | 5, within a ceiling of 6 | 3 | 234.6 s |

## Diagnostic campaigns and scope

The motion-probe-aware sampler was tested with the actual inventory, seed 42 and the default physical settings before the final settled-insertion precheck was added. These are full releases, not mock validators or planning-only scores:

| Pieces per build | Requested builds | Full-proof ceiling | Fully accepted | Observed wall time |
|---|---:|---:|---:|---:|
| 25 | 3 | 6 | 2 | 676.9 s, about 11.3 minutes |
| 25, explicit continuation | 3 | 9 | 2 | 290.7 s for the continuation stage, with six prior proof records reused after fresh nominal replay checks |
| 50 | 1 | 6 | 1, on its first full proof | 755.8 s, about 12.6 minutes |

Every accepted result passed all eight gates, a 10-second nominal release, three 10-second uncertainty trials and an independent 10-second release of every assembly prefix. The 50-piece run evolved 72 proposals, performed 62 independent static checks and 58 one-second rejection probes, rejected 19 early motion failures and retained 39 unique viable plans before full proof selection. Its accepted result was about 239.8 mm tall. The complete accepted proof is in `examples/evolution-50-proof.json`.

The six-proof 25-piece campaign is retained in `docs/evolution-25-six-proof-run.json`. Its first four full attempts included three conservative insertion/assembly failures and one robustness failure; its fifth and sixth attempts were accepted crossover-and-mutation descendants from generations five and six. The explicit nine-proof continuation is in `examples/evolution-25-proof-continued.json`. It retained those two accepted results but found no third: two fresh attempts failed assembly and one failed robustness. Each reused prior record first received a fresh 10-second nominal replay with exactly matching recorded terminal poses and metrics. Increasing the retry ceiling alone therefore did not demonstrate a better practical default.

An audit of those nine cases found that the original-order insertion test on their one-second settled probe poses rejected all five later assembly failures and both robustness failures while retaining both fully accepted 25-piece cases. An independent positive-control audit also retained the genuinely accepted 50-piece construction with zero insertion failures. These retrospective observations motivated applying that additional conservative precheck before parent selection. They are recorded in `evolution-probe-insertion-audit.json` and `evolution-insertion-positive-control-50.json`; they do not replace fresh full physical verification of the resulting population.

The observed times include concurrent work in this Windows workspace and should not be treated as guarantees. This is a genuinely computational generator: larger assemblies and compound arch collision geometry can take minutes to verify. More proof retries improve the opportunity to reach the requested number but cannot guarantee it. A recommended starting configuration is a bounded quality/runtime choice, not a claim that its score or topology is globally optimal.

The design borrows the idea of retaining useful behavioral diversity from [Mouret and Clune, *Illuminating search spaces by mapping elites* (2015)](https://arxiv.org/abs/1504.04909), and novelty under minimum feasibility criteria from [Lehman, *Evolution Through the Search for Novelty* (2012)](https://stars.library.ucf.edu/etd/2214/). The implementation uses its own weighted evolutionary search and novelty archive; it does not claim to implement the full MAP-Elites algorithm.

Photo-derived dimensions and material settings remain estimates. Finite simulations and Monte Carlo trials are conditional computational evidence, not real-world experimental verification. Existing planar-bearing and vertical-insertion limitations continue to apply.
