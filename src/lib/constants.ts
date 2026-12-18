import type { Difficulty, Priority, ProblemStatus, Source } from "./types.ts";

export const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];
export const SOURCES: Source[] = ["LeetCode", "GeeksforGeeks", "Both"];
export const PRIORITIES: Priority[] = ["Core", "Advanced", "Specialist"];
export const STATUSES: ProblemStatus[] = ["not_started", "attempted", "solved", "mastered"];

export const STATUS_LABEL: Record<ProblemStatus, string> = {
  not_started: "Pending",
  attempted: "Attempted",
  solved: "Solved",
  mastered: "Mastered",
};

export const DIFFICULTY_RANK: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };
export const PRIORITY_RANK: Record<Priority, number> = { Core: 0, Advanced: 1, Specialist: 2 };
export const STATUS_RANK: Record<ProblemStatus, number> = {
  not_started: 0,
  attempted: 1,
  solved: 2,
  mastered: 3,
};

/** Spaced-repetition offsets in days after the problem is solved. */
export const REVISION_OFFSETS = [1, 7, 21] as const;

export interface TopicDef {
  id: string;
  name: string;
  description: string;
  objectives: string[];
  related_concepts: string[];
  revision_notes: string;
  sort_order: number;
}

/** The 10 topic-wise sheets. Seeded into `public.topics` by migration. */
export const TOPIC_DEFS: TopicDef[] = [
  {
    id: "arrays-strings",
    name: "Arrays and Strings",
    description:
      "The foundation of most interview rounds: in-place array manipulation, hashing, prefix sums, two pointers, sliding windows and string processing.",
    objectives: [
      "Recognise when a hash map turns O(n²) into O(n)",
      "Use prefix sums / difference arrays for range queries",
      "Apply fixed and variable sliding windows with clear invariants",
      "Use two pointers on sorted data and in-place partitioning",
      "Handle string building, anagrams and palindromes efficiently in Java",
    ],
    related_concepts: ["Hashing", "Prefix sums", "Two pointers", "Sliding window", "Kadane", "Dutch national flag", "KMP / Z-function", "StringBuilder"],
    revision_notes:
      "- **Window invariant first**: write down what the window must satisfy before coding.\n- Prefix sum + hashmap of `sum → count` solves 'subarray sum equals K' type problems.\n- In Java prefer `int[26]` over `HashMap<Character,Integer>` for lowercase alphabets.\n- Watch integer overflow in sums — use `long`.",
    sort_order: 1,
  },
  {
    id: "binary-search-intervals",
    name: "Binary Search and Intervals",
    description:
      "Binary search on indices and on the answer space, sorting-based techniques, interval merging/scheduling and introductory greedy.",
    objectives: [
      "Write a bug-free lower/upper bound template",
      "Binary search on the answer (monotonic predicate)",
      "Search in rotated / 2D sorted structures",
      "Merge, insert and schedule intervals; sweep line",
      "Prove simple greedy choices with exchange arguments",
    ],
    related_concepts: ["Lower / upper bound", "Search on answer", "Sweep line", "Custom comparators", "Greedy exchange argument", "Meeting rooms"],
    revision_notes:
      "- Template: `lo = 0, hi = n` (exclusive), loop `while (lo < hi)`, `mid = lo + (hi - lo) / 2`.\n- For 'minimise the maximum' problems, binary search the answer and write `feasible(x)`.\n- Sort intervals by start for merging, by end for max non-overlapping.",
    sort_order: 2,
  },
  {
    id: "linked-lists-stacks-queues",
    name: "Linked Lists, Stacks and Queues",
    description:
      "Pointer manipulation on linked lists, stack-based parsing, queues/deques and monotonic stacks for next-greater style problems.",
    objectives: [
      "Reverse, merge and reorder lists with dummy nodes",
      "Detect cycles with fast/slow pointers",
      "Use monotonic stacks for next greater / histogram problems",
      "Use deques for sliding-window maximum",
      "Design LRU / min-stack style data structures",
    ],
    related_concepts: ["Dummy head", "Floyd cycle detection", "Monotonic stack", "Monotonic deque", "LRU cache", "ArrayDeque"],
    revision_notes:
      "- Use `ArrayDeque` (not `Stack`) in Java.\n- Monotonic stack: decide increasing vs decreasing by what you pop on.\n- Always draw pointer changes before writing list code.",
    sort_order: 3,
  },
  {
    id: "trees-bst",
    name: "Trees and BST",
    description:
      "Recursive thinking on binary trees, traversals (iterative and recursive), BST properties, LCA, views and serialization.",
    objectives: [
      "Write recursive DFS returning values up the tree",
      "Perform iterative in/pre/post-order and level-order traversals",
      "Use BST ordering for search, validation and k-th element",
      "Solve LCA, diameter and path-sum problems",
      "Serialize and deserialize trees",
    ],
    related_concepts: ["DFS / BFS", "Morris traversal", "LCA", "Tree DP", "BST invariants", "Serialization"],
    revision_notes:
      "- Decide: does the recursion return info to the parent, or update a global answer?\n- Validate BST with (min, max) bounds, not just parent comparison.\n- Level-order: capture `size = queue.size()` before the inner loop.",
    sort_order: 4,
  },
  {
    id: "graphs",
    name: "Graphs",
    description:
      "Graph modelling, BFS/DFS, connected components, topological sort, Union-Find, shortest paths (Dijkstra, Bellman-Ford, Floyd-Warshall) and MSTs.",
    objectives: [
      "Model grid and implicit graphs",
      "Topologically sort with Kahn's algorithm and DFS",
      "Implement Union-Find with path compression and union by rank",
      "Run Dijkstra with a priority queue; know when it fails",
      "Build MSTs with Kruskal and Prim; find bridges / articulation points",
    ],
    related_concepts: ["BFS / DFS", "Multi-source BFS", "Topological sort", "Union-Find", "Dijkstra", "Bellman-Ford", "Floyd-Warshall", "Kruskal / Prim", "Tarjan"],
    revision_notes:
      "- Shortest path in unweighted graph → BFS; non-negative weights → Dijkstra; negative edges → Bellman-Ford.\n- Skip stale PQ entries: `if (d > dist[u]) continue;`.\n- 0-1 BFS with a deque for 0/1 weights.",
    sort_order: 5,
  },
  {
    id: "dynamic-programming",
    name: "Dynamic Programming",
    description:
      "From memoised recursion to tabulation: 1D/2D DP, knapsack, subsequences, grid paths, interval DP, bitmask DP and state optimisation.",
    objectives: [
      "Define state, transition and base cases explicitly",
      "Convert memoisation to tabulation and optimise space",
      "Recognise knapsack, LIS, LCS and edit-distance families",
      "Solve interval DP (burst balloons, matrix chain)",
      "Apply bitmask and digit DP on small state spaces",
    ],
    related_concepts: ["Memoisation", "Tabulation", "0/1 and unbounded knapsack", "LIS / LCS", "Interval DP", "Bitmask DP", "Space optimisation"],
    revision_notes:
      "- Say the state out loud: `dp[i][j]` = answer for ... .\n- Order loops so dependencies are computed first.\n- 0/1 knapsack 1D: iterate capacity **backwards**; unbounded: forwards.",
    sort_order: 6,
  },
  {
    id: "heaps-greedy",
    name: "Heaps and Greedy",
    description:
      "Priority queues for top-K, merging and scheduling; two-heap medians; greedy choices with proofs.",
    objectives: [
      "Use min/max heaps for top-K and k-way merge",
      "Maintain running median with two heaps",
      "Schedule tasks with heaps and greedy ordering",
      "Justify greedy choices (exchange argument, stays-ahead)",
    ],
    related_concepts: ["PriorityQueue", "Top-K", "K-way merge", "Two heaps", "Greedy scheduling", "Lazy deletion"],
    revision_notes:
      "- Java `PriorityQueue` is a min-heap; use `(a, b) -> Integer.compare(b, a)` for max.\n- Top-K largest → min-heap of size K.\n- Never use `a - b` comparators when overflow is possible.",
    sort_order: 7,
  },
  {
    id: "backtracking-tries",
    name: "Backtracking and Tries",
    description:
      "Systematic search with pruning — subsets, permutations, combinations, constraint problems — and prefix trees for word problems.",
    objectives: [
      "Write the choose / explore / un-choose template",
      "Handle duplicates by sorting and skipping",
      "Prune early with constraints (N-Queens, Sudoku)",
      "Implement a Trie with insert / search / prefix",
      "Combine Trie with DFS (Word Search II)",
    ],
    related_concepts: ["Recursion tree", "Pruning", "Subsets / permutations", "Constraint satisfaction", "Trie", "Bit tricks"],
    revision_notes:
      "- Copy the path only when recording an answer: `res.add(new ArrayList<>(path))`.\n- Duplicates: sort, then `if (i > start && a[i] == a[i-1]) continue;`.\n- Trie node: `TrieNode[] next = new TrieNode[26]; boolean end;`.",
    sort_order: 8,
  },
  {
    id: "advanced-ds-algorithms",
    name: "Advanced Data Structures and Algorithms",
    description:
      "Fenwick trees, segment trees, ordered maps, sparse tables, string hashing and other tools that show up in Google-level hard rounds.",
    objectives: [
      "Implement a Fenwick tree for prefix sums with updates",
      "Implement a segment tree (point update, range query, lazy propagation)",
      "Use TreeMap / TreeSet for ordered queries",
      "Count inversions with merge sort / BIT",
      "Apply rolling hash and KMP for string matching",
    ],
    related_concepts: ["Fenwick tree (BIT)", "Segment tree", "Lazy propagation", "TreeMap", "Sparse table", "Rolling hash", "KMP", "Coordinate compression"],
    revision_notes:
      "- BIT is 1-indexed: `for (i++; i <= n; i += i & -i)`.\n- Coordinate-compress values before using a BIT on large ranges.\n- `TreeMap.floorKey / ceilingKey` solve many 'nearest' queries.",
    sort_order: 9,
  },
  {
    id: "matrices-patterns",
    name: "Matrices and Other Patterns",
    description:
      "Matrix traversal and transformation, math and bit-manipulation patterns, design problems and mixed Google-style questions.",
    objectives: [
      "Traverse matrices in spiral / diagonal order",
      "Rotate and transform matrices in place",
      "Use bit manipulation tricks confidently",
      "Solve design problems (iterators, caches, rate limiters)",
      "Stay sharp on mixed, unlabelled problems",
    ],
    related_concepts: ["Matrix traversal", "In-place transforms", "Bit manipulation", "Math / number theory", "Object-oriented design", "Randomised algorithms"],
    revision_notes:
      "- Spiral: maintain four boundaries and shrink after each side.\n- Rotate 90° clockwise = transpose + reverse each row.\n- `x & (x - 1)` clears the lowest set bit.",
    sort_order: 10,
  },
];

export const TOPIC_NAME: Record<string, string> = Object.fromEntries(
  TOPIC_DEFS.map((t) => [t.id, t.name]),
);

export interface WeekDef {
  week: number;
  month: 1 | 2 | 3;
  title: string;
  topics: string[];
  goals: string[];
  /** Mock interviews expected this week (week 11–12). */
  mockTarget?: number;
}

export const MONTH_TITLES: Record<1 | 2 | 3, string> = {
  1: "Month 1 · Core DSA",
  2: "Month 2 · Intermediate & Advanced DSA",
  3: "Month 3 · Advanced Problem-Solving",
};

export const ROADMAP: WeekDef[] = [
  { week: 1, month: 1, title: "Arrays, Hashing & Prefix Sums", topics: ["Arrays", "Hashing", "Prefix sums"],
    goals: ["Finish all planned array & hashing problems", "Write a prefix-sum template from memory", "Journal at least 3 key observations"] },
  { week: 2, month: 1, title: "Two Pointers, Sliding Window & Strings", topics: ["Two pointers", "Sliding window", "String algorithms"],
    goals: ["Solve variable-window problems without hints", "Learn KMP or Z-function", "Complete day-1 revisions on time"] },
  { week: 3, month: 1, title: "Binary Search, Sorting, Intervals & Greedy", topics: ["Binary search", "Sorting", "Intervals", "Greedy basics"],
    goals: ["Master binary search on the answer", "Solve 3 interval problems under 25 min", "Explain one greedy proof out loud"] },
  { week: 4, month: 1, title: "Linked Lists, Stacks, Queues & Monotonic Stacks", topics: ["Linked lists", "Stacks", "Queues", "Monotonic stacks"],
    goals: ["Implement LRU cache in Java from scratch", "Solve histogram / trapping rain water", "Month-1 checkpoint: review weak topics"] },
  { week: 5, month: 2, title: "Binary Trees, BSTs & Traversals", topics: ["Binary trees", "Binary search trees", "Tree traversals"],
    goals: ["Iterative traversals without notes", "Solve LCA and serialize/deserialize", "Finish week-1 problems' 21-day revisions"] },
  { week: 6, month: 2, title: "Graphs: BFS, DFS, Topo Sort & Union-Find", topics: ["Graphs", "BFS", "DFS", "Topological sorting", "Union Find"],
    goals: ["Write Union-Find with path compression from memory", "Solve course schedule both ways", "Grid BFS under 20 min"] },
  { week: 7, month: 2, title: "Shortest Paths, MST & Advanced Graphs", topics: ["Shortest paths", "Dijkstra", "Minimum spanning trees", "Advanced graph problems"],
    goals: ["Dijkstra + Bellman-Ford implementations", "Kruskal and Prim", "One hard graph problem per day"] },
  { week: 8, month: 2, title: "Heaps, Greedy, Backtracking & Tries", topics: ["Heaps", "Priority queues", "Greedy", "Backtracking", "Tries"],
    goals: ["Two-heap median and k-way merge", "N-Queens and Word Search II", "Month-2 checkpoint mock interview"] },
  { week: 9, month: 3, title: "DP Fundamentals: Knapsack, Subsequences, Grid", topics: ["Dynamic programming fundamentals", "Knapsack", "Subsequences", "Grid DP"],
    goals: ["State → transition → base case for every problem", "LIS in O(n log n)", "Space-optimise at least 3 solutions"] },
  { week: 10, month: 3, title: "Advanced DP, Fenwick & Segment Trees", topics: ["Advanced DP", "Interval DP", "Fenwick trees", "Segment trees", "Advanced algorithms"],
    goals: ["Interval DP (burst balloons)", "Implement BIT and segment tree", "Count inversions two ways"] },
  { week: 11, month: 3, title: "Google-Focused Revision & Weak Topics", topics: ["Google-focused problem revision", "Weak-topic improvement", "Timed coding exercises"],
    goals: ["Clear the revision backlog", "45-minute timed sets on weak topics", "At least 2 mock interviews"], mockTarget: 2 },
  { week: 12, month: 3, title: "Mock Interviews & Final Preparation", topics: ["Mock interviews", "Revision", "Interview simulations", "Final preparation"],
    goals: ["4+ full mock interviews", "Revise all mastered problems' key observations", "Rest the day before the interview"], mockTarget: 4 },
];

/**
 * Default roadmap week for a (topic, subtopic) pair. Used for the starter dataset
 * and for imported problems that do not specify a week.
 */
export function defaultWeek(topicId: string, subtopic: string): number {
  const s = subtopic.toLowerCase();
  switch (topicId) {
    case "arrays-strings":
      return /two pointer|sliding|window|string|palindrome|anagram|substring|kmp/.test(s) ? 2 : 1;
    case "binary-search-intervals":
      return 3;
    case "linked-lists-stacks-queues":
      return 4;
    case "trees-bst":
      return 5;
    case "graphs":
      return /shortest|dijkstra|bellman|floyd|mst|spanning|kruskal|prim|bridge|articulation|tarjan|advanced/.test(s) ? 7 : 6;
    case "heaps-greedy":
    case "backtracking-tries":
      return 8;
    case "dynamic-programming":
      return /interval|advanced|bitmask|digit|partition|game|matrix chain|burst/.test(s) ? 10 : 9;
    case "advanced-ds-algorithms":
      return 10;
    case "matrices-patterns":
      return 11;
    default:
      return 11;
  }
}
