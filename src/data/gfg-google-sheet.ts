/**
 * GeeksforGeeks "Google SDE Sheet" — question titles and article URLs as listed on
 * https://www.geeksforgeeks.org/dsa/google-sde-sheet-interview-questions-and-answers/
 *
 * Each row either:
 *   - `same`: names an equivalent problem already in the starter set → that problem gets
 *     this verified GfG URL and GfG title (no duplicate is created), or
 *   - `add`: defines a new catalog problem (dataset 'gfg_google'), optionally with a
 *     LeetCode slug when the same problem exists on LeetCode.
 * Rows whose URL repeats an earlier row are merged (both GfG titles are kept).
 */
import type { Difficulty, Priority } from "../lib/types.ts";

export type GfgRow =
  | { section: string; title: string; url: string; same: string }
  | { section: string; title: string; url: string; add: { topic: string; subtopic: string; difficulty: Difficulty; priority?: Priority; lc?: string; name?: string } };

const G = "https://www.geeksforgeeks.org/dsa/";
const S = (section: string, title: string, path: string, same: string): GfgRow => ({ section, title, url: G + path, same });
const A = (section: string, title: string, path: string, topic: string, subtopic: string, difficulty: Difficulty, lc?: string, name?: string, priority?: Priority): GfgRow =>
  ({ section, title, url: path.startsWith("http") ? path : G + path, add: { topic, subtopic, difficulty, lc, name, priority } });

const AR = "arrays-strings", BS = "binary-search-intervals", LL = "linked-lists-stacks-queues", TR = "trees-bst", GR = "graphs", DP = "dynamic-programming", HG = "heaps-greedy", BT = "backtracking-tries", ADV = "advanced-ds-algorithms", MX = "matrices-patterns";

export const GFG_GOOGLE_SHEET: GfgRow[] = [
  // ── Array
  A("Array", "Wave array", "sort-array-wave-form-2/", AR, "Arrays", "Easy"),
  A("Array", "Subarray with given sum", "find-subarray-with-given-sum/", AR, "Sliding window", "Medium"),
  S("Array", "Majority element", "majority-element/", "Majority Element"),
  S("Array", "Peak element", "find-a-peak-in-a-given-array/", "Find Peak Element"),
  A("Array", "Three sum closest", "find-a-triplet-in-an-array-whose-sum-is-closest-to-a-given-number/", AR, "Two pointers", "Medium", "3sum-closest"),
  S("Array", "Number of subarrays having sum exactly equal to k", "number-subarrays-sum-exactly-equal-k/", "Subarray Sum Equals K"),
  S("Array", "Kadane's Algorithm", "largest-sum-contiguous-subarray/", "Maximum Subarray"),
  A("Array", "Find the element that appears once", "find-the-element-that-appears-once/", MX, "Bit manipulation", "Medium"),
  S("Array", "Find the minimum element in a sorted and rotated array", "find-minimum-element-in-a-sorted-and-rotated-array/", "Find Minimum in Rotated Sorted Array"),
  A("Array", "Search a word in a 2d grid of characters", "search-a-word-in-a-2d-grid-of-characters/", MX, "Matrices", "Medium"),
  A("Array", "Find surpasser count of each element in array", "find-surpasser-count-of-each-element-in-array/", ADV, "Merge sort / BIT", "Hard"),
  A("Array", "Smallest absolute difference", "k-th-smallest-absolute-difference-two-elements-array/", BS, "Binary search on answer", "Hard", "find-k-th-smallest-pair-distance"),
  A("Array", "Sum of bit differences among all pairs", "sum-of-bit-differences-among-all-pairs/", MX, "Bit manipulation", "Medium"),
  A("Array", "Count more than n/k occurrences", "print-all-array-elements-appearing-more-than-n-k-times/", AR, "Hashing", "Medium"),
  S("Array", "Capacity to ship packages within d days", "capacity-to-ship-packages-within-d-days/", "Capacity To Ship Packages Within D Days"),
  A("Array", "Stock buy and sell - multiple transaction allowed", "stock-buy-sell/", AR, "Greedy basics", "Medium", "best-time-to-buy-and-sell-stock-ii"),
  A("Array", "Maximum product subarray", "maximum-product-subarray/", AR, "Arrays", "Medium", "maximum-product-subarray"),
  A("Array", "Rearrange array elements by sign", "rearrange-array-alternating-positive-negative-items-o1-extra-space/", AR, "Arrays", "Medium"),
  A("Array", "Minimum swaps required to group all 1's together", "minimum-swaps-required-group-1s-together/", AR, "Sliding window", "Medium"),
  // ── String
  S("String", "Valid Expression", "check-for-balanced-parentheses-in-an-expression/", "Valid Parentheses"),
  A("String", "Multiply large numbers represented as strings", "multiply-large-numbers-represented-as-strings/", AR, "String algorithms", "Medium", "multiply-strings"),
  A("String", "Minimum indexed character", "find-character-first-string-present-minimum-index-second-string/", AR, "Hashing", "Easy"),
  A("String", "Find maximum number possible by doing at-most k swaps", "find-maximum-number-possible-by-doing-at-most-k-swaps/", BT, "Backtracking", "Hard"),
  A("String", "Uncommon characters", "find-uncommon-characters-two-strings/", AR, "Hashing", "Easy"),
  A("String", "License key formatting", "license-key-formatting/", AR, "String algorithms", "Easy", "license-key-formatting"),
  A("String", "Minimum insertions to form a palindrome", "minimum-insertions-to-form-a-palindrome-dp-28/", DP, "Subsequences", "Hard", "minimum-insertion-steps-to-make-a-string-palindrome"),
  A("String", "Longest Repeating Subsequence", "longest-repeating-subsequence/", DP, "Subsequences", "Medium"),
  S("String", "Alien Dictionary", "given-sorted-dictionary-find-precedence-characters/", "Alien Dictionary"),
  A("String", "Anagram Palindrome", "check-characters-given-string-can-rearranged-form-palindrome/", AR, "Hashing", "Easy"),
  S("String", "Longest Palindromic Substring", "longest-palindromic-substring/", "Longest Palindromic Substring"),
  A("String", "Rabin-Karp algorithm for pattern searching", "rabin-karp-algorithm-for-pattern-searching/", AR, "String algorithms (rolling hash)", "Medium", undefined, undefined, "Advanced"),
  A("String", "Longest prefix which is also suffix", "longest-prefix-also-suffix/", AR, "String algorithms (KMP)", "Hard", undefined, undefined, "Advanced"),
  A("String", "Isomorphic Strings Check", "check-if-two-given-strings-are-isomorphic-to-each-other/", AR, "Hashing", "Easy", "isomorphic-strings"),
  S("String", "Smallest window in a string containing all characters of other string", "find-the-smallest-window-in-a-string-containing-all-characters-of-another-string/", "Minimum Window Substring"),
  S("String", "Longest Substring Without Repeating Characters", "length-of-the-longest-substring-without-repeating-characters/", "Longest Substring Without Repeating Characters"),
  // ── Linked List
  A("Linked List", "Nth node from end of linked list", "nth-node-from-the-end-of-a-linked-list/", LL, "Linked lists", "Easy"),
  S("Linked List", "Reverse a linked list", "reverse-a-linked-list/", "Reverse Linked List"),
  S("Linked List", "Detect loop in a linked list", "detect-loop-in-a-linked-list/", "Linked List Cycle"),
  A("Linked List", "Delete a node from linked list without head pointer", "delete-a-node-from-linked-list-without-head-pointer/", LL, "Linked lists", "Easy", "delete-node-in-a-linked-list"),
  A("Linked List", "Find length of loop", "find-length-of-loop-in-linked-list/", LL, "Linked lists", "Easy"),
  A("Linked List", "Insert in a sorted list", "given-a-linked-list-which-is-sorted-how-will-you-insert-in-sorted-way/", LL, "Linked lists", "Easy"),
  A("Linked List", "Pairwise swap nodes of a given linked list", "pairwise-swap-elements-of-a-given-linked-list/", LL, "Linked lists", "Medium", "swap-nodes-in-pairs"),
  A("Linked List", "Sort a linked list of 0s, 1s and 2s", "sort-a-linked-list-of-0s-1s-or-2s/", LL, "Linked lists", "Medium"),
  A("Linked List", "Reverse a sublist of a linked list", "reverse-sublist-linked-list/", LL, "Linked lists", "Medium", "reverse-linked-list-ii"),
  A("Linked List", "Reverse a doubly linked list", "reverse-a-doubly-linked-list/", LL, "Linked lists", "Easy"),
  A("Linked List", "Swap k-th nodes in linked list", "swap-kth-node-from-beginning-with-kth-node-from-end-in-a-linked-list/", LL, "Linked lists", "Medium", "swapping-nodes-in-a-linked-list"),
  // ── Stack & Queue
  A("Stack", "Delete middle element of a stack", "delete-middle-element-stack/", LL, "Stacks", "Easy"),
  A("Stack", "Stack Permutations", "stack-permutations-check-if-an-array-is-stack-permutation-of-other/", LL, "Stacks", "Medium"),
  A("Stack", "Design a stack with operations on middle element", "design-a-stack-with-find-middle-operation/", LL, "Design", "Medium"),
  A("Stack", "Infix to postfix expression", "convert-infix-expression-to-postfix-expression/", LL, "Stacks", "Medium"),
  A("Queue", "The Celebrity Problem", "the-celebrity-problem/", LL, "Stacks", "Medium"),
  S("Queue", "Maximum rectangular area in a histogram", "largest-rectangular-area-in-a-histogram-using-stack/", "Largest Rectangle in Histogram"),
  A("Queue", "Max rectangle", "maximum-size-rectangle-binary-sub-matrix-1s/", LL, "Monotonic stacks", "Hard", "maximal-rectangle"),
  A("Queue", "Length of the longest valid substring", "length-of-the-longest-valid-substring/", LL, "Stacks", "Hard", "longest-valid-parentheses"),
  S("Queue", "Find the first circular tour that visits all petrol pumps", "find-a-tour-that-visits-all-stations/", "Gas Station"),
  { section: "Queue", title: "LRU Cache Implementation", url: "https://www.geeksforgeeks.org/system-design/lru-cache-implementation/", same: "LRU Cache" },
  S("Queue", "Minimum time required to rot all oranges", "minimum-time-required-so-that-all-oranges-become-rotten/", "Rotting Oranges"),
  S("Queue", "Sliding window maximum (maximum of all subarrays of size k)", "sliding-window-maximum-maximum-of-all-subarrays-of-size-k/", "Sliding Window Maximum"),
  // ── Searching
  A("Searching", "Subarray with given sum", "find-subarray-with-given-sum/", AR, "Sliding window", "Medium"),
  A("Searching", "Kth smallest element", "kth-smallest-largest-element-in-unsorted-array/", HG, "Heaps", "Medium"),
  S("Searching", "Find a peak element", "find-a-peak-in-a-given-array/", "Find Peak Element"),
  S("Searching", "Search in a rotated array", "search-an-element-in-a-sorted-and-pivoted-array/", "Search in Rotated Sorted Array"),
  S("Searching", "The Painter's Partition Problem-II", "painters-partition-problem/", "Split Array Largest Sum"),
  A("Searching", "Minimum number of times a has to be repeated such that b is a substring of it", "minimum-number-of-times-a-has-to-be-repeated-such-that-b-is-a-substring-of-it/", AR, "String algorithms", "Medium", "repeated-string-match"),
  S("Searching", "Koko Eating Bananas", "koko-eating-bananas/", "Koko Eating Bananas"),
  A("Searching", "Next greater number set digits", "find-next-greater-number-set-digits/", AR, "Arrays", "Medium"),
  S("Searching", "Median of 2 sorted arrays of different sizes", "median-of-two-sorted-arrays-of-different-sizes/", "Median of Two Sorted Arrays"),
  A("Searching", "Maximum no of 1's row", "find-the-row-with-maximum-number-1s/", BS, "Binary search", "Medium"),
  A("Searching", "Elements in the range", "check-if-an-array-contains-all-elements-of-a-given-range/", AR, "Arrays", "Easy"),
  S("Searching", "Search in a row wise and column wise sorted matrix", "search-in-row-wise-and-column-wise-sorted-matrix/", "Search a 2D Matrix II"),
  A("Searching", "Minimize coin removal for bounded pile differences", "remove-minimum-coins-such-that-absolute-difference-between-any-two-piles-is-less-than-k/", BS, "Sorting", "Medium"),
  // ── Sorting
  A("Sorting", "Floor in a sorted array", "floor-in-a-sorted-array/", BS, "Binary search", "Easy"),
  S("Sorting", "Find all triplets with zero sum", "find-triplets-array-whose-sum-equal-zero/", "3Sum"),
  S("Sorting", "Count Inversions", "inversion-count-in-array-using-merge-sort/", "Count Inversions"),
  S("Sorting", "Sort an array of 0s, 1s and 2s", "sort-an-array-of-0s-1s-and-2s/", "Sort Colors"),
  S("Sorting", "Minimum Platforms", "minimum-number-platforms-required-railwaybus-station/", "Minimum Platforms"),
  A("Sorting", "Count the number of possible triangles", "find-number-of-triangles-possible/", BS, "Sorting", "Medium", "valid-triangle-number"),
  A("Sorting", "At least two greater elements", "find-elements-array-least-two-greater-elements/", BS, "Sorting", "Easy"),
  A("Sorting", "Maximum Intervals Overlap", "find-the-point-where-maximum-intervals-overlap/", BS, "Intervals", "Medium"),
  A("Sorting", "Next Greater Even Number", "find-next-greater-number-set-digits/", AR, "Arrays", "Medium"),
  S("Sorting", "Count Smaller elements", "count-smaller-elements-on-right-side/", "Count of Smaller Numbers After Self"),
  A("Sorting", "Chocolate Distribution Problem", "chocolate-distribution-problem/", BS, "Sorting", "Easy"),
  A("Sorting", "Sort elements by frequency", "sort-elements-by-frequency-using-stl/", BS, "Sorting", "Medium"),
  A("Sorting", "Merge Two Sorted Arrays Without Extra Space", "merge-two-sorted-arrays-o1-extra-space/", BS, "Sorting", "Hard"),
  // ── Hash
  A("Hash", "Check if an array is subset of another array", "find-whether-an-array-is-subset-of-another-array-set-1/", AR, "Hashing", "Easy"),
  A("Hash", "Count subarrays with given XOR", "count-number-subarrays-given-xor/", AR, "Prefix sums", "Medium"),
  S("Hash", "Smallest range with elements from k sorted lists", "find-smallest-range-containing-elements-from-k-lists/", "Smallest Range Covering Elements from K Lists"),
  // ── Heap
  A("Heap", "Count pairs with given sum", "count-pairs-with-given-sum/", AR, "Hashing", "Easy"),
  S("Heap", "Longest Consecutive Subsequence", "longest-consecutive-subsequence/", "Longest Consecutive Sequence"),
  A("Heap", "Triplet sum in array", "find-a-triplet-that-sum-to-a-given-value/", AR, "Two pointers", "Medium"),
  A("Heap", "Largest subarray of 0's and 1's", "largest-subarray-with-equal-number-of-0s-and-1s/", AR, "Prefix sums", "Medium", "contiguous-array"),
  S("Heap", "Find median in a stream", "median-of-stream-of-integers-running-integers/", "Find Median from Data Stream"),
  A("Heap", "Longest K unique characters substring", "find-the-longest-substring-with-k-unique-characters-in-a-given-string/", AR, "Sliding window", "Medium"),
  A("Heap", "Winner of an election", "find-winner-election-votes-represented-candidate-names/", AR, "Hashing", "Easy"),
  A("Heap", "Binary Heap Operations", "binary-heap/", HG, "Heaps", "Medium"),
  A("Heap", "Kth element in matrix", "kth-smallest-element-in-a-row-wise-and-column-wise-sorted-2d-array/", HG, "Heaps", "Medium", "kth-smallest-element-in-a-sorted-matrix"),
  A("Heap", "Game With String", "game-with-strings/", HG, "Priority queues", "Medium"),
  S("Heap", "Rearrange characters", "rearrange-characters-string-no-two-adjacent/", "Reorganize String"),
  A("Heap", "Maximize elements using another array", "maximize-elements-using-another-array/", HG, "Greedy", "Medium"),
  A("Heap", "Huffman Coding", "huffman-coding-greedy-algo-3/", HG, "Greedy", "Hard", undefined, undefined, "Advanced"),
  // ── Trees
  A("Trees", "Print leaf nodes from preorder traversal of BST", "leaf-nodes-preorder-binary-search-tree/", TR, "Binary search trees", "Medium"),
  S("Trees", "Height of binary tree", "find-the-maximum-depth-or-height-of-a-tree/", "Maximum Depth of Binary Tree"),
  S("Trees", "ZigZag Tree Traversal", "zigzag-tree-traversal/", "Binary Tree Zigzag Level Order Traversal"),
  A("Trees", "Left View of binary tree", "print-left-view-binary-tree/", TR, "Tree traversals", "Easy"),
  A("Trees", "Boundary traversal of binary tree", "boundary-traversal-of-binary-tree/", TR, "Tree traversals", "Medium"),
  S("Trees", "Lowest common ancestor in a binary tree", "lowest-common-ancestor-binary-tree-set-1/", "Lowest Common Ancestor of a Binary Tree"),
  A("Trees", "Bottom view of binary tree", "bottom-view-binary-tree/", TR, "Tree traversals", "Medium"),
  S("Trees", "Mirror Tree", "write-an-efficient-c-function-to-convert-a-tree-into-its-mirror-tree/", "Invert Binary Tree"),
  A("Trees", "Sorted link list to BST", "sorted-linked-list-to-balanced-bst/", TR, "Binary search trees", "Medium", "convert-sorted-list-to-binary-search-tree"),
  S("Trees", "k-th smallest element in BST", "find-k-th-smallest-element-in-bst-order-statistics-in-bst/", "Kth Smallest Element in a BST"),
  A("Trees", "Merge two BST's", "merge-two-bsts-with-limited-extra-space/", TR, "Binary search trees", "Hard"),
  S("Trees", "Maximum path sum from any node", "find-maximum-path-sum-in-a-binary-tree/", "Binary Tree Maximum Path Sum"),
  A("Trees", "Maximum sum of non-adjacent nodes", "maximum-sum-nodes-binary-tree-no-two-adjacent/", TR, "Binary trees (tree DP)", "Medium", "house-robber-iii"),
  A("Trees", "Root to leaf paths sum", "root-to-leaf-path-sum-equal-to-a-given-number/", TR, "Binary trees", "Easy", "path-sum"),
  A("Trees", "Maximum Path Sum Between 2 Leaf Nodes", "find-maximum-path-sum-two-leaves-binary-tree/", TR, "Binary trees", "Hard"),
  A("Trees", "Count BST nodes that lie in a given range", "count-bst-nodes-that-are-in-a-given-range/", TR, "Binary search trees", "Easy"),
  A("Trees", "Connect nodes at same level", "connect-nodes-at-same-level/", TR, "Tree traversals", "Medium", "populating-next-right-pointers-in-each-node-ii"),
  S("Trees", "Balanced binary tree or not", "how-to-determine-if-a-binary-tree-is-balanced/", "Balanced Binary Tree"),
  A("Trees", "Difference between sums of odd level and even level nodes of a binary tree", "difference-between-sums-of-odd-and-even-levels/", TR, "Tree traversals", "Easy"),
  // ── Graph
  A("Graph", "Dijkstra's shortest path algorithm", "dijkstras-shortest-path-algorithm-greedy-algo-7/", GR, "Shortest paths (Dijkstra)", "Medium"),
  S("Graph", "Find the number of islands", "find-the-number-of-islands-using-dfs/", "Number of Islands"),
  A("Graph", "Unit area of largest region of 1's", "find-length-largest-region-boolean-matrix/", GR, "DFS", "Medium"),
  A("Graph", "Word Boggle", "boggle-find-possible-words-board-characters/", BT, "Tries", "Hard"),
  S("Graph", "Prerequisite Tasks", "find-whether-it-is-possible-to-finish-all-tasks-or-not-from-given-dependencies/", "Course Schedule"),
  A("Graph", "Flood fill algorithm", "flood-fill-algorithm/", GR, "DFS", "Easy", "flood-fill"),
  S("Graph", "Number of provinces", "connected-components-in-an-undirected-graph/", "Number of Provinces"),
  S("Graph", "Word Ladder I", "word-ladder-length-of-shortest-chain-to-reach-a-target-word/", "Word Ladder"),
  A("Graph", "Knight Walk", "minimum-steps-reach-target-knight/", GR, "BFS", "Medium"),
  S("Graph", "Course Schedule", "find-whether-it-is-possible-to-finish-all-tasks-or-not-from-given-dependencies/", "Course Schedule"),
  S("Graph", "Clone Graph", "clone-an-undirected-graph/", "Clone Graph"),
  S("Graph", "Detect cycle in an undirected graph", "detect-cycle-undirected-graph/", "Detect Cycle in an Undirected Graph"),
  A("Graph", "Kruskal's Minimum Spanning Tree (MST) Algorithm", "kruskals-minimum-spanning-tree-algorithm-greedy-algo-2/", GR, "Minimum spanning trees", "Medium"),
  // ── Dynamic Programming
  S("Dynamic Programming", "Trapping Rain Water", "trapping-rain-water/", "Trapping Rain Water"),
  A("Dynamic Programming", "Maximum Product Subarray", "maximum-product-subarray/", AR, "Arrays", "Medium", "maximum-product-subarray"),
  A("Dynamic Programming", "Stock buy and sell", "stock-buy-sell/", AR, "Greedy basics", "Medium", "best-time-to-buy-and-sell-stock-ii"),
  A("Dynamic Programming", "Interleaved Strings", "find-if-a-string-is-interleaved-of-two-other-strings-dp-33/", DP, "Advanced DP", "Medium", "interleaving-string"),
  S("Dynamic Programming", "Stickler Thief", "find-maximum-possible-stolen-value-houses/", "House Robber"),
  S("Dynamic Programming", "Smallest window in a string containing all the characters of another string", "find-the-smallest-window-in-a-string-containing-all-characters-of-another-string/", "Minimum Window Substring"),
  A("Dynamic Programming", "Max rectangle", "maximum-size-rectangle-binary-sub-matrix-1s/", LL, "Monotonic stacks", "Hard", "maximal-rectangle"),
  A("Dynamic Programming", "Activity Selection", "activity-selection-problem-greedy-algo-1/", HG, "Greedy", "Easy"),
  S("Dynamic Programming", "Jump Game", "minimum-number-of-jumps-to-reach-end-of-a-given-array/", "Jump Game II"),
  A("Dynamic Programming", "Knapsack with duplicate items", "unbounded-knapsack-repetition-items-allowed/", DP, "Knapsack", "Medium"),
  S("Dynamic Programming", "Wildcard Pattern Matching", "wildcard-pattern-matching/", "Wildcard Matching"),
  S("Dynamic Programming", "Total Decoding Messages", "count-possible-decodings-given-digit-sequence/", "Decode Ways"),
  S("Dynamic Programming", "Matrix Chain Multiplication", "matrix-chain-multiplication-dp-8/", "Matrix Chain Multiplication"),
  A("Dynamic Programming", "Count occurrences of a given word in a 2-d array", "find-count-number-given-string-present-2d-character-array/", BT, "Backtracking", "Hard"),
  A("Dynamic Programming", "Brackets in matrix chain multiplication", "printing-brackets-matrix-chain-multiplication-problem/", DP, "Interval DP", "Hard"),
  S("Dynamic Programming", "Burst balloon to maximize coins", "burst-balloon-to-maximize-coins/", "Burst Balloons"),
  A("Dynamic Programming", "Shortest Common Supersequence", "shortest-common-supersequence/", DP, "Subsequences", "Hard", "shortest-common-supersequence"),
  S("Dynamic Programming", "Coin Change - Count Ways To Make Sum", "coin-change-dp-7/", "Coin Change II"),
];
