# Alisti: full revision 1

Date: 2026-12-25. Commit reviewed: `404457e` (Phase 54).

This is a read-only review of all of Alisti: every function, the tests, and the page used in a browser. Nothing was fixed. No file of the repository was changed. This report is the only new file. The plan of fixes in section 4 waits for the owner to confirm each point.

## 1. What was done

| Step | What ran | Result |
|---|---|---|
| Inventory | Names of the engine tables (414), of the Doc tab (450 entries, 406 counted functions), of the README, of `help` and of the batteries | The Doc and the engine agree. README, `help` and two headers have gaps (section 5.8) |
| Current tests | All 35 batteries and 35 `test_*.py`, then `audit.py` | All pass. The 35 json come out byte for byte the same, and AUDIT.md does not change. About 24 minutes. Two batteries need 3 GB (#131) |
| Review of each function | Six reviewers, one per group of files, each reading the code line by line and running probes: language (about 1,200 programs), numbers and arrays, numerical methods, text and applied areas (about 900 probes), page code, design of the tests | 230 findings, each with steps to reproduce |
| Argument fuzz | Each of the 414 names called with many kinds and counts of values: 560,556 calls | No hang and no malformed value. One internal error (#5) |
| Doc examples with edge values | Each number, matrix and text of the 963 Doc examples replaced by 30 edge values: 70,449 programs | No malformed value. Two internal errors (#5, #1) and four hangs (#2, #3, #4, #230) |
| Other seeds | Every battery and test again with seeds 777 and 31337, in a copy outside the repository | 4 of 35 tests fail with each seed (#127) |
| Mutation sampling | 36 single changes of an operator in 12 source files, each followed by the battery and the test of that file | 34 of 36 were caught (section 6) |
| Examples on the page | The 211 example scripts run from the Editor at 1280 px (English) and at 375 px (Portuguese) | All run with no error and draw at least one plot. Labels overlap on small plots (#44) |
| Doc tab on the page | The 978 Run buttons, each with a clean memory | No JavaScript error and no wrong value. Two examples need variables (#220) |
| Page in Chromium | Driven tests of the command line, history, Tab, Stop, Memory, Editor files, Open, Save, Share, Profiles, sessions, every export, the Screen menu, keyboard and focus, at 1280, 800 and 375 px, in English and Portuguese | Section 5.4 |
| Random use | 2,200 random actions on the page in three runs (lines, tabs, menus, profiles, files, resize, reload) | No JavaScript error, no tab list without a selected tab, no repeated id |
| Documents and rules | Headers, licenses, i18n keys, README counts, the home card, AGENTS.md | Section 5.8 |

### Model and configuration

| Item | Value |
|---|---|
| Model | Claude Fable 5.2 (`claude-fable-5-2`), for the main session and for the 11 subagents (the six reviewers and five more that ran beside them) |
| Harness | Claude Code 2.1.358, command line, auto permission mode |
| Effort and thinking | Effort level `high`, adaptive thinking |
| Context | The main session was summarized twice during the review, when its context filled up |
| Tools | Chromium 156.0.8078.79 (headless), Python 3.13.5, NumPy 2.5.5, SciPy 1.18.1, mpmath 1.4.1, gmpy2 2.3.2. MATLAB R2026b Update 2 for section 9 |

Tokens, from the request for the review (2026-12-25 18:47 UTC) to the commit of this report (2026-12-26 03:45 UTC). They come from the usage that Claude Code records for each answer of the model, each answer counted once. The time includes the questions about the decisions and the run in MATLAB.

| | Answers | Input, not cached | Written to the cache | Read from the cache | Output |
|---|---|---|---|---|---|
| Main session | 189 | 408 | 1,097,243 | 39,622,194 | 284,045 |
| 11 subagents | 684 | 1,368 | 5,964,790 | 133,862,560 | 1,318,183 |
| Total | 873 | 1,776 | 7,062,033 | 173,484,754 | 1,602,228 |

## 2. The findings in numbers

239 findings after 15 repeated ones were merged. Priority is the order proposed for the fixes: P1 first.

After the report was first written, about 220 lines were run in MATLAB R2026b (section 9). Six findings were withdrawn, because MATLAB does what Alisti does: 26, 88, 96, 108, 124 and 125. Seven were narrowed: 2, 17, 97, 99, 102, 103 and 110. They keep their numbers, and the tables below still count them. Section 9.3 lists 20 differences that the run found and no finding had.

| Area | P1 | P2 | P3 | P4 | Total |
|---|---|---|---|---|---|
| Engine: hangs, crashes and internal errors | 7 | 5 | 0 | 0 | 12 |
| Engine: wrong results | 9 | 4 | 5 | 0 | 18 |
| Engine: missing checks | 1 | 2 | 6 | 0 | 9 |
| Page | 4 | 15 | 15 | 9 | 43 |
| MATLAB interface differences: the language | 0 | 7 | 10 | 0 | 17 |
| MATLAB interface differences: functions and call forms | 0 | 3 | 24 | 0 | 27 |
| Tests | 4 | 16 | 68 | 0 | 88 |
| Documents and rules | 2 | 2 | 11 | 0 | 15 |
| Improvements | 0 | 0 | 0 | 10 | 10 |
| Total | 27 | 54 | 139 | 19 | 239 |

P1 means a hang, a crash on input a person may type, a wrong value with no error, a rule of the project broken, or a test defect that hides the others. P2 is an error a person meets in normal use or a common MATLAB form that is refused. P3 is an edge case, a weak test or a document. P4 is an improvement.

### The P1 findings

| # | Kind | Finding |
|---|---|---|
| 1 | crash or internal error | Deleting every row with a list of rows stops with a JavaScript TypeError |
| 2 | hang | fzero from a start point of 5e-324 never ends |
| 3 | hang | binopdf with n = 1e308 never ends |
| 4 | hang | rlocus with a gain or a coefficient of 1e308 never ends |
| 5 | crash or internal error | norm([], 1) stops with a JavaScript TypeError |
| 6 | hang | eig never ends when the balancing meets an overflow (the page freezes) |
| 7 | hang | expm never ends when the 1-norm of a finite matrix overflows (the page freezes) |
| 13 | wrong result | Indexing a 1×1 char or logical with a column or a matrix gives a row |
| 14 | wrong result | `sort` of a logical array gives a double array |
| 15 | wrong result | A function of the script named `disp` or `fprintf` is ignored when it is called alone on a line |
| 16 | wrong result | Least squares with dependent columns gives NaN or Inf where MATLAB and NumPy give a finite answer |
| 17 | wrong result | quadprog says "no least value" (-3) for a strictly convex problem with a small eigenvalue |
| 18 | wrong result | eig of a matrix that is not symmetric is wrong when its values are far from 1: -Inf and NaN from 1e154 up, wrong finite values from 1e-160 down |
| 19 | wrong result | A \ b by least squares and polyfit give NaN or ±Inf when the values pass 1e154 or fall below 1e-154 |
| 20 | wrong result | expm of a triangular matrix with a huge value off the diagonal loses the diagonal |
| 21 | wrong result | eig and roots of a matrix that is not symmetric give wrong values when entries are beyond about 1e+-154, and no case goes there |
| 31 | missing check | `A(rows, cols) = B` takes a B of another shape with the same number of values |
| 40 | crash or internal error | A long char value freezes the Memory tab and breaks the log |
| 41 | hang | A run cannot be stopped when the command line is hidden or behind another tab |
| 42 | wrong result | The tooltip and the Data table of `quiver` show the arrow's v as y |
| 43 | MATLAB interface difference | `clear all` clears nothing and says a variable is missing |
| 127 | weak or missing test | With another seed, four of the 35 tests fail |
| 128 | weak or missing test | A battery that fails leaves the old json in place, and its test then passes |
| 129 | weak or missing test | report() passes with zero cases; many tests have no floor on the number of cases |
| 130 | weak or missing test | numeric.test.js: every interp1 case is an error, every polyfit case has a NaN x, and a third of the square matrices are NaN or zero (callback takes… |
| 215 | wrong document | The message of a wrong number of values is "Something went wrong inside Alisti" for 13 functions |
| 216 | wrong document | Comments and README name MATLAB's .m files as the thing followed |

## 3. What was checked and found right

- The 406 functions of the Doc exist in the engine, and no Doc name is there twice. The counts of the README (406 functions, 211 example scripts), of the Doc and of the home card agree. The card has 436 characters in English and 469 in Portuguese.
- The committed json files are what the batteries write today, byte for byte, and every test passes on them.
- 560,556 calls with odd arguments gave only Alisti errors or well formed values, apart from one line.
- All 211 examples and all 978 Doc examples run on the page with no JavaScript error.
- No way to run script code through a Share link, a session file, a title, a file name or a profile name was found (page reviewer, by reading). A session does run its `memory` text as Alisti code (#55).
- At 375 px the page has no sideways scroll, every control on the first screen is at least 24 px, and the Profiles and About windows fit.
- Every error message tried on the Portuguese page was in Portuguese. The 1,364 keys of `js.errors` and `js.help` exist in both languages with the same placeholders.
- Special functions rechecked on 101 values against mpmath: all within 1 ULP. Stats, signal, control and fuzzy values compared with NumPy, SciPy and mpmath by the reviewers were equal or within about 1e-15, apart from the findings.
- Ctrl+C and Stop end a loop and keep the variables. `format`, `who`, `whos`, `clc`, `save` and the history keys work as the README says.
- 2,200 random actions did not break the layout.

## 4. Plan of fixes

Nothing below starts before the owner confirms it. Each fix follows the rules of the project: first a case in the battery and in the reference that fails, then the fix, then AUDIT.md, the README and the home card when a count changes. The phases go on from Phase 54.

### Phase 55: hangs, crashes and internal errors

No decision needed. Every line here must end in a value or in an Alisti error.

- The loops with no exit: eig balance (#6), expm (#7), fzero (#2), binopdf (#3), rlocus (#4).
- The JavaScript exceptions: `norm` of an empty matrix (#5, #23), deleting every row (#1), the spreads that overflow the stack past 125,000 values (#9, #10, #11, #12, #40, #63), deep nesting in the parser (#8).
- The nine missing `arity` texts, which make 13 functions say "Something went wrong inside Alisti" (#215).
- A Stop control that is always in reach (#41).

### Phase 56: the test bench

These come early because they decide whether the later fixes can be seen.

- A battery that dies must fail its test: tie each json to its source and count its cases (#128, #134, #129, #131).
- The generator of numeric.test.js, so interp1, polyfit and the matrices get real numbers (#130).
- A `--seed` option, and the eight failures of the two other seeds settled one by one (#127).
- Checks that cannot fail today: NaN answers, repeated eigenpairs, lu, chol, cond, rank (#140, #141, #142, #161, #143, #160).
- Slack given by need and not by name (#135, #136, #144, #180, #146). Decision D10.
- A first headless test of the page (#133) and batteries for bits.js, special.js and the worker commands (#138, #156).
- AUDIT.md reads every line (#137).
- A table of results written by hand from MATLAB's documentation for the rules NumPy does not have: indexing shapes, assignment shapes, empties, `end` (#132, #148).

### Phase 57: wrong results of the engine

- eig, roots and least squares at extreme scales (#18, #21, #19). The scaling step needs its entry in REFERENCES.md.
- Least squares with dependent columns (#16). Decision D9.
- expm with a huge value off the diagonal (#20), quadprog with a small eigenvalue (#17), interp2 at a grid point (#24), xcorr unbiased (#25), dcgain of a discrete system (#29), tcdf and binopdf at extreme values (#28).
- Assignment of the wrong shape with no error (#31), a 1×1 char or logical indexed with a column (#13), `sort` of a logical array (#14), a script function named `disp` (#15), `clear` inside a function (#22).
- fzero with NaN or Inf at an end (#33), ifft of a real signal (#101).
- The missing checks of chapter 5.3.

### Phase 58: the page

- Wrong data shown: quiver table (#42), ticks that repeat (#48), `axis auto` with yyaxis (#46), an empty subplot (#47).
- Commands: `clear all` and the other MATLAB commands (#43, #58, #61). Decision D4. `hold` per axes (#45). Decision D3.
- Editor and files: CRLF (#52), Save (#53), Share (#51, #65, #66), `save` with a missing name (#59).
- Sessions: what does not come back (#54), code that runs on open (#55), the shape check (#56). Decision D11.
- Keyboard and focus: Tab (#49), the Screen menu below 900 px (#68), focus after Hide (#69), a click on the padding of a window (#50), a cancelled drag (#70).
- Export: PNG and JPG that fail in silence, the PDF differences (#57, #67).
- Texts (#71).
- Run `tools/make-demo.py` again if the look of the page changes.

### Phase 59: documents and wording

- The comments and the README line that name MATLAB's `.m` files (#216). Decision D1. This one touches a rule of AGENTS.md, so it may go first.
- "Checked against the examples of MATLAB's documentation" with nothing stored (#218).
- Licenses and SPDX lines (#217). Decision D16.
- README: the 29 names, the 147 names a variable may hide, the limits not written down (#223, #225, #228, #30). `help` (#224). Decision D13.
- Headers (#221), the repeated i18n key (#222), messages that point the wrong way (#226), the Doc examples (#220, #219). Decision D14.
- Every difference from MATLAB that stays goes in "Differences from MATLAB" of the README.

### Phase 60: MATLAB forms of the language

Each form is a place where code pasted from MATLAB stops. None breaks the one-way rule. Decision D5 picks which ones.

- `end` inside a call in an index (#83), outputs of an anonymous function (#84), calls that give no value inside a handle or after `||` (#85, #88), `~` for an unused input (#91), ranges of letters (#86), `fprintf(1, ...)` (#87).
- `.\\` (#90), a trailing comma (#92), `for (k = 1:3)` (#93), one-line blocks (#94), hexadecimal literals (#95), strings with `<` and `{}` (#98).
- The forms Alisti takes and MATLAB refuses (#32). Decision D2.

### Phase 61: MATLAB functions and call forms

Decision D6 picks which ones. Each new function changes the count in the README, in the Doc and on the home card.

- Flags: `'all'`, `'omitnan'`, `find(x, n, 'last')`, more outputs of `size` (#89, #232).
- Missing names: `cat`, `deal`, `ndims`, `strncmpi`, the function forms of the operators, `erfcinv`, `erfcx` (#231, #234, #120).
- `rng('default')` (#104), `interp1(v, xq)` (#112), `filter` with initial conditions (#111), polyfit outputs (#113), option names in any case and short (#114, #119), control and fuzzy forms (#116, #117).
- Shapes of empties as MATLAB documents them (#100, #103, #105, #108, #27). Decision D7.

### Phase 62: small screens and improvements

- Plots on a phone and labels that overlap (#44), the Doc header on a phone (#62). Decision D15.
- Speed: memory copied at every flush (#79), gamma (#233), fft of a length with large prime factors (#236), the slow examples (#77).
- The other P4 items of chapter 5.9 and of the page.

### Decisions for the owner

- D1. Wording about MATLAB's `.m` files (#216). Proposed: change those lines to "as MATLAB's documentation of num2str describes" (roots, nthroot the same) and list the documentation pages in REFERENCES.md. The formats are in the public documentation.
- D2. Forms that Alisti takes and MATLAB refuses: `**`, the signs × ÷ −, a name that starts with `_`, the same name twice in a header (#32). They break "code written in Alisti runs in MATLAB". Proposed: refuse all of them with a message that names the MATLAB operator. The three signs were added on purpose, so this one needs the owner's word.
- D3. `hold` kept per axes, as MATLAB, in place of one switch for the page (#45). Proposed: yes.
- D4. Commands to accept: `clear all`, `clear variables`, `clearvars`, `figure(n)`, `close(n)`, `clf`, `hold all`, `format compact`, `pause`, `drawnow`, `help name`, `doc name`. Proposed: all of them. `pause` and `drawnow` may do nothing.
- D5. Language forms of Phase 60. Proposed order: `end` in a call, outputs of anonymous functions, calls with no value, `~`, ranges of letters, `fprintf(1, ...)`, then the rest.
- D6. Functions and flags of Phase 61. Proposed first: `'all'`, `'omitnan'`, `cat`, `deal`, `ndims`, `rng('default')`, `find(x, n, 'last')`, `interp1(v, xq)`.
- D7. Empty arrays keep their shape when joined and reduced, as MATLAB documents. NumPy has no rule for part of this, so the reference would be a table written from MATLAB's documentation. Proposed: yes.
- D8. Results to confirm in a real MATLAB, since this review could not run one: `magic(2)` (#26), the order of `pie([1 2; 3 4])` (#72), `find(0)` (#105), `trapz([])` (#27), `sprintf('a%db', [])` (#102), the variable after `for k = 1:0` (#99), `dsigmf` and the `som` and `lom` methods (#118), `A(1:3, 1:2) = []`. Every finding that says "unverified vs MATLAB" is in this group.
- D9. `A \\ b` with dependent columns: NumPy (`lstsq`) gives the answer of least length, MATLAB a basic one with a warning, Alisti gives NaN or Inf today (#16). Proposed: the NumPy answer, by the rule that results follow NumPy, with the difference from MATLAB written in the README.
- D10. Tests: every limit set by measured need, bit for bit elsewhere (Phase 56), and the batteries run with more than one seed. Where a function misses its limit with another seed (tanh, erfinv, poisspdf, residue, `norm(v, p)`), fix the function when that is cheap, else raise the limit and say it in AUDIT.md.
- D11. Sessions: store the values a handle kept and the sign of `single(-0)`, or say in the README that they are lost (#54). Accept in the `memory` of a session only assignments, with no downloads on open (#55). Proposed: store them, and accept assignments only.
- D12. Limits: a longest Share link (#65), a largest cell built by arrayfun (#230), the size of `dec2bin` results (#35). Proposed: 8,000 characters for a link, and the limit of 1,000,000 values everywhere.
- D13. The README names every function, or the rule in AGENTS.md says the Doc tab is the full list (#223). `help` stays short and points to the Doc tab, or is built from the Doc data (#224). Proposed: the Doc tab is the full list for both.
- D14. The Doc tab shows outputs as the command line prints them, or keeps the code form and says so (#219). A Doc example runs in a fresh memory or in the user's (#76). Proposed: keep the code form with one line of explanation, and keep the user's memory.
- D15. Below about 600 px a subplot grid becomes one column (#44), and the Doc sections become a `select` (#62). Proposed: yes to both.
- D16. The SPDX line of fourier.js and the sentence of AGENTS.md on licenses (#217).
- D17. Whether this report is committed, and whether the reviewers' probes (about 150 small files, now outside the repository) are kept somewhere.

### The owner's answers (2026-12-25)

- D1: reword to say the function has the same interface as MATLAB's (for example "same interface as MATLAB's `num2str`"), with no `.m` file named.
- D2: keep only the forms that also run in MATLAB. So `**`, the signs × ÷ −, a name that starts with `_` and the same name twice in a header become errors. MATLAB R2026b refuses each of them (section 9).
- D3, D4, D5, D6, D7: yes, as proposed.
- D8: the lines were run in MATLAB Online; section 9 has the results.
- A new rule, now in AGENTS.md: where MATLAB and NumPy differ only by convention (the value an edge case returns, such as NaN or Inf, the shape of an empty result, a default), Alisti follows MATLAB. NumPy is there to check the numeric values.
- D9 to D17 are still open.

### Decisions added after the run in MATLAB

- D18. The rule "conventions follow MATLAB" applied to the differences the README lists today and to the new ones of section 9.3. Proposed: change every line of that table (the tie of `round`, `linspace(a, b, 1)`, `var`, `std` and `cov` of one value, `any(NaN)`, `NaN^0`, `atan2(0, -0)`, `hypot(Inf, NaN)`, the empties, `str2double` of a number, `isequal` of handles, `expm` with NaN, the flag of `fminbnd` and the others). `round(2.5)` being 2 is written in AGENTS.md as the example of "results follow NumPy", so this one needs the owner's word. The reference for each such case is a small table written from what MATLAB gave, and the battery keeps NumPy for every other value.
- D19. `A \ b` with dependent columns (takes the place of D9). MATLAB gives a basic answer with a warning (`[2; 0]` where NumPy's least-length answer is `[1; 1]`). By the new rule the choice of the answer is MATLAB's. Proposed: QR with column pivoting, as MATLAB documents, and a reference built from SciPy code (`scipy.linalg.qr(..., pivoting=True)`), with a note shown in place of the warning.
- D20. Where MATLAB picks its own algorithm and the README says so (the bins of `histogram`, the points of `fplot`, the order of `eig`, `rng` and `randn`): these are not plain conventions. Proposed: leave them as they are, documented.

## 5. Findings

Each finding has what to type, what comes back and what should come back. "unverified vs MATLAB" means the MATLAB side comes from memory of its documentation: MATLAB was not run in this review, and its own source was never read.

## 5.1 Engine: hangs, crashes and internal errors

| # | P | Finding |
|---|---|---|
| 1 | P1 | Deleting every row with a list of rows stops with a JavaScript TypeError |
| 2 | P1 | fzero from a start point of 5e-324 never ends |
| 3 | P1 | binopdf with n = 1e308 never ends |
| 4 | P1 | rlocus with a gain or a coefficient of 1e308 never ends |
| 5 | P1 | norm([], 1) stops with a JavaScript TypeError |
| 6 | P1 | eig never ends when the balancing meets an overflow (the page freezes) |
| 7 | P1 | expm never ends when the 1-norm of a finite matrix overflows (the page freezes) |
| 8 | P2 | Deep nesting overflows the parser and the page says "Something went wrong inside Alisti" |
| 9 | P2 | dec2bin and dec2hex throw a JS RangeError past about 125,000 values |
| 10 | P2 | nchoosek(v, k) throws a JS RangeError when k is about 125,000 or more |
| 11 | P2 | num2str and int2str throw a JS RangeError on 200,000 values (file of another group) |
| 12 | P2 | sprintf, sscanf and save fail on a text longer than about 125000 letters ("stack" error that try/catch cannot catch) |

### 1. Deleting every row with a list of rows stops with a JavaScript TypeError

- Priority: P1. Kind: crash or internal error. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/src/engine.js, `place` (the delete branch); Doc entry "Changing values"
- Repro: `A = [1 2; 3 4; 5 6]; A([1 2 3], :) = []` ; `A = [1 2; 3 4]; A([1 2], :) = []`
- Got: `TypeError: Cannot read properties of null (reading 'includes')` inside `place`. The page reports it as `internal`. `A(:, :) = []`, `A(:, [1 2]) = []` and `A(1:3, 1:2) = []` do run (0×2, 3×0 and 3×0).
- Expected: A 0×2 matrix. Deleting rows with `A(rows, :) = []` is a documented MATLAB form, and a loop that removes rows one by one ends here.
- Fix idea: Handle the case where every row (or every column) is in the list. Add delete cases that empty the matrix to engine.test.js.
- MATLAB R2026b: the list of rows gives a 0×3 array. `A(1:3, 1:2) = []` is an error there ("A null assignment can have only one non-colon index"), while Alisti deletes the two columns.

### 2. fzero from a start point of 5e-324 never ends

- Priority: P1. Kind: hang. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/src/numeric.js:658 (`fzero`), the search for a change of sign from one start point
- Repro: `fzero(@(x) cos(x) - x, 5e-324)` ; `[x, fx] = fzero(@(x) x.^2 - 2, 5e-324)` ; `fzero(@(x) x^2 + 1, 5e-324)`
- Got: No answer in 25 s for each one, run alone. The tick of the engine is not called, so on the page only Stop (which ends the worker) gets out. Starts of 0, 1e-300 and 1e-310 give 0.7390851332151607.
- Expected: A root, or the flag that says no change of sign was found.
- Fix idea: Not read in the code. The step of the search is likely a fraction of the start point, which rounds to 0 for the smallest double. Give the step a floor and the search a limit of steps.
- MATLAB R2026b: no answer either: `fzero(@(x) cos(x) - x, 5e-324)` ran for 3 minutes and was stopped by hand. The page must still not freeze.

### 3. binopdf with n = 1e308 never ends

- Priority: P1. Kind: hang. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/src/stats.js:184 (`binopdf`)
- Repro: `sum(binopdf(0:2, 1e308, 0.01))`
- Got: No answer in 25 s. `binopdf(5, 1e308, 0.5)` returns NaN at once (finding of the applied group), so the loop depends on p or on x.
- Expected: 0 for the three values.
- Fix idea: Not read in the code. Bound every loop of the distribution functions by the size of the input, not by its value.

### 4. rlocus with a gain or a coefficient of 1e308 never ends

- Priority: P1. Kind: hang. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/src/control.js, rlocus; likely the same loop as the eig hang (balance in alisti/src/eigen.js)
- Repro: `r = rlocus(tf(1e308, [1 2 0]), [0 1 5])` ; `r = rlocus(tf(1, [1 2 0]), 1e308)`
- Got: No answer in 25 s for each one.
- Expected: The roots, or an error.
- Fix idea: Fix the balance loop of eig (see the eig hang) and run these two lines again.

### 5. norm([], 1) stops with a JavaScript TypeError

- Priority: P1. Kind: crash or internal error. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:645 (function norm)
- Repro: `b = norm([], 1)` (probe numerical-t0.alt). Also any 0×n or n×0 matrix with p = 1, e.g. `norm(zeros(0,3), 1)` (same code path: `rows[0]` is undefined).
- Got: The run dies: `TypeError: Cannot read properties of undefined (reading 'map')` at `Object.norm`. `try ... catch` does not catch it.
- Expected: 0. MATLAB gives `norm([], 1)` = 0, and `numpy.linalg.norm(np.zeros((0, 0)), 1)` raises a clean ValueError, never a crash. `norm([])` and `norm([], 'fro')` already give 0 here.
- Fix idea: In the matrix branch, return 0 when `rows.length === 0 || rows[0].length === 0` before the p switch.
- Checked again: Run again by the main review. The argument fuzz (560,556 calls of the 414 names) and the mutation of the Doc examples (70,449 programs) found this same line.
- MATLAB R2026b: `norm([], 1)`, `norm([], Inf)`, `norm(zeros(0,3), 1)` and `norm(zeros(0,3), Inf)` are all 0.

### 6. eig never ends when the balancing meets an overflow (the page freezes)

- Priority: P1. Kind: hang. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/eigen.js:119-150 (function balance), same loops in cbalance :933-964
- Repro: `e = eig([1 1e308 1e308; 1 1 1; 1 1 1])` alone in probe numerical-H1-eig3.alt: "Chromium wrote nothing" after 150 s. Also `e = eig([1 1e308; 1e-320 1])` (line e22 of numerical-B1.alt, which timed out; the same file without that line, numerical-B1b.alt, and the other removed lines alone, numerical-B1c.alt, run in seconds).
- Got: No result, the tab is frozen. In the 3×3 case, all normal doubles, the row sum r = 1e308 + 1e308 is Inf, the first loop (line 137, `while (c < g)`) stops only when c is Inf too, and then `while (c >= g) { f /= 2; c /= 4; }` (line 139) holds for ever, since Inf / 4 is Inf. In the 2×2 case 1 / f overflows (line 142), a row becomes Inf, and the next pass does the same. cbalance has the same two loops (lines 951-953), not run.
- Expected: A finite answer or an error, never a hang. NumPy: `numpy.linalg.eigvals([[1,1e308,1e308],[1,1,1],[1,1,1]])` = [1.414e154, -1.414e154, 5.2e-32] and `eigvals([[1, 1e308], [1e-320, 1]])` = [1, 1]. The inputs pass the `finite` check, so nothing stops them before the loop.
- Fix idea: Scale the matrix by `scaleOf` before balancing (as the symmetric path does), or guard the loops: skip the row when c, r or their sum is not finite, and bound f (LAPACK dgebal keeps f within sfmin/sfmax). Same guard in cbalance. Add battery cases with entries near realmax and denormals.
- Checked again: Not run again by the main review: each run freezes Chromium until the timeout. The reviewer ran each line alone.
- MATLAB R2026b: `eig([1 1e308; 1e-320 1])` is `[1; 1]`, at once.

### 7. expm never ends when the 1-norm of a finite matrix overflows (the page freezes)

- Priority: P1. Kind: hang. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/linalg.js:300-303 (function expm, the search for s)
- Repro: `x = expm(-1e308*[1 1; 1 1])` alone in probe numerical-H3-expm.alt: "Chromium wrote nothing" after 150 s. The 29 other lines of the same group ran in 1.2 s (numerical-H2e.alt).
- Got: No result. Every value is finite, so the `finite` check of line 243 passes, but the column sum 2e308 is Inf. A2, A4, A6 are Inf, so n6, n8, n10 and n1 are Inf, and `while (!(... || ldexp(n1, s) <= THETA13)) s += 1;` has no end.
- Expected: A value or an error. `scipy.linalg.expm(-1e308*numpy.ones((2, 2)))` gives a matrix of NaN at once. The comment of lines 297-299 says the test on ||A||_1 "stops the search when a power has overflowed", which does not hold when ||A||_1 itself is Inf.
- Fix idea: When norm1(a) is not finite, scale A by a power of 2 first (the scaling is exact) and add that to s, or fail with `finite`. A bound on s (1100 is past any double) makes the loop safe in every case. Add battery cases with entries near realmax.
- Checked again: Not run again by the main review: each run freezes Chromium until the timeout. The reviewer ran the line alone.
- MATLAB R2026b: `expm(-1e308*[1 1; 1 1])` is `[0.5 -0.5; -0.5 0.5]`, at once.

### 8. Deep nesting overflows the parser and the page says "Something went wrong inside Alisti"

- Priority: P2. Kind: crash or internal error. Found by: reviewer of the language.
- Status: CONFIRMED (the RangeError out of `Alisti.program.parse` was reproduced in the probe; the `internal` text on the page was read in the worker, not seen)
- Where: alisti/src/program.js:324 (the overflow test is only around run()); alisti/src/syntax.js parse (recursive descent); assets/js/pages/alisti-worker.js:99-104 (`program.parse` inside the try, any error that is not an AlistiError becomes `internal`)
- Repro: `x = ((((...1))))` with 1500 `(` ; `x = [[[...1]]]` with 800 `[` ; 800 `{` ; `x = sin(sin(...1...))` 800 deep ; `f = @() @() ... 1` 800 deep (probes/core-14.js). 400 parentheses and 200 of the others run.
- Got: `RangeError: Maximum call stack size exceeded` thrown by `Alisti.program.parse`, not an AlistiError. A long chain at run time (`1+1+...` 6000 terms, 3000 `~`, 3000 `^2`, 3000 `== 1`) gives the error `stack`, as planned.
- Expected: README line 295 says such lines stop "with an error of their own" (`stack`). An `internal` error asks the person to report a bug.
- Fix idea: Wrap `program.parse` (and `engine.parseLine`, `str2func`) with the same overflow test as run(), or count the depth in syntax.js and throw `stack` (or a new `deepline`) past a fixed limit such as 200. Add a battery case.
- Checked again: Run again by the main review with the probe: same result.

### 9. dec2bin and dec2hex throw a JS RangeError past about 125,000 values

- Priority: P2. Kind: crash or internal error. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:1651 (function bitsCall, branch dec2bin/dec2hex)
- Repro: `x = dec2bin(1:130000);` or `x = dec2hex(1:200000);` (JS probe arrays-15.js through Alisti.engine.evaluate; in a script run by probe.py --alt, `size(dec2bin(1:200000))` stops the whole script with error code `stack` at that line, and try/catch of the script does not catch it)
- Got: JS exception "RangeError: Maximum call stack size exceeded" at bitsCall. `dec2bin(1:100000)` works (272 ms). In a script the engine reports it as `stack` ("too many nested calls"), which is not what happened.
- Expected: A 130000x17 char matrix (2.2 million chars is over the limit of 1,000,000 values, so at least the Alisti error `big`), never a JS exception. Brief: a JS exception text is always a finding.
- Fix idea: Line 1651 spreads one argument per value: `Math.max(n, ...texts.map((t) => t.length))`. Use a loop or reduce for the width, and check rows*width against the limit before building the text.
- Checked again: Run again by the main review with the probe: same result.

### 10. nchoosek(v, k) throws a JS RangeError when k is about 125,000 or more

- Priority: P2. Kind: crash or internal error. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numbers.js:95 (function choices, `rows.push(...at)`; the same spread is at 108 and 116 in orders, which perms keeps small)
- Repro: `x = nchoosek(1:130000, 130000);` (also 1:200000). `nchoosek(1:60000, 60000)` works.
- Got: JS exception "RangeError: Maximum call stack size exceeded" at choices (numbers.js). The size check passes because the result is one row of 130000 values.
- Expected: The 1x130000 row v itself (one way to choose all values), as MATLAB documents nchoosek(v, k), or an Alisti error.
- Fix idea: Replace `rows.push(...at)` by a loop (`for (const p of at) rows.push(p)`).
- Checked again: Run again by the main review with the probe: same result.

### 11. num2str and int2str throw a JS RangeError on 200,000 values (file of another group)

- Priority: P2. Kind: crash or internal error. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/text.js:385 and 392 (function num2strRows: `Math.max(0, ...all.map(...))` spreads every value; not one of my files)
- Repro: `x = num2str(1:200000);` and `x = int2str(1:200000);`
- Got: JS exception "RangeError: Maximum call stack size exceeded" at num2strRows. `sprintf("%d", 1:200000)` and `mat2str(1:150000)` work.
- Expected: The text, or an Alisti error. Noted here so that the group of text.js does not miss it.
- Fix idea: Take the largest abs with a loop or reduce instead of the spread.
- Checked again: Run again by the main review with the probe: same result.

### 12. sprintf, sscanf and save fail on a text longer than about 125000 letters ("stack" error that try/catch cannot catch)

- Priority: P2. Kind: crash or internal error. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/text.js:257 (sprintf, next), alisti/src/text.js:526 (source), alisti/src/pattern.js:480 (sscanf)
- Repro: `a = sprintf('%s', repmat('a', 1, 200000));` (probe applied-1.alt line 65). JS: `Alisti.text.sprintf('%s', [Alisti.matrix.text('a'.repeat(130000))])` and `Alisti.text.source(Alisti.matrix.text('a'.repeat(130000)))` (probe applied-6.js).
- Got: Script stops with error code `stack` at that line, and `try ... catch` does not catch it (the engine takes the RangeError 'Maximum call stack size exceeded' for a deep recursion). 120000 letters work, 130000 fail. `source` throws the same RangeError, so `save` and the Memory export of a workspace that holds such a row of char fail too.
- Expected: The text itself (MATLAB has no such limit; the engine allows arrays of this size). `String.fromCharCode(...list)` passes every letter as one argument; matrix.js:248 already does it in chunks of 8192.
- Fix idea: Use the chunked helper of matrix.js (mm.string or a loop over 8192 codes) in the three places.
- Checked again: Run again by the main review with the probe: same result.

## 5.2 Engine: wrong results

| # | P | Finding |
|---|---|---|
| 13 | P1 | Indexing a 1×1 char or logical with a column or a matrix gives a row |
| 14 | P1 | `sort` of a logical array gives a double array |
| 15 | P1 | A function of the script named `disp` or `fprintf` is ignored when it is called alone on a line |
| 16 | P1 | Least squares with dependent columns gives NaN or Inf where MATLAB and NumPy give a finite answer |
| 17 | P1 | quadprog says "no least value" (-3) for a strictly convex problem with a small eigenvalue |
| 18 | P1 | eig of a matrix that is not symmetric is wrong when its values are far from 1: -Inf and NaN from 1e154 up, wrong… |
| 19 | P1 | A \ b by least squares and polyfit give NaN or ±Inf when the values pass 1e154 or fall below 1e-154 |
| 20 | P1 | expm of a triangular matrix with a huge value off the diagonal loses the diagonal |
| 21 | P1 | eig and roots of a matrix that is not symmetric give wrong values when entries are beyond about 1e+-154, and no case… |
| 22 | P2 | `clear` inside a function clears the variables of the command line, and `clear all` looks for a variable named `all` |
| 23 | P2 | norm of an empty matrix with p = Inf gives -Inf |
| 24 | P2 | interp2 gives NaN at a grid point when a neighbour of its cell is NaN or Inf |
| 25 | P2 | xcorr(..., maxlag, 'unbiased') gives NaN and -0 at the lags from the length on |
| 26 | P3 | (Withdrawn) magic(2) is [1 3; 4 2]; MATLAB gives [4 3; 1 2] |
| 27 | P3 | trapz([]) is a 1x0 empty; MATLAB and NumPy give 0 |
| 28 | P3 | tcdf and binopdf give NaN at extreme arguments where the exact value is 0 or 1 |
| 29 | P3 | dcgain of a discrete system with a pole and a zero at z = 1 is NaN, while the continuous case cancels them |
| 30 | P3 | num2str and `%d` write up to 309 digits; README says at most 16 |

### 13. Indexing a 1×1 char or logical with a column or a matrix gives a row

- Priority: P1. Kind: wrong result. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js pick() (`if (mm.isMat(v) && (r === 1 || c === 1) && mm.isVector(k))` also true for a 1×1 Mat)
- Repro: `x = 'a'; size(x([1;1]))` ; `t = true; size(t([1;1]))` (a double scalar is right: `x = 5; size(x([1;1]))` is [2 1])
- Got: [1 2] for both
- Expected: MATLAB: indexing a scalar gives the shape of the index: [2 1]. oracle.py has the same rule (`is_mat(v) and (r == 1 or c == 1) and is_vector(k)`), so the battery cannot see it.
- Fix idea: Use the vector rule only when v has more than one value (r * c > 1).
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `x = 'a'; size(x([1;1]))` is `[2 1]`. A row with a column of indexes stays a row (`[1 2]`), a column with a row stays a column.

### 14. `sort` of a logical array gives a double array

- Priority: P1. Kind: wrong result. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js:810-812 (`along(mm.toDouble(a), ...)`, then only char is given back: `mm.isChar(a) ? mm.toChar(b) : b`)
- Repro: `class(sort([true false]))` ; `sort([true false])`
- Got: 'double' ; [0 1] as double. `unique([true false true])` keeps logical (engine.js:793), `fliplr` too.
- Expected: 'logical': `numpy.sort` of bool gives bool, and MATLAB's `sort` keeps the class (unverified vs MATLAB, but its documentation says B has the data type of A). `max`, `min`, `cummax` and `cummin` of a logical array also give double; NumPy gives bool there, MATLAB not checked.
- Fix idea: Give `mm.toLogical(b)` back when `a` is logical, as `unique` does. Add cases to engine.test.js (none has `sort` of a logical array) and the rule to oracle.py.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `class(sort([true false]))` is 'logical'.

### 15. A function of the script named `disp` or `fprintf` is ignored when it is called alone on a line

- Priority: P1. Kind: wrong result. Found by: reviewer of the language.
- Status: CONFIRMED for `disp` and `fprintf`; PLAUSIBLE for `plotmf` and `gensurf` (read)
- Where: alisti/src/engine.js:2705 (`(tree.name === 'disp' || tree.name === 'fprintf') && !ws.has(tree.name)` has no `!userFn(ws, tree.name)`, which the tests of lines 2699, 2703 and 2712 have); line 2701 (`A.fuzzy.PLOTS`) lacks it too
- Repro: `disp(3)` newline `function disp(x)` newline ` fprintf('mine %d\n', x);` newline `end` ; the same with `function fprintf(varargin)`
- Got: The built-in runs: `3` is shown, and `5` is printed. A script function named `sin` or `rng` is called as expected (`a = sin(1)` gives 42 with `function y = sin(x)`).
- Expected: The function of the script hides the built-in everywhere, as it does inside an expression. Or the header `function disp(x)` is refused with `readonly`.
- Fix idea: Add `&& !userFn(ws, tree.name)` to the two tests, as on the lines next to them.
- Checked again: Run again by the main review with the probe: same result.

### 16. Least squares with dependent columns gives NaN or Inf where MATLAB and NumPy give a finite answer

- Priority: P1. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:301-341 (lstsq, diag[i] = 0 then t / diag[i]), :403-445 (clstsq), :448-468
- Repro: `[1 0; 0 0; 0 0] \ [1; 2; 3]`; `[1 1; 1 1; 1 1] \ [1; 2; 3]`; `ones(2,3) / ones(2,3)` (probe numerical-A3.alt)
- Got: `[nan; inf]`, `[-inf; inf]`, a 2×2 of NaN.
- Expected: `numpy.linalg.lstsq([[1, 0], [0, 0], [0, 0]], [1, 2, 3])` = `[1, 0]`. MATLAB gives a basic solution with a rank warning (`[1; 0]`, `[2; 0]`). README line 303 says "`A \ b` with a singular `A` gives Inf or NaN", which reads as the square case; the tall case is a least squares problem that always has a finite answer. fsolve, lsqcurvefit and quadprog call the same `lstsq` (optim.js:265, :458), where a zero column gives NaN steps.
- Fix idea: In lstsq, a column whose reflected norm is 0 (or below eps times the largest diagonal) gets x = 0 and is skipped in the back substitution. Or say in README that the tall case does this too.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: a basic answer with the warning "Rank deficient": `[1; 0]`, `[2; 0]` and `[1 0; 1 0]`. A square singular matrix gives `[NaN; NaN]` with a warning.

### 17. quadprog says "no least value" (-3) for a strictly convex problem with a small eigenvalue

- Priority: P1. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/optim.js:451-453 (flat = d <= 1e-11 * top)
- Repro: `[x, v, flag] = quadprog([1 0; 0 1e-14], [0; -1])` (probe numerical-G1.alt)
- Got: `x = []`, `v = []`, `flag = -3`.
- Expected: x = [0; 1e14], value -5e13, flag 1: H is positive definite, so the minimum exists (x2 = 1 / 1e-14). The test of line 451 calls any curvature below 1e-11 of the largest one flat, and then a slope along it is taken as a ray. Not covered by README line 329-330, which gives -3 for "no least value".
- Fix idea: Call a direction flat only when d <= a few eps times top (or when the step -u/d would overflow). Add a battery case with cond(H) near 1e14.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: does not solve it either: it stops at its limit of 200 iterations with flag 0 and x = `[0; 2.019e9]` (the exact answer is `[0; 1e14]`). So -3 is wrong here, but MATLAB is no reference for this case.

### 18. eig of a matrix that is not symmetric is wrong when its values are far from 1: -Inf and NaN from 1e154 up, wrong finite values from 1e-160 down

- Priority: P1. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/eigen.js:579-591 (eigenvalues: balance, orthes, hqr with no scaling), :553-577 (eigenvectors), the complex path ceig too
- Repro: `eig(1e154*[1 2; 3 4])`, `eig(1e200*[1 2; 3 4])`, `eig(1e-160*[1 2; 3 4])`, `eig(1e-170*[1 2; 3 4])`, `eig(1e-200*[0 1; -1 0])`, `eig(1e200*[0 1; -1 0])`, `eig([1e200 2e200; 3e-200 4e-200])`, `eig(1e200*[1 2 3; 4 5 6; 7 8 10])`, `eig(1e200*[1 2i; 3 4])`, `[1e200 2e200; 3e200 4e200]^0.5` (probes numerical-H4-scale.alt, numerical-H6-eigscale.alt)
- Got: `[-inf; nan]` for 1e154 and 1e200 (and V all NaN). `[-3.722653349328881e-161; 5.3722710639628175e-160]` for 1e-160 (4 right digits). `[2.5e-170; 4e-170]` for 1e-170 and `[2.5e-200; 4e-200]` for 1e-200, with no warning. `[0; 0]` and `[0+infi; 0-infi]` for the rotations. `[inf; 4e-200]`. Error `Alisti:converge` for the 3×3 and the complex one (and for the 3×3 times 1e-200). A matrix of NaN for the square root.
- Expected: NumPy: `eigvals(1e155*A)` = [-3.72281323e154, 5.37228132e155], `eigvals(1e-170*A)` = [5.37228132e-170, -3.72281323e-171], `eigvals(1e-200*[[0,1],[-1,0]])` = ±1e-200i, `eigvals([[1e200,2e200],[3e-200,4e-200]])` = [1e200, -2e-200], finite values for the 3×3 and the complex one. The products inside hqr (h(n,n-1)·h(n-1,n), p² + q²) overflow or underflow. The symmetric path and `svd` scale first (`scaleOf`) and are right at these sizes: `eig(1e200*[2 1; 1 2])` = [1e200; 3e200]. LAPACK's dgeev scales the matrix when its largest value is outside sqrt(smlnum)..sqrt(bignum).
- Fix idea: In eigenvalues, eigenvectors and their complex forms, multiply the matrix by the power of 2 from `scaleOf` before `balance`, and the eigenvalues by its inverse at the end. The battery scales single values by 2^±200 only (1e±60): add whole matrices at 1e±155 and 1e±200.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `eig(1e200*[1 2; 3 4])` is `1e200 * [-0.3723; 5.3723]` and `eig(1e-200*[1 2; 3 4])` is `1e-200 * [-0.372; 5.372]`.

### 19. A \ b by least squares and polyfit give NaN or ±Inf when the values pass 1e154 or fall below 1e-154

- Priority: P1. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:310-319 (lstsq: s += a*a, vv += t*t), the same sums in clstsq :403-445, polyfit :586-609
- Repro: `[1e200 1e200; 1e200 -1e200; 1e200 2e200] \ [1e200; 2e200; 3e200]`, the same matrix with `[1; 2; 3]`, `[1e-200 1e-200; 1e-200 -1e-200; 1e-200 2e-200] \ [1; 2; 3]`, `polyfit([1 2 3 4]*1e80, [1 2 3 5], 2)` (probe numerical-H4-scale.alt)
- Got: `[nan; nan]`, `[nan; nan]`, `[-inf; inf]`, `[nan nan nan]`.
- Expected: `numpy.linalg.lstsq` gives `[1.8571428571428572, 0.2142857142857144]`, `[1.857e-200, 2.143e-201]`, `[1.857e200, 2.143e199]`; `numpy.polyfit` gives `[0, 1.3e-80, -0.5]` with a RankWarning. The squares of the column overflow to Inf (or underflow to 0, and then the column counts as a zero column). `qr` of linalg.js is right on the same matrices (`[q, r] = qr(1e200*[1 1; 1 -1])`), and so is the square case through LU. `test_exact` of test_numeric.py leaves out every result that is not finite, so the battery cannot see it.
- Fix idea: Take the norm of the column with a scale (largest value out first, as `norm2` of this file does), or reuse the reflectors of linalg.js.
- MATLAB R2026b: the first line gives `[1.8571; 0.2143]`.

### 20. expm of a triangular matrix with a huge value off the diagonal loses the diagonal

- Priority: P1. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/linalg.js:296-319 (function expm, scaling and squaring)
- Repro: `expm([1 1e90; 0 1])`, `expm([1 1e100; 0 1])`, `expm([1 1e110; 0 2])`, `expm([1 1e200; 0 1])` (probe numerical-H6-eigscale.alt)
- Got: Diagonal `2.718281808182473` (8 digits), `2.7176182467954613` (4 digits), `7.389055988695776` for e² (8 digits), and for 1e200 the result is `[1 1e+200; 0 1]`: the diagonal is 1, not e.
- Expected: `scipy.linalg.expm` gives `[[2.718281828459045, 2.718281828459045e+C], [0, 2.718281828459045]]` in every case. The true value is e·[1 c; 0 1]. With s past 53 the scaled diagonal 2^-s is lost in 1 + 2^-s, and the squarings cannot bring it back. The check of test_linalg.py allows it, since its bound grows with the condition number, which is huge here; value by value the answer has no right digit. Al-Mohy and Higham (2009, section 2 and Code Fragment 2.1) recompute the diagonal and the first superdiagonal of a triangular matrix exactly at each squaring for this reason; SciPy does. What MATLAB gives here is unverified vs MATLAB.
- Fix idea: For a triangular A, set the diagonal of X to exp(2^-s a_ii) and the first superdiagonal by the exact formula before the squarings and after each one, as the paper says. Low priority: it needs a value above about 1e80.
- Checked again: Run again by the main review with the probe: same result.

### 21. eig and roots of a matrix that is not symmetric give wrong values when entries are beyond about 1e+-154, and no case goes there

- Priority: P1. Kind: wrong result. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced with probe.py, .preview/review/probes/numeric-a-2.alt and numeric-a-1.alt)
- Where: alisti/src/eigen.js:200 (hqr: `w = h[n][n-1] * h[n-1][n]`, `q = p * p + w`, no scaling), :1041 (cschur), :640 (roots); alisti/tests/eigen.test.js:33 and :113 (the scaled matrices use 2^int(-200, 200), so no product overflows or underflows; the 1e300 case of line 57 is symmetric and goes to Jacobi, which scales)
- Repro: `eig([1e-200 2e-200; 3e-200 4e-200])`; `eig([1e200 2e200; 3e200 4e200])`; `[V, D] = eig([1e200 2e200; 3e200 4e200])`; `eig([1e200 2e200 0; 3e200 4e200 1e200; 1e200 0 -2e200])`; `roots([1 -3e200 2e300])`
- Got: `[2.5e-200; 4e-200]` (silent, wrong); `[-Inf; NaN]`; V all NaN, D = diag(-Inf, NaN); error `converge`; `[Inf; 0]`
- Expected: numpy.linalg.eigvals gives `[-3.722813232690143e-201, 5.372281323269015e-200]`, `[-3.722813232690143e+199, 5.372281323269014e+200]`, three finite values near 5.42e200, -6.13e199, -1.81e200; numpy.roots gives `[3e200, 6.666666666666667e99]`. `eig([1e-200+1e-200i 2e-200; 3e-200 4e-200])` is right, so the small complex path holds.
- Fix idea: scale the matrix by a power of 2 before hqr and cschur, as jacobiEig does with scaleOf, and scale the values back. Add general (not symmetric) real and complex cases with entries near 1e+-160, 1e+-300 and subnormal to the battery; test_general and test_numpy would have caught these.
- Checked again: Run again by the main review. `eig([1e-200 2e-200; 3e-200 4e-200])` gives [2.5e-200; 4e-200]. `eig([1e200 2e200; 3e200 4e200])` gives [-Inf; NaN]. `roots([1 -3e200 2e300])` gives [Inf; 0].
- MATLAB R2026b: `roots([1 -3e200 2e300])` gives `3e200` and a value near `6.7e99`; the two `eig` lines give finite values at the scale of the matrix.

### 22. `clear` inside a function clears the variables of the command line, and `clear all` looks for a variable named `all`

- Priority: P2. Kind: wrong result. Found by: reviewer of the language.
- Status: PLAUSIBLE (read in the code; the probe harness has no worker, so not reproduced). Not a file of this group; found while following command syntax.
- Where: assets/js/pages/alisti-worker.js:63-72 (`command: (node) => { ... ws.clear() ... ws.remove(name)` uses the base workspace `ws`, though program.js calls `hooks.command(node, w)` with the workspace of the function); line 19 COMMAND takes any words after `clear`
- Repro: `x = 1;` newline `f()` newline `x` newline `function f()` newline ` a = 2; clear a` newline `end` ; `clear all` ; `who` inside a function
- Got: By the code: `clear a` inside f removes `a` from the base workspace (reports it missing) and leaves the local `a`; a bare `clear` inside f empties the base workspace; `clear all` reports that `all` is missing and clears nothing; `who` inside f lists the base variables.
- Expected: MATLAB: `clear` in a function acts on the workspace of that function; `clear all` and `clearvars` clear every variable; `who` lists the local names.
- Fix idea: Use the second argument (`w`) in the hook, and read `all` (and `clearvars`) as a bare `clear`. Needs a test on the page (the batteries skip commands).

### 23. norm of an empty matrix with p = Inf gives -Inf

- Priority: P2. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:646 (function norm)
- Repro: `norm([], Inf)`, `norm(zeros(0,3), Inf)` (probe numerical-t1.alt)
- Got: `-inf` for both (`Math.max()` of no values).
- Expected: 0, as `norm([])` and `norm([], 'fro')` give, and as MATLAB gives for every norm of an empty matrix. Also `norm(zeros(1,0), -Inf)` gives `inf` (line 639, reduce from Infinity); MATLAB's value there is unverified vs MATLAB.
- Fix idea: Same guard as above: an empty input gives 0 for every p.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: 0 for both.

### 24. interp2 gives NaN at a grid point when a neighbour of its cell is NaN or Inf

- Priority: P2. Kind: wrong result. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/interp.js:213-217 (interp2, (1 - t)*a + t*b with t = 0)
- Repro: `interp2([1 2; 3 NaN], 1, 1)` and `interp2([1 2; 3 Inf], 1, 1)` (probe numerical-F1.alt)
- Got: `NaN` for both.
- Expected: 1: the query is the grid point itself, whose value is 1 (0·NaN and 0·Inf are NaN in the formula). `interp1` of Alisti gives the value of the point in the same case, as `numpy.interp`. `scipy.interpolate.RegularGridInterpolator` gives NaN too, and the battery expects it (`interp2([1 2], [1 2], [1 NaN; 3 4], [1 1.5 2], [2 2 2])`), so this may be chosen. What MATLAB gives is unverified vs MATLAB.
- Fix idea: Skip a term whose weight is exactly 0, as `numpy.interp` does, or write the behaviour in README next to the other lines on `interp2`.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: 1 for both: the point is on the grid, so its NaN or Inf neighbour does not count.

### 25. xcorr(..., maxlag, 'unbiased') gives NaN and -0 at the lags from the length on

- Priority: P2. Kind: wrong result. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); the expected value is unverified vs MATLAB
- Where: alisti/src/signal.js:515 (xcorr, `s / (len - Math.abs(m))`)
- Repro: `xcorr([1 2 3], 4, 'unbiased')`
- Got: `[-0 NaN 1.5 4 4.6667 4 1.5 NaN -0]`: at lag ±3 it divides 0 by 0, and at lag ±4 it divides 0 by -1.
- Expected: `[0 0 1.5 4 4.6667 4 1.5 0 0]`. Lags at or past the length have no overlapping samples, and `xcorr([1 2 3], 4)` and `xcorr([1 2 3], 3, 'biased')` already give 0 there. MATLAB documents the unbiased scale as 1/(N-|m|) only for |m| < N. The battery has such cases (`xcorr([1 2 3], [1 2 3], 5, 'unbiased')`, signal.test.js:184, and random ones at :357), but signal_ref.py:494 repeats the same division (`div(s, m - abs(lag))`), and the NumPy check of test_signal.py:109-117 only takes calls with two vectors and no scale. So the NaN is in both and passes.
- Fix idea: Give 0 when `Math.abs(m) >= len` (no samples), before the division. Add a battery case.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `[0 0 3 4 4.6667 4 3 0 0]`: the lags from the length on are 0.

### 26. (Withdrawn) magic(2) is [1 3; 4 2]; MATLAB gives [4 3; 1 2]

- Priority: P3. Kind: wrong result. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/sets.js:349-364 (function square, `if (n === 2) return out` at 364); alisti/tests/sets_ref.py:320-341 (same steps); alisti/tests/test_sets.py:105-116
- Repro: `magic(2)`
- Got: `[1 3; 4 2]`
- Expected: `[4 3; 1 2]`, the value MATLAB prints for magic(2) (unverified vs MATLAB: from memory of its output, not run). No 2x2 magic square exists, so only MATLAB's output can be the reference here. test_magic skips n in (0, 2), and sets_ref.square returns the same block early for n = 2, so nothing checks this value. magic(3), magic(4), magic(6) and magic(8) of Alisti are the squares MATLAB documents (checked by hand in arrays-17.alt).
- Fix idea: For n = 2 do the last swap of the singly even case too (rows of the first column), or return the fixed [4 3; 1 2]. Add the documented MATLAB squares magic(3), magic(4) and magic(6) to the test as fixed values.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b (finding withdrawn): `magic(2)` is `[1 3; 4 2]` in MATLAB too. Nothing to change.

### 27. trapz([]) is a 1x0 empty; MATLAB and NumPy give 0

- Priority: P3. Kind: wrong result. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:71 (REDUCE has no trapz) and alisti/src/data.js:280 (function trapz)
- Repro: `size(trapz([]))` ; `size(trapz(zeros(1,0)))`
- Got: `[1 0]` ; `[1 1]` (the second is 0).
- Expected: 0 for both: numpy.trapezoid([]) is 0.0 (checked in the venv), and MATLAB documents trapz of an empty as 0 (unverified vs MATLAB). The two empties of Alisti also disagree with each other.
- Fix idea: Add trapz to REDUCE (as sum), or treat [] as 0x1 in its branch.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `trapz([])` is 0 (1×1).

### 28. tcdf and binopdf give NaN at extreme arguments where the exact value is 0 or 1

- Priority: P3. Kind: wrong result. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/stats.js:110-113 (side: `t * t` overflows while u <= 1e8), stats.js:192-194 (binopdf: Dekker `times(n, p)` overflows in `cut` for n above about 1.3e300)
- Repro: `tcdf(1e155, 1e300)`, `binopdf(5, 1e308, 0.5)`
- Got: `NaN`, `NaN`
- Expected: `1` (mpmath: the tail is below 1e-300) and `0`. Only reached with |t| > 1.3e154 together with nu > 1e292, or n > 1.3e300; the battery (stats.test.js) draws nu up to 1e12 and n up to 1e12, so it never gets there. Low severity.
- Fix idea: In `side`, work with u = t / sqrt(nu) (u * u) when t * t overflows; in `binopdf`, skip the error term when `cut` overflows (use 0).
- MATLAB R2026b: `tcdf(1e155, 1e300)` is 1 and `binopdf(5, 1e308, 0.5)` is 0.

### 29. dcgain of a discrete system with a pole and a zero at z = 1 is NaN, while the continuous case cancels them

- Priority: P3. Kind: wrong result. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); MATLAB value unverified
- Where: alisti/src/control.js:706-712 (dcgain)
- Repro: `dcgain(tf([1 -1], [1 -1], 1))`, `dcgain(tf([1 0 -1], [1 -1], 1))`; compare `dcgain(tf([1 0], [1 0]))`
- Got: `NaN` (sum of numerator 0 over sum of denominator 0); the continuous `s/s` gives `1`.
- Expected: The same rule on both sides. For continuous systems the code strips common trailing zeros (factors of s) before dividing; for discrete systems it divides the two sums with no such step, so (z-1)/(z-1) is 0/0. Either both cancel (1 and 2 here) or both give NaN (README says Alisti does not cancel a pole with an equal zero).
- Fix idea: For Ts > 0, divide numerator and denominator by (z - 1) while both sums are 0 (synthetic division), then take the ratio of the sums.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `dcgain(tf([1 -1], [1 -1], 1))` is 1 and `dcgain(tf([1 0 -1], [1 -1], 1))` is 2.

### 30. num2str and `%d` write up to 309 digits; README says at most 16

- Priority: P3. Kind: wrong result. Found by: reviewer of the tests.
- Status: CONFIRMED (oracle and engine, probe oracle-1.alt)
- Where: alisti/tests/printf.py:229-235 (num2str: `%d` for every whole value), 107-134 (convert `%d`); alisti/src/text.js:323-331 (num2str); alisti/README.md:195-196
- Repro: `num2str(1e23)`, `length(num2str(realmax))`, `sprintf('%d', 1e23)`, `length(sprintf('%d', realmax))`
- Got: both: `'99999999999999991611392'` (23 digits), 309, `'99999999999999991611392'`, 309.
- Expected: README.md:195 "num2str of one number uses at most 16 digits". The 16-digit cap exists only on the `%.{n}g` branch; a whole value takes `%d` with every digit of the double. MATLAB does not print 309 digits here (it writes such values in e form; exact text unverified vs MATLAB). The two copies share the rule, so test_text.py passes.
- Fix idea: decide the rule for whole values past 2^53 (or past 1e15) in num2str and in `%d` (for example `%.{n}g` / `%e`), change text.js and printf.py together, fix README:195, add cases (1e15, 1e16, 2^53, 1e23, realmax).
- Checked again: Run again by the main review: `num2str(1e23)` and `sprintf('%d', 1e23)` give 23 digits.
- MATLAB R2026b: `num2str(1e23)` is '9.999999999999999e+22', `num2str(realmax)` has 22 letters ('1.797693134862316e+308'), `num2str(1e16)` is '1e+16', `num2str(123456789012345678)` is '1.234567890123457e+17', and `sprintf('%d', 1e23)` is '1.000000e+23'. `num2str(1e15)` is still written in full.

## 5.3 Engine: missing checks

| # | P | Finding |
|---|---|---|
| 31 | P1 | `A(rows, cols) = B` takes a B of another shape with the same number of values |
| 32 | P2 | Alisti takes forms that MATLAB refuses, so such a script does not run in MATLAB |
| 33 | P2 | fzero accepts NaN or Inf at the ends of a bracket and can report flag 1 with fval = Inf |
| 34 | P3 | `sort(x, dim, v)`: a third value that is not text is ignored |
| 35 | P3 | dec2bin and dec2hex have no size limit: 5,000,000 chars from one call |
| 36 | P3 | An integer raised to a negative or fractional power gives a rounded value with no error |
| 37 | P3 | interp1 with 'linear' accepts Inf among the sample points; the other methods refuse it |
| 38 | P3 | session.decode takes data that encode does not write |
| 39 | P3 | layout.resize takes a path whose items are not whole numbers |

### 31. `A(rows, cols) = B` takes a B of another shape with the same number of values

- Priority: P1. Kind: missing check. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js place() two-subscript branch (only `mm.numel(rhs) !== count` is checked)
- Repro: `A = zeros(2,3); A(1:2,1:3) = [1 2; 3 4; 5 6]` ; `x = zeros(2, 3); x(:, [1 3]) = [1 2 3 4]`
- Got: A = [1 5 4; 3 2 6] ; x = [1 0 3; 2 0 4] (filled down the columns, no error)
- Expected: MATLAB: error "Unable to perform assignment because the size of the left side is 2-by-3 and the size of the right side is 3-by-2". Only vectors may differ in orientation (`A(:, 1) = [1 2]` is fine). oracle.py `_place` copies the same check.
- Fix idea: After dropping sizes of 1, the shape of B must equal the shape picked; else error `assign`.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: an error: "Unable to perform assignment because the size of the left side is 2-by-3 and the size of the right side is 3-by-2."

### 32. Alisti takes forms that MATLAB refuses, so such a script does not run in MATLAB

- Priority: P2. Kind: missing check. Found by: reviewer of the language.
- Status: CONFIRMED in Alisti. The signs `× ÷ −` are in engine.test.js on purpose (`'−3 × 4 ÷ 2'`); README "Differences from MATLAB" does not name any of these.
- Where: alisti/src/syntax.js:73 (`NAME = /[A-Za-z_][A-Za-z0-9_]*/y`), :75 and :313 (`**`, `×`, `÷`, `−`); alisti/src/program.js HEADER (no test for the same name twice); syntax.js handle() (body `end`)
- Repro: `_x = 1` ; `x = 2 ** 3` ; `x = 6 ÷ 2, y = 2 × 3, z = 5 − 1` ; `function y = f(x, x)` ; `function [y, y] = f(x)` ; `f = @(x) end` (fails only when called)
- Got: _x = 1 ; 8 ; 3, 6, 4 ; both headers are taken (the second `x` wins) ; f is stored
- Expected: AGENTS.md: "code written in Alisti runs in MATLAB". MATLAB refuses a name that starts with `_`, the operator `**`, the signs × ÷ −, and the same name twice in a header. Language_ref.py already uses `[A-Za-z][A-Za-z0-9_]*` for names.
- Fix idea: Refuse a name that starts with `_` and a name twice in a header. For `**` and the signs, decide: refuse them, or keep them and say in README that MATLAB does not take them.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: refuses every one: `2 ** 3` ("Invalid use of operator"), `_x = 1` and `6 ÷ 2` ("Invalid text character"), `@(x, x) x` ("Repeating input argument"), and `f = @(x) end` already when it is written.

### 33. fzero accepts NaN or Inf at the ends of a bracket and can report flag 1 with fval = Inf

- Priority: P2. Kind: missing check. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:676-682 (function fzero)
- Repro: `[x, fv, fl] = fzero(@(x) Inf*sign(x-1), [0 2])`; `fzero(@(x) x + 0./(x+1), [-1 2])` (probe numerical-A3.alt)
- Got: First: x = 1.0000000000000009, fv = inf, flag = 1 ("Found a root within the tolerance"). Second: 0, although f(-1) is NaN. `(fa > 0) === (fb > 0)` is the only test, and NaN or ±Inf pass it. With one start point the search does stop at a non finite value (flag -3), so the two forms disagree.
- Expected: MATLAB stops with an error when the function value at an end of the interval is not finite ("Function values at the interval endpoints must be finite and real", unverified wording). At least flag 1 must not come with a fval that is not finite.
- Fix idea: After computing fa and fb for a two-point x0: `if (!Number.isFinite(fa) || !Number.isFinite(fb)) fail('fzerox', ...)`. The final flag could also require a finite fb.

### 34. `sort(x, dim, v)`: a third value that is not text is ignored

- Priority: P3. Kind: missing check. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js:798-811 (only `rest[0]` is used after the direction is taken off)
- Repro: `a = sort([3 1 2], 1, 2)`
- Got: [3 1 2], no error
- Expected: An error (`sortdir` or `arity`): MATLAB has no such form. `sort([3 1 2], 'descend', 1)` already gives `dim`.
- Fix idea: After the direction is taken off, `rest.length > 1` is an error.

### 35. dec2bin and dec2hex have no size limit: 5,000,000 chars from one call

- Priority: P3. Kind: missing check. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:1642-1654 (function bitsCall)
- Repro: `size(dec2bin(zeros(1, 5000), 1000))`
- Got: `[5000 1000]`: a char matrix of 5,000,000 values. Every other builder stops at 1,000,000 values with the error `big` (zeros, repmat, perms, nchoosek).
- Expected: Error `big` when numel(d) * width is over the limit of matrix.js (MAX = 1,000,000), as the rest of Alisti.
- Fix idea: Compute width first, then `if (vals.length * width > MAX) throw fail("big", ...)` before the join.

### 36. An integer raised to a negative or fractional power gives a rounded value with no error

- Priority: P3. Kind: missing check. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/types.js:165-184 (function binary: line 179 takes the exact power only for whole y >= 0, any other exponent goes to the double power and is rounded into the class)
- Repro: `int8(2) .^ -1` ; `int8(2)^0.5` ; `int8(-8)^(1/3)`
- Got: `int8 1` (0.5 rounded away from 0), `int8 1` (1.41 rounded), error `typedcomplex`.
- Expected: MATLAB documents that integers can only be raised to positive integral powers: a negative exponent is an error (unverified vs MATLAB for the exact rule with a double exponent). If Alisti keeps the value, the rounding should be the documented one and the README should say so.
- Fix idea: In the power branch, stop with an error when the base is an integer class and an exponent is negative, or document the result.
- Checked again: Run again by the main review with the probe: same result.

### 37. interp1 with 'linear' accepts Inf among the sample points; the other methods refuse it

- Priority: P3. Kind: missing check. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:95-100 (interp1) against alisti/src/interp.js:35,49 (rising, points)
- Repro: `interp1([1 2 Inf], [1 2 3], [1.5 5])` and the same with `'nearest'` (probe numerical-A1.alt)
- Got: `[1.5 2]` for linear (a slope of 0 towards Inf); error `Alisti:interpx` for nearest.
- Expected: One rule for all methods. MATLAB asks for finite sample points (unverified vs MATLAB wording). numeric.js only tests NaN (`xs0.some(Number.isNaN)`), interp.js tests `Number.isFinite`.
- Fix idea: Use `Number.isFinite` in numeric.js interp1 too.

### 38. session.decode takes data that encode does not write

- Priority: P3. Kind: missing check. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/session.js:54 (unword), :79-90 (decode); alisti/tests/session.test.js (6 decode cases in 'throws')
- Repro: tests-rules-1.js: `SN.decode(JSON.parse('{"$":"f64","v":["x"]}'))`, `'{"$":"f64","v":[null,{},[2]]}'`, `'{"$":"u8","v":[1],"extra":2}'`, `'{"$":"NaN","v":[1]}'`
- Got: Float64Array [-0]; Float64Array [0, NaN, 2]; Uint8Array [1]; NaN. No TypeError. The reference would raise a KeyError on the first, so the two differ, and no case has such data (the six decode cases have a wrong mark or no `v`).
- Expected: a TypeError, as the comment says, or the comment says that only `sound` data may be given. Low risk while the page calls check (sound) first.
- Fix idea: in decode refuse a `v` entry that is not a finite number or one of WORDS, and extra keys; add the cases to 'throws'.

### 39. layout.resize takes a path whose items are not whole numbers

- Priority: P3. Kind: missing check. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/layout.js:248-257 (resize: `!node.kids[i]`); alisti/tests/layout_ref.py resize (`not whole(i)`)
- Repro: tests-rules-1.js: `L.resize(L.preset('editor', []), ['0'], [3, 1])` and `L.resize(L.preset('default', []), ['length'], [1, 1])`
- Got: the first resizes the split (the reference gives the state back unchanged); the second throws a TypeError. The battery's paths hold only numbers (whole, -1, 5, 1.5), so the difference between the code and its reference is never seen.
- Expected: the state as it was, as for every move that cannot be done. Only the page calls resize, with its own numbers, so the risk is low.
- Fix idea: `if (!Number.isInteger(i) || ...)` in the loop; add 'length', '0' and null to the paths of the battery.

## 5.4 Page

| # | P | Finding |
|---|---|---|
| 40 | P1 | A long char value freezes the Memory tab and breaks the log |
| 41 | P1 | A run cannot be stopped when the command line is hidden or behind another tab |
| 42 | P1 | The tooltip and the Data table of `quiver` show the arrow's v as y |
| 43 | P1 | `clear all` clears nothing and says a variable is missing |
| 44 | P2 | Plots of the examples on a phone: tick labels over each other in 31 of 211, legend cut in 6 |
| 45 | P2 | `hold` is one switch for the whole page, not one per axes |
| 46 | P2 | `axis auto` and `axis tight` do not reach the right axis of `yyaxis` |
| 47 | P2 | `subplot(m, n, p)` alone opens a blank tab, and a figure with no axes exports nothing |
| 48 | P2 | Ticks collapse into 50 copies of one label when the range is a few steps of the doubles |
| 49 | P2 | Tab is swallowed when the word is already complete |
| 50 | P2 | A click on the padding of the About or Profiles window closes it |
| 51 | P2 | A Share link is read once and its hash stays in the address |
| 52 | P2 | A file with CRLF line ends opens as changed, and opens twice |
| 53 | P2 | Save does not store the clean state, and storage errors are silent |
| 54 | P2 | A session does not bring back two more things than the README says |
| 55 | P2 | The `memory` of a session file is a script that runs on open, and a failure there is not told |
| 56 | P2 | `check` does not look at the shape of the axes of a plot, and a plot in a hidden panel fails later, outside the try |
| 57 | P2 | PNG and JPG export fail without a word |
| 58 | P2 | Common MATLAB commands that the page refuses |
| 59 | P3 | `save name x` with a missing variable shows the error and still downloads a file |
| 60 | P3 | Several lines pasted in the command line become one line |
| 61 | P3 | `help sin` and `doc sin` are syntax errors |
| 62 | P3 | On a phone the list of Doc sections takes half of the Doc panel |
| 63 | P3 | The same spread in `extent`: a box plot with many outliers or very many stacked bars |
| 64 | P3 | The page stays busy for good if the worker fails outside `run` |
| 65 | P3 | Share has no limit on the length of the link |
| 66 | P3 | Messages of the Editor go only to the log of the command line |
| 67 | P3 | PDF export: polar plots are not clipped, other alphabets become `?`, huge numbers break the file |
| 68 | P3 | Below 900 px the Screen menu does not wrap with the arrow keys, and End does nothing |
| 69 | P3 | Focus falls to the body after Hide in a tab menu and after closing the last plot tab of a group |
| 70 | P3 | A tab drag does not end on `pointercancel` or when the button is let go outside the window |
| 71 | P3 | Texts that say the wrong thing |
| 72 | P3 | `pie` of a matrix takes the values along the rows |
| 73 | P3 | `xticks` takes a matrix and a logical |
| 74 | P4 | The line being typed is lost after ArrowUp and ArrowDown |
| 75 | P4 | The Doc search does not put the function of that name first |
| 76 | P4 | A Doc example can fail after another example left a variable of the same name |
| 77 | P4 | Three examples take more than 4 seconds on the page |
| 78 | P4 | With every panel hidden the screen says only "Plots open here." |
| 79 | P4 | Every flush copies the whole memory, so a loop with a large matrix in memory crawls |
| 80 | P4 | No limit on the marks of a plot (not reproduced: the page merges the marks) |
| 81 | P4 | Editor layer and Doc header on small or scrolled views (not measured) |
| 82 | P4 | Call forms of MATLAB that the plot functions refuse |

### 40. A long char value freezes the Memory tab and breaks the log

- Priority: P1. Kind: crash or internal error. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING. The limit itself is CONFIRMED (reproduced): `probes/page-1.js`, `String.fromCharCode(...new Float64Array(n))` throws `RangeError: Maximum call stack size exceeded` for n = 125000 and above in the Chromium of the probe (100000 passes). The engine takes `s = repmat('a', 1, 300000)` with no error.
- Where: `assets/js/pages/alisti.js`:86 (function `show`), :2091 (function `display`), :2173-2191 (function `receive`)
- Repro: on the command line type `s = repmat('a', 1, 300000);` and Enter. Then `x = 1` and Enter. Also `disp(s)`. A real case: `t = num2str(rand(1, 30000));`.
- Got (by reading): `showMemory` calls `show(v.live, true)`, which builds the whole row with a spread before it cuts it to 20 letters. The RangeError leaves `receive` in the middle. From then on every message with the memory throws: the Memory tab keeps its old rows, the log is not cut to 2000 lines and does not scroll. `disp(s)` throws inside `display`, so the other events of the same message (results, errors, plots) are lost too. The console shows the RangeError; the page says nothing.
- Expected: Memory shows `'aaaaaaaaaaaaaaaaaaaa…'` and the log shows the text.
- Fix idea: build text in chunks (or `subarray(0, 24)` when `small`). Wrap each event and `showMemory` of `receive` in a try so one bad value does not stop the rest.
- Checked again: Seen in Chromium. After `s = repmat('a', 1, 300000);` every message throws `RangeError: Maximum call stack size exceeded` at alisti.js:86, and the Memory tab no longer shows new variables. `disp(s)` throws at alisti.js:2091.

### 41. A run cannot be stopped when the command line is hidden or behind another tab

- Priority: P1. Kind: hang. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `_includes/apps/alisti.html`:15 (the Stop button is inside `#alisti-form`); `assets/js/pages/alisti.js`:198 (`showLog`), :2156-2161 (`busy`), the `keydown` of `input` (Ctrl+C)
- Repro: Screen menu, uncheck Command line. In the Editor type `while true, end` and click Run. Second way: drag the Editor tab into the group of the command line, bring the Editor to the front and run the same script (on a narrow window the panels may already share one group; not checked).
- Got (by reading): Run goes disabled and nothing else shows. Stop is in the hidden panel. Ctrl+C is read only by the input of the command line. `showLog` does not bring back a command line the user hid, and does not bring it to the front when it shares the tabs with the Editor. The user must know to open Screen and show the command line to find Stop.
- Expected: a Stop control (and a sign that a script runs) wherever Run is, and Ctrl+C or Esc from the Editor.
- Fix idea: a second Stop button next to Run in the Editor bar, driven by the same `busy`; `aria-busy` on the Run button.
- Checked again: Seen in Chromium. With the command line hidden, `while true, end` from the Editor leaves Run disabled and no Stop button on the screen. Ctrl+C and Esc in the Editor do nothing.

### 42. The tooltip and the Data table of `quiver` show the arrow's v as y

- Priority: P1. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING. The series of the engine is CONFIRMED (reproduced): `quiver([1 2 3],[10 20 30],[1 1 1],[5 6 7])` gives `x`, `y = 10 20 30`, `u` and `v = 7.385 8.862 10.339` (the scaled arrows).
- Where: `assets/js/pages/alisti.js`:1548 (`hover`) and :1617 (`columnsOf`): `(sr.v || sr.y)[i]`
- Repro: run `quiver([1 2 3], [10 20 30], [1 1 1], [5 6 7])`. Point at the first arrow. Open Data in the plot tab.
- Got (by reading): `y = 7.38512` in the tooltip, and a column y of 7.385, 8.862, 10.339. `sr.v` is meant for stacked bars and areas, where it holds the value before stacking; a quiver series also has a `v`.
- Expected: y = 10, 20, 30, and columns u and v with the values the user gave.
- Fix idea: name the stacked value another way (`sr.own`), or test `sr.kind` before using `sr.v`; give quiver its own columns.
- Checked again: Seen in Chromium. The Data table reads x, y, u, v = 1, 7.385, 1.477, 7.385 for the first arrow. The columns u and v also hold the scaled values, not the ones given.

### 43. `clear all` clears nothing and says a variable is missing

- Priority: P1. Kind: MATLAB interface difference. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) for the routing (`probes/page-1.js`, with the regex copied: `clear all` is a command with the words `clear`, `all`); the rest CONFIRMED BY READING
- Where: `assets/js/pages/alisti-worker.js`:19 (`COMMAND`) and :64-71
- Repro: `x = 1;` then `clear all` then `x`.
- Got: the worker takes `all` as the name of a variable: "Not in memory: all" and `x` is still 1. Same for `clear variables` and `clear functions`. `clearvars` is an error (`name`).
- Expected: as MATLAB, `clear all` and `clear variables` empty the memory. A script that starts with `clc; clear all; close all` is very common. Not listed in README "Differences from MATLAB".
- Fix idea: in the `clear` handler treat `all` and `variables` (when no variable has that name) as `clear`; add `clearvars`.
- Checked again: Seen in Chromium. `clear all` answers "Not in memory: all." and `x` is still 1. `clear variables` does the same. `clearvars` is a name error.

### 44. Plots of the examples on a phone: tick labels over each other in 31 of 211, legend cut in 6

- Priority: P2. Kind: wrong result. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti.js (axes, legend), assets/css/pages/app.css; seen on /pt/alisti/ at 375 px and on /alisti/ at 1280 px
- Repro: Open each of the 211 examples from the Editor and run it. Measure in the SVG of each plot the boxes of the texts.
- Got: At 375 px: subplots stay side by side, about 150 px wide each. Tick labels cover each other in 31 examples (computing/cmos, fpga/divide_sqrt, fpga/timing, fpga/pwm, fpga/fft_butterfly, computing/bases, fpga/cordic, mechanics/orbit, ai/search/swarm, fpga/multiplier, fpga/dds, computing/pagerank and others). The legend leaves the plot in 6 (geometry/triangle, ai/fuzzy/fan, fpga/cordic, fpga/cic, electromagnetism/fieldlines, materials/molar_mass).
At 1280 px: the legend is cut in geometry/conics ("foci" runs into the next legend) and ai/learning/svm. Tick labels of a log axis cover each other in fpga/divide_sqrt (1e-9 to 1), ai/neural/optimizers and computing/bases. The names of planets cover each other in mechanics/planets.
All 211 examples run with no error at both sizes, and each one draws at least one plot.
- Expected: Labels that can be read: fewer ticks when the axis is short, a legend that wraps or shrinks, and on a narrow screen one subplot per row.
- Fix idea: Drop ticks until their labels fit (log axes keep every second or third decade). Wrap the legend at the width of the axes. Below about 600 px, lay the cells of a subplot grid in one column.

### 45. `hold` is one switch for the whole page, not one per axes

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti.js`:180 (`holdOn`), used by `draw`, `pageCommand`, `closeCommand`, `takeSession`
- Repro: `plot(1:3)`, `hold on`, `figure`, `plot(1:5)`, `plot(5:-1:1)`. Second: `hold on`, `close all`, `plot(1:3)`, `plot(3:-1:1)`. Third: `subplot(2,1,1); plot(1:3); hold on; subplot(2,1,2); plot(1:3); plot(3:-1:1)`.
- Got (by reading): the new figure and the second subplot keep both lines, because `hold on` of another axes still holds. After `close all` the switch is still on.
- Expected: MATLAB keeps `hold` per axes: a new figure or a new subplot starts with `hold off`, so the second `plot` replaces the first. Not found in README "Differences from MATLAB".
- Fix idea: keep `hold` in the axes (`a.hold`); `figure`, `close` and a new subplot start with it off. Or say it in the README.
- Checked again: Seen in Chromium. After `plot(1:3); hold on; figure; plot(1:5); plot(5:-1:1)` Plot 2 holds two lines. After `close all` the next two plots share one axes. In the subplot case the second axes keeps two lines.
- MATLAB R2026b: after `plot(1:3); hold on`, a new figure starts with `ishold` 0.

### 46. `axis auto` and `axis tight` do not reach the right axis of `yyaxis`

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js`:1964-1969 (function `change`)
- Repro: `yyaxis right; plot(1:10); ylim([0 100]); axis auto`.
- Got (by reading): the branch clears `a.limits` only; `a.right.limits.y` keeps `[0 100]`.
- Expected: the right axis goes back to automatic limits, as the left one (unverified vs MATLAB for which side `axis auto` acts on when the right side is active; MATLAB acts on the active side).
- Fix idea: apply the change to the active side, as `ylim` already does.
- Checked again: Seen in Chromium. After `yyaxis right; plot(1:10); ylim([0 100]); axis auto` the right axis still shows 0 to 100. `axis tight` changes the left side only.

### 47. `subplot(m, n, p)` alone opens a blank tab, and a figure with no axes exports nothing

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js` (`change` for `subplot`, `redraw`, `exportSvg`, `save` :1703-1733)
- Repro: on a fresh page type `subplot(2, 1, 1)`. Look at the plot tab. Click PNG, then SVG.
- Got (by reading): `redraw` makes cells only for axes that exist, so the tab is empty. The SVG has height 0; the canvas is 0 high and `toBlob` gives `null`, so PNG and JPG download nothing and say nothing.
- Expected: MATLAB shows an empty axes with ticks from 0 to 1. Export gives a file or says why not.
- Fix idea: make the axes when `subplot` picks its place; disable the export buttons while a figure has no axes.
- Checked again: Seen in Chromium. `subplot(2, 1, 1)` opens the tab Plot 1 with no SVG and a height of 0. SVG and PDF download files of 146 and 534 bytes. PNG and JPG download nothing.

### 48. Ticks collapse into 50 copies of one label when the range is a few steps of the doubles

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) for `Alisti.figure.axis` (`probes/page-3.js`); the look on the page by reading
- Where: `alisti/src/figure.js` (function `axis`); the page calls it at `alisti.js`:513, :641, :1076, :1259
- Repro: `plot([1e16 1e16+2 1e16+4])`. Also `plot([1e15 1e15+0.25])` and `plot([1 1+2e-16])`.
- Got: `axis(1e16, 1e16+2)` gives step 0.5 and 50 ticks, all equal to 1e16, all with the label `1e+16`. `axis(1e15, 1e15+0.25)`: step 0.05, 50 ticks, all 1e15. `axis(1, 1+2e-16)`: 50 ticks with the label `9.9999999999999989e-1`. The step is smaller than the spacing of the doubles, so `lo + k*step` does not move, and the loop stops at its limit of 50.
- Expected: distinct ticks only (two or three), each with a label that tells them apart, or the range made wider as for `lo == hi`.
- Fix idea: after the step is chosen, raise it to at least the spacing of the doubles at `max(|lo|, |hi|)`; drop a tick equal to the one before. Add such ranges to `figure.test.js`.
- Checked again: Seen in Chromium. `plot([1e16 1e16+2 1e16+4])` draws 50 tick labels `1e+16` on the y axis. `plot([1 1+2e-16])` draws 50 labels `9.9999999999999989e-1`.

### 49. Tab is swallowed when the word is already complete

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti.js`:2262-2278 (function `complete`)
- Repro: type `clc` (or `magic`, or the whole name of a variable that no other name starts with) and press Tab.
- Got (by reading): `found` has one name, equal to the word. `e.preventDefault()` runs at line 2269 before the code knows whether it will add letters or list names. Nothing is added, nothing is listed, and the focus does not move. A keyboard user is held in the input until the word changes (Shift+Tab still works).
- Expected: Tab moves on when there is nothing to complete, as the comment above the handler says.
- Fix idea: call `preventDefault` only in the two branches that do something.
- Checked again: Seen in Chromium. Tab on `clc` is cancelled, adds nothing and lists nothing. Tab on `mag` completes to `magic`, Tab on `si` lists the names, Tab on an empty input moves on.

### 50. A click on the padding of the About or Profiles window closes it

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti-profiles.js`:192 and `assets/js/pages/alisti-screen.js`:588 (`if (e.target === box) box.close()`); `assets/css/pages/app.css`:253-260 (`.alisti-about` has padding)
- Repro: open Screen, Profiles. Type a name. Click the empty band between the edge of the window and its content (or right of the last button). Second way: press the mouse inside the name field, drag to select the text, and let go outside the window.
- Got (by reading): the target of the click is the `dialog` itself in both cases (padding belongs to it; a press and a release on different elements give the click to their common parent). The window closes and the typed name is lost.
- Expected: only a click on the backdrop closes it.
- Fix idea: put the content in an inner `div` with the padding (dialog padding 0), or compare the click point with `getBoundingClientRect()`; act on `pointerdown` that starts on the backdrop.
- Checked again: Seen in Chromium with a click whose target is the dialog itself: the Profiles window closes.

### 51. A Share link is read once and its hash stays in the address

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti.js`:2593-2600 (hash read at load), :2522-2533 (Share)
- Repro: (a) open a `#code=` link; change one letter of `shared.alt`; reload; reload again. (b) with the page open, paste another `#code=` link of the same page in the address bar and press Enter.
- Got (by reading): (a) the hash is still there, the saved text differs from the link, so `load` opens the link again as `shared2.alt`, then `shared3.alt`, up to the limit of 12 files ("The Editor holds 12 files"). (b) nothing happens: a change of hash alone does not reload, and there is no `hashchange` listener.
- Expected: the link opens once (the hash is cleared after it is read), and a new link in the address opens.
- Fix idea: after `load`, `history.replaceState` without the hash; add a `hashchange` listener that runs the same code.
- Checked again: Seen in Chromium. The hash stays after loading. Each reload after an edit opens the link again: shared.alt, shared2.alt, shared3.alt.

### 52. A file with CRLF line ends opens as changed, and opens twice

- Priority: P2. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti.js`:2407-2420 (`load`), :2557-2565 (Open), `dirty` :2366
- Repro: make `a.alt` with Windows line ends (`printf 'x = 1\r\ny = 2\r\n' > a.alt`). Editor, Open, pick it. Look at its tab. Close it. Open it twice.
- Got (by reading): `clean` and `text` keep the CRLF text, but a `textarea` gives its value back with LF. At the first `showFile` or `keepScript` `text` becomes the LF text, which is not `clean`: the tab shows the mark of changes not saved, and closing asks "a.alt has changes you did not save". The test for "this file is already open" (`f.text === text`) fails, so a second Open makes `a2.alt`. Running is fine: the engine takes CRLF (reproduced in `probes/page-1.js`).
- Expected: the file opens clean, and opening it again shows the same tab.
- Fix idea: in `load`, `text = text.replace(/\r\n?/g, '\n')` before anything else (also for Share and sessions).
- Checked again: Seen in Chromium. a.alt with CRLF opens clean. Opening it again marks a.alt as changed and adds a2.alt. An LF file opened twice stays one tab.

### 53. Save does not store the clean state, and storage errors are silent

- Priority: P2. Kind: missing check. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING for Save; PLAUSIBLE for the full storage
- Where: `assets/js/pages/alisti.js`:2566-2577 (Save), :2361-2365 (`keepScript`), :192 (layout), history; `assets/js/pages/alisti-profiles.js`:60-62
- Repro: (a) type in the Editor, click Save, reload: the tab shows changes not saved again. (b) save profiles with large variables until "storage full" shows in Profiles (20 profiles of up to 5 MB share the same 5 MB of `localStorage` as everything else); then type in the Editor, reload.
- Got (by reading): (a) Save sets `clean` in memory but does not call `keepScript`, so `localStorage` still says `clean: false`. (b) `keepScript`, the history and the layout catch the quota error and say nothing: what was typed after that point is gone at the next reload, with no warning. `keepScript` also writes every file (up to 12 MB of text) at each key.
- Expected: Save stores the clean mark. When the Editor can no longer be kept, the page says so once.
- Fix idea: call `keepScript()` at the end of Save; on a failed `setItem` show a note in the Editor bar; debounce `keepScript`.
- Checked again: Seen in Chromium for Save: the tab is clean after Save and shows the mark of changes again after a reload. The full storage case was not tried.

### 54. A session does not bring back two more things than the README says

- Priority: P2. Kind: wrong document. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced), `probes/page-4.js`, `page-5.js`, `page-6.js`
- Where: `assets/js/pages/alisti.js`:2610 (`takeSession`: "gives every value back bit for bit"); `alisti/README.md`:740-742 ("Two things do not come back"); the cause is in `Alisti.text.source` (`alisti/src/text.js`, another group's file)
- Repro: (a) `x = single(-0);` save a profile with the variables, open it, `1/x`. On the command line alone: `save f x` and read the file. (b) `a = 2; f = @(t) a * t; a = 5;` save a profile, open it, `f(1)`. (c) `b = @(t) t + 1; a = @(t) b(t) * 2;` save a profile, open it, `a(1)`.
- Got: (a) `Alisti.text.source(single(-0))` is `single(0)` and `single([0.1 -0])` is `single([0.1 0])`: the sign of zero is lost (a double `-0` and a complex `-0` do come back). (b) the memory text is `a = 5;` `f = @(t) a * t;`: `f(1)` is 2 before and 5 after. With `a` cleared before saving, `f(1)` fails after with `name: a`. (c) the lines come out as `a = @(t) b(t) * 2;` then `b = …` (numbers first, then handles in another order than they were made): `a(1)` is 4 before and fails after with `notfn: b`.
- Expected: the README line 389 says a handle is saved without the values it kept, for `save`. The session paragraph (lines 740-742) says only the addresses and the sign of a NaN do not come back, and the comment in the code says "bit for bit". Either the values come back or the text names these two cases.
- Fix idea: write `single` values so `-0` survives (as the double path does). For handles, the smallest honest change is the README; a real fix writes the kept values first (`a__1 = 2; f = @(t) a__1 * t` does not run the same in MATLAB, so prefer a note in the Profiles window when a variable is a handle with kept values).
- Checked again: Seen in Chromium through a saved profile. The stored text has `x = single(0);` and `a = 5; … f = @(t) a * t;`. After opening the profile `1/x` is inf (it was -inf) and `f(1)` is 5 (it was 2). A handle that calls another handle came back right.

### 55. The `memory` of a session file is a script that runs on open, and a failure there is not told

- Priority: P2. Kind: missing check. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) that `check` takes `memory: "save x\nwhile true, end\n"` (`probes/page-3.js`); the effect on the page CONFIRMED BY READING
- Where: `alisti/src/session.js`:130 (`check` limits only the size and NUL); `assets/js/pages/alisti.js`:2659 (`submit({ source: 'clear\n' + session.memory, quiet: true, then: rest })`); `assets/js/pages/alisti-profiles.js`:109-112
- Repro: take a session file written by Profiles, edit `"memory"` to `"x = 1;\nsave data x\nfprintf('hello\\n')\nerror('stop here')\ny = 2;\n"`, and open it from Profiles (Open file).
- Got (by reading): the file downloads `data.alt` (the `save` event is not quiet), prints `hello`, stops at the error, and `y` is never set. `rest` runs whatever `ok` is, so the note still says the profile was opened. With `while true, end` the page shows Stop only (and none if the command line is hidden: finding 3). The README (line 732) says the variables are code that only the interpreter reads, so this is the documented design; the two gaps are the download and the missing message.
- Expected: opening a session never starts a download, and says when its variables did not all come back.
- Fix idea: run the memory with `save`, `load` and printing off (a flag of the job); pass `ok` to `done` and show "the variables stopped at line n".

### 56. `check` does not look at the shape of the axes of a plot, and a plot in a hidden panel fails later, outside the try

- Priority: P2. Kind: missing check. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) that `check` takes a plot with `axes: [[1, {}]]`, with `series: "plot"` and with `title: {toString: "x"}` (`probes/page-3.js`); the effect on the page is PLAUSIBLE
- Where: `alisti/src/session.js`:145-160 (`check`, plots); `assets/js/pages/alisti.js`:2641-2651 (`putSession`)
- Repro: in a session file set the first axes of a plot to `{}` (`"axes": [[1, {}]]`). Open it (a) with the plot tab in front, (b) after hiding the Plots panels, or with the plot behind another tab, then bring it to the front.
- Got (by reading): (a) `redraw` throws, the `catch` closes the plot and the note "plot n was lost" shows. (b) a panel with no size is drawn later by the ResizeObserver, outside the `try`: an uncaught TypeError each time the tab is shown or resized, an empty tab, and no note.
- Expected: `check` refuses an axes that is not what `takeSession` writes (`series` an array of objects with arrays of numbers, `limits` an object, and so on), so the page never has to draw unknown data.
- Fix idea: a shape test for an axes in `check` (and in `session_ref.py`); wrap the deferred draw in the same guard.

### 57. PNG and JPG export fail without a word

- Priority: P2. Kind: missing check. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js`:1721-1732 (no `img.onerror`; `toBlob((blob) => blob && download(…))`)
- Repro: `plot(1:3); title(char(7))` (a control character is not allowed in XML), then PNG. Also a figure with no axes (finding 11) and a plot of 200000 bars (finding 6).
- Got (by reading): the SVG text is not well-formed, the image never loads, `onload` never runs: nothing downloads and nothing is said. Same when the canvas is too large or empty (`blob` is `null`). Fonts of the page are not inside the SVG, so the PNG uses fallback fonts and long labels may be cut or overlap (not checked in a browser).
- Expected: a file, or a line that says the picture could not be made.
- Fix idea: `img.onerror` and the `null` blob write an error; strip control characters from texts in `exportSvg`.
- Checked again: Seen in Chromium. With `title(char(7))` the SVG file is not well formed, and PNG and JPG download nothing with no message.

### 58. Common MATLAB commands that the page refuses

- Priority: P2. Kind: improvement. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) with the regex and the engine (`probes/page-1.js`)
- Where: `assets/js/pages/alisti-worker.js`:19 (`COMMAND`)
- Repro: type each line: `figure(2)`, `close(1)`, `clf`, `h = figure`, `hold all`, `format compact`, `close all force`, `drawnow`, `pause(0.1)`.
- Got: `notfn` for `figure(2)`, `close(1)`, `pause(0.1)`; `name` for `clf`, `h = figure`, `drawnow`; `onoff` for `hold all`; `unexpected` for `format compact` and `close all force`. `close = 2` followed by `close` still closes a plot (the command wins over the variable; MATLAB would show the variable).
- Expected: nothing breaks the one-way rule (Alisti code runs in MATLAB). These are the first lines of many MATLAB scripts a user will paste, so each is a place where Alisti stops. `figure(n)` and `close(n)` matter most because the tabs already have numbers.
- Fix idea: take `figure(n)`, `close(n)`, `clf` and `drawnow` (no-op); list the rest in the README.

### 59. `save name x` with a missing variable shows the error and still downloads a file

- Priority: P3. Kind: wrong result. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti-worker.js and alisti.js, the `save` command
- Repro: `a = 1;` then `save data zz` ; `save data a zz`
- Got: "Not in memory: zz." and then "Saved 0 variables in data.alt…", with a download of a file that holds no variable. The second line saves `a` after the error. `clear a zz` also shows the error and deletes `a`.
- Expected: One outcome: an error and no file, as MATLAB does for a missing variable.
- Fix idea: Stop the command when a name is missing.

### 60. Several lines pasted in the command line become one line

- Priority: P3. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: _includes/apps/alisti.html (`#alisti-input` is an `input`)
- Repro: Copy two lines, `p = 1` and `q = 2`, and paste them in the command line.
- Got: The input holds `p = 1q = 2`, and Enter gives "q cannot go at column 6".
- Expected: Each line runs in turn, as in the command window of MATLAB.
- Fix idea: On paste, split the text at the line ends and send each line (or put the text in the Editor when it has more than a few lines).

### 61. `help sin` and `doc sin` are syntax errors

- Priority: P3. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti-worker.js:19 (COMMAND)
- Repro: `help sin` ; `doc sin`
- Got: "sin cannot go at column 6." for both. Only `help` alone is a command.
- Expected: The Doc tab opened at the entry of `sin`. Both forms are MATLAB commands, and the Doc tab already holds the text.
- Fix idea: Take `help name` and `doc name`: open the Doc tab, search the name and scroll to its entry.

### 62. On a phone the list of Doc sections takes half of the Doc panel

- Priority: P3. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/css/pages/app.css (`.alisti__doc-top`, sticky)
- Repro: Open /alisti/ at 375 px and choose the Doc tab.
- Got: The sticky header (search field and 19 section links on 8 lines) is 328 px high in a panel of 633 px. After a tap on a section link its title shows near the bottom of the panel.
- Expected: Most of the panel for the text.
- Fix idea: On a narrow screen show the sections in a `select`, or let the links scroll away with the text and keep only the search field sticky.

### 63. The same spread in `extent`: a box plot with many outliers or very many stacked bars

- Priority: P3. Kind: crash or internal error. Found by: reviewer of the page code.
- Status: PLAUSIBLE. `Math.min(...v)` CONFIRMED (reproduced) to throw for 200000 and 500000 values (`probes/page-1.js`); the path on the page was read only.
- Where: `assets/js/pages/alisti.js`:389-390 and :403-404 (function `extent`)
- Repro: `boxplot(tan(pi * rand(1, 2e6)))` (about 300000 outliers). Also `bar(rand(200000, 2), 'stacked')`.
- Got (by reading): RangeError inside `draw`, in the message handler. The plot tab stays empty and the rest of the message is lost.
- Expected: the plot, or an Alisti error that says the plot has too many marks.
- Fix idea: a loop for min and max. See also finding 6.

### 64. The page stays busy for good if the worker fails outside `run`

- Priority: P3. Kind: hang. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js`:2148-2154 (function `start`, no `onerror`, no `onmessageerror`); `assets/js/pages/alisti-worker.js`:106 (`flush()` outside the `try`), :112 (`importScripts`)
- Repro: hard to do by hand. In DevTools block one engine script (Network, block request URL `alisti/src/odes.js`) and reload, then type `1 + 1`. Or make `memory()` throw with a value `matrix.pack` cannot clone.
- Got (by reading): the worker throws at `importScripts` or at the last `flush`. No `done` comes. `job` never ends: Run stays disabled, every line typed waits in the queue, and nothing is said. Only Stop (after 300 ms) gets out, and it starts a worker that fails the same way.
- Expected: a line in the log that says Alisti could not start or that the run failed, and the page free again.
- Fix idea: `w.onerror` and `w.onmessageerror` that write an error, end the job and restart; put the last `flush` inside the `try`.

### 65. Share has no limit on the length of the link

- Priority: P3. Kind: missing check. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js`:2522-2533
- Repro: open a script of 500 KB to 1 MB in the Editor and click Share.
- Got (by reading): a link of about 1.3 MB goes to the address bar and the clipboard. Chromium cuts what it shows and refuses to navigate to a URL above about 2 MB; chat and mail tools cut long links, and the cut link gives "share_bad" or half a script. `replaceState` is outside the `try`, so if it throws nothing is said.
- Expected: past a few thousand characters, say that the script is too long for a link and offer Save.
- Fix idea: a limit (for instance 8000 characters of link) with a message; `replaceState` inside the `try`.
- Checked again: Seen in Chromium. A script of 300,000 letters gives a link of 400,017 characters with no warning.

### 66. Messages of the Editor go only to the log of the command line

- Priority: P3. Kind: wrong result. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti.js`: Share (:2523-2531), `load` (:2412), Open (:2563), examples, `say`
- Repro: hide the command line (Screen menu), or put the Editor in front of it in the same group. Click Share. Open a file larger than 1 MB. Open a 13th file.
- Got (by reading): "Link copied…", "Could not read…", "The Editor holds 12 files…" are written with `say` in the log, which is not on the screen. The user sees nothing happen.
- Expected: the message next to the button that was clicked (the Editor has `editor_note`), or the command line brought to the front as an error does.
- Fix idea: a status line with `role="status"` in the Editor for its own messages.
- Checked again: Seen in Chromium for Share: the note goes to the log of the command line and the note of the Editor does not change.

### 67. PDF export: polar plots are not clipped, other alphabets become `?`, huge numbers break the file

- Priority: P3. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING for the clip and the letters; PLAUSIBLE for the numbers
- Where: `assets/js/pages/alisti-pdf.js`:185-191 (clip only for `clipPath … rect`), :122 (`pdfString`), :16 (`num`)
- Repro: (a) `polarplot(linspace(0, 2*pi, 50), 1:50); rlim([0 10])`, save as PDF and as SVG, compare. (b) `plot(1:3); title('θ ≤ 2π, Привет')`, save as PDF. (c) `plot([1 2], [0 1e300]); ylim([0 1])`, save as PDF and open it.
- Got (by reading): (a) the clip of a polar axes is a circle or a path, which the PDF writer does not read: the line goes on outside the circle. (b) the title reads `? ? 2?, ??????` (WinAnsi only). The README says PDF keeps lines and text, not that some letters are lost. (c) `String(r)` writes `1e+302` or `NaN` in the content stream, which PDF does not allow: the reader stops there and the page may be blank.
- Expected: the PDF looks like the SVG.
- Fix idea: write a clip path for `circle` and `path` too; draw a text with letters outside WinAnsi as outlines or say it in the README; clamp coordinates to ±32767 and skip non-finite ones.
- Checked again: Partly tried. The polar PDF and the PDF with a huge value download with a valid header. Their content was not opened in a PDF reader.

### 68. Below 900 px the Screen menu does not wrap with the arrow keys, and End does nothing

- Priority: P3. Kind: wrong result. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `assets/js/pages/alisti-screen.js`:511 (`items()` leaves out `[hidden]` only); `assets/css/pages/app.css`:252 (`.alisti-menu__item--rule { display: none }` below 900 px)
- Repro: make the window 800 px wide (or a phone). Open Screen with the keyboard. Press End. Press ArrowUp on the first item. Press ArrowDown on the last item that shows (the last arrangement).
- Got (by reading): "Swap sides", the last item, is hidden by CSS but stays in `items()`. `focus()` on an element with `display: none` does nothing. So End, ArrowUp from the first item and ArrowDown from the last visible one leave the focus where it is, with no wrap. Every visible item can still be reached. Low weight.
- Expected: the keys skip what is not shown, and wrap.
- Fix idea: filter with `i.offsetParent !== null`, or set `hidden` on the item from JS with `matchMedia`.
- Checked again: Seen in Chromium at 800 px. End, Home and ArrowUp on the first item leave the focus on "Command line". Twelve presses of ArrowDown stop at "Three columns" with no wrap.

### 69. Focus falls to the body after Hide in a tab menu and after closing the last plot tab of a group

- Priority: P3. Kind: wrong result. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti-screen.js`:297-313 (`remove`), the float menu
- Repro: with the keyboard open the menu of the Doc tab and choose Hide. Press Tab. Second: tile two plots side by side, focus the only tab of one group and press Delete.
- Got (by reading): the element that had the focus is removed. `remove` focuses another tab only when the group still has one; Hide focuses nothing. The focus is on `body`, so the next Tab starts from the top of the page.
- Expected: the focus goes to the nearest tab that is left, or to the Screen button.
- Fix idea: after `draw`, if `document.activeElement` is the body, focus the active tab of the nearest group.
- Checked again: Partly tried. Delete on the only plot tab of a group with other tabs moved the focus to the Doc tab. Hide from the tab menu was not tried.

### 70. A tab drag does not end on `pointercancel` or when the button is let go outside the window

- Priority: P3. Kind: wrong result. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/js/pages/alisti-screen.js`:379-425 (tab drag), :200-219 (split drag)
- Repro: on a touch screen start to drag a tab and let the browser take the gesture (scroll), or with a mouse drag a tab out of the window, release, and come back.
- Got (by reading): the drag has no `pointercancel` handler and does not test `e.buttons === 0` on move: the ghost and the drop marks stay until the next click, which drops the tab where the pointer is. The split drag adds `up` for `pointerup` and `pointercancel` with `once`, so one of the two listeners is left behind at each drag (small leak, no visible effect).
- Expected: a cancelled drag puts everything back.
- Fix idea: one `end(cancelled)` function for both events that removes both listeners; cancel on `pointercancel`, Escape and `buttons === 0`.

### 71. Texts that say the wrong thing

- Priority: P3. Kind: wrong document. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `_data/i18n.yml`, `app.alisti.js` (EN and PT): `chart_3d`, `chart_polar`, `chart_pie`, `chart_image`, `open_error`, `save_done`, `run_done`; `assets/js/pages/alisti.js`:288 (`TABLE_MAX = 200`), :2249 (limit of `load`)
- Repro: (a) `plot3(rand(1,500), rand(1,500), rand(1,500))`, read the `aria-label` of the plot, open Data. (b) type `load` and pick a file of 2 MB with a NUL byte or one of 9 MB. (c) `x = 1; save f x`. Run a script of one line.
- Got (by reading): (a) the label says "Data has every value", but the table shows the first 200 points ("First 200 of 500 points"). (b) the message is "Alisti opens .alt text files up to 1 MB", but `load` takes up to 8 MB. (c) "Saved 1 variables in f.alt", "Ran 1 lines of script.alt".
- Expected: texts that match what the page does.
- Fix idea: "Data lists its values"; a text of its own for `load`; "Saved {n} variable(s)" forms as the other plural pairs of the file do.
- Checked again: Seen in Chromium. "Saved 1 variables in f.alt" ("1 variáveis salvas" in Portuguese). The plot3 label says "Data has every value" and the table has 200 of 500 rows.

### 72. `pie` of a matrix takes the values along the rows

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced) for Alisti's order (`probes/page-2.alt`); unverified vs MATLAB
- Where: `alisti/src/plots.js`:34 (function `pie`, `mm.values`)
- Repro: `pie([1 2; 3 4])`
- Got: slices of 10%, 20%, 30%, 40% in this order (1, 2, 3, 4).
- Expected: MATLAB documents that a matrix goes as `X(:)`, down the columns: 1, 3, 2, 4, so 10%, 30%, 20%, 40%. I am not sure of it for the newer `piechart` path. `plots_ref.py` was written with the same order as the code, so the battery cannot see it.
- Fix idea: read the matrix in column order (as `boxplot` and `bar` do for their columns), or refuse a matrix.
- Checked again: Seen in Chromium. The slices read 10%, 20%, 30%, 40%.
- MATLAB R2026b: the labels of `pie([1 2; 3 4])` come out as 10%, 30%, 20%, 40%: down the columns.

### 73. `xticks` takes a matrix and a logical

- Priority: P3. Kind: missing check. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced), `probes/page-2.alt`; unverified vs MATLAB
- Where: `alisti/src/plots.js`:228-236 (function `ticks`)
- Repro: `xticks([1 2; 3 4])` and `xticks(true)`
- Got: ticks 1, 2, 3, 4 (the matrix read along its rows) and a tick at 1.
- Expected: MATLAB asks for a vector of increasing values; a matrix read down its columns would be 1, 3, 2, 4, which is not increasing, so I expect an error there (not sure). Low weight.
- Fix idea: ask for a vector, as `pie`'s `explode` does.

### 74. The line being typed is lost after ArrowUp and ArrowDown

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti.js, history keys
- Repro: Type `draft`, press ArrowUp, then ArrowDown.
- Got: The input is empty.
- Expected: The text `draft` comes back.
- Fix idea: Keep the typed line as the last item of the history while it is browsed.

### 75. The Doc search does not put the function of that name first

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti.js, Doc search
- Repro: In the Doc tab type `eig`, then `sin`.
- Got: `eig` shows 16 entries that start with Matrix power, round, movmean and normpdf (the letters "eig" are inside "weight", "neighbor" and "eigenvalue"). `sin` shows 40.
- Expected: The entry whose name is the search text first, then names that start with it, then the rest.
- Fix idea: Sort the hits: exact name, name prefix, name contains, text contains.

### 76. A Doc example can fail after another example left a variable of the same name

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti.js, Run buttons of the Doc tab (they run in the memory of the user)
- Repro: Click Run on every example from the top, without `clear` in between.
- Got: 5 examples stop: `s.name = 'copper'; …` (three forms) and `s.f = @(t) t^2; s.f(3)` fail with "s is not a struct" after an example set `s` to a number, and `total(1, 2, 3)` fails after `total` became a variable.
- Expected: Each example gives the output printed under it.
- Fix idea: Owner decision: run a Doc example in a fresh memory, or say in the Doc tab that examples use your variables.

### 77. Three examples take more than 4 seconds on the page

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/examples/computing/queue.alt, numerical/terrain.alt, ai/neural/regularization.alt
- Repro: Run each from the Editor.
- Got: computing/queue 15 s, numerical/terrain 4.8 s, ai/neural/regularization 4.5 s. The other 208 take under 2 s.
- Expected: An example that answers in a second or two.
- Fix idea: Make the simulation of queue shorter, or find what in the engine makes its loop slow.

### 78. With every panel hidden the screen says only "Plots open here."

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: assets/js/pages/alisti-screen.js
- Repro: Screen menu, uncheck Command line, Memory, Editor and Doc, with no plot open.
- Got: An empty frame with "Plots open here.". Nothing says how to bring a panel back.
- Expected: A hint such as "Use Screen to show a panel", or the last panel cannot be hidden.
- Fix idea: Add the hint to the empty state.

### 79. Every flush copies the whole memory, so a loop with a large matrix in memory crawls

- Priority: P4. Kind: improvement. Found by: reviewer of the page code.
- Status: PLAUSIBLE (not timed)
- Where: `assets/js/pages/alisti-worker.js`:38-45 (`memory`, `flush`); `assets/js/pages/alisti.js`:2184-2187
- Repro: `A = rand(1500);` then `for k = 1:2e6, x = k; end`. Compare the time with the same loop after `clear A`.
- Got (by reading): while a run sets any variable, each 100 ms the worker packs every variable, `postMessage` clones all of them (18 MB here), and the page unpacks all and redraws Memory. The page also keeps a second copy of every value (`mem.vars`) for Stop.
- Expected: only the variables that changed travel; the others keep the copy the page has.
- Fix idea: send the values of `changed` only, with the list of names; send a full copy when Stop needs one or at `done`.

### 80. No limit on the marks of a plot (not reproduced: the page merges the marks)

- Priority: P4. Kind: hang. Found by: reviewer of the page code.
- Status: PLAUSIBLE. The engine side is CONFIRMED (reproduced): `bar(rand(1,200000))` gives a series of 200000 bars with no error (`probes/page-2.alt`).
- Where: `assets/js/pages/alisti.js` (drawing of bars, stems, scatter and markers in `drawAxes`); engine `barsOf` has no cap
- Repro: `bar(rand(1, 200000))`. Then resize the window, and point at the plot. Also `scatter(rand(1,300000), rand(1,300000))`.
- Got (by reading): one `rect` or marker per value, made again at each resize (ResizeObserver) and each `redraw`. The tab freezes for seconds or more; PNG export of such an SVG may fail without a word (finding 24).
- Expected: a plot that stays light (bars merged per pixel) or a clear error past a limit.
- Fix idea: when marks pass about 2 per pixel, draw one path for all bars; cap markers.
- Checked again: Not reproduced. In Chromium `bar(rand(1, 200000))`, a `scatter` of 100,000 points and a `stem` of 50,000 each draw in under 1 s with about 32 SVG nodes: the page merges the marks into one path. What is left of this finding is the export of very large plots, which was not tried.

### 81. Editor layer and Doc header on small or scrolled views (not measured)

- Priority: P4. Kind: improvement. Found by: reviewer of the page code.
- Status: PLAUSIBLE
- Where: `assets/css/pages/app.css` (Editor: `.alisti__code` over `.alisti__hl`; Doc: sticky header, `.alisti__doc-section { scroll-margin-top: 7.5rem }` at :496)
- Repro: (a) in the Editor paste 60 lines, one of them 400 characters long, scroll to the far right and compare the colored text with the caret. (b) at 375 px open Doc and tap a section link.
- Got (by reading): (a) the textarea has a vertical scrollbar that the highlight layer below does not have, so the two differ in width by the bar and the last columns can drift. (b) the list of section links wraps on several lines in the sticky header; if it is taller than 7.5rem the title of the section lands under it.
- Expected: text and colors stay together; the section title shows below the header.
- Fix idea: `scrollbar-gutter: stable` on both layers; set `scroll-margin-top` from the measured height of the header.

### 82. Call forms of MATLAB that the plot functions refuse

- Priority: P4. Kind: improvement. Found by: reviewer of the page code.
- Status: CONFIRMED (reproduced), `probes/page-2.alt`
- Where: `alisti/src/engine.js`:2664-2669 (`subplot`, grid up to 4x4), `scatter3` options, `alisti/src/plots.js`:228-243 (`ticks`, `tickLabels`), `sgtitle`
- Repro: `subplot(5,1,1)`; `scatter3([1 2],[1 2],[1 2], 5)`; `sgtitle({'a','b'})`; `xticklabels('abc')`; `yticklabels(['a';'b'])`; `xticks('manual')`; `bar([3 1 2], [1 2 3])`.
- Got: errors `subplot`, `scatteropt`, `cellop`, `ticklabels`, `textrow`, `ticks`, `barx`. All are clear AlistiErrors. The 4x4 limit of `subplot` is in the error text but not in README "Differences from MATLAB" (searched for `subplot`).
- Expected: nothing breaks the one-way rule. `subplot(5,1,k)` and the marker size of `scatter3` are common in MATLAB code. `sgtitle` answers `cellop` ("cell" operation), which does not say what `sgtitle` takes.
- Fix idea: raise the `subplot` limit or document it; take and ignore the size of `scatter3`; give `sgtitle` its own message.

## 5.5 MATLAB interface differences: the language

| # | P | Finding |
|---|---|---|
| 83 | P2 | `end` inside a function call within an index is refused |
| 84 | P2 | An anonymous function gives one output only |
| 85 | P2 | An anonymous function whose body gives no value cannot be called (`@(x) disp(x)`, `@() fprintf(...)`) |
| 86 | P2 | A range of letters `'a':'e'` is an error |
| 87 | P2 | `fprintf(1, ...)` with a file identifier is refused |
| 88 | P2 | (Withdrawn) `ok \|\| error('...')` and `ok && disp(x)` stop with `noval` |
| 89 | P2 | Flags and call forms of MATLAB that the engine tables refuse |
| 90 | P3 | Left array division `.\` is not an operator |
| 91 | P3 | `@(~, y)` and `function f(~, x)`: `~` as an input that is not used is refused |
| 92 | P3 | A trailing comma inside `[ ]` and `{ }` is refused |
| 93 | P3 | `for (k = 1:3)` with parentheses is refused |
| 94 | P3 | `if cond stmt, end` and `for k=1:3 stmt; end` on one line with no comma after the header are refused |
| 95 | P3 | Hexadecimal and binary literals (`0x1F`, `0b101`) and the `d` exponent (`1d3`) are refused |
| 96 | P3 | (Withdrawn) Assigning into `[]` does not take the class of the value (char, logical) |
| 97 | P3 | A range with a vector or an empty value at one end is an error |
| 98 | P3 | String arrays: `<` and `>` and `s{1}` are refused |
| 99 | P3 | Small differences, not verified against MATLAB |

### 83. `end` inside a function call within an index is refused

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js:~795 (results → valuesOf → listAll(node.args, ws) drops `end`); run() case "call"
- Repro: `x = 1:10; x(floor(end/2))` ; `x(min(end, 3))` ; `x(max(1, end-1))`
- Got: error `endidx` ("end works only inside an index") on each line
- Expected: MATLAB documents `end` inside any expression of an index, also as an argument of a function called there: 5, [1 2 3](3)=3 and 9. `x(floor(end/2))`, `x(round(end/2))`, `x(max(1,end-k))` are very common idioms.
- Fix idea: Pass `end` down through call(): results/valuesOf/listAll take the `end` of the enclosing index when the callee is a function (not a variable, whose own index sets a new `end`). Mirror it in oracle.py.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of the tests ("`end` inside a function call within an index is an error in both the oracle and the engine").
- MATLAB R2026b: `x = 1:10; x(floor(end/2))` is 5.

### 84. An anonymous function gives one output only

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js: callFn (`if (n > 1) throw fail("outputs"...)`)
- Repro: `f = @(x) max(x); [m, i] = f([1 3 2])`
- Got: error `outputs`
- Expected: MATLAB: an anonymous function gives as many outputs as its body does: m = 3, i = 2. Also needed by `[a, b] = cellfun(@(x) size(x), ...)`. README does not list this difference (only the code comment says "A handle gives one output").
- Fix idea: When the body is a call (or a get), run it with results(body, w, n) and give n outputs; else keep the limit of 1. Or document it in README.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of text and applied areas ("An anonymous function gives one output only: [m, i] = f(x) with f = @(x) max(x) is an erro").
- MATLAB R2026b: m = 3, i = 2.

### 85. An anonymous function whose body gives no value cannot be called (`@(x) disp(x)`, `@() fprintf(...)`)

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js: callFn → run(fn.body) → results → STATEMENTS → `noval`
- Repro: `f = @(x) disp(x); f(3)`
- Got: error `noval`
- Expected: MATLAB prints 3: a handle called alone on its line with no output asked runs a body that gives none (disp, fprintf, plot, title...). Common in `arrayfun(@(k) fprintf(...), 1:3)` and callbacks.
- Fix idea: In execute(), a call of a variable that holds a lambda, alone on its line, should run the body as a statement (execute(body, w)) and show nothing when it gives no value.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of text and applied areas ("A handle that calls error, disp or fprintf fails with "noval" before it runs, so cellfun/a").
- MATLAB R2026b: prints 3.

### 86. A range of letters `'a':'e'` is an error

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js run() case "range" (`if (parts.some(mm.isChar)) throw fail("text"...)`)
- Repro: `x = 'a':'e'`
- Got: error `text`
- Expected: MATLAB: 'abcde' (colon keeps char when both ends are char; documented example `'a':'e'`... the result is char).
- Fix idea: Take the codes, build the range, and give char back when every part is char.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of numbers and arrays ("'a':'e' is an error"); reviewer of the tests ("A range between letters is an error").
- MATLAB R2026b: 'abcde'.

### 87. `fprintf(1, ...)` with a file identifier is refused

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js textCall format() (`fmtarg`), execute() fprintf branch
- Repro: `fprintf(1, 'hello %d\n', 3)`
- Got: error `fmtarg`
- Expected: MATLAB: `fprintf(fileID, formatSpec, ...)`; 1 is the screen (and 2 the error stream), so it prints `hello 3`. Common in older scripts.
- Fix idea: When the first value is the number 1 or 2 and the second is text, drop it.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of text and applied areas ("fprintf(1, ...) and fprintf(2, ...) are refused").
- MATLAB R2026b: prints `hello 3`.

### 88. (Withdrawn) `ok || error('...')` and `ok && disp(x)` stop with `noval`

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/engine.js:893 (`if (STATEMENTS.has(name)) throw fail("noval", ...)`) and the same for language.ALONE names inside an expression
- Repro: `x = -1; x >= 0 || error('x must be positive')` ; `try, false || error('my:id', 'boom'); catch e, m = e.message, end` ; `true && disp(1)`
- Got: error `noval` ("error gives no value. Write it alone on the line.") ; m = 'noval' ; error `noval`. When the left side decides (`true || error('x')`) the line runs.
- Expected: MATLAB runs the right side for its effect: the first line stops with the message 'x must be positive', m is 'boom', and 1 is shown (the line then fails only because disp has no output). `cond || error(...)` is a usual way to check inputs.
- Fix idea: When the right side of `||` or `&&` is a call of `error` (or `throw`, `rethrow`, `assert`), run it as a statement, so its own error comes out. The other names can keep `noval`.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b (finding withdrawn): MATLAB stops the same way: `x >= 0 || error('...')` gives "Error using error. Too many output arguments" and `true && disp(1)` the same for disp. Alisti already does what MATLAB does.

### 89. Flags and call forms of MATLAB that the engine tables refuse

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED (each line reproduced). README says the data functions work along dim 1 or 2; the flags below are not named there.
- Where: alisti/src/engine.js: `special` (size, rng), `data` and the DATA branch of `results` (sum, mean, max, min, any, all, cumsum, find), `textCall` (char)
- Repro: `sum(A, 'all')` ; `max(A, [], 'all')` ; `any(A, 'all')` ; `mean([1 NaN 3], 'omitnan')` ; `max([1 NaN 3], [], 'omitnan')` ; `sum(A, 'omitnan')` ; `cumsum([1 2 3], 'reverse')` ; `find(x, 1, 'last')` ; `find(x, 1, 'first')` ; `[r, c, p] = size(zeros(2, 5))` ; `size(A, [1 2])` ; `rng('default')` ; `rng('shuffle')` ; `char('a', 'bcd')` ; `mean('abc')` ; `find('a')`
- Got: errors `outtype`, `text`, `text`, `text`, `text`, `outtype`, `text`, `arity`, `arity`, `outputs`, `integer`, `integer`, `integer`, `arity`, `text`, `text`. Several messages point the wrong way: `mean([1 NaN 3], 'omitnan')` answers "mean does not take text. Use double(x) to get the codes of the letters."
- Expected: MATLAB documents all of them: `'all'` reduces over every value, `'omitnan'` skips NaN, `find(X, n, 'last')` gives the last n, `[r, c, p] = size(A)` gives p = 1, `rng('default')` is seed 0, `char(A, B)` pads rows, `mean('abc')` is 98.
- Fix idea: By use: `'all'` and `'omitnan'` first (very common), then `find(..., 'last')`, `rng('default')`, the third output of `size`. Where a flag stays out, give an error that names the flag.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of numbers and arrays ("'all', 'omitnan' and 'includenan' are refused, and sum(A, 'all') says the wrong thing").

### 90. Left array division `.\` is not an operator

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/syntax.js:~262 (tokenize: only `.*`, `./`, `.^`), engine.js ARITH
- Repro: `a = 6 .\ 3` ; `[1 2 3] .\ 6`
- Got: error `char` at the `.`
- Expected: MATLAB: `x .\ y` is `y ./ x` (ldivide): 0.5 and [6 3 2].
- Fix idea: Add the token `.\` at the level of `./` and evaluate it as div with the sides swapped.
- MATLAB R2026b: 0.5.

### 91. `@(~, y)` and `function f(~, x)`: `~` as an input that is not used is refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/syntax.js handle() (params must be names); alisti/src/program.js HEADER / NAME test
- Repro: `f = @(~, y) y; f(1, 2)` ; `function y = f(~)` newline `y = 1;` newline `end`
- Got: error `unexpected` ; error `header`
- Expected: MATLAB takes `~` in place of an input in both forms (documented under "Ignore Inputs in Function Definitions"): 2 and 1.
- Fix idea: Accept `~` in the parameter lists and bind nothing for it.
- MATLAB R2026b: 2.

### 92. A trailing comma inside `[ ]` and `{ }` is refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/syntax.js matrix() (`if ([",", ";", shut, "end"].includes(peek().type) && peek().text !== "\n") fail`); test_syntax.py ERRORS pins `"[1,]": ("unexpected", 3)`
- Repro: `x = [1, 2, ]` ; `c = {1, 2, }`
- Got: error `unexpected`
- Expected: MATLAB accepts a comma before the closing bracket: [1 2] and {1, 2} (unverified vs MATLAB for `{ }`, sure for `[1,2,]`).
- Fix idea: Let a `,` be followed by the closing bracket; update oracle.py and the pinned error.
- MATLAB R2026b: takes both: `[1 2]` and a 1×2 cell.

### 93. `for (k = 1:3)` with parentheses is refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/program.js statement() word === "for"
- Repro: `for (k = 1:3)` newline `s = k;` newline `end`
- Got: error `unexpected` on line 1
- Expected: MATLAB accepts the loop header in parentheses.
- Fix idea: Strip one pair of outer parentheses around `name = values` before parsing.
- MATLAB R2026b: runs it: s = 3.

### 94. `if cond stmt, end` and `for k=1:3 stmt; end` on one line with no comma after the header are refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/program.js statement(): the whole rest of the statement is parsed as the condition
- Repro: `if true disp(1), end` ; `for k=1:3 disp(k); end`
- Got: error `unexpected`
- Expected: MATLAB runs both (seen often in one-liners; unverified vs MATLAB for every form, since its rule for where the condition ends is not documented).
- Fix idea: Low priority. Could split after the first complete expression when the next token starts a statement.
- MATLAB R2026b: runs both.

### 95. Hexadecimal and binary literals (`0x1F`, `0b101`) and the `d` exponent (`1d3`) are refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: alisti/src/literal.js NUMBER
- Repro: `x = 0x1F` ; `y = 1d3`
- Got: error `unexpected`
- Expected: MATLAB (R2019b on) reads `0x1F` as uint8 31 and `0b101` as uint8 5; `1d3` is 1000 (same as `1e3`).
- Fix idea: Low priority. `d`/`D` is one character in the regular expression. Hex literals need the integer classes of types.js.
- MATLAB R2026b: `0x1F` is uint8 31 and `1d3` is 1000.

### 96. (Withdrawn) Assigning into `[]` does not take the class of the value (char, logical)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: PLAUSIBLE (reproduced in Alisti; unverified vs MATLAB)
- Where: alisti/src/engine.js assign() (`const char = old === null ? mm.isChar(rhs) : mm.isChar(old)`)
- Repro: `x = []; x(1) = 'a'; class(x)` ; `x = []; x(2) = true; class(x)`
- Got: x = 97, 'double' ; x = [0 1], 'double'
- Expected: MATLAB: an indexed assignment into an empty `[]` gives the class of the right side: 'a' (char) and logical [0 1]. `s = []; s(end+1) = 'a'` is a common way to build text. Alisti already does this for cells and structs (isNone) and for a variable that does not exist. README line 403 says `x(k) = v` keeps the class of `x` and names integers in `[]` as an error; it does not speak of letters or logical values in `[]`, so this may be a choice. Decide and write it there.
- Fix idea: Treat old = [] (isNone) as old === null for the kind of the result, or add the case to README.
- MATLAB R2026b (finding withdrawn): the class is 'double' in MATLAB for both lines. Alisti already does what MATLAB does.

### 97. A range with a vector or an empty value at one end is an error

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED in Alisti (the MATLAB side from its documentation of colon; the warning text is unverified)
- Where: alisti/src/engine.js run() case "range" (`scalar`); alisti/src/syntax.js range() for `a:b:c:d`
- Repro: `a = [1 2]:5` ; `a = (1:3)':5` ; `a = 1:[]` ; `x = 1:1:1:1`
- Got: error `scalar` for the first three, `unexpected` for the last
- Expected: MATLAB: colon takes the first value of a vector (`[1 2]:5` is 1:5), an empty end gives a 1×0 array, and `a:b:c:d` reads as `(a:b:c):d`. Rare in good code; `1:n` with `n = []` after a failed search is the likely case.
- Fix idea: Low priority. `1:[]` could give `zeros(1, 0)`. The others can stay errors if README says so.
- MATLAB R2026b: `[1 2]:5` is an error in this release too ("Colon operands must be real scalars"). Only `1:[]` (a 1×0 array) and `1:1:1:1` (1) differ from Alisti.

### 98. String arrays: `<` and `>` and `s{1}` are refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: CONFIRMED in Alisti
- Where: alisti/src/engine.js `compare` (`strop`), `index` with braces (`notcell`)
- Repro: `"a" < "b"` ; `s = "abc"; s{1}` ; `s{1}(2)`
- Got: error `strop` ; error `notcell`
- Expected: MATLAB compares strings by order (`"a" < "b"` is true; `sort` of strings in Alisti already has that order) and `s{1}` gives the char row 'abc', so `s{1}(2)` is 'b'.
- Fix idea: Use the order of `ssort` for the four comparisons. Let `{k}` on a string array give `char(s(k))`.
- Also reported: reviewer of the tests ("`[a, b, c] = size(A)` and `"a" < "b"` are errors").
- MATLAB R2026b: `"a" < "b"` is true and `s{1}` is 'abc'.

### 99. Small differences, not verified against MATLAB

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the language.
- Status: PLAUSIBLE (each reproduced in Alisti; the MATLAB side is from memory of its documentation, unverified vs MATLAB)
- Where: alisti/src/engine.js `loop`, alisti/src/language.js `assert`, data.js through the DATA dispatch
- Repro: `for k = 1:0, end, size(k)` ; `assert('a')` ; `trapz([])` ; `x = [true false]; x(2) = 5` ; `nargin = 5` inside a function
- Got: [0 0] ; passes ; a 1×0 array ; logical [1 1] (README line 403 says the class of x is kept, so this one is a documented choice) ; taken
- Expected: MATLAB: k is 1×0 after a loop that never ran; `assert` wants a logical or numeric condition; `trapz([])` is 0 (`numpy.trapz([])` is 0.0 too); the logical array turns into double [1 5]; `nargin` cannot be assigned.
- Fix idea: Check each one in MATLAB before any change. Only `trapz([])` also differs from NumPy.
- MATLAB R2026b: k after `for k = 1:0, end` is 0×0, `assert('a')` passes, and `x = [true false]; x(2) = 5` stays logical `[1 1]`: Alisti does the same in the three. `nargin = 5` is taken at the command line. Only `trapz([])` differs, and that is finding 27.

## 5.6 MATLAB interface differences: functions and call forms

| # | P | Finding |
|---|---|---|
| 100 | P2 | [A B] and [A; B] lose the shape of empty parts |
| 101 | P2 | ifft(fft(x)) of a real x comes back complex, and ifft(X, 'symmetric') is refused |
| 102 | P2 | sprintf/fprintf with no data stop at the first conversion and drop the rest of the format |
| 103 | P3 | diff(X, n) with no dim keeps the first dimension after it runs out |
| 104 | P3 | rng takes only a whole number |
| 105 | P3 | find(0) is 1x0; MATLAB gives 0x0 |
| 106 | P3 | Text input: sum, max, min, any, diff, sort and mod take char codes; mean, prod, cumsum, median, var, mode, find,… |
| 107 | P3 | int64(9007199254740993) keeps only 53 bits of the literal |
| 108 | P3 | (Withdrawn) max(zeros(0,0), [], 1) is 0x0 |
| 109 | P3 | mod, rem, idivide and the bit functions refuse a double that the operators and max take |
| 110 | P3 | [] (0×0) is refused as a vector by polyval and conv |
| 111 | P3 | filter takes no initial conditions and gives no final ones |
| 112 | P3 | interp1(v, xq) and interp1(v, xq, method) are refused |
| 113 | P3 | polyfit: [p, S] and [p, S, mu] are refused, a degree of n points or more is an error, and repeated x gives ±Inf |
| 114 | P3 | integral and integral2 take the option names in one exact case only |
| 115 | P3 | zscore of a single value (or of lanes of one value) is NaN |
| 116 | P3 | Control: call forms of MATLAB that are refused (tf with Ts = -1, ss([],[],[],D), static gains, sys.num, inv, fields… |
| 117 | P3 | Fuzzy: forms of MATLAB that are refused or differ (showrule RuleIndex, addRule with a char matrix or no rule,… |
| 118 | P3 | Fuzzy: choices to check against MATLAB (dsigmf absolute value, som and lom by plain smallest and largest, gaussmf… |
| 119 | P3 | cellfun, arrayfun and structfun do not take a short option name ('un', 0) |
| 120 | P3 | Text: call forms of MATLAB that give an error (char with several arguments, strncmpi, strlength of a cell array, <… |
| 121 | P3 | regexprep: a '$' that is not a token in the new text, and the option 'preservecase', are errors |
| 122 | P3 | extractBefore, extractAfter and extractBetween refuse the positions at the two ends |
| 123 | P3 | An unknown escape in a format is kept as written |
| 124 | P3 | (Withdrawn) mat2str of text writes single quotes |
| 125 | P3 | (Withdrawn) A for loop over an empty range leaves the variable 0×0 |
| 126 | P3 | `round(x, n)` overflows for large n |

### 100. [A B] and [A; B] lose the shape of empty parts

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/matrix.js:281-312 (functions hcat and vcat: `items.filter((v) => numel(v) > 0)`, and `empty()` when nothing is left), used by concat at 318
- Repro: `x = zeros(1,0); size([x, x])` ; `x = zeros(0,3); size([x; x])` ; `size([zeros(3,0), zeros(3,0)])` ; `size([zeros(0,3); 1 2])` ; `size(horzcat(zeros(0,2), zeros(0,3)))` ; `size([int8(zeros(1,0)) int8(zeros(1,0))])`
- Got: `[0 0]`, `[0 0]`, `[0 0]`, `[1 2]` (no error), `[0 0]`, `[0 0]`.
- Expected: MATLAB documents that empty arrays join by their sizes: [zeros(1,0) zeros(1,0)] is 1x0, [zeros(0,3); zeros(0,3)] is 0x3, [zeros(3,0) zeros(3,0)] is 3x0, horzcat(zeros(0,2), zeros(0,3)) is 0x5, and [zeros(0,3); 1 2] is an error (3 columns against 2). Only the 0x0 [] is skipped freely. Code that grows a row from zeros(1,0) and then asks size(x, 1) or isrow(x) gets another answer than in MATLAB. The exact MATLAB error for the last case is unverified vs MATLAB. The README (Differences from MATLAB) does not list this. The battery copies the choice: matrix.test.js says "Empty values are left out" and test_matrix.py hcat/vcat drop every part with size 0, so the check cannot see it.
- Fix idea: Skip only 0x0 parts. When every part is empty, keep the common rows (hcat) or columns (vcat) and add the other dimension. Decide whether a non-matching empty (0x3 over 1x2) is an error, as MATLAB, or stays lenient, and write it in the README.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of the language ("Two empty arrays of 0×3, one over the other, give 0×0").
- MATLAB R2026b: 0×3, 0×5, 1×2 and 0×3 for the four joins that were run.

### 101. ifft(fft(x)) of a real x comes back complex, and ifft(X, 'symmetric') is refused

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/fourier.js:212-253 (function fourier)
- Repro: `isreal(ifft(fft(1:8)))`, `isreal(ifft(fft(1:5)))`, `isreal(ifft(fft(rand(1,16))))`, `ifft(fft([1 2 3 4 5 6 7]))`, `ifft([1 2 3 4], 'symmetric')` (probes numerical-D1.alt, numerical-E1.alt)
- Got: `isreal` is 0 for n = 5, 6, 8, 12, 16 (1 only for tiny n such as 3 and 4). `ifft(fft(1:7))` is `0.9999999999999999+1.27e-16i 2+6.3e-17i 3 4 5 6.000000000000002+3.2e-17i 7-1.27e-16i`. `'symmetric'` gives the error `Alisti:text`.
- Expected: MATLAB documents that ifft tests whether X is conjugate symmetric and then gives a real result, so `ifft(fft(x))` of a real x is real, and `ifft(X, 'symmetric')` forces it. Here the rounding-size imaginary parts make the value complex, and README says `plot(z)` of a complex z draws imag against real: `plot(ifft(fft(x)))` draws a wrong picture, and `x > 0`, `max`, `sort` then go by MATLAB's complex rules. README (lines 339-341, 364) only says that fft([1 1]) becomes real. NumPy also returns complex128 here, so this is an interface matter, not a value matter.
- Fix idea: In ifft, when the lane is conjugate symmetric (X(k) == conj(X(n-k)) exactly; fft of a real lane printed symmetric in the probe) give the real part only. Take `'symmetric'` as the last argument and do the same without the test. Add battery cases `isreal(ifft(fft(x)))` for n = 5, 8, 37, 74.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `isreal(ifft(fft(1:8)))` is true.

### 102. sprintf/fprintf with no data stop at the first conversion and drop the rest of the format

- Priority: P2. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced), unverified vs MATLAB (from memory of its documented behavior, not run)
- Where: alisti/src/text.js:275-312 (sprintf, the do/while loop: `if (!more()) return out`)
- Repro: `sprintf('a%db', [])`, `sprintf('a%db')`, `sprintf('x%sy', [])`
- Got: `'a'`, `'a'`, `'x'`
- Expected: `'ab'`, `'ab'`, `'xy'`: when there is no data at all MATLAB writes the literal text of the whole format and each conversion writes nothing (`fprintf('Value: %d\n', [])` prints `Value: ` and the new line). Only when the data runs out after at least one value does the output stop before the first conversion with no value (`sprintf('%d and %d', 1)` is `'1 and '`, which Alisti does right).
- Fix idea: When `items` is empty, run the pieces once writing only the text pieces (and `%%`).
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of the tests ("sprintf with an empty value stops at the first conversion and drops the rest of the format").
- MATLAB R2026b: `sprintf('a%db', [])` is 'ab' and `sprintf('x%sy', [])` is 'xy', but `sprintf('a%db')` with no value at all is 'a', as in Alisti. Only the forms with `[]` differ.

### 103. diff(X, n) with no dim keeps the first dimension after it runs out

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:711 (function data, branch diff: the dimension is chosen once by `along`, line 675) with alisti/src/data.js:265 (function diff)
- Repro: `diff([1 2 4; 3 7 15], 2)` ; `size(diff(5))` ; `size(diff([1;4;9;16], 4))`
- Got: 0x3 empty ; `[0 1]` ; `[0 1]`.
- Expected: MATLAB documents diff(X, n) as diff applied n times, each time along the first dimension whose size is not 1. diff([1 2 4; 3 7 15]) is the row [2 5 11], and the second pass goes along that row: [3 6]. MATLAB documents diff of a scalar as [] (0x0). Unverified vs MATLAB (from its documentation, not run). NumPy has no default like this, and oracle.py line 2528-2529 mirrors the engine (`along` once, then `np.diff(v, n=..., axis=axis)`), so no test can see it. data.test.js always passes dim.
- Fix idea: With no dim, apply one difference at a time and pick the dimension again before each pass. Add engine cases diff(matrix, n) with n >= rows.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `diff([1 2 4; 3 7 15], 2)` is a 0×3 empty there too, and `diff([1;4;9;16], 4)` is 0×1. Only `diff(5)` differs: 0×0 against 0×1 in Alisti.

### 104. rng takes only a whole number

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:2677 (rng: `whole(s, 0, 2 ** 32 - 1)` or the error `integer`); README line 105-106 documents only rng(s)
- Repro: `rng('default')` ; `rng('shuffle')` ; `rng default` ; `rng(1, 'twister')` ; `s = rng`
- Got: Errors `integer`, `integer`, (command form) error, `arity`, `fn`.
- Expected: MATLAB documents rng('default') (seed 0, Mersenne Twister), rng('shuffle'), rng(seed, 'twister') and s = rng; rng(s). rng('default') and rng default open many MATLAB scripts. The README does not list these forms as missing.
- Fix idea: Take 'default' as rng(0) and (seed, 'twister') as rng(seed). List 'shuffle' and s = rng in the README if they stay out.

### 105. find(0) is 1x0; MATLAB gives 0x0

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/data.js:331-343 (function find: `r === 1 ? new Mat(1, n) : new Mat(n, 1)`, with no case for a scalar)
- Repro: `size(find(0))` ; `size(find(false))`
- Got: `[1 0]` for both.
- Expected: `[0 0]`: MATLAB prints [] for find(0) (unverified vs MATLAB). The other empties agree with MATLAB's rule: find([0 0]) is 1x0, find(zeros(3,1)), find(zeros(2,2)) and find(zeros(0,3)) are 0x1, find([]) is 0x0.
- Fix idea: Give 0x0 when the input is a scalar with no hit. Low priority.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `find(0)` is 0×0. `find([0 0])` and `find(zeros(1,0))` are 1×0, `find([0;0])` and `find(zeros(2,2))` are 0×1.

### 106. Text input: sum, max, min, any, diff, sort and mod take char codes; mean, prod, cumsum, median, var, mode, find, cummax and trapz refuse them

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:127-140 (tables TEXT_FIRST and TEXT_CODES)
- Repro: `sum('abc')` 294, `max('abc')` 99, `diff('ace')` [2 2], `any('abc')` 1, `mod('a', 2)` 1 ; `mean('abc')`, `prod('ab')`, `cumsum('ab')`, `median('abc')`, `var('abc')`, `mode('aab')`, `find('a')`, `cummax('abc')`, `trapz('abc')`, `nnz('a b')`, `isreal('a')`
- Got: The second group gives the error `text` (isreal("a") gives `strop`).
- Expected: MATLAB takes char as its codes in all of them (mean('abc') is 98, find('a') is 1, isreal('a') is true, nnz('a b') is 3). The split in Alisti follows no rule a user can guess. The README does not list it.
- Fix idea: Put the reductions of data.js, nnz and isreal in the table of functions that take char as codes, or write the rule in the README.
- MATLAB R2026b: `sum('abc')` is 294 and `mean('abc')` is 98.

### 107. int64(9007199254740993) keeps only 53 bits of the literal

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: PLAUSIBLE (read in the code, not reproduced)
- Where: alisti/src/types.js (function convert) and the parser of numbers in engine.js
- Repro: `int64(9007199254740993)` ; `uint64(18446744073709551615)`
- Got: `9007199254740992` for the first: the literal is a double before int64 sees it. The second gives 18446744073709551615 only because 2^64 saturates.
- Expected: MATLAB reads a whole-number literal inside int64(...) and uint64(...) exactly (documented for large integer literals in recent releases; unverified vs MATLAB). Reproduced as a result, PLAUSIBLE only as a difference.
- Fix idea: When the argument of int64/uint64 is a plain literal of digits, convert its text with BigInt. Else list it in the README.
- MATLAB R2026b: `int64(9007199254740993)` keeps every digit.

### 108. (Withdrawn) max(zeros(0,0), [], 1) is 0x0

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/data.js:222-242 (function extreme, an empty with a dim given)
- Repro: `size(max(zeros(0,0), [], 1))` ; `size(sum(zeros(0,0), 1))`
- Got: `[0 0]` ; `[1 0]`.
- Expected: `[1 0]` for both in MATLAB: a reduction along dim 1 gives one row (unverified vs MATLAB). sum already does. Low priority.
- Fix idea: With an explicit dim, shape the empty result as sum does.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b (finding withdrawn): `size(max(zeros(0,0), [], 1))` is `[0 0]` in MATLAB too.

### 109. mod, rem, idivide and the bit functions refuse a double that the operators and max take

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/types.js:410-416 (function fitting: "It must be whole and inside the limits")
- Repro: `mod(uint8(7), 2.5)` ; `mod(int8(7), 200)` ; `rem(int8(7), 200)` ; `mod(200, int8(7))` ; `idivide(int32(7), 2.5)` ; `bitand(uint8(7), 2.5)` ; `mod(int8(7), Inf)` ; against `int8(7) - 2.5`, `int8(7) + 200`, `max(int8(3), 200)`, `int8(7) * Inf`
- Got: Error `intrange` for the first seven. The last four give `int8 5`, `int8 127`, `int8 127`, `int8 127`.
- Expected: One rule for a double beside an integer. The README (line 396) says "An integer goes with integers of its own class, or with one double number" and names no limit on that number for mod, rem and idivide. MATLAB documents mod and rem of an integer and a double scalar (unverified vs MATLAB what it gives for 2.5 or 200: by its rule for mixed operations the result is computed and then put in the class, so mod(int8(7), 200) would be 7).
- Fix idea: Either convert the double as the operators do (compute, then round and saturate), or keep the error and add the rule to the README line.
- MATLAB R2026b: `mod(uint8(7), 2.5)` is uint8 2, `mod(int8(7), 200)` is 7, `mod(200, int8(7))` is 4, `idivide(int32(7), 2.5)` is 2 and `mod(int8(7), Inf)` is 7. `bitand(uint8(7), 2.5)` is an error there too.

### 110. [] (0×0) is refused as a vector by polyval and conv

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:34 (isVec), :62 (polyval), :161 (conv)
- Repro: `polyval([], 2)`; `conv([], [1 2])`; `conv([], [1 2], 'same')` (probes numerical-A1.alt, numerical-A2.alt)
- Got: Error `Alisti:vector` for the three. `polyval(zeros(1,0), [1 2])` gives `[0 0]` and the code of conv has a branch for an empty input (line 175) that `[]` never reaches, because `isVec` is false for 0×0.
- Expected: `polyval([], 2)` is 0 in MATLAB (an empty p is the zero polynomial) and `conv([], [1 2])` is empty (unverified vs MATLAB which empty shape). `[]` is the usual way to write an empty vector.
- Fix idea: Let `isVec` accept 0×0 (as `interp.js` isVec does not either), or test `numel === 0` first in polyval, conv and filter.
- Checked again: Run again by the main review with the probe: same result.
- Also reported: reviewer of the tests ("polyval with an empty 0x0 p is the error 'vector'; the battery and the reference record it").
- MATLAB R2026b: `polyval([], 2)` is 0. `conv([], [1 2])` is an error there too ("A and B must be vectors"), so only polyval differs.

### 111. filter takes no initial conditions and gives no final ones

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:94 (NUMERIC filter: [3, 3]); alisti/src/numeric.js:189 (function filter)
- Repro: `y = filter(1, [1 -0.5], [1 1 1], 0.5)`; `[y, zf] = filter(1, [1 -0.5], [1 1 1])`; `filter(b, a, x, [], 2)` (probe numerical-A2.alt)
- Got: Errors `Alisti:arity` and `Alisti:outputs`.
- Expected: MATLAB documents `filter(b, a, x, zi)`, `filter(b, a, x, zi, dim)` and `[y, zf] = filter(...)`. Filtering a signal in blocks needs zi and zf. Not listed in README "Differences from MATLAB" nor in ROADMAP. The reference `scipy.signal.lfilter(b, a, x, zi=...)` has the same state vector (direct form II transposed), so the check is ready.
- Fix idea: Add zi (length max(na, nb) - 1, start of `z`), dim, and return the last `z` as zf. Or document the three forms as "Not yet".

### 112. interp1(v, xq) and interp1(v, xq, method) are refused

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:94 (NUMERIC interp1: [3, 5]) and :1339
- Repro: `interp1([10 20 30], 2.5)` (probe numerical-A1.alt)
- Got: Error `Alisti:arity`.
- Expected: 25: MATLAB documents `vq = interp1(v, xq)` and `interp1(v, xq, method)`, with the sample points 1:numel(v). README (lines 305-306) lists the methods and says v must be a vector, but not that x is required.
- Fix idea: When the second value is the last numeric one (2 values, or 3 with a method word), take x = 1:numel(v). Or add the form to README as not taken.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: 25.

### 113. polyfit: [p, S] and [p, S, mu] are refused, a degree of n points or more is an error, and repeated x gives ±Inf

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/numeric.js:586-609 (polyfit), :301-341 (lstsq); alisti/src/engine.js:94
- Repro: `[p, S] = polyfit([1 2 3], [2 4 6], 1)`; `polyfit([1 2], [1 2], 3)`; `polyfit([1 1 1], [1 2 3], 1)` (probe numerical-A1.alt)
- Got: Errors `Alisti:outputs` and `Alisti:polyfew`; `[-inf inf]` for the third.
- Expected: MATLAB documents `[p, S] = polyfit(x, y, n)` and `[p, S, mu] = polyfit(x, y, n)` (and `polyval(p, x, S, mu)`), and for a degree too high or repeated points it warns and still gives a polynomial. `numpy.polyfit([1, 1, 1], [1, 2, 3], 1)` gives `[1, 1]` (minimum norm, with a RankWarning). None of this is in README or ROADMAP. The battery only has x with distinct values (see the test notes).
- Fix idea: Document the three as differences, or: give mu = [mean; std] centering, and in lstsq treat a zero diagonal of R as a free variable set to 0 (a basic solution) in place of dividing by 0.
- MATLAB R2026b: `polyfit([1 2], [1 2], 3)` warns and gives `[0.1429 0 0 0.8571]`; `polyfit([1 1 1], [1 2 3], 1)` warns and gives values near ±3.9e16.

### 114. integral and integral2 take the option names in one exact case only

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/solve.js:663-682 (NAMES, 'Waypoints', 'ArrayValued'); alisti/src/optim.js:514-524
- Repro: `integral(@(x) x.^2, 0, 1, 'abstol', 1e-12)`; `integral2(@(x, y) x.*y, 0, 1, 0, 1, 'abstol', 1e-12)` (probes numerical-F1.alt, numerical-G2.alt)
- Got: Error `Alisti:optname` for both.
- Expected: MATLAB takes names of name-value arguments in any case (`'abstol'`, `'AbsTol'`). `odeset` and `optimset` here already compare in lower case (solve.js:79-82), so the two families disagree.
- Fix idea: Compare `given.toLowerCase()` against lower case keys in both loops.

### 115. zscore of a single value (or of lanes of one value) is NaN

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/stats.js:328-339 (zscore), through A.data.std
- Repro: `zscore(5)`, `zscore([1 2 3], 0, 1)`
- Got: `NaN`, `[NaN NaN NaN]`
- Expected: `0` and `[0 0 0]` in MATLAB (a lane of equal values has scores 0, and the code says so at line 337). It comes from the documented choice that `std` of one value is NaN (README, Differences), but the README does not list `zscore` there, and `zscore([5 5 5])` is `[0 0 0]`, so a lane of one value is the only constant lane that gives NaN. Either write it in the README or give 0.
- Fix idea: Treat a lane with one value as sigma 0 (scores 0), or add the sentence to the README.
- Checked again: Run again by the main review with the probe: same result.
- MATLAB R2026b: `zscore(5)` is 0 and `zscore([1 2 3], 0, 1)` is `[0 0 0]`.

### 116. Control: call forms of MATLAB that are refused (tf with Ts = -1, ss([],[],[],D), static gains, sys.num, inv, fields set)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); MATLAB behavior from memory, unverified vs MATLAB
- Where: alisti/src/control.js (read, toStruct, run: tf, ss, feedback, step, pole)
- Repro: `tf(1, [1 1], -1)`; `ss([], [], [], 5)`; `feedback(2, 3)`; `step(5)`; `pole(5)`; `G = tf(1, [1 1]); G.num{1}`; `inv(G)`; `tf({1}, {[1 1]})`; `evalfr(G, -1)`; `evalfr(G, Inf)`
- Got: `sampletime`; `sssizes` (while `ss(5)` works); `notsystem` (three times); `nofield`; `structop`; `cellop`; `Inf + NaNi`; `NaN + NaNi`.
- Expected: MATLAB takes Ts = -1 as a discrete system with no sample time given, takes `ss([],[],[],5)` and plain numbers as static gains in `feedback`, `step`, `pole` and `dcgain`, reads `G.num` and `G.den` as short names of Numerator and Denominator, has `inv(sys)`, and gives `Inf` at a pole and the gain at infinity (0 for a strictly proper system) in `evalfr`. The README says fields are read only and lists `zpk`, `tfdata`, `minreal` as missing; these are not listed. `evalfr` at a pole follows NumPy's complex division (1/(0+0i)), so it may stay, but a real `Inf` reads better.
- Fix idea: Accept Ts = -1 or document it; let `ss` take four empty/1×1 matrices; turn a number into a static gain where a system is asked (the operators already do: `2 + G`); give `Inf` (real) when the denominator is exactly 0 and the numerator is not.
- MATLAB R2026b: `evalfr(tf(1, [1 1]), -1)` is Inf and at Inf it is 0. The other forms were not run.

### 117. Fuzzy: forms of MATLAB that are refused or differ (showrule RuleIndex, addRule with a char matrix or no rule, default addMF on a Sugeno output, inputs outside the range)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); MATLAB behavior from memory, unverified vs MATLAB
- Where: alisti/src/fuzzy.js:447-452 (showrule options), :296-309 (addMF), addRule, evalfis (infer)
- Repro: With the tipper system `fis`: `showrule(fis, 'RuleIndex', 2)`; `showrule(fis, 'Format', 'indexed')`; `addRule(fis, ['service==poor => tip=cheap  '; 'service==good => tip=average'])`; `addRule(fis)`; `s = addOutput(addInput(sugfis, [0 1]), [0 1]); addMF(s, 'output1')`; `addMF(fis, 'service')` (range [0 10]); `addInput(fis, [0 1], 'Name', 'my var')`; `f4 = fis; f4.Inputs(1).Range = [0 5]; evalfis(f4, [7 5])`
- Got: `fuzzyopt`; `fuzzyopt`; `onetext`; `arity`; `mftype` (the default type is trimf, which a Sugeno output cannot hold); a trimf with parameters `[0 0.5 1]` whatever the range; `fuzzyword`; `17.78...` (the value 7 is used as it is).
- Expected: MATLAB's `showrule` documents `'RuleIndex'`, `'Format'` (`'verbose'`, `'symbolic'`, `'indexed'`) and `'Language'`; `addRule` takes a char array with one rule in each row and, with no rule, adds a default one; `addMF(fis, name)` adds a default function that fits the variable (a constant for a Sugeno output; the default parameters of trimf are unverified). For an input outside its range MATLAB warns; whether it also moves the value to the nearest limit is unverified, and Alisti has no warning. None of this is in the README list ("Not yet: plotfis, genfis, anfis...").
- Fix idea: Add `'RuleIndex'` and `'indexed'`; take the rows of a char matrix as rules; pick `'constant'` as default type for a Sugeno output; write the rule for inputs outside the range in the README after checking it in MATLAB.

### 118. Fuzzy: choices to check against MATLAB (dsigmf absolute value, som and lom by plain smallest and largest, gaussmf with a tiny sigma)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: PLAUSIBLE (read in the code and reproduced; the MATLAB side is unverified)
- Where: alisti/src/fuzzy.js:64 (dsigmf), :125-126 (som, lom), gaussmf
- Repro: `dsigmf([4 5 6], [5 7 5 2])`; `x = -5:5; defuzz(x, trapmf(x, [-4 -2 3 4]), 'som')` and `'lom'`; `gaussmf(5, [1e-200 5])`
- Got: `[0.99995 0.99995 0.9933]` (the absolute value of the difference; the plain difference is negative here); `-2` and `3`; `NaN`.
- Expected: MATLAB's documentation writes dsigmf as f1 - f2 with no absolute value (unverified whether the function applies one). For `'som'` and `'lom'` older MATLAB documentation describes the smallest and largest *absolute* value of x at the maximum, which would give `0` and `3` here (unverified). `gaussmf` at its center should be 1 for any sigma; with sigma below about 1e-162 the square underflows and 0/0 gives NaN. fuzzy_ref.py repeats the same three choices, so the battery cannot catch them.
- Fix idea: Check the three in MATLAB and write the decision in the README. For gaussmf compute ((x - c) / sigma)^2 / 2.
- MATLAB R2026b: not run: the fuzzy functions were not available in the MATLAB session.

### 119. cellfun, arrayfun and structfun do not take a short option name ('un', 0)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); unverified vs MATLAB (from memory of common MATLAB code)
- Where: alisti/src/cell.js:74 (mapped: `option.toLowerCase() !== 'uniformoutput'`)
- Repro: `cellfun(@numel, {1, 'ab'}, 'un', 0)`, `cellfun(@numel, {1, 'ab'}, 'Uniform', false)`
- Got: Error `cellfunopt`.
- Expected: `{1, 2}`. MATLAB code very often writes `'UniformOutput'` as `'un', 0` or `'uni', 0`, and MATLAB takes any unique start of the name. The case is already ignored here.
- Fix idea: Accept any prefix of `uniformoutput` (at least 'un').
- Checked again: Run again by the main review with the probe: same result.

### 120. Text: call forms of MATLAB that give an error (char with several arguments, strncmpi, strlength of a cell array, < between strings, == of a cell and a string, str2double of a cell with a number, int2str of char)

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); the MATLAB side is from its documentation as remembered, unverified vs MATLAB
- Where: alisti/src/strings.js (compare: no strncmpi; int2str), alisti/src/text.js (char, strlength, str2double), engine (relational operators on strings)
- Repro: `char(72, 105)`; `char('ab', 'cde')`; `strncmpi('ABc', 'abd', 2)`; `strlength({'ab', ''})`; `"a" < "b"`; `{'a'} == "a"`; `str2double({1, 'a'})`; `int2str('a')`; `num2cell([1 2; 3 4], 1)`
- Got: `arity`; `arity`; `notfn` (the function does not exist, while strcmp, strcmpi and strncmp do); `cellop`; `strop`; `cellop`; `celltext`; `text`; `arity`.
- Expected: MATLAB: `char(A1, ..., An)` stacks its arguments as rows, padded with spaces (`['H'; 'i']` and `['ab '; 'cde']`; `char({'ab', 'cde'})` already does this here); `strncmpi` exists beside `strncmp`; `strlength` takes a cell array of char (`[2 0]`); strings compare with `<`, `>`, `<=`, `>=` (`true`); a string compares with a cell array of char by `==`; `str2double` of a cell that holds a number gives NaN for that cell (`[NaN NaN]`); `int2str('a')` is `97`. None of these is in the README list of differences.
- Fix idea: Add `strncmpi` (strncmp with the case folded), let `char` take several arguments, and let `strlength` take a cell array of text. The others are small: decide and document.
- MATLAB R2026b: `char(72, 105)` is `['H'; 'i']`, `strlength({'ab', ''})` is `[2 0]`, `{'a'} == "a"` is true, `str2double({1, 'a'})` is `[NaN NaN]` and `int2str('a')` is '97'.

### 121. regexprep: a '$' that is not a token in the new text, and the option 'preservecase', are errors

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); expected values unverified vs MATLAB
- Where: alisti/src/pattern.js (replacement: error regexrep; regexprep options: textopt)
- Repro: `regexprep('abc', 'b', '$')`; `regexprep('price', 'price', '$5.00')`; `regexprep('abc', 'b', '$1')`; `regexprep('abc', '(b)', '$2')`; `regexprep('abc', 'b', 'x', 'preservecase')`
- Got: `regexrep` four times, then `textopt`.
- Expected: MATLAB's documentation lists `'preservecase'` among the options of regexprep. For a `$N` with no such token, and for a `$` followed by something else, MATLAB gives no error as far as remembered (the text stays as written or the token is empty); the exact result is unverified. A new text such as `'$5.00'` (a price) is a likely thing to write, and `'\$'` works here. The README lists `${...}` as an error but not these.
- Fix idea: Keep a `$` that is not followed by a digit, `<name>` or `0` as a plain `$`; decide the result of a missing token after checking MATLAB; add `'preservecase'` or name it in the README.
- MATLAB R2026b: the `$` stays as written: 'a$c', '$5.00', 'a$1c' and 'a$2c'.

### 122. extractBefore, extractAfter and extractBetween refuse the positions at the two ends

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of text and applied areas.
- Status: CONFIRMED (reproduced); unverified vs MATLAB
- Where: alisti/src/pattern.js (extractBefore, extractAfter, extractBetween: error extractpos)
- Repro: `extractBefore("abc", 4)`; `extractAfter("abc", 0)`; `extractBetween("abc", 3, 2)`
- Got: Error `extractpos` in the three. `extractBefore("abc", 1)` and `extractAfter("abc", 3)` give `""`.
- Expected: By the rule "the text before position n" and "the text after position n", position numel+1 gives the whole text (`"abc"`) and position 0 gives the whole text. MATLAB's documentation says the position goes from 1 to the number of letters for both, so this may be right as it is; it is noted because loops that cut a text at a moving position reach these ends. Unverified.
- Fix idea: Check in MATLAB; if it takes them, let extractBefore take numel+1 and extractAfter take 0.
- MATLAB R2026b: takes the three: "abc", "abc" and "".

### 123. An unknown escape in a format is kept as written

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the tests.
- Status: CONFIRMED on the oracle and the engine (probe oracle-1.alt); MATLAB side unverified vs MATLAB
- Where: alisti/tests/printf.py:63-91 (pieces, ESCAPES); alisti/src/text.js:161-203 (parseFormat)
- Repro: `sprintf('abc\qdef')`
- Got: both: `'abc\qdef'`.
- Expected: MATLAB is believed to warn ("escaped character is not valid") and stop the text at that place (unverified vs MATLAB). Not in README.
- Fix idea: verify, then document or change both copies.
- MATLAB R2026b: a warning ("Escaped character '\q' is not valid") and 'abc'.

### 124. (Withdrawn) mat2str of text writes single quotes

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the tests.
- Status: CONFIRMED on the oracle and the engine (probe oracle-1.alt); MATLAB side unverified vs MATLAB
- Where: alisti/tests/oracle.py:1711-2018 (string_call, mat2str branch / mat2str_ref); alisti/src/strings.js:285 (mat2str), 526
- Repro: `mat2str('abc')`, `mat2str(['ab';'cd'])`
- Got: both: `'abc'` with single quotes and `['ab';'cd']`.
- Expected: MATLAB's documentation of mat2str is believed to show double quotes for a char input (`"abc"`) (unverified vs MATLAB). README 174-175 (mat2str: 15 digits, complex, false(0,0)) does not cover text.
- Fix idea: verify against the documentation page, then document or change both.
- MATLAB R2026b (finding withdrawn): `mat2str('abc')` is `'abc'` with single quotes in MATLAB too, and `['ab';'cd']` for the matrix.

### 125. (Withdrawn) A for loop over an empty range leaves the variable 0×0

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the tests.
- Status: CONFIRMED on the oracle and the engine (probe oracle-1.alt); MATLAB side unverified vs MATLAB
- Where: alisti/tests/oracle.py:5107-5108 (`w[name] = np.zeros((0, 0))`); alisti/src/program.js (for, same rule)
- Repro: `for i = 1:0, end` then `size(i)`; `for k = zeros(2,0), end` then `size(k)`
- Got: both: `[0 0]` in the two cases.
- Expected: MATLAB is believed to leave the empty value itself: 1×0 and 2×0 (unverified vs MATLAB). Small; matters only to code that asks `size(i)` or joins `i` after the loop.
- Fix idea: assign the evaluated empty value in both copies, or document.
- MATLAB R2026b (finding withdrawn): after `for k = 1:0, end` and after `for k = zeros(2,0), end` the variable is 0×0 in MATLAB too.

### 126. `round(x, n)` overflows for large n

- Priority: P3. Kind: MATLAB interface difference. Found by: reviewer of the tests.
- Status: CONFIRMED on the oracle and the engine (probe oracle-2.alt); MATLAB side from general knowledge, unverified vs MATLAB
- Where: alisti/tests/oracle.py:71 and 3579 (`np.round(x, int(n))`); alisti/src/functions.js (round)
- Repro: `round(1e300, 10)`, `round(1e308, 1)`, `round(1.5, 400)`, `round(123.456, -400)`
- Got: both: Inf, Inf, NaN, NaN. This is numpy.round (x * 10^n overflows), so the reference is an honest NumPy call.
- Expected: MATLAB gives 1e300, 1e308, 1.5 and 0. README 90 lists only `round(2.5)`. Follows the rule "results follow NumPy", but an Inf out of a finite value is worth a line.
- Fix idea: add to README "Differences from MATLAB" (or to AUDIT as a NumPy behavior Alisti keeps).
- MATLAB R2026b: `round(1e300, 10)` is 1e300, `round(1.5, 400)` is 1.5 and `round(123.456, -400)` is 0.

## 5.7 Tests

| # | P | Finding |
|---|---|---|
| 127 | P1 | With another seed, four of the 35 tests fail |
| 128 | P1 | A battery that fails leaves the old json in place, and its test then passes |
| 129 | P1 | report() passes with zero cases; many tests have no floor on the number of cases |
| 130 | P1 | numeric.test.js: every interp1 case is an error, every polyfit case has a NaN x, and a third of the square matrices… |
| 131 | P2 | The matrix and complex batteries need more than 1.1 GB of memory |
| 132 | P2 | The reference of the language is a copy of the same rules, and the battery misses the forms above |
| 133 | P2 | Tests: the page has none, and three gaps in the batteries |
| 134 | P2 | The `count` of a json is never compared with the cases it holds; a short json passes |
| 135 | P2 | test_engine.check gives 2 ULP to 1832 lines whose functions are exact; none needs it |
| 136 | P2 | One distribution call makes a whole script compare with 256 ULP |
| 137 | P2 | audit.py reads only part of the lines: AUDIT.md cannot list every difference |
| 138 | P2 | bits.js and special.js have no battery of their own; the page worker has none |
| 139 | P2 | A recorded error `converge` for a finite matrix is accepted as the expected result |
| 140 | P2 | [V, D] = eig(A) of a matrix that is not symmetric: one eigenpair repeated n times passes |
| 141 | P2 | lu: P is not checked to be a permutation, L of [L, U] has no shape check, and two call forms have no independent check |
| 142 | P2 | chol: R is not checked to be triangular, nor its size when p > 0 |
| 143 | P2 | A NaN in Alisti's answer passes most independent checks |
| 144 | P2 | Lines with bode, margin or freqz pass with a difference of 1e-12 (absolute, when the values are below 1), though… |
| 145 | P2 | x^2 differs from the oracle by 1 ULP for about 1 double in 1200; no battery sees it |
| 146 | P2 | Errors are compared by code only: 28,087 error lines pass with any position and any text |
| 147 | P3 | The test of magic takes any magic square and skips n = 2 |
| 148 | P3 | Shapes of empty results are checked only against a reference written to the same rule |
| 149 | P3 | The checks leave out every result that is not finite, so a NaN or Inf that should be a number is only compared with… |
| 150 | P3 | Edges that no battery reaches, each one with a defect found by hand |
| 151 | P3 | Lines after exp, sin, cos, log, ^ or norm are accepted within 1e-7, absolute and relative, for the rest of the session |
| 152 | P3 | Wide bounds in the control and fuzzy checks, and conventions that only the mirrored reference checks |
| 153 | P3 | A line the reference rejects passes with any syntax error: code and column are not compared |
| 154 | P3 | zip() hides a missing output in several comparisons |
| 155 | P3 | test_data compares values as float64: the class of the result is not checked there |
| 156 | P3 | The list of commands the Doc must cover is typed by hand in the battery, and the commands themselves have no test |
| 157 | P3 | test_doc: what the Doc shows under an example is checked only against the same run |
| 158 | P3 | test_figure: contours, color index, color maps and shade are compared with a copy of the same steps; axis by loose… |
| 159 | P3 | Inputs the generators never produce |
| 160 | P3 | rank: the strict compare leaves out almost every rank-deficient matrix under the default tol |
| 161 | P3 | cond: any value from 1e11 up passes for a singular or ill-conditioned matrix |
| 162 | P3 | fft and ifft as called are checked only against the copy |
| 163 | P3 | fourier: the length of a lane's output is not compared |
| 164 | P3 | roots: the roots at 0 are not checked when there are two or more |
| 165 | P3 | eig of a badly scaled matrix: a wrong small eigenvalue passes |
| 166 | P3 | Iteration limits: the svd limit is hit silently, the others are never reached |
| 167 | P3 | mpower: 156 good cases reach no independent check |
| 168 | P3 | Branches no case reaches |
| 169 | P3 | Generators: what the three batteries can never produce |
| 170 | P3 | The function name of an error is not recorded |
| 171 | P3 | control: bode, nyquist, the discrete-time responses, lsim 'zoh', the operators and dcgain have a copy as their only… |
| 172 | P3 | numeric: filter, b / A and most norms are checked against a copy only, and test_exact counts them as matched |
| 173 | P3 | numeric: the exact checks leave out every case with a NaN, an Inf or a large condition number |
| 174 | P3 | signal: xcorr is compared with NumPy only in the form [r, lags] = xcorr(x, y) (203 of 819 value calls) |
| 175 | P3 | signal: freqz at given frequencies is compared with SciPy in 2 cases; circle() is never checked past 6 rad |
| 176 | P3 | signal: residue passes with an error of 1% at any point, and the inverse form has no independent check |
| 177 | P3 | numeric: ode45 passes within 1% of the true solution |
| 178 | P3 | control: the text of write() is recorded for 4 systems and compared for 2 |
| 179 | P3 | Inputs the three batteries can never make (fixed seed) |
| 180 | P3 | test_solve: the loose pass forgives names, classes, the quiet flag and anything below 1e-7 |
| 181 | P3 | test_stats: results below 2e-292 are checked to 1e-13 relative plus 1e-320, which hides a normpdf 22 ULP off |
| 182 | P3 | test_solve: the derivative of deval cannot fail at the default tolerance |
| 183 | P3 | test_numbers: beta below 1e-300 passes with any value up to 1.01e-300, a negative one too |
| 184 | P3 | Tolerances far above the largest difference seen |
| 185 | P3 | test_optim: the curve fits are checked from one side only |
| 186 | P3 | Random cases that are checked only against the step copy, where an exact answer is one line away |
| 187 | P3 | test_fuzzy: the loose pass skips the kind, the line spec and the names; its count in the report is not what happened |
| 188 | P3 | test_fuzzy: 8407 of 13081 lines are recorded as 'ok' with no value |
| 189 | P3 | Branches of the six files that no case reaches |
| 190 | P3 | Random fzero cases: 40 in 100 are the same error, 18 intervals reach a root |
| 191 | P3 | Distribution lines pass at 256 ULP |
| 192 | P3 | interp: most interp1 lines are two errors, and half of the interp2 values are the NaN outside |
| 193 | P3 | Inputs the generators can never produce (seed 20261211 is fixed, so the same cases run every time) |
| 194 | P3 | The text and identifier of an error from a script are not compared when nothing catches it |
| 195 | P3 | language.message with the page's table of error texts has no case |
| 196 | P3 | The check of regexp that does not follow the code covers match texts of 516 expressions, 324 of which match nothing |
| 197 | P3 | regexp: inputs the battery never has, where the engine and the reference disagree or the reference stops |
| 198 | P3 | Functions whose only check is a step copy of the JavaScript |
| 199 | P3 | test_arithmetic checks 217 of 1438 lines; division, powers, 64 bits and integer-with-double rest on types_ref alone |
| 200 | P3 | Branches of the code with 0 cases |
| 201 | P3 | test_layout takes true for 1 and false for 0 |
| 202 | P3 | check never meets a key that reaches the prototype, and other attacks have 1 to 6 cases |
| 203 | P3 | Independent checks of sets leave out NaN, 'rows', texts, complex, 'stable' order and the places |
| 204 | P3 | fplot: x and y pass 2 ULP off also where the curve is exact; test_curves and test_boxes skip two thirds and one third |
| 205 | P3 | oracle.functions_in skips the first value of every row of a matrix (for the reviewer of oracle.py) |
| 206 | P3 | Inputs the generators can never produce (the seed is fixed: harness.js:76) |
| 207 | P3 | `for k = (1:N)` with N over 1 000 000: the engine stops with `big`, the oracle runs the loop |
| 208 | P3 | The reference crashes (Python ValueError) where the engine draws a contour with no levels |
| 209 | P3 | The "third opinion" of Python's parser covers a quarter of the trees and none of MATLAB's own constructs |
| 210 | P3 | Error codes and their order agree by construction |
| 211 | P3 | Plot helpers with no outside reference |
| 212 | P3 | MATLAB's layer of sprintf, num2str and str2double is one reading of the documentation written twice |
| 213 | P3 | The count of `a:s:b` has no outside check, and the last value can pass the stop |
| 214 | P3 | Tokenizer tables and the statement splitter exist three times, all from one source |

### 127. With another seed, four of the 35 tests fail

- Priority: P1. Kind: weak or missing test. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/tests/harness.js:76 (`let seed = 20261211;`), and the tests named below
- Repro: Copy `alisti/` and `_data/alisti_doc.json` to a scratch folder, change the seed to 777 or to 31337, run every battery (`run_js.py`, with 3 GB of memory) and every `test_*.py` there.
- Got: Seed 777: `test_numbers` fails (erfinv is 2 ULP off in 2 of 1535 cases, the limit is 1: `erfinv(-0.1252608234062791)` gives -0.11146948450908135, exact -0.11146948450908133). `test_numeric` fails (`norm([0 0 6 -7.61605844833 10 -7.354385619983077 0.5], 0.5)` gives 139.01570054749695, NumPy 139.0157005474969, in the bit for bit group). `test_signal` fails (residue: 6 of 2163 cases are 1.3% to 5% off, the limit is 1%). `test_stats` fails (poisspdf: 2 of 700 cases are 39 and 49 ULP off, over the bound).
Seed 31337: `test_eigen` fails (`[V, D] = eig([1 2; -1+1i 2-1i])`: the largest value of column 1 is -8.3e-17 + 0.707i, so the rule "the largest value of each column is real and positive" does not hold on a tie). `test_functions` fails (`tanh(0.4773148335516453)` gives 0.4440905753421132, NumPy 0.4440905753421131, 2 ULP, the limit is 1). `test_signal` fails (residue: 2 of 2163 cases, 1.4% and 1.7%). `test_stats` fails (poisspdf: 2 of 700 cases, 56 and 59 ULP).
The other 31 tests pass with both seeds.
- Expected: Limits that hold for any seed. Today the sentences "within 1 ULP" (README, AUDIT.md) are true for the cases of seed 20261211 only.
- Fix idea: Give `run_js.py` a `--seed` option and run two or three seeds before a commit of the engine. Then, case by case: fix tanh and erfinv or set their limit to 2 ULP; move `norm(v, p)` with p other than 1, 2 and Inf to the group with slack (it uses a power); review the bound of poisspdf; leave the ill conditioned residue cases out by a stated rule or improve residue; break the tie in the column normalization of eig.

### 128. A battery that fails leaves the old json in place, and its test then passes

- Priority: P1. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (seen in this review's own run, .preview/review/run_all.log)
- Where: alisti/tests/run_js.py:86-116 (run writes `<name>.json.part`, renames only at the end; run_part ends with sys.exit), alisti/tests/common.py:28-33 (load)
- Repro: in the run of 2026-12-25 13:54 the batteries `complex` and `matrix` ended with exit 143 (killed). They left `complex.json.part` (11.9 MB) and `matrix.json.part`; `complex.json` and `matrix.json` kept the time 09:14 / 09:16 of the run before. `test_complex` then ran on the old file: "TEST test_complex exit=0". Git status at the start of the session also showed two left-over `.part` files (complex, literal) from an earlier run.
- Got: a green test for a battery that did not finish. Nothing in the json or in `load()` ties a json to the source it was made from: the header has only `source`, `battery`, `made_by`, `count`. The json files are committed (35 in git), so the same happens when a source file or a battery is edited and run_js.py is not run again, or is run for one name only.
- Today's state: after the whole run, `git status` shows no json and no AUDIT.md changed: 33 of the 35 committed json files are exactly what the present source gives. complex.json and matrix.json could not be made again in this run (the two batteries were killed under the 1100 MB cap of the review; why they need more was not looked into), so for them nothing is known.
- Expected: a test must fail (or refuse to run) when its json was not made from the present `src/*.js`, `harness.js` and `<name>.test.js`.
- Fix idea: run_js.py writes into the header a SHA-256 of every file of SOURCES + harness.js + the battery (and of _data/alisti_doc.json and examples/ for doc and program); common.load() computes the same hash and fails on a mismatch. Also delete or rename the old json before the first part runs, and remove stale `.part` files. Add `*.json.part` to .gitignore.
- Checked again: It happened in this review: the matrix and complex batteries were killed for memory and their tests passed on the old json.

### 129. report() passes with zero cases; many tests have no floor on the number of cases

- Priority: P1. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED by reading (a mutated copy was not run: unittest is off limits in this review)
- Where: alisti/tests/common.py:207-212 (report), and every test that calls it without a guard
- Repro: `report(test, name, failures, total)` only fails when `failures` is not empty. A test that filters `[c for c in CASES if c["fn"] == "x"]` and gets nothing prints "x: 0 cases match" and is green. So a battery that renames or drops a group of cases, or a generator that stops early, is not seen.
- Guarded today (assertTrue on the rows, or a set of names that must be present): test_arithmetic (check), test_functions (test_every_function_has_cases: the set of names, not a count), test_complex (set of names), test_data (check and the complex/string tests), test_text (check).
- Not guarded: test_literal (match, read, format), test_matrix (all 15 groups: hcat, vcat, concat, add, transpose, matmul, colon, linspace, filled, eye, reshape, repmat, valuesF, getF, fromF), test_random (next32, rand, randn, mixed), test_engine (evaluate, source, sessions, pack), test_program (programs, places), test_syntax (tokenize, parse, comments, statements, lines, command; "reference vs Python" reports `same` as its total, so it is green with 0 lines that Python can read), test_strings (sessions, mat2str), test_cell (sessions, source, pack), test_doc (examples: an empty Doc passes). See the notes of the other parts for test_workspace, test_figure and the area tests.
- Area tests (from the parts): test_eigen, test_linalg, test_fourier: no floor in any test; only test_expm asserts what it saw (today's counts 225, 883, 2994, 2030, 1105, 667; 562, 634, 724, 571, 518, 657, 670, 834, 900, 1048; 4448, 356, 160, 178, 308). test_numeric (all seven tests), test_signal (test_lines, windows), test_control (test_lines, test_locus, test_source): floors only in close() (more than 10), test_residue and the butter check (more than 1000) and test_margin (more than 50 crossings). The live example is the finding on numeric.test.js below: polyfit compares 0 of 500 and the test is green. test_pattern, test_sets, test_language, test_types, test_plots, test_layout, test_session: 24 of 34 methods pass with no cases (`report(test, "empty battery", [], 0)` prints "0 cases match", reproduced in probes/tests-rules-types-64.py); only test_arithmetic of types (more than 100), test_documented, test_matlab and 7 of 8 methods of test_session assert a count. test_solve, test_optim, test_interp, test_stats, test_numbers, test_fuzzy: only the by-hand lists are counted (assertEqual on 16, 10, 8, 5 and 13 rows; `assertGreater(count, 0)` in test_fuzzy.test_exact); test_stats.test_scipy reads no case of the json at all.
- Expected: each group has a floor (the number the README states, or at least 1).
- Fix idea: give report() a `least` argument (default 1) and fail when `total < least`; set the floors the README already quotes (5606 for stats, 2226 for sets, 13311 lines for signal...).
- Also reported: reviewer of text and applied areas ("Checks that pass with zero cases, and a comparison that stops at the shorter list").

### 130. numeric.test.js: every interp1 case is an error, every polyfit case has a NaN x, and a third of the square matrices are NaN or zero (callback takes the value, not the index)

- Priority: P1. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted over numeric.json: .preview/review/probes/tests-interp1.py, tests-nanx.py, and testsb-num1.py, testsb-num2.py of the part numeric-b, which found it on its own)
- Where: alisti/tests/numeric.test.js:15 (`mat = (r, c, f) => ... Float64Array.from({ length: r * c }, f)`) with the callers at lines 41, 83-85, 137, 176, 203 (`(k) => xs[k]`, `(k) => 1 / (Math.floor(k / n) + ...)`, `(k) => (k % n) + 1`, `cplxOf(1, n, (k) => k)`); alisti/tests/test_numeric.py:273 (test_exact), 402 (test_exact_methods)
- Repro: `Float64Array.from({length}, f)` calls `f(value, index)`; the value is `undefined`, so `xs[undefined]` is NaN. eigen.test.js:16 and linalg.test.js:18 have the right form, `(_, i) => f(i)`.
- Got: (a) interp1: 701 cases, 701 errors (598 `interpx` because x is all NaN, 70 `method`, 16 `interplen`, 16 `complex`, 1 `interpfew`). Not one value of interp1 in numeric.json is compared with `numpy.interp`, although the README (Tests) and test_numeric.py:18 say "polyval and interp1 must give the doubles of numpy.polyval and numpy.interp". (b) polyfit: x is NaN in 500 of 500 cases; 112 are errors, 110 are degree 0 (the mean, finite), 278 return NaN. test_exact skips all 238 real ones as "not finite" and test_exact_methods all 150 complex ones: the exact check of polyfit in fractions that the README names compares 0 cases, and the test is green. (c) square(n) for det, inv, \\ and /: kind 1 (Hilbert, the ill-conditioned one) and kind 3 (rank 1, singular) are all NaN, and kind 2 ("identity plus 1e-9") is a zero matrix with a few 1e-9. Of the 306 real inputs, 77 are all NaN and 33 all zero but for the noise. The comment "random, whole numbers, nearly singular, singular, with Inf" is false for half the kinds.
- Expected: x increasing as line 38 builds it; Hilbert matrices; singular matrices of rank 1; interp1 values checked against numpy.interp here (real linear interp1 is otherwise covered only by interp.json, against interp_ref.py).
- Fix idea: `Float64Array.from({ length: r * c }, (_, i) => f(i))` in mat, cmat and cplxOf, run the battery again, and make test_exact fail when a function gets 0 compared cases.
- Note: a probe of the engine by the part numeric-b (probes/testsb-1.alt) found no bug behind the hole: polyfit of degree 1, 3, 4, interp1 with unsorted x and complex v, det and inv of the 4x4 Hilbert matrix agree with NumPy.
- Checked again: Checked by the main review. numeric.json has 701 interp1 cases and all 701 are errors. The first polyfit case has x = [NaN NaN NaN].
- Also reported: reviewer of numerical methods ("The numeric battery feeds NaN where it means numbers: no interp1 case gives a value, and e").

### 131. The matrix and complex batteries need more than 1.1 GB of memory

- Priority: P2. Kind: weak or missing test. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/tests/run_js.py, alisti/tests/matrix.test.js, alisti/tests/complex.test.js
- Repro: Run `python3 alisti/tests/run_js.py matrix` and `complex` under `systemd-run --user --scope -p MemoryMax=1100M -p MemorySwapMax=0`.
- Got: Both are killed (exit 143), twice in a row. With 3000M both pass and write the same json as the committed ones (matrix 4,213 cases, complex 139,112). The killed run leaves `<name>.json.part` and the old json (see the stale json finding). All 35 batteries and 35 tests together take about 24 minutes.
- Expected: A battery that fits a small machine, or a note of the memory it needs.
- Fix idea: Write each part to disk as it ends and free it. Say the memory needed in the README.

### 132. The reference of the language is a copy of the same rules, and the battery misses the forms above

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the language.
- Status: CONFIRMED (read and grep)
- Where: alisti/tests/oracle.py (`tokens`, `_pick`, `_place`, `special`), alisti/tests/test_syntax.py (ERRORS), alisti/tests/engine.test.js, program.test.js
- Repro: grep over engine.test.js, program.test.js, language.test.js, syntax.test.js and their Python files: 0 lines with `end` inside a call in an index, 0 with `.\`, 0 with `@(~`, 0 with `sort` of a logical array, 0 with `function disp`, 0 with a 0×3 array over another, 0 with nesting deep enough to overflow the parser, 0 with the arity of `integral`, `interp2` or `linprog`. test_syntax.py pins `"[1,]": ("unexpected", 3)` and `0x10` as errors.
- Got: oracle.py says it is "written from the rules" of syntax.js and engine.js: `_pick` has the same test as engine.js pick (`is_mat(v) and (r == 1 or c == 1) and is_vector(k)`, F12) and `_place` the same `R.size != rows.size * cols.size` (F13). Both sides agree, so the battery passes while the rule differs from MATLAB. The independent part is small: Python `ast` for some expressions, NumPy for the values.
- Expected: A value check against NumPy cannot see a rule of the language that both copies share. The language needs cases whose expected result is written by hand from MATLAB's documentation (a table of line and expected value or error), for indexing shapes, assignment shapes, `end`, and the forms MATLAB accepts.
- Fix idea: Add `alisti/tests/matlab_forms.py`: a hand-written table, each row with the source of the rule, checked against engine.json. Add a static test that every `arity` key the tables can throw has a text in `_data/i18n.yml`.

### 133. Tests: the page has none, and three gaps in the batteries

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the page code.
- Status: CONFIRMED BY READING
- Where: `alisti/tests/`; `assets/js/pages/*`
- Repro: read `figure.test.js`, `plots.test.js`, `test_plots.py`.
- Got: (a) no automated test loads the page: `receive`, `show`, `display`, `extent`, `columnsOf`, `hover`, the `COMMAND` regex of the worker, `putSession`, `alisti-pdf.js` and `alisti-screen.js` are checked only by eye (the README says each example went through a profile once). Findings 1, 2, 7, 8, 13 and 17 are of the kind a small page test would catch. (b) `figure.test.js` has no range of a few doubles (finding 12) and only 5 cases of `bounds`. (c) `test_plots.py` checks boxes with a tolerance (`near`) though the quartiles are plain arithmetic, and checks groups, labels, `patch`, ticks, scales and `yyaxis` only against `plots_ref.py`, which mirrors the code (finding 31 passes). (d) nothing checks that the session memory gives back handles and `single(-0)` (finding 20): `test_cell.py` checks `save` for cells and structs.
- Expected: one headless test of the page for the message handler and the tables; the cases above in the batteries.
- Fix idea: a `page.test` run by the tool that already drives Chromium for the demo: a list of lines, then assertions on the log, the Memory rows, the Data table and the tooltip.

### 134. The `count` of a json is never compared with the cases it holds; a short json passes

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read in the code; today all 35 json files hold exactly `count` cases: checked with .preview/review/probes/tests-survey.py)
- Where: alisti/tests/common.py:33 (`return json.loads(...)["cases"]`), alisti/tests/run_js.py:96-113
- Repro: run_js.py takes `total` from each part and writes whatever `data["cases"]` a part returns; it never checks that a part returned `min(end, total) - start` cases, nor that `total` is the same in every part. load() drops `count`.
- Got: a part that returns fewer cases (a battery whose number of cases depends on something that changes between two loads of the page) gives a json with holes and no error.
- Expected: run_js.py fails when the cases written differ from `count`; load() asserts `len(cases) == count`.
- Fix idea: two asserts, one in each file.

### 135. test_engine.check gives 2 ULP to 1832 lines whose functions are exact; none needs it

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted with .preview/review/probes/tests-slack.py and tests-engine-slack.py)
- Where: alisti/tests/test_engine.py:66-67 (`limit = max(slack, 0 if used <= oracle.EXACT else ... INEXACT_ULPS)`), alisti/tests/oracle.py:254-257 and 3852 (EXACT), oracle.py:843-853 (functions_in)
- Repro: a line gets INEXACT_ULPS = 2 on every value as soon as it uses one name outside `oracle.EXACT`. EXACT lacks 32 functions that the README says are bit for bit: bin2dec, bitand, bitor, bitshift, bitxor, circshift, complex, conj, cross, dec2bin, dec2hex, diag, dot, fix, fliplr, flipud, gcd, hex2dec, horzcat, imag, isreal, kron, lcm, meshgrid, mod, real, rem, sign, trace, tril, triu, vertcat. It also lacks `*` (matrix product, Dot2 in both sides) and every variable that is indexed: functions_in() returns the name of each `call`/`get` node, so `A(2)` counts as a call of `A`.
- Got: in engine.json, 1832 of 7662 value lines of `evaluate` (24 %) and 248 of 1181 value lines of sessions are compared with 2 ULP of slack: complex 671 lines, `*` 248, dec2hex 91, sign 84, dec2bin 78, fix 69, bitshift 65... Run again with the reference, all 1832 lines differ by 0 ULP. So the slack hides nothing today, and would hide a 1 or 2 ULP error in `A * B`, `mod`, `kron`, `cross`, `complex` arithmetic and the rest tomorrow. The same check is used by test_program, test_doc, test_cell, test_strings and the area tests that import `check`.
- Other batteries (measured by the parts "rules" and "oracle"): of 14841 lines that parse in engine.json, 2687 run with the slack. In the area batteries the lines with the slack are types 2926 of 19190 value lines, pattern 84, plots 72, sets 69, language 11. With the first number of the recorded result moved 2 doubles up, the real `check` still passes on 589 lines that have no transcendental function and no product (types 519, sets 60, pattern 9, language 1): `sign(3)` = 1.0000000000000004, `fix('a')` = 97.00000000000003, `g(4)` = 5.000000000000002 all pass (.preview/review/probes/tests-rules-mutate.py). functions_in also skips the first value of every row of a matrix literal (`functions_in(tree("g = [isvector(A) isrow(A)]"))` is `{'isrow'}`), which makes a limit stricter, not looser.
- Expected: 0 ULP for these, as the README states ("bit for bit").
- Fix idea: build EXACT as "every name but the transcendental ones" (the set NUMPY - EXACT of test_functions.py, randn, norm, expm, the distributions, the fuzzy sets with exp), and make functions_in() skip names that are variables in the workspace.

### 136. One distribution call makes a whole script compare with 256 ULP

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED by reading; counted over program.json and doc.json
- Where: alisti/tests/test_program.py:44 (`slack = DISTRIBUTION_ULPS if any(...)`), 77 (variables), alisti/tests/test_engine.py:21 (DISTRIBUTION_ULPS = 256)
- Repro: when any statement of a script calls normpdf, normcdf, norminv, tcdf, binopdf or poisspdf, every statement and every variable at the end of that script may differ from the reference by 256 ULP, also the ones that have nothing to do with the distribution. With gamma, erf and the like, every variable may differ by 2 ULP.
- Got: today 3 of 591 programs (251 logged statements) and 13 of 963 Doc examples run under the 256 ULP limit, and 1 program and 12 Doc examples under 2 ULP for the variables. Small numbers, but the three programs are examples of the page (statistics), so their sums, means and plots are not checked bit for bit.
- Expected: the slack follows the value, not the script: only values computed from the result of a distribution get it. test_stats.py has the tight bounds (4, 3, 8+3k ULP), and 256 is far above them.
- Fix idea: oracle.run_program can mark the variables a distribution result flows into (a taint set by name), or the limit can be the bound of test_stats.py for the function used.

### 137. audit.py reads only part of the lines: AUDIT.md cannot list every difference

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted with .preview/review/probes/tests-audit-skip.py and tests-program-slack.py)
- Where: alisti/tests/audit.py:161-214 (audit_engine), line 198-201 (`if isinstance(js, dict): if "value" not in js: continue`), 204 (`isinstance(npv, list)`); alisti/AUDIT.md:841-847 ("Command line (engine)"); alisti/README.md ("AUDIT.md lists every case where Alisti and NumPy give different doubles")
- Repro: (a) audit_engine keeps a line only when its recorded result is a number or `{set, value}`. A line whose value is a matrix shown as `ans` is recorded as `{rows, cols, data}`, a dict with no "value" key, and is skipped. Of the 8843 value lines of engine.json, 3330 are audited; 3968 matrix results, 196 lines with several outputs, 24 disp/fprintf and 1325 plot lines are skipped. 1341 of the skipped matrix lines and 33 of the several-output lines are the ones test_engine compares with 2 ULP of slack. (b) audit_engine reads engine.json only. The scripts of program.json and doc.json, and the sessions of cell, strings, stats, numbers and the area batteries, are compared with the same slack and never reach AUDIT.md.
- Got: with the reference run again over program.json, 56 compared values differ from it inside the slack and are in no report: statistics/acceptance.alt 27 values, worst 21 ULP; ai/learning/linear_gd.alt 20 values, worst 2 ULP; statistics/ttest.alt 4 (9 ULP); statistics/goals.alt 3 (14 ULP); ai/learning/kmeans.alt 1; math/integral.alt 1. In doc.json 18 values differ by 1 or 2 ULP (normcdf, normpdf, tcdf, binopdf, gammaln, erfc examples). In engine.json itself nothing is hidden today: all 1832 slack lines differ by 0 ULP.
- Expected: the section either covers every compared value of every battery, or says which it covers.
- Fix idea: in audit_engine take `js` as the value when it has "data"; walk `outputs`; add a pass over program.json and doc.json that lists each statement and variable whose distance is not 0. Or count them in test_program's report ("N values within the slack, worst K ULP"), as test_functions does.

### 138. bits.js and special.js have no battery of their own; the page worker has none

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (file list; counts from .preview/review/notes-tests-parts/coverage.tsv)
- Where: alisti/src/bits.js (42 lines), alisti/src/special.js (348 lines), assets/js/pages/alisti-worker.js; README: "A new module src/foo.js needs tests/foo.test.js, tests/test_foo.py"
- Repro: there is no bits.test.js and no special.test.js. special.js is covered by numbers.test.js (gamma 2226, gammaln 1716, erf 1573, erfc 1573, beta 2381, erfinv 1535 cases against the exact value). The bit functions are covered only by lines of engine.json: cases that give a value (not an error) are bitand 109, bitor 117, bitxor 115, bitshift 347, dec2bin 106, dec2hex 96, bin2dec 49, hex2dec 58, counting the lines of types.json; in engine.json alone bitand has 37 lines, bitor 29, bitxor 23. They are also outside oracle.EXACT (2 ULP of slack on whole numbers).
- Expected: a battery with every pair of edge values (0, 1, 2^32, 2^53 - 1, 2^53, 2^64 - 1, a fraction, a negative, NaN, Inf) for the four bit functions and the four base conversions, against NumPy's uint64 operators as the README states.
- Fix idea: bits.test.js + test_bits.py, a few hundred cases each function.

### 139. A recorded error `converge` for a finite matrix is accepted as the expected result

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (in the json, and with probe.py: numeric-a-1.alt)
- Where: alisti/tests/eigen.test.js:147 (`CM(2, 2, [1e300, 1e300, 1e300, -1e300], [1e300, 0, 0, 1e300])`), eigen.json cases 5008 and 5009; alisti/tests/test_eigen.py:124 (test_bits) and :94 (`GOOD`)
- Repro: `eig([1e300+1e300i 1e300; 1e300 -1e300+1e300i])`, also with 1e160 in place of 1e300, also `[V, D] = eig(...)` and `roots([1 -(2e300+2e300i) 1e300])`
- Got: error `converge` (with 1e150 the values are right). test_bits passes because eigen_ref.py runs the same steps and raises the same error; every independent test skips a case whose output is an error (`GOOD`), so nothing says that a finite matrix must have eigenvalues.
- Expected: numpy.linalg.eigvals gives `[1.41421356e300+1e300i, -1.41421356e300+1e300i]`. An error for finite input should need a reason that the test states (a list of allowed error cases), or the independent test should count an error on finite input as a failure.
- Fix idea: in test_eigen.py fail when the output is `converge` and NumPy finds finite eigenvalues; fix the scaling as in finding 1. These 2 cases are also the only ones that reach the iteration limit of cschur and its shift at iteration 20.

### 140. [V, D] = eig(A) of a matrix that is not symmetric: one eigenpair repeated n times passes

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_eigen3.py, E1)
- Where: alisti/tests/test_eigen.py:195-245 (test_vectors, the branch `if not hermitian(a)` at :208)
- Repro: for each of the 415 cases with n > 1 and more than one eigenvalue, replace V by n copies of its first column and D by D(1,1) I, then run test_vectors on that case.
- Got: 415 of 415 pass. The test looks at each column alone (residual, length, sign) and at D being diagonal. It never compares the diagonal of D with the eigenvalues (the 1-output case is checked by test_general, the 2-output case is not), and never checks that V has full rank when the eigenvalues are apart. The residual is taken in the balanced matrix that `ref.balance` / `ref.cbalance` (the copies) build; that this matrix is D^-1 A D exactly is not asserted, and the residual with A itself is only counted (2137 of 2174 columns).
- Expected: a wrong set of eigenpairs fails.
- Fix idea: also run the backward error of test_general on diag(D) of the 2-output cases and compare its multiset with the 1-output values; check that h equals diag(1/scale) A diag(scale) exactly (powers of 2); when the eigenvalues are apart, check the smallest singular value of V.

### 141. lu: P is not checked to be a permutation, L of [L, U] has no shape check, and two call forms have no independent check

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg2.py L3, numeric_a_linalg1.py)
- Where: alisti/tests/test_linalg.py:379-401 (test_lu, the skip at :384), :409 (test_qr)
- Repro: (a) [L, U, P] = lu(A): set L = I, U = 0, P = 0. (b) [L, U] = lu(A), A square: set L = A / c, U = c I, c a power of 2 above max abs(A).
- Got: (a) passes in 334 of 334 counted cases (P times A is 0 = L U). (b) passes in 22 of 22. Also `len(out) < 2` skips the 168 cases of Y = lu(A), and `not 1e-140 < max < 1e140` skips 43 all-zero matrices and 4 scaled ones. In the same way test_qr skips the 220 cases of R = qr(A).
- Expected: P a permutation matrix (or a permutation of 1..m with 'vector'); for 2 outputs L a row permutation of a unit lower triangular matrix; Y = lu(A) equal to U + L - I of the 3-output case and R = qr(A) equal to the R of the 2-output case (both are in the same battery loop).
- Fix idea: add those three asserts; treat max = 0 as qr and chol do.

### 142. chol: R is not checked to be triangular, nor its size when p > 0

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg2.py L5)
- Where: alisti/tests/test_linalg.py:436-462 (test_chol)
- Repro: swap rows 1 and 2 of R (upper form, n >= 2, R(1,2) not 0) and run test_chol on the case.
- Got: 349 of 349 counted cases pass: R'R is the same product. The loop over `range(q)` also takes an R of any size at least q.
- Expected: R upper triangular (lower with 'lower') with a real positive diagonal, of size q x q when p > 0 (MATLAB).
- Fix idea: assert `np.any(np.tril(R, -1))` is false, the diagonal real and positive, and the shape.

### 143. A NaN in Alisti's answer passes most independent checks

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_eigen3.py E3, numeric_a_linalg2.py N, numeric_a_linalg3.py)
- Where: alisti/tests/test_eigen.py:265 (test_singular), :346 (test_numpy); alisti/tests/test_linalg.py:253 (test_pinv), :521-527 (test_null_orth), :419-421 (test_qr); alisti/tests/test_fourier.py:47-51, :116, :133 (error_units, test_exact, test_numpy)
- Repro: replace every output value by NaN (same shapes) and run the check on that case.
- Got: svd 1090 of 1090 and norm 940 of 940 pass both test_singular and test_numpy; pinv 648 of 648; null 246 of 246; orth 489 of 489; qr 142 of the 670 counted; fourier lanes 122 of 122 pass test_exact and test_numpy; symmetric eig passes test_numpy 174 of 174 (test_symmetric catches it only through `list(got) != sorted(got)`). The cause is `if err > bound`: False when err is NaN. lu, chol and cond do fail (Fraction or mpmath refuse NaN).
- Expected: a NaN where the reference is finite fails.
- Fix idea: write the compares as `if not err <= bound`, or check `np.all(np.isfinite(got))` first when the input is finite.

### 144. Lines with bode, margin or freqz pass with a difference of 1e-12 (absolute, when the values are below 1), though every value is bit-equal today

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probes/testsb-sig2.py, testsb-ctl2.py, testsb-sig4.py: mutated copies of recorded cases pass check())
- Where: alisti/tests/test_engine.py:49-55 (near), :75 and :95 (loose); alisti/tests/oracle.py:201 (ANGLES); used by test_signal.py:82 and test_control.py:109
- Repro: check() of '[Gm, Pm] = margin(tf(4, [1 3 3 1]))' with Gm 2 changed to 2.0000000000008 (1801 ULP) returns None; with Pm changed by 3055 ULP it returns None. check() of '[h, w] = freqz(b, a, 23);' with one h scaled by 1 + 1e-10, with w(2) moved by 9e-13 (6.6e-12 of itself), or with +0 changed to -0, returns None.
- Got: near() allows 1e-12 times max(largest value, 1) for the whole array (`np.max(..., initial=1)`), ignores the sign of zero and real against complex, and applies to every output of a line that calls bode, margin or freqz: Gm, Wcg, Wcp (no atan2 or log10 in them), and h and w of freqz (complex sums and a grid, no atan2 at all). Lines under it: 730 in signal.json (1248 arrays); 379 margin + 54 bode + 5 freqz in control.json (1928 arrays). All 3176 arrays are bit-equal to the reference today, so the slack is not needed on this machine.
- Expected: README.md:658 says "may differ by 1e-12 of the largest value" for the angles and the dB only. The code is wider than the document: absolute 1e-12 for small values, and all outputs of the line.
- Fix idea: compare bit for bit, and keep a slack (in ULP, for each value, sign of zero kept) only for what comes from atan2 and log10: Pm, and the dB and angle series of the plots. Take the values of freqz out of ANGLES (only its plot uses atan2 and log10).

### 145. x^2 differs from the oracle by 1 ULP for about 1 double in 1200; no battery sees it

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probe `probes/tm-2.alt`, `probes/tm-pow.js` with `tm-pow4.py`)
- Where: alisti/src/arithmetic.js:34-38 (pow), alisti/tests/oracle.py:1195-1198 (x ** y element by element), alisti/AUDIT.md:268
- Repro: `x = -0.8843031552730771; a = x^2` (also `x.^2`, `[x x].^2`); `t = 2.817595433862767; 1 ./ (1 + t.^2)`
- Got: Alisti 0.7819920704259199 (equal to x*x, the correctly rounded value, and to numpy.power(array, 2)). oracle.py gives
  0.78199207042592 (numpy.float64 ** numpy.float64, glibc pow). Second line: Alisti 0.11187128858767419, oracle 0.11187128858767416.
  Over 6000 random x in (-3, 3): 5 differ by 1 ULP, and Alisti's value is x*x in all 6000. Over 6000 random x^y with y in (-4, 4) and
  3000 with a whole y from 3 to 11: none differ.
- Expected: AUDIT.md says Alisti "matches x ** y in every case"; test_arithmetic reports "pow: 2441 cases match, all bit for bit". Only 25
  of those 2441 have the exponent 2, all with easy x (0, 1, 0.5, 10, 1e300...). This is the reason for the 5 loose lines of finding 1:
  an ode with ^2 in its slope takes other steps after one such value.
- Fix idea: decide the reference for exponent 2 (numpy.power with one exponent takes x^2 as x*x, and so does Alisti), make oracle.py do
  the same, add a few thousand random x^2 cases to arithmetic.test.js, and write the case in AUDIT.md. Then the 1e-7 pass is not
  needed for a power.

### 146. Errors are compared by code only: 28,087 error lines pass with any position and any text

- Priority: P2. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_engine.py:62-63 (check), 60-61 for syntax errors
- Repro: same probe: every error line with `pos` set to 987 and `text` to another text.
- Got: all pass: types 14,671, plots 8,388, pattern 4,685, sets 250, language 93. The battery records `pos` and `text` on every one (harness.js attempt), and no test reads them. Syntax errors pass with any of the 7 syntax codes (17 lines in these areas, all pass with another code). These lines are a large share of each battery: plots 8,390 of 10,091 lines (83%), types 14,684 of 33,874 (43%), pattern 4,686 of 19,819 (24%). In language, types, plots and the sscanf part the reference repeats the JS order of checks, so an error line shows only that two copies agree on a code.
- Expected: where the mark of the error goes on the line (pos) and what the message names (text) are what the user sees.
- Fix idea: give `oracle.EngineError` the name or text the message shows and compare it; assert pos at least for a fixed list of lines per area.

### 147. The test of magic takes any magic square and skips n = 2

- Priority: P3. Kind: weak or missing test. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_sets.py:105-116 (test_magic) and alisti/tests/sets_ref.py:320-341 (square)
- Repro: Read the test: it checks the sums of rows, columns and diagonals and that the values are 1 to n^2. `if n in (0, 2): continue`.
- Got: A square that is magic but is not the one MATLAB gives would pass (there are 880 magic squares of order 4). magic(2) is not checked at all (see the finding on magic(2)).
- Expected: The values MATLAB documents: magic(3) is [8 1 6; 3 5 7; 4 9 2] and magic(4) is [16 2 3 13; 5 11 10 8; 9 7 6 12; 4 14 15 1]. Code that indexes into magic(n) depends on the exact square. Alisti gives these today (probe arrays-17.alt), so the test would pass.
- Fix idea: Add the documented squares for n = 3, 4 and 6 as fixed values, as test_numbers.py does with its MATLAB table.

### 148. Shapes of empty results are checked only against a reference written to the same rule

- Priority: P3. Kind: weak or missing test. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_matrix.py (functions hcat, vcat: `parts = [... if np.size(v)]`), alisti/tests/oracle.py:2523-2529 (diff) and its `along`/REDUCE rules, alisti/tests/matrix.test.js ("Empty values are left out")
- Repro: Read the references: the join of empties, the default dimension of diff(X, n), trapz([]), find(0) and max(zeros(0,0), [], 1) come out of oracle.py or test_matrix.py by the same steps as the JS.
- Got: The five shape differences from MATLAB in these notes pass every test. NumPy cannot be the reference for them: it has no default dimension and no 0x3 against 1x0 rule.
- Expected: For rules NumPy lacks, AGENTS.md asks for a reference built from NumPy code; for MATLAB shape rules the only reference is MATLAB's documentation. A fixed table of documented shapes would make these visible.
- Fix idea: Add a small table of lines and expected sizes from MATLAB's documentation (empties in joins, reductions of 0x0, 0x3 and 3x0, find and diff on scalars) checked as fixed values, apart from oracle.py.

### 149. The checks leave out every result that is not finite, so a NaN or Inf that should be a number is only compared with a copy of the same steps

- Priority: P3. Kind: weak or missing test. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_numeric.py:285-288, :314, :348 (test_exact), :386-390 (test_exact_complex); alisti/tests/test_linalg.py:275 (expm), :384, :409, :440 (lu, qr, chol outside 1e-140..1e140)
- Repro: Read test_exact: `if not all(math.isfinite(x) for x in flat(got)): continue`, and `cond > 1e12: continue`. A scan of `alisti/tests/numeric.json` with the venv Python: of 677 `mldivide` cases with finite input, 51 give a result that is not finite (all square and singular, which README allows); none of the 278 tall ones has dependent columns.
- Got: A result that is not finite is compared only with `numeric_ref.py` (lstsq :398-438 repeats the division by `diag[i] = 0` through `div`, polyfit :634) or `linalg_ref.py`, which take the same steps and so give the same NaN or Inf. The least squares findings above (dependent columns, values past 1e154) and the lost diagonal of expm would pass every test even with a case for them in the battery.
- Expected: A result that is not finite for finite input should be checked on its own: either the exact answer is not finite too (overflow of the true value), or the case fails. NumPy is at hand for it: `numpy.linalg.lstsq`, `numpy.linalg.eigvals`, `scipy.linalg.expm`.
- Fix idea: In each test, count the cases with finite input and a result that is not finite, compare them with NumPy or SciPy, and list the ones kept in AUDIT.md.

### 150. Edges that no battery reaches, each one with a defect found by hand

- Priority: P3. Kind: weak or missing test. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/numeric.test.js:143-152, :207-213 (norm), :218-240 (fzero); eigen.test.js:25-41, :56-58; fourier.test.js:26-27, :46-59; linalg.test.js:107-112; optim.test.js:70-80; solve.test.js:66, :91
- Repro: Read the generators of each battery against the findings of this file.
- Got: norm: no empty input with p (vectors have 1 to 20 values, matrices 2 to 4), so the TypeError of `norm([], 1)` is unseen. fzero: no bracket with NaN or Inf at an end. eig: single values scaled by 2^±200 and one symmetric 1e300 case; nothing above 1e154 or below 1e-154 through hqr, nothing that overflows in `balance`. expm: norms up to 2^9 and a few known cases; no norm that overflows, no triangular case above 1e8. fft: lengths 1 to 70 and some larger ones; none whose smallest prime factor is over 32 and is not the length (1369, 1517), none with a prime factor over 32 under another factor (74, 111, 2018), and no `isreal(ifft(fft(x)))`. quadprog: H = R'R of whole numbers from -3 to 3 only. integral: `'reltol'` and `'arrayvalued'` are in the battery as errors, so the case rule is pinned by the test and by solve_ref.py, with no document behind it.
- Expected: By probe the accuracy at 74, 111 (8e-16 and 1e-15 of the norm against the direct sum) and the round trip at 2018 and 5000 (1e-15) are fine; the other edges give the findings above.
- Fix idea: Add the cases named here to the batteries, with NumPy or SciPy as the reference where *_ref.py only repeats the steps.

### 151. Lines after exp, sin, cos, log, ^ or norm are accepted within 1e-7, absolute and relative, for the rest of the session

- Priority: P3. Kind: weak or missing test. Found by: reviewer of numerical methods.
- Status: PLAUSIBLE (read in the code, not reproduced)
- Where: alisti/tests/test_solve.py:36-37, :52-62, :72-84; alisti/tests/test_optim.py:75-87
- Repro: Read `test_lines`: `loose = loose or bool(ROUGH.search(text))` is never reset inside a session, and `near` is `numpy.allclose(a, b, rtol=1e-7, atol=1e-7)`.
- Got: Once a line of a session has `^` (as `x^2` in most fsolve, fminbnd and fminsearch lines), every later line of that session that differs from the reference passes when it is within 1e-7. The KINDS sessions hold hundreds of lines each. With atol = 1e-7, a value such as `fval` near 1e-12, a step size or a residual passes whatever it is. The cause given (the math library of the browser against NumPy's) is worth a few ULP, about 1e-15 relative per call; the test prints how many lines went this way (`rough`), not how far they were.
- Expected: A slack that fits the cause: a count of ULP, or rtol near 1e-12 with atol 0, on the lines that hold a transcendental call, and bit for bit on the others. A solver that stops one step early would then show.
- Fix idea: Reset `loose` for each line (a line is rough when it or a variable it reads came from a rough line), drop atol, and report the largest distance seen, as test_fourier.py does.

### 152. Wide bounds in the control and fuzzy checks, and conventions that only the mirrored reference checks

- Priority: P3. Kind: weak or missing test. Found by: reviewer of text and applied areas.
- Status: PLAUSIBLE (read in the code)
- Where: alisti/tests/test_control.py:157-158, :167, :180, :190 (close with most = 1e-6 and 1e-2), alisti/tests/test_fuzzy.py:39-43 (MATLAB values), alisti/tests/fuzzy_ref.py:70 and :100-112
- Repro: Read the bounds: `close("c2d zoh", ..., 1e-2, 1e-8)`, `close("c2d tustin", ..., 1e-2, 1e-8)`, `close("step", ..., 1e-6, 1e-11)`. Read test_fuzzy.py: of the five methods of defuzz only `centroid` has a value from MATLAB's documentation (-3.2857) and an exact check.
- Got: One system in ten may be wrong by 1% in `c2d` (or by 1e-6 in `step`) and the test passes; the README (line 659-660) gives only the 9-in-10 bounds (1e-10, 1e-8). For `bisector`, `mom`, `som`, `lom` and for `dsigmf` the only check is fuzzy_ref.py, which was written with the same choices as fuzzy.js, so a wrong convention cannot fail.
- Expected: The worst case bound said in the README, or tightened by leaving out the ill-conditioned systems (poles that repeat) by a stated rule. One value from MATLAB's documentation for each defuzz method: its page on defuzz uses `trapmf(x, [-10 -8 -4 7])` on `x = -10:0.1:10`, where `som` and `lom` by plain value (-8, -4) and by absolute value (-4, -8) differ, so one printed number settles the doubt of the finding on fuzzy choices (whether the page prints them is unverified).
- Fix idea: Add the four other values of that page to `MATLAB` in test_fuzzy.py after reading them there; state the worst bounds in the README.

### 153. A line the reference rejects passes with any syntax error: code and column are not compared

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED by reading; counted
- Where: alisti/tests/test_engine.py:39-40 (`want[0] == "syntax"`), alisti/tests/test_syntax.py:67-71 (test_parse: `if not isinstance(js, dict)`), 155-180 (test_errors)
- Repro: oracle.tree() returns None for a line it cannot read, with no code and no position. test_parse then only asks that JavaScript gave some error; test_engine asks that the code is one of 7 syntax codes. test_errors checks that the code "fits the text at its column" (for `unexpected` and `char`: the text of the error starts at that column, which is true of whatever token the parser stopped at) and has the exact code and column only for the 97 hand cases of ERRORS.
- Got: syntax.json has 1805 rejected lines; 97 at most have an exact expectation. For the other 1708, an error reported at the wrong token (for example at the first operator instead of the bad one) passes, since any token of the line "fits". In engine.json 386 rejected lines pass with any of the 7 codes.
- Expected: the reference parser gives the code and the column of its error, and both are compared, as the hand cases are.
- Fix idea: make oracle.tree raise a SyntaxError-like value with (code, pos) and compare it in test_parse; keep ERRORS as the hand list.

### 154. zip() hides a missing output in several comparisons

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read in the code; today the lengths agree in engine.json: 0 sessions with another number of outs than lines)
- Where: alisti/tests/test_data.py:138 (`pairs = list(zip(js, want))`), 276 (unique_opts), alisti/tests/test_complex.py:98 (test_order: `zip(got, want)`), alisti/tests/test_text.py:96 (str2double same), alisti/tests/test_engine.py:138 and test_strings.py:49 (`zip(c["in"], c["out"]["outs"])`), alisti/tests/test_random.py:40, 52, 64
- Repro: `zip` stops at the shorter list. If `[B, I] = sort(...)` came back with one output, or `find` with three, `all(same(a, b) for a, b in pairs)` is still true; with an empty list of outputs it is true for nothing. In test_random an empty `out` list passes (no draw compared). In test_complex.test_stats the length is compared (`len(got) != len(want)`), so the author knew the risk.
- Expected: the number of outputs is part of the result.
- Fix idea: `zip(..., strict=True)` (Python 3.10+), as common.value already does for struct fields.

### 155. test_data compares values as float64: the class of the result is not checked there

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read in the code)
- Where: alisti/tests/test_data.py:48-58 (same: `np.asarray(x, dtype=np.float64)`), 212-215 (any, all: `.astype(np.float64)`)
- Repro: `same()` casts both sides to float64 before it compares the bits. `any` and `all` give a logical array in MATLAB; value() reads it as bool, and same() turns it back to 0.0 and 1.0. A result that lost its logical class (or gained one) passes test_data. The class is compared only where a line goes through oracle.run and common.vulps (test_engine and the session tests): 134 lines with `any`/`all` in engine.json against 1648 cases in data.json.
- Expected: `any`, `all` logical; the others double.
- Fix idea: compare with common.vulps (which checks the kind) in place of same().

### 156. The list of commands the Doc must cover is typed by hand in the battery, and the commands themselves have no test

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED by reading; counted with .preview/review/probes/tests-doc.py
- Where: alisti/tests/doc.test.js:66 (`commands: ['clc', 'clear', 'format', 'who', 'whos', 'save', 'load', 'figure', 'close', 'help']`), alisti/tests/test_doc.py:33-39 (test_every_name), assets/js/pages/alisti.js:2256 (COMMANDS), assets/js/pages/alisti-worker.js:73 (where who/whos and the others run)
- Repro: test_every_name checks that each name of `names.commands` has a Doc entry, but that list is a literal in the battery, not read from the page. A command added to alisti.js needs no entry to pass. The 9 entries of the Commands section (clc, clear, format, who, save, load, figure, close, help) have `commands`, not `examples`, so doc.test.js runs none of them (test_entries accepts "an example or a command to run"). They run in alisti-worker.js, which no battery loads.
- Got: `clear a`, `format long`, `who`, `load`, `close all`, `help name` have no automated check at all; `whos` is checked for its table (workspace.json, 180 cases) and `save` for the code it writes (engine and cell `source` cases), not for the command.
- Expected: the README says "every function, constant, keyword and command has an entry" is checked.
- Fix idea: move COMMANDS and the command dispatch of the worker into a file of alisti/src (or load alisti-worker.js in a battery with a stub for postMessage) and record a session of commands; read the list from there in doc.test.js.

### 157. test_doc: what the Doc shows under an example is checked only against the same run

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read in the code)
- Where: alisti/tests/test_doc.py:66-71 (test_shown), alisti/tests/doc.py:36-41
- Repro: doc.py copies `shown` from doc.json into `out` of each example; test_shown compares `out` with `shown` of the same doc.json. The values behind the lines are checked by test_examples through the oracle, but the text of the line (how docValue writes a number, a complex value, a logical array, a typed value: doc.test.js:12-30) has no reference: a mistake in Alisti.text.source or in typedDigits would be copied into the Doc and pass. 59 of the 441 function entries show only "% draws a plot" (every entry of Plots, bode, nyquist, gensurf), so for them the example proves only that it runs without an error.
- Got: 963 examples run, 0 end in an error, 1288 statements compared with the oracle (18 inside the slack). All 961 distinct codes are in doc.json. Only `inf` and `nan` (lower case) are never used by an example of their own entry.
- Expected: for the lines shown, a second writer (oracle.mat2str_ref or printf.py) so the text is checked too.
- Fix idea: in test_shown rebuild each line from the oracle's value with printf.py and compare.

### 158. test_figure: contours, color index, color maps and shade are compared with a copy of the same steps; axis by loose properties; none of its 13 groups has a floor

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read in the code; counts from out_test_figure.txt)
- Where: alisti/tests/test_figure.py:32-103 (contour_lines, contour_fill: "figure.js contourLines, the same steps"), 106-133 (test_contours), 135-169 (test_axis), 171-185 (test_bounds), 236-256 (test_histogram), 258-300 (colormap, colorIndex), 349-360 (test_shade), 362-369 (test_polar)
- Repro: (a) contourLines and contourFill (308 cases) have no check but the Python copy of marching squares in the test file: the saddle rule, the order of the corners and the interpolation `x[a] + t * (x[b] - x[a])` are the same lines in both. No property is checked (each point lies on an edge of its cell; z interpolated at the point equals the level; the segments of a level close or end at the border; the filled polygons tile the cell). (b) test_axis (420 cases) accepts a step within 1e-9 of 1, 2 or 5 times a power of ten, ticks within 1e-6 of k * step and labels within 1e-9: the tick values themselves have no exact reference, though `k * step` in doubles is one. (c) test_bounds (5 cases) and test_histogram (309) and test_shade (400) compare with `==` / `np.array_equal`, which takes -0 as 0. (d) test_polar allows ULPS + 1 = 2 ULP. (e) test_view_matrix builds the reference from the JavaScript's own sind/cosd values (correct: it checks the composition), so viewmtx depends on test_sind_cosd, which compares with `np.sin(r * pi / 180)` within 1 ULP, not with the exact value (exact.degrees exists and test_functions uses it for sind and cosd).
- Got: all 13 groups pass; every one would also pass with 0 cases (see the finding on report()).
- Expected: an independent property for the contours; exact ticks; signs of zero compared.
- Fix idea: add to test_contours the three properties above (cheap, exact in fractions for the "on the edge" test); in test_axis require `tick == k * step` as doubles; use common.vulps for bounds, histogram edges and shade.

### 159. Inputs the generators never produce

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted over every json with .preview/review/probes/tests-sizes.py; the count is of cases whose input holds the thing)
- Where: alisti/tests/harness.js:66-104 (seed, decimal, anyDouble, SPECIAL) and the generators of each battery
- Repro: the seed is the constant 20261211 (harness.js:67) and nothing can change it, so each battery runs the same cases forever; a bug outside them is never met by chance.
- Got, per json (cases; largest array; cases with -0; with text outside ASCII; with a subnormal):
  - text.json (sprintf, num2str, str2double): 15500; 1x6; 322; **0 outside ASCII**; 595.
  - pattern.json (regexp, regexprep, strsplit, sscanf...): 3877 sessions; 1x44; 0 with -0; **3 outside ASCII**; 0.
  - cell.json: 8322; 3x5; 1; **0 outside ASCII**; 3. language.json: 645; 1x19; 0; 0; 0.
  - eigen.json: largest matrix 12x12; linalg.json 10x10; numeric.json 6x6 for det, inv and \\ (its largest array is 41x3); interp.json 6x6; fourier.json 8x8 for fft2. No eig, svd, inv, lu, qr or expm case above 12x12, where pivot growth and convergence show.
  - control, fuzzy, optim, signal, solve, stats sessions: **0 cases with -0 and 0 with a subnormal** in the input lines (numbers are written from decimals of a few digits).
  - Integers above 2^53: only as the decimal() texts of 15 to 40 digits (literal, arithmetic, engine) and SPECIAL (2^53, 1e300); the integer classes are in types.json (see the notes of that part).
  - Sizes at the limits of the engine (the largest array, the deepest cell, the longest line) appear only in the hand cases of engine.json (1000x1000) and cell.json (3 `limit` cases).
- Expected: a second run on a seed that changes (the date, or a number given on the command line), not committed, whose failures are kept as new hand cases.
- Fix idea: read the seed from the address (`#from,to,seed`) in harness.js and let run_js.py pass `--seed`; the committed json keeps the fixed seed. Add non-ASCII letters to the text generators of text.test.js, pattern.test.js and cell.test.js, and one size of 30 to 60 to eigen, linalg and numeric.

### 160. rank: the strict compare leaves out almost every rank-deficient matrix under the default tol

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg2.py R, numeric_a_linalg3.py)
- Where: alisti/tests/test_linalg.py:210-213 (test_rank, `unclear`)
- Repro: count the rank cases by kind and by reaching `count += 1`; then give each left-out case a wrong rank (min(size) for a deficient one).
- Got: default tol and rank below min(size): 155 cases, 76 of them all-zero matrices. Of the 79 nonzero ones, 78 are left out (their zero singular values are within 4 k eps s1 of tol = k eps(s1) by construction), and a wrong rank passes in all 78. With a given tol 8 more are left out and pass with a wrong rank. `unclear_right` (86 of 86) and `numpy_same` (648 of 648) are only printed, never asserted.
- Expected: MATLAB's default tolerance is exactly the thing to test on rank-deficient matrices. The band is about the exact values near tol; a singular value that is exactly 0 (or below k eps s1 / 4) is not unclear.
- Fix idea: leave a case out only when an exact singular value x has tol/4 < x < 4 tol or so; assert `numpy_same == numpy_count` and `unclear_right` against a stated floor.

### 161. cond: any value from 1e11 up passes for a singular or ill-conditioned matrix

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg2.py L6)
- Where: alisti/tests/test_linalg.py:489-491 (test_cond)
- Repro: replace cond = Inf by 1e11 in the 50 counted cases where Alisti gives Inf.
- Got: 50 of 50 pass. The docstring says "Infinity for an exactly singular one", the code asks only `got >= 1e11`. For exact cond between 1e12 and 1e16 the value is not checked either (relative error 16 k eps cond would still be a bound up to about 1e13).
- Expected: Inf when the exact smallest singular value is 0 (mpmath says so for the integer matrices), as MATLAB and as the docstring.
- Fix idea: when the matrix is exactly singular (rank by exact fractions) require Inf; otherwise keep the relative bound while it is below 1.

### 162. fft and ifft as called are checked only against the copy

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (by reading; numeric_a_fourier1.py shows the missing check is easy)
- Where: alisti/tests/test_fourier.py:137-155 (test_calls), alisti/tests/fourier_ref.py:182-226 (`fourier`, the same steps as `fourier` in fourier.js)
- Repro: test_exact and test_numpy read only the `lane` cases (`Alisti.fourier.transform`). The 308 `call` cases go through `ref.fourier`, which repeats the default dim, the padding and cutting to n, the 1/n of ifft and the narrowing to real.
- Got: a wrong default dim or a wrong scaling of ifft written the same way in both files passes. Comparing the 286 comparable calls with `numpy.fft.fft/ifft(x, n, axis=dim-1)` (dim the first size that is not 1) gives the same shapes and a largest difference of 3.4e-16 relative, so the code is right today.
- Expected: an independent check of the call forms.
- Fix idea: add that NumPy compare to test_calls with the bound of test_numpy. Also widen the call cases: X is at most 8x7 and n at most 8, so the public call never reaches Bluestein or a radix above 7; no NaN or Inf; no logical, char, single or integer X; the errors `big` (n times lanes above 1e6) and n above 1e6 (fourier_ref.py:202, :208) are never reached.

### 163. fourier: the length of a lane's output is not compared

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg3.py, last part)
- Where: alisti/tests/test_fourier.py:98 (test_bits, `zip`), :47-51 (error_units, `zip`)
- Repro: drop the last value of fft and back in a lane case (lengths 4 to 64) and run test_bits, test_exact and test_numpy on it.
- Got: 122 of 122 pass all three. `zip` stops at the shorter list.
- Expected: a failure.
- Fix idea: `zip(..., strict=True)` or compare lengths.

### 164. roots: the roots at 0 are not checked when there are two or more

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_eigen3.py E2)
- Where: alisti/tests/test_eigen.py:186 (`got[-a.shape[0]:]`), :341 (gap skip of test_numpy)
- Repro: in the roots cases with coefficients 0 at the end, replace the roots at 0 by 0.001.
- Got: with one root at 0, 43 of 43 are caught (by test_numpy; test_general takes only the last k values and passes). With two or more, 10 of 10 pass both tests: test_general drops them and test_numpy skips the case because two NumPy values are equal.
- Expected: the leading values are exactly 0 and their count is the number of zero coefficients at the end.
- Fix idea: assert `got[:zeros] == 0` and `len(got) == len(p) - 1 - leading zeros` in test_general.

### 165. eig of a badly scaled matrix: a wrong small eigenvalue passes

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_eigen3.py E4)
- Where: alisti/tests/test_eigen.py:187-189 (bound 8 n eps norm_F(A)), :341-346 (test_numpy: gap and 1e-9 norm_F(A))
- Repro: multiply the eigenvalue of smallest modulus by 2 (and by 1.001) in each 1-output eig case of a matrix that is not symmetric.
- Got: matrices whose entries span more than 1e30 (the 2^int(-200, 200) kind): 54 of 55 pass both tests (test_numpy does not count 44 of them). Other matrices: 12 of 346 pass (13 with 1.001), singular ones where the value is rounding noise. eigen.js:219-220 says the LAPACK deflation test is there so "the small eigenvalues keep their digits"; nothing independent tests that.
- Expected: the backward error measured where the algorithm is stable, in the balanced matrix (as test_vectors does), or a compare with mpmath's eigenvalues for the well-conditioned ones.
- Fix idea: in test_general use the balanced matrix and its norm for the bound; add graded matrices (rows and columns scaled by powers of 2) to the battery, where balancing makes the small values well defined.

### 166. Iteration limits: the svd limit is hit silently, the others are never reached

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED for the counts (numeric_a_eigen4.py, numeric_a_eigen5.py, tracing eigen_ref.py, which gives the engine's bits for these cases)
- Where: alisti/src/eigen.js:683 (oneSided, `for sweep < MAX_SWEEPS`), :74, :872, :1259, :301-327 (hqr), :1048-1081 (cschur)
- Repro: count the sweeps of each Jacobi call and the iterations of hqr and cschur over eigen.json.
- Got: one_sided (real svd) runs all 60 sweeps in 21 calls: 7 square singular matrices, 3x3 to 12x12, for svd with 1 and 3 outputs and norm (cases 97-99, 257-259, 372-374, 547-549, 647-649, 952-954, 1042-1044; for example `[2 -1 1 1; 1 1 1 1; 0 0 -1 2; 1 1 1 1]`). The stop test is never met, the loop ends at the limit and the result goes out with no error; the values still pass the mpmath checks. No test knows that the limit was reached. Every other call needs at most 9 sweeps (complex: 14; jacobi_eig 8; cjacobi_eig 7). hqr: at most 18 iterations on one block, the shift at iteration 10 is taken 34 times, the shift at 30 (eigen.js:310-324) never, the total at most 0.17 of the limit, so `return null` and the real `converge` errors of eig and roots (eigen.js:603, 608, 663) are never reached. cschur: at most 15 iterations apart from the 2 cases of finding 2.
- Expected: a case for each limit, and a stop test of oneSided that a singular matrix can meet (a column at the level of rounding of the largest one counts as converged). For a large singular matrix 60 sweeps cost 60 n^3-size work for nothing (unverified timing).
- Fix idea: add an absolute floor to the test of oneSided (eps times the largest column norm); let the battery record the sweep count; add a matrix known to need the exceptional shifts.

### 167. mpower: 156 good cases reach no independent check

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_linalg3.py)
- Where: alisti/tests/test_linalg.py:289-377 (power_cases, test_mpower_whole, test_mpower_functions)
- Repro: run both tests on each good mpower case and list the ones neither counts.
- Got: 69 A^p (p not whole) or s^A with a zero or repeated eigenvalue or one next to the cut; 38 results with NaN or Inf; 18 empty; 11 0^A; 12 A^p with a result that is all 0 or an A the test drops; 5 with abs(p) > 100; 3 A^-p with cond(A) p > 1e6. 571 are counted by the whole-p test and 518 by the other.
- Expected: A^0.5 of a matrix with a repeated or zero eigenvalue (the 69) is where V D^p / V goes wrong first; those have exact answers for many of the battery's hand cases (`[1 1; 0 1]^0.5`, `[4 0; 0 9]^0.5`, `0^A`).
- Fix idea: for the 69, compare with mpmath.powm or sqrtm when it exists and state the expected NaN/Inf otherwise; check 0^A and the Inf/NaN patterns against stated values.

### 168. Branches no case reaches

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (numeric_a_eigen1.py, numeric_a_linalg1.py, numeric_a_fourier1.py: line tracing of the copies over every case)
- Where: alisti/src/eigen.js, linalg.js, fourier.js (lines of the copies in brackets)
- Repro: run every case through the `*_ref.py` under `sys.settrace` and list the lines never run.
- Got: eigen: the shift at iteration 30 of hqr and its `return null` (eigen_ref.py:302-316); `converge` of real eig, of real roots and of complex roots (:592, :597, :648, :1336); schurVectors with norm 0 (:405), its zero divisor guard (:461) and its overflow rescale (:470-472); unitVector of a zero vector (:504); complex.js abs with Inf (:485); Smith's division by 0 (:812); a zero rotation in cschur (:1064); empty complex input in fromCRows, ceigenvalues, csingular and croots (:848, :1129, :1219, :1317: every empty case is real); an all-zero complex matrix in csingular (:1221). linalg: ldexp with e below -1000 (:44-45); `ell` with norm 0 (:177) and its 2^500 rescale (:195-196); every `big` error (:250-251 and pinv), the error of the solve inside expm (:338-339) and inside A^-p (:351-352), an eig error inside A^p (:389-390). fourier: n above 1e6 (:202) and `big` (:208).
- Expected: one case per branch, or a note that it cannot be reached.
- Fix idea: add hand cases: a complex 0x0 and 0x3 matrix, a complex zero matrix, a matrix that needs 30 QR iterations, expm of a matrix with norm near 2^-1000 and near overflow, fft with n = 2e6 and with n times lanes above 1e6.

### 169. Generators: what the three batteries can never produce

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (by reading and by the counts above)
- Where: alisti/tests/eigen.test.js:22, :25-37; linalg.test.js:17, :54-70, :72-91, :119, :135; fourier.test.js:26-37, :46-54
- Repro: the seed is fixed (harness.js), so these cases never change.
- Got: sizes stop at 12 (eig, svd, norm, roots of degree 11), 10 (expm), 9 (rank, pinv), 8 (lu, qr, chol, cond, null, orth), 7 (mpower, chol), 8x7 (fft calls). Entries come from `value()`: -100..100 or small integers; the scaled kinds use one power of 2 per entry (eigen, up to 2^+-200) or per matrix (linalg, up to 2^+-300), never graded rows and columns. Never produced: a general matrix with entries past 1e+-154 (finding 1), subnormal matrices other than 5e-324 I, defective matrices other than 3 hand cases up to 4x4, clustered but distinct eigenvalues, known ill-conditioned families (Hilbert, Vandermonde, Wilkinson), symmetric matrices with a wide scale, polynomials with close roots or of degree above 11, lanes with NaN or Inf, lane lengths above 4096, any single or integer array in the three batteries, and char or logical input in eigen and fourier (linalg has 2 hand cases).
- Expected: at least a few hand cases for each.
- Fix idea: add a second block of cases per battery with graded, defective, clustered and typed inputs and sizes 20 to 60.
(A-17, "No test has a floor on the number of cases it reaches", is the same as G-3 above and was folded into it.)

### 170. The function name of an error is not recorded

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (by reading)
- Where: alisti/tests/eigen.test.js:14, linalg.test.js:15, fourier.test.js:13 (`const fail = (code) => { throw new Alisti.AlistiError(code, 0, ''); }`)
- Repro: the engine calls `fail('finite', 'eig')`, `fail(code, '^')`, `fail('big', '^', M().MAX)`; the battery's `fail` drops everything but the code.
- Got: the code of the error is compared (good), the name and the number that go into the message are not, in these three areas. linalg.js:364 passes `'eig'` as the name for an error inside `A^p`, which may be what the user sees for `A^0.5` (not checked here).
- Expected: the second and third arguments recorded and compared.
- Fix idea: `const fail = (code, ...rest) => { throw new AlistiError(code, 0, JSON.stringify(rest)); }` and compare `text`.
**Not covered (Part A)**
- I did not compare eigen.js, linalg.js and fourier.js with their `*_ref.py` line by line; "step copy" rests on the headers, the same function structure and test_bits passing on all cases.
- test_constants (linalg), the sign compare of test_qr and the bounds of test_expm, test_pinv and test_mpower_functions were read, not mutated.
- The tolerance of test_numpy in test_eigen.py (1e-9 of the scale, cases with close values skipped: 2994 of 3237 counted) is loose but it is the second check everywhere except for linear `roots`.
- The json files did not change while I read them (same counts as run_all.log).

### 171. control: bode, nyquist, the discrete-time responses, lsim 'zoh', the operators and dcgain have a copy as their only check

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read; counts from probes/testsb-ctl1.py)
- Where: alisti/tests/test_control.py:143-260; alisti/tests/control_ref.py (mirrors control.js function by function)
- Repro: the independent tests call C.response on continuous systems (:156), C.simulate with smooth = True (:166), C.discrete, C.loop with sign -1, C.margins, C.locus(s, None). Nothing independent reads curves(), frequencies(), settle(), samples(), sum(), chain(), inverse(), simulate() with s.ts set or with smooth = False, nor dcgain.
- Got: copy only for: bode 54 value lines and nyquist 27 (all plots; bode is also under finding 2); step(D), impulse(E) and lsim(D) of discrete systems, 500 random lines; lsim(..., 'zoh') 160 random lines and a start state (1 line); 'G + H' and 'S*H - G' 320 lines plus about 40 fixed operator lines; series and parallel 6 value lines; pole and zero 653 lines; dcgain 171; the automatic time grid of step(G) (settle, samples) and the frequency grid of bode. A wrong rule written in both copies (where the phase of bode starts, the height 1/Ts of the discrete impulse, the hold of lsim, the default end time) cannot fail.
- Expected: an independent value for each, as the file already has for step and c2d.
- Fix idea: bode: 20 log10 abs and the unwrapped angle of numpy.polyval at the same w (and scipy.signal.bode / dbode). Discrete step, impulse and lsim: scipy.signal.dlsim, or the recurrence in exact fractions. lsim 'zoh': scipy.signal.lsim with interp=False. + - * / series parallel: the value at points of the axis from exact fractions, as test_forms does for feedback. dcgain: the exact value at s = 0 or z = 1. pole and zero: numpy.roots within a bound.

### 172. numeric: filter, b / A and most norms are checked against a copy only, and test_exact counts them as matched

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probes/testsb-num2.py, testsb-num3.py, testsb-num4.py)
- Where: alisti/tests/test_numeric.py:273-371 (test_exact); the count at :367-370
- Repro: test_exact has branches for conv, conv2, det, inv, mldivide, polyfit and the 2-norm of a vector or 'fro'. filter (700 cases), mrdivide (500), polyval and interp1 have none; norm with p = 1, Inf, -Inf, 0.5, 3 and the 1/Inf norm of a matrix (414 value cases) and the real 2-norm of a matrix (27) fall through.
- Got: `elif fn in ("conv", ...): checked += 1` (:369) counts a case as checked when no branch compared it: det 77 (scalars and empties), inv 57, mldivide 58 (scalar A), norm 104. In all, 296 of the 1345 "cases match" that the test prints were never compared. Compared for real: conv 308, conv2 267, det 94, inv 94, mldivide 245, polyfit 0, norm 41.
- Expected: README.md:630-633: "each result is checked against the exact value". filter is said to have "no NumPy function at all", but scipy.signal.lfilter is installed and test_signal.py already uses SciPy.
- Fix idea: add filter against lfilter (a few eps), b / A against the exact x A = b in fractions (the code for A \ b is there), the other norms against numpy.linalg.norm (bit for bit seems possible), and count only compared cases, with a least count for each function.
- Note: the functions are right today. Probe testsb-num4.py: filter is bit-equal to scipy.signal.lfilter in 394 of 395 real and 179 of 258 complex finite cases (worst 1.5e-15 of the largest value); norm with p = 1, Inf, -Inf, 0.5, 3 and matrix 1/Inf is bit-equal to numpy.linalg.norm in all 229 finite cases; b / A agrees with numpy.linalg.solve in 271 cases.

### 173. numeric: the exact checks leave out every case with a NaN, an Inf or a large condition number

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counts, probes/testsb-num2.py)
- Where: alisti/tests/test_numeric.py:285-288, :314, :348
- Repro: the skips of test_exact: non finite argument: conv 101, conv2 33, det 103, inv 103, mldivide 103, norm 156; non finite result: inv 51, mldivide 51; cond over 1e12 or infinite: det 31 (the all-zero matrices of finding 1). Among the cases compared, cond is below 100 in 87 of 94 (det, inv) and 237 of 245 (mldivide); the largest is 2.3e4.
- Got: the bound 100 n eps cond is only ever used with a small cond, so the exact check says nothing about pivoting on hard matrices: no case has cond between 1e5 and 1e12. Those cases still pass test_bits (copy).
- Expected: ill-conditioned but finite matrices in the battery (the Hilbert and near-identity cases were meant for that).
- Fix idea: it comes with the fix of finding 1; print the largest cond compared.

### 174. signal: xcorr is compared with NumPy only in the form [r, lags] = xcorr(x, y) (203 of 819 value calls)

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probes/testsb-sig2.py)
- Where: alisti/tests/test_signal.py:108-116
- Repro: the rows of the NumPy check need `len(v) == 2 and np.size(v[1]) > 1 and len(r) == 2`.
- Got: 203 calls compared, 616 not: xcorr(x) 203; xcorr(x, maxlag, scale) 203 (biased 51, coeff 39, none 37, normalized 38, unbiased 38); [r, lags] = xcorr(x, z, maxlag, scale) 200; 10 fixed lines. The divisors of biased, unbiased and normalized and the cut at maxlag are the same lines in signal.js and signal_ref.py.
- Expected: each scale against numpy.correlate divided by N, N - abs(lag) or sqrt(sum x^2 sum y^2), cut or padded with zeros to maxlag.
- Fix idea: extend rows() with the scale and the maxlag read from the values; same tolerance.

### 175. signal: freqz at given frequencies is compared with SciPy in 2 cases; circle() is never checked past 6 rad

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probes/testsb-sig2.py, testsb-sig3.py)
- Where: alisti/tests/test_signal.py:146-149 (`if w is None ... continue`); alisti/tests/signal.test.js:376-377
- Repro: the 200 random lines are 'h = freqz(b, a, [w...]);' with one output, so r has no w and the row is skipped (205 calls skipped as "one output"). The two calls left with a list are the fixed lines '[h, w] = freqz([1 1], 1, [0 1 2 3])' and '[h, f] = freqz([1 1], [1 -0.5], [0 10 20 50], 100)'.
- Got: circle(x) (signal.js:169, "[cos, sin] of x radians, for |x| up to 1e6", also used by control.js for every discrete system) is compared with its own copy only. The battery gives it at most about 120 rad; 'freqrange' allows 1e6.
- Expected: the list of frequencies is an input, so the check can take it from the arguments when there is one output.
- Fix idea: take w from v[2] when it is a list; add a few lines with large angles (abs(w) up to 1e5).
- Note: the function is right: the Python copy against mpmath has an error below 1.5e-16 for 32000 random angles up to 1e6 and near multiples of pi/2.

### 176. signal: residue passes with an error of 1% at any point, and the inverse form has no independent check

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (probes/testsb-sig4.py, testsb-sig5.py)
- Where: alisti/tests/test_signal.py:180-203
- Repro: each of the 7 points of a case may be off by 1e-2; the 0.99 quantile over 2163 points must be below 1e-6, which moves only after 21 points, that is 3 whole cases. '[c, d] = residue(r, p, k)' (307 value calls) is left out by `len(v) != 2`.
- Got: today: median 9.5e-16, 0.9 quantile 2.2e-13, 0.99 quantile 3.3e-10; 4 cases worse than 1e-9 and 1 worse than 1e-6: 3.7e-3, for a denominator with the factor (s + 3) six times, whose roots spread by 0.4% and are not joined (NEAR = 1e-3). Up to 3 cases in 309 could give wrong residues (within 1%) and pass; the inverse form could be wrong in both copies.
- Expected: README.md:655 "The fractions of residue must give b / a back".
- Fix idea: a bound for each case from its multiplicity (1e-9 holds for 305 of 309 cases today), and for the inverse form compare polyval(c) / polyval(d) with the sum of the fractions at the same points.

### 177. numeric: ode45 passes within 1% of the true solution

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read; the errors of today were not measured)
- Where: alisti/tests/test_numeric.py:536 (`if worst > 1e-2`), 20 lines
- Repro: the lines use the default RelTol 1e-3 and AbsTol 1e-6; the check allows 1e-2 of max(1, abs(y)) at every step.
- Got: a method of lower order, a wrong error norm or a step control that ignores the tolerance stays within 1%. The bits are tied to oracle.py only (copy). test_solve.py is said to compare with the steps printed in MATLAB's documentation (other reviewer).
- Expected: a bound near the tolerance (a few times 1e-3).
- Fix idea: lower the bound to 2 or 3 times what the cases give now.
(B-10, "Tests that pass with no cases, or with none for one function", is the same as G-3 above and was folded into it.)

### 178. control: the text of write() is recorded for 4 systems and compared for 2

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read)
- Where: alisti/tests/test_control.py:126-128; alisti/tests/control.test.js:413
- Repro: `shown` is asserted for 'tf([1 3], [1 2 5])' and 'tf(3)' only.
- Got: the texts of 'tf(1, [1 0.1], 0.25)' and 'c2d(tf(1, [1 2 5]), 0.1)' (the letter z, a decimal coefficient) are in the json and never read. No case has a negative coefficient or a zero numerator, which are branches of poly() in control.js:578-588.
- Expected: every recorded text compared with a text written by hand.
- Fix idea: assert all four, and add 'tf([1 -1], [1 0 -2])', 'tf(0, [1 1])' and 'tf([-1 0], [2 1], 0.1)'.

### 179. Inputs the three batteries can never make (fixed seed)

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read; sizes counted)
- Where: alisti/tests/numeric.test.js; alisti/tests/signal.test.js:320-381; alisti/tests/control.test.js:420-447
- Repro: read the generators.
- Got: numeric: vectors up to 12 (conv) and 20 (filter x, norm), matrices up to 6x6 (8x4 for least squares); no integer, single, logical or char value (the functions are called directly, past the engine); norm never reaches the split of the pairwise sum (over 128 values); filters of order up to 3; root5 and epsOf never get 0. signal: random values are whole numbers -9..9, uniform(-1, 1) or +-10^(-3..3): no NaN, Inf, -0, huge or tiny value outside the fixed lines; arrays up to 150 values; butter of order up to 9 (5 with two edges) of 100 allowed; freqz frequencies within +-20; xcorr up to 40 values. control: G of order 1 to 5 (50 allowed), always proper, gain 0.1 to 100 and positive, zeros always stable, H stable of order 0 to 2, Ts 0.001 to 0.1, discrete systems only from c2d, the input of lsim is cos(3t) or one list of 6 numbers; no error at all in the 160 random sessions; series and parallel only in the fixed session.
- Expected: a few cases at the limits the code states (ORDER 50, butter 100, freqz 1e6, MAX), and with zeros in the right half plane and a negative gain, where the phase of bode and the margins change.
- Fix idea: add these to the generators.
**Not covered (Part B)**
- control_ref.py was not compared line by line with control.js (its header says it is a mirror; test_lines passing bit for bit agrees). eigen_ref, fourier_ref and oracle.py were only used.
- The present errors of the control checks (step, c2d, feedback) were not measured again; .preview/review/run_all.log has step within 3e-10, impulse 7e-11 and lsim 4e-10, against bounds of 1e-6.
- The errors of ode45 today were not measured (finding 9 is PLAUSIBLE).

### 180. test_solve: the loose pass forgives names, classes, the quiet flag and anything below 1e-7

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced on mutated copies of cases in memory, `probes/tm-solve-4.py`)
- Where: alisti/tests/test_solve.py:52-63 (near), 66-87 (test_lines); the same code runs in test_optim.py:71-90
- Repro: `loose` turns on at the first line with exp, sin, cos, log, ^ or norm and stays on for the rest of the session. 584 of the 4288
  value lines of solve.json are in that state (250 fminsearch bowls, 216 lines of the by-hand sessions, all 27 doc lines, all the
  exact_* sessions with ^). When the strict check fails on such a line, the line still passes if `near` holds. On
  `[x, f, e] = fminbnd(@(x) (x - 2).^2, 0, 5)` (x 2, f 0, e 1) each of these mutated outputs passes: f changed to 9e-8; the outputs
  named a, b, c; e as a logical 1x1 array; the line reported as quiet; x times 1 + 5e-8. On a bowl, o.iterations times 1 + 9e-8 passes.
- Got: `near` is numpy.allclose(rtol 1e-7, atol 1e-7, equal_nan) and nothing else: no name, no quiet flag, no class (logical or complex
  against double), sign of zero ignored, a 1x1 result broadcast against any shape, a struct compared by its first element only, a cell
  or handle by its type only. atol 1e-7 makes every value below 1e-7 equal (fval of fminsearch 4.7e-16, the f of fzero).
- Expected: README says "the same bits, or a value within 1e-7 after exp, sin or a power". Today 5 lines use it (out_test_solve.txt:
  "5 within 1e-07") and 0 in test_optim. The largest difference in those 5 is 2.6e-11 relative (146252 ULP, the van der Pol line of the
  doc session), so the allowance is 3800 times the largest difference seen. All 5 come from finding 2.
- Fix idea: fix finding 2 first; then the pass may go, or be kept per line (not sticky) and call `check` again with a slack in ULP, so
  that names, classes and shapes stay strict. Use a relative bound only.

### 181. test_stats: results below 2e-292 are checked to 1e-13 relative plus 1e-320, which hides a normpdf 22 ULP off

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (engine probe `probes/tm-1.alt`, exact value from mpmath in `probes/tm-stats-3.py`)
- Where: alisti/tests/test_stats.py:52-53 (test_distributions); engine alisti/src/stats.js normpdf (density, then / sigma)
- Repro: `normpdf(0.7816019616179057, 0.031513480799165855, 0.01953355418798802)`
- Got: 1.29756e-319 = 26263 * 2^-1074. The case is in stats.json and passes.
- Expected: 1.29865e-319 = 26285 * 2^-1074 (mpmath, 400 bits): 22 ULP, relative error 8e-4. The density is rounded to 513 units of
  2^-1074 and only then divided by sigma = 0.0195. README says normpdf is within 4 ULP "over the whole range". The branch
  `0 < abs(want) < 2^-969` (2e-292, far above the subnormals, which start at 2.2e-308) takes 44 cases (normpdf 21, normcdf 22, tcdf 1):
  they are checked to 1e-13 relative (450 ULP) plus 1e-320 absolute (2024 ULP of a subnormal). Without the branch the other 43 are
  within 2 ULP (normpdf, normcdf) and inside the tcdf bound.
- Fix idea: drop the branch, or keep only a bound in ULP for subnormal results; in normpdf divide by sigma before the product
  underflows (scale the exponent).

### 182. test_solve: the derivative of deval cannot fail at the default tolerance

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (mutated copies, `probes/tm-solve-4.py`)
- Where: alisti/tests/test_solve.py:192-204 (test_odes, second half)
- Repro: set yp to 0 at every point of every exact_deval case and apply the test's own bound.
- Got: 22 of the 24 default-tolerance cases still pass (0 of the 24 with RelTol 1e-8). The bound is 2000*tol = 2 (100 for
  -50 (y - t)), larger than the derivative itself in most problems.
- Expected: the largest error seen is 0.056 (ode23) and 0.033 (ode45) at tol 1e-3, 7e-7 at 1e-8: 0.0016 to 0.035 of the bound. y has
  40*tol and is at most 0.08 of it.
- Fix idea: bound yp by a multiple of tol times the size of the derivative of the problem, about 100 times tighter.

### 183. test_numbers: beta below 1e-300 passes with any value up to 1.01e-300, a negative one too

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (`probes/tm-numbers-2.py`)
- Where: alisti/tests/test_numbers.py:75-76 (test_beta_large)
- Repro: for an exact value below 1e-300 the test is `ok = js <= 1.01e-300`. A result of -1, -1e300, 0 or 1e-300 passes.
- Got: 55 of the 812 beta_large cases take this branch. 25 of them have an exact value that is a normal double (not 0, down to
  3.8e-306). There the engine is 0 ULP off in 17 and 5, 7, 15, 23, 26, 27 ULP off in others (inside the bound of the other branch),
  so nothing is wrong today, but nothing is checked either. "Subnormal" in the comment starts at 2.2e-308, not 1e-300.
- Fix idea: use the same relative bound down to 2.3e-308, and below it compare in ULP of the subnormal, and require js >= 0.

### 184. Tolerances far above the largest difference seen

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counts, `probes/tm-solve-3.py`, `tm-optim-2.py`, `tm-interp-1.py`)
- Where: test_solve.py:115 (polynomial integrals), 189 (exact_ode), 161-168 (bowls); test_optim.py:110, 131, 144; test_interp.py:84-86
- Repro: recompute each check and take the largest error over its bound.
- Got: polynomial integrals (250): bound 1e-11 (1 + sum abs(c) max(abs(a), abs(b), 1)^n), up to 1.2e-5 absolute; largest error 1.7e-5 of
  the bound (relative error at most 4.3e-14). ode45/ode23 exact_ode (168): bound 40*tol; seen 0.49 (ode45) and 2.84 (ode23) at 1e-3,
  6.58 at 1e-6, 4.12 at 1e-8. ode15s (66): bound 40*tol, seen 8.1; 150 linear: bound 1e-3 or 2e-2, seen 3.5e-5 and 2.0e-3.
  fminsearch bowls: bound 1e-2 with TolX 1e-4 or 1e-8; 188 of 189 are within 7.7e-5, 1 is at 0.0138 and is forgiven (up to 2 may be).
  spline/pchip: bound up to 1.5e-7 of the size (median 6.5e-12), seen 1.2e-13; SciPy is given 100 times the bound and uses 4e-5 of it.
  integral2 planes: 1e-9 (1 + q), seen 1.4e-6 of it. linprog value against HiGHS: 1e-7 (1 + max abs(x)), seen 5e-8 of it.
- Expected: a method one order worse would pass most of these. They are not the only check (the copy is bit for bit), but they are the
  only check of the method.
- Fix idea: set each bound a small factor above what is seen now (for the integrals of polynomials 1e-13 relative to the sum of the
  terms), and for ode45 against ode23 require the higher order to show (error ratio between two tolerances).

### 185. test_optim: the curve fits are checked from one side only

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reading and `probes/tm-optim-2.py`)
- Where: alisti/tests/test_optim.py:250-255 (test_fits, rows "curve"; "bounded" at 243-249)
- Repro: the test is `s["n"] > 2 min(ref.cost, far.cost) (1 + 1e-6) + 1e-12` -> bad. p is not looked at and n is not recomputed from p.
- Got: a resnorm of 0, or any value below SciPy's, passes for all 250 cases. Today n equals SciPy's within 6.5e-13 and equals the sum of
  squares at p within 2.3e-16.
- Expected: abs(n - sum((model(p) - y)^2)) small, and n not below SciPy's by more than rounding.
- Fix idea: add both lines. Same for "bounded": 20 of 250 are skipped where a lower bound equals the upper one; there p must equal it.

### 186. Random cases that are checked only against the step copy, where an exact answer is one line away

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counts)
- Where: alisti/tests/solve.test.js:76, 79 and 105, 107; test_solve.py has no method for them
- Repro: count the cases by fn and look for the fn in test_solve.py.
- Got: fminbnd on 250 random polynomials is recorded under fn "session" and only test_lines reads it: fminbnd has 8 + 2 independent
  cases in all. The 250 random linear systems for ode45/ode23 (A*y + [t; 1], also with vector AbsTol and MaxStep) and the 200 "dense"
  ones with deval are copy only, while test_optim.py:137-146 checks the same kind of system for ode15s with expm. The 200 "array"
  integrals of cubic matrices ('ArrayValued') are copy only; their exact integral is a polynomial. ode45 and ode23 never get more than
  2 equations.
- Expected: each solver checked against the true answer on its random cases, as ode15s and integral2 are.
- Fix idea: test_minimums: minimum of each polynomial on [a, b] from numpy.roots of the derivative and the ends; test_odes: expm as in
  test_optim; test_integrals: exact integral of P*[x^3; x^2; x; 1]. Add a 3 to 5 equation system.

### 187. test_fuzzy: the loose pass skips the kind, the line spec and the names; its count in the report is not what happened

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (mutated copies, `probes/tm-fuzzy-2.py`; counts `tm-fuzzy-1.py`)
- Where: alisti/tests/test_fuzzy.py:50-80 (near, agrees), 108-123 (test_lines)
- Repro: in a session after a gaussmf line, change `draw.kind` to WRONGKIND and every `spec` of `gensurf(fis)`: agrees() returns None
  (passes). Change the name in `x = plotmf(fis, 'input', 2, 3)` to WRONGNAME: passes. (A changed figure label fails, as it should.)
- Got: for a plot the loose pass compares only the arrays of the series and the figure; for a value it ignores the name set. "curved" is
  sticky for the whole session. The report says "4249 after gaussmf and the like within 1e-12": that is the number of lines in that
  state (1790 of them value lines). The number that needed the allowance is 0: every line of fuzzy.json passes the strict check today.
  4 of the 5 value lines of plotmf and 3 of the 6 of gensurf run in that state.
- Expected: bit for bit is possible today; if a browser differs, only the numbers may differ.
- Fix idea: count the lines that used the allowance (as test_solve does); pass a slack in ULP to `check` instead of a second compare.

### 188. test_fuzzy: 8407 of 13081 lines are recorded as 'ok' with no value

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (count)
- Where: alisti/tests/fuzzy.test.js:13-20 (session), test_fuzzy.py:66-67
- Repro: count the outputs equal to "ok": 8323 in the 500 random systems, 69 by hand, 15 in the doc sessions.
- Got: a quiet line is checked only as "the reference did not fail either". In the random systems the later line `f` shows the whole
  struct, so the state is compared once, strictly. In the by-hand sessions a change such as `fis.Rules(1).Weight = 2;`,
  `h = addInput(fis);` or `g = addRule(fis, {...});` is seen only through one field or one evalfis after it.
- Expected: the variables at the end of each session compared, as test_program does.
- Fix idea: record the workspace at the end of a session (`ws.list()`) and compare it with the names of the oracle.

### 189. Branches of the six files that no case reaches

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (error codes and flags counted over the six json, `probes/tm-codes2.py`, `tm-optim-1.py`, `tm-optim-3.py`)
- Where: solve.js (odesteps, big x2), numeric.js fzero (-6), optim.js (odesteps, big, fitnan, simplex flag 0, stuck > 30, least flag 0 for
  lsqcurvefit), interp.js (big in interp2), fuzzy.js (lines9)
- Repro: count each error code and each exit flag.
- Got: never produced: odesteps (ode45, ode23, ode15s), big (ode45/ode23 output and mesh, ode15s, interp2 grid), fitnan, lines9;
  fzero flag -6 (the probe `[x, f, e, o] = fzero(@(x) atan(x) + 5, 1)` gives -6 after 4120 calls, so it is reachable); linprog flag 0
  (`optimset('MaxIter', 1)` still ends with flag 1) and with it the "Stopped at MaxIter" message; lsqcurvefit flag 0. No random linprog or
  quadprog case passes 19 iterations (the two cycling examples of the battery end in 2 and 4), so Bland's rule (`stuck > 30`) and the
  cap `iter < 20 (n + rows)` of quadprog never act. Seen once or twice only: odetol (2 in solve, 1 in optim), stiffout 1, quadprog -6 1,
  quadprog 0 1, fzero -5 2, interpfew 1, histrange 1, sigmazero 1.
- Expected: one case for each exit the code has.
- Fix idea: a degenerate LP with a low MaxIter, fzero of a function with no root, an ode with MaxStep 1e-7 over a long span (odesteps),
  plotmf of a variable with 10 sets, a lsqcurvefit with MaxIter 1.

### 190. Random fzero cases: 40 in 100 are the same error, 18 intervals reach a root

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (`probes/tm-solve-2.py`)
- Where: alisti/tests/solve.test.js:106 (zeros), test_solve.py:131-141
- Repro: count the outcomes of the 200 "zeros" cases.
- Got: 80 fzerosign errors (80 of the 98 interval starts have no change of sign), 19 flag -3, 101 flag 1 (83 from a point, 18 from an
  interval). Only the 101 are checked against the polynomial; the test skips the rest with `continue`. The check also passes
  whenever the reported abs(f) is at most 1e-13, whatever x is. Distance to the true root is at most 9e-7 relative with TolX 1e-6.
- Expected: most interval cases with a root inside.
- Fix idea: draw the interval around a root of the polynomial (or shift the constant so the ends differ in sign); check f from the
  polynomial at x, not from the output.

### 191. Distribution lines pass at 256 ULP

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (`probes/tm-stats-3.py`)
- Where: alisti/tests/test_engine.py:35, 74 (DISTRIBUTION_ULPS), used by test_stats.py:62-74
- Repro: every line that calls normpdf, normcdf, norminv, tcdf, binopdf or poisspdf through the engine is compared with a slack of 256
  ULP: 69 value lines. Array arguments, broadcasting, the default mu and sigma, 'upper' as text and the special values exist only there.
- Got: the largest difference in those 69 lines is 14 ULP (`tcdf(-1e200, 0.5)`), then 2. The single-value limits are 4, 4, 3 and the
  growing ones.
- Expected: the limits of test_stats.LIMITS, per element.
- Fix idea: in test_stats.test_lines compare the elements with LIMITS and GROWS, not with the general 256.

### 192. interp: most interp1 lines are two errors, and half of the interp2 values are the NaN outside

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (`probes/tm-interp-1.py`)
- Where: alisti/tests/interp.test.js:43-45, 49-64; test_interp.py:90-101
- Repro: count the interp1 lines by method and third value, and the NaN in the checked interp2 values.
- Got: 750 of the 5767 interp1 lines call 'cubic', which is the error "method" every time, and 500 call next/previous with 'extrap', the
  error "extrap": 1250 lines for two branches. In test_tables 509 of the 902 values compared with SciPy are NaN (query outside the
  grid); 393 are numbers. The lines g, h (meshgrid forms and the row/column grid) and all 'nearest' tables go only to the copy.
- Expected: queries mostly inside the grid; the grid forms compared with the same SciPy values (g and h hold the grid of q and p).
- Fix idea: one 'cubic' line by hand; draw q and p inside the grid 5 times in 6; check g and h against RegularGridInterpolator on the
  meshgrid, and 'nearest' against it with method='nearest' away from ties.

### 193. Inputs the generators can never produce (seed 20261211 is fixed, so the same cases run every time)

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reading)
- Where: the six *.test.js
- Got: - solve: ode45/ode23 random systems always go forward from 0, with 2 points of time, 2 equations and real values; fminbnd and fzero
    only see polynomials of degree up to 6 and 4 with coefficients in quarters; integral limits within 8 of 0; root3 never gets a
    subnormal, Inf or NaN.
  - optim: linprog and quadprog at most 5 variables, 7 rows, whole coefficients up to 5 (degenerate and tied pivots are common, large
    ones never); H is always R'*R; fsolve systems always have the root c; lsqcurvefit at most 9 points.
  - interp: at most 15 points, gaps from 0.05 to 3, values up to 1000, no repeated or unsorted x for spline and pchip, no NaN query in the
    curves, tables at most 5 by 5.
  - stats: single-value distributions never get NaN, Inf, sigma <= 0, p outside [0, 1] or a k that is not whole; norminv never gets a mu
    or sigma; random arrays never hold Inf and at most 300 values.
  - numbers: nothing notable (edges, the ends of each formula and the whole domain are drawn).
  - fuzzy: every variable has the range [0 10], inputs stay inside it, at most 3 inputs, 2 outputs, 3 sets and 10 rules; weights in
    [0, 1]; set parameters are always sorted, so the error branches of the sets run only in the by-hand lists.
- Fix idea: a second seed per run (kept in the json) or a nightly run with a random seed; add the kinds above to each generator.
**Not covered (Part M)**
- I did not run the oracle over stats, numbers or interp lines to count what the 2 ULP slack of `check` (for lines with sind, norm, exp)
  lets through; only solve, optim and fuzzy loose passes were measured.
- fuzzy_ref.infer and solve_ref/optim_ref were read as far as needed to class them (copy / re-statement), not line by line against the
  JavaScript.
- Which internal branches of ode45/ode23/ode15s step control (second failure, order change, hmin floor) run was not measured: it needs
  an instrumented engine.

### 194. The text and identifier of an error from a script are not compared when nothing catches it

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_language.py:39-60, alisti/tests/test_engine.py:62, alisti/tests/harness.js:169 (the error of a script is recorded as code and line only), alisti/tests/test_program.py compare
- Repro: probe above on language.json (the 19 session lines that give `user`, such as `error('%d items', 3)` with text "WRONG"), and `tests-rules-lang-count.py`.
- Got: 19 session lines and 57 of 498 programs end with the error `user`; for the lines the text is in the json and ignored, for the programs it is not recorded at all. The header of test_language.py says "an error of the script has the same text and identifier". They are compared only where a catch shows them: 55 statements with `.message`, 7 with `.identifier`, 4 that show the exception, of 4542 statements.
- Expected: `error('shop:price', 'costs %.2f', 2.5)` alone on a line is the main use; its message and identifier should be checked.
- Fix idea: record `e.identifier` and `e.text` for a `user` error in harness.js and compare them with `UserError.identifier/message`.

### 195. language.message with the page's table of error texts has no case

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read and counted: no battery or test sets `Alisti.language.texts.errors`; only assets/js/pages/alisti-worker.js:113 does)
- Where: alisti/src/language.js:37-45 (message), :47 (caught); alisti/tests/language_ref.py:47-52
- Repro: `grep -rn "texts.errors" alisti/tests assets/js/pages`
- Got: in every battery `texts.errors` is null, so `err.message` of an Alisti error is its code, and the reference returns the code too. The branch the page runs (the text of the code, `{text}`, `{col}`, `{count}`, the keys `arity<count>` and `outputs<count>`, the fall back to `outputs_n` and `internal`) has 0 cases.
- Expected: one battery that sets a small table and checks `err.message` after a catch, with a code that has `{text}`, one with `{col}`, arity and outputs with and without their own count, and a code missing from the table.
- Fix idea: add it to language.test.js with the real `_data` table or a fixed one, and write `caught` in the reference from the table.

### 196. The check of regexp that does not follow the code covers match texts of 516 expressions, 324 of which match nothing

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted, `tests-rules-pattern-count.py`)
- Where: alisti/tests/test_pattern.py:55-72 (test_direct)
- Got: of the 2500 random cases, 1608 are skipped for having an option, 272 for an error, 65 for `\<` or `\>`, 39 for `$`; 516 reach the compare, and in 324 of them the expression matches nothing in the text (192 cases with a match). Only the output `m` (match) is compared: tokens, names, split, start, end, tokenExtents, 'once', 'ignorecase', 'emptymatch', 'lineanchors', 'dotexceptnewline' and all of regexprep rest on pattern_ref alone. Among the 516: 52 have a lookahead, 49 a lookbehind, 48 a named token, 10 a backreference. The test has no minimum count.
- Expected: the claim "Regular expressions go through ... another engine than the browser's RegExp" holds for the engine, but pattern_ref.Parser repeats translate()'s rules, so a rule wrong in both passes.
- Fix idea: in test_direct compare start, end, tokens and split too (Python's `re` gives them), map 'once', 'ignorecase', 'lineanchors' (`re.M` on `\n` only) and 'dotexceptnewline' to flags instead of skipping, make the random texts longer so more than 37% match, assert a minimum of matches.

### 197. regexp: inputs the battery never has, where the engine and the reference disagree or the reference stops

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/pattern.test.js:89-103 (letters, expression), alisti/tests/pattern_ref.py:263 (re.IGNORECASE), :204-206 (lookbehind passed to re as it is); alisti/src/pattern.js:201 (flag i)
- Repro: `python3 .preview/review/probe.py .preview/review/probes/tests-rules-1.js` and `cd alisti/tests && python -B ../../.preview/review/probes/tests-rules-ref-lines.py`
- Got: `regexp(char(8490), 'k', 'match', 'ignorecase')`: Alisti gives {} (no match), the reference gives {char(8490)}. `regexp(char(383), 's', 'match', 'ignorecase')`: the same split. `regexpi(char([75 8490 107]), '[a-z]+', 'match')`: Alisti gives two matches (K, k), the reference one of three letters. `regexp('aab', '(?<=a+)b', 'match')`: Alisti gives {'b'}, the reference raises Python's `PatternError: look-behind requires fixed-width pattern`. The battery cannot reach these: its subjects come from "aabb1_ -\\n", "A b\\na\\tAB" and the like, lookbehind is always `(?<=a)` or `(?<!a)`, 22 lines of 19,819 hold a letter outside ASCII (all "é") and 0 hold a surrogate pair.
- Expected: which side is right for the Kelvin sign is unverified vs MATLAB (ICU folds it to k, so MATLAB probably matches it; then Alisti is wrong). For the lookbehind the reference cannot be one.
- Fix idea: add subjects with accents, ß, ſ, the Kelvin sign and a surrogate pair, with and without ignorecase; add lookbehind with `+` and `{1,2}`, and either refuse it in both or check it with the third-party `regex` module. Decide and document what ignorecase does outside ASCII.

### 198. Functions whose only check is a step copy of the JavaScript

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read side by side)
- Where: alisti/tests/language_ref.py (all), alisti/tests/pattern_ref.py:421-505 (sscanf), alisti/tests/plots_ref.py:138-213 (fplot), alisti/tests/sets_ref.py:306-342 (randi, square), alisti/tests/layout_ref.py (all but tidy/shares), alisti/tests/session_ref.py (safe, sound, check)
- Got: (a) language: error, warning, MException, throw, rethrow, assert, nargin, nargout, narginchk, feval, func2str, str2func, tic, toc: 193 session lines and 498 programs, no other check. (b) sscanf: same regexes and loop; 3 doc lines beside it; its own decisions (scandot, scancut, scanbig, what `%d` does on 2.5) are in both. (c) fplot: same steps; test_curves reaches 30 of 96 single-function lines, the 14 two-function lines and the `room` field none. (d) randi: the formula on `RandomState.random_sample`. (e) magic: the same three methods; test_magic checks sums only. (f) layout place, show, hide, drop, swap, resize, preset, tile, clean: the header says "a second implementation"; it is the same functions in the same order with the same branches, and only the sizes go another way (fractions). The rules of test_layout (`broken`, `kept`, test_tiles) are independent, but they do not say where a panel goes, which tab is in front, what sizes a split gets, or what `hidden` keeps. (g) session safe, sound, check: the header says "written from its rules and not from its code"; the constants, the four regexes and the order of the checks are the same text, so a sign that should not be in SAFE, a key that should not be in TEXT or a wrong limit is in both. test_safe and test_taken add one independent property (11 unsafe signs never in a word). (h) the refusal rules of regexp (finding 5). (i) plots patch, xticks, yticks, xticklabels, yticklabels, xscale, yscale, zscale, yyaxis and sets isvector, isrow, iscolumn, isscalar, ismatrix: thin copies, low risk.
- Expected: brief: a reference that copies the JavaScript step by step proves only that two copies agree.
- Fix idea: per function, a few values written by hand from MATLAB's documentation (language: the documented texts of error/warning/assert; sscanf: more doc examples per conversion; magic(3), magic(4) literal); for layout a table of small states with the expected state written out; for session a list of hostile inputs with the expected error written out, not computed.

### 199. test_arithmetic checks 217 of 1438 lines; division, powers, 64 bits and integer-with-double rest on types_ref alone

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted, `tests-rules-indep-count.py`, `tests-rules-types-64.py`)
- Where: alisti/tests/test_types.py:95-112
- Got: the pattern takes only `kind(a) op kind(b)` with op in + - .* and kind of 8 to 32 bits: + 60, - 73, .* 84 lines. Not reached: ./ 216 lines of 8 to 32 bits (the rounding of the quotient, halves away from 0), .^ 97, every line with a double on one side (the other half of the lines), 64 bits 318 lines (82 with a result past 2^53 that is not a limit, 184 at a limit), single 160. Also only by types_ref: 'whole' 597 values (idivide 88, bitshift 207, bitor 56, bitxor 48, bitand 33, mod 46, rem 40, max 44, min 35), 'reduce' 532, 'compare' 360, 'recast' 360, 'ranges' 96, 'bytes' 152, 'long' 90, 'products' 40. types_ref computes with Python fractions, not with the steps of the JS, so it is a fair reference; there is just no second one. The generator sends most results to a limit: 593 of 960 integer results of 8 to 32 bits and 184 of 318 of 64 bits hold a limit, so arithmetic inside the range is the smaller part.
- Expected: the header promises "checks that do not follow the steps of the code: NumPy's integers and float32 on the values of each line".
- Fix idea: widen the pattern (a double on one side, ./ with `np.floor_divide` and the half rule on exact integers, 64 bits with Python ints straight from the texts); draw more operands from the middle of the range.

### 200. Branches of the code with 0 cases

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted over the json; `grep -l singlecmp alisti/tests/*.json` gives nothing; the probe shows `single(0.1) == 0.1` and `isequal(single(0.1), 0.1)` do give singlecmp in both)
- Where: alisti/src/types.js:221 (singlecmp in comparer, also reached by isequal), alisti/src/language.js:119 (narginchk, code integer), alisti/src/layout.js:401 (where), alisti/src/layout.js:366-389 (the four `slice(0, MAX_TABS)`), alisti/src/pattern.js:256 (WORDS matchcase, noemptymatch, dotall, stringanchors, literalspacing), alisti/src/pattern.js:383 (`%e`)
- Got: singlecmp: 0 cases in all 37 json files, though it is one of Alisti's own decisions ("there is an error and not a guess"); the 'compare' generator draws three random values against one, so a single never meets the double it rounds from. narginchk(1.5, 2): 0. layout.where: 0 (the page uses it in 3 places). A layout list longer than 64: 0 of 909 clean cases. Five of the eleven option words of regexp: 0 lines. `%e` in sscanf: 0 lines.
- Expected: every branch with at least one case.
- Fix idea: add fixed lines: `single(0.1) == 0.1`, `single(0.5) == 0.5`, `isequal(single(0.1), 0.1)`, `single([0.1 0.5]) < 0.1`; a function with `narginchk(1.5, 2)`; `where` in the runs; one clean case with 70 tabs, 70 kids, 70 hidden and 70 mates; one line per option word.
(R-10, "24 of 34 test methods pass with no cases", is the same as G-3 above and was folded into it.)

### 201. test_layout takes true for 1 and false for 0

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced)
- Where: alisti/tests/test_layout.py:82, :96 (`==` on what json.loads gives)
- Repro: `cd alisti/tests && python -B ../../.preview/review/probes/tests-rules-layout-bool.py`
- Got: 1078 recorded states of clean, preset and tile with `at: 0` changed to `false`, `at: 1` to `true` and `plots: true` to `1`: all 1078 still equal the reference and hold the rules of `broken`. test_session has `same()` for this; test_layout does not use it. The same holds for the fields of a plot series that are not arrays in test_engine.check (`g[k] != want`: push 1 against true, from 0 against -0).
- Expected: the state is saved as JSON and read by other code; its types are part of it.
- Fix idea: compare with a helper like test_session.same (bool apart from numbers, int apart from float where it matters).

### 202. check never meets a key that reaches the prototype, and other attacks have 1 to 6 cases

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted, `tests-rules-ls-count.py`, `tests-rules-session-marks.py`)
- Where: alisti/tests/session.test.js:164-176 (CHANGES), alisti/tests/test_session.py:125-136
- Got: the 41 changes of a plot are drawn with a fixed seed; the two with `__proto__` and `constructor` are never drawn: 0 of 910 check cases hold either key (sound alone has 19 with `__proto__`). Other single changes have few cases: `cols: 51` 1, `n: 1000` 1, `n: 1.5` 1, a CSS break in sgtitleStyle 1, `{$: 'NaN'}` as axes 2, a closing script tag in a title 3, rows 51 3. test_check asserts 10 cases per error code, not per attack. The limits of size are 4 cases compared by `ok` only, not by the code (test_limits). Depth: 4 sound cases past 16 levels, none through check. No check case is over 100 kB, none has a surrogate pair (so `units()` against a count of letters never matters), and check has no limit for the whole session.
- Expected: each rejected form at least once, by its error code, through check.
- Fix idea: loop over every entry of each list once (as BAD_PARTS could be for sound) before the random part; record the error code in the limit cases; add names and texts with an emoji at 100 and 101 UTF-16 units.

### 203. Independent checks of sets leave out NaN, 'rows', texts, complex, 'stable' order and the places

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted, `tests-rules-indep-count.py`)
- Where: alisti/tests/test_sets.py:56-103
- Got: test_numpy_sets: 315 of 368 'sets' cases (53 skipped for a NaN in A or B; 211 of the 315 have an empty A or B, since 3 of 7 shapes are empty); it checks C and the logical output of ismember, not the places. test_places checks that the values at the places are the same multiset as C: an ia that points to a later equal value passes. 'rows' (200 cases, 1400 lines), texts (150), complex (60) and the order of 'stable' (132 cases) have only sets_ref. sortrows: 198 of 250 cases (52 skipped for NaN), lines 2 and 3 only; 'descend', the direction after columns (500 lines) and the index output are not in it. accumarray, sub2ind, ind2sub, flip, rot90, nnz, eps: one NumPy reference, no second check; `[a, b] = ind2sub(size, sub2ind(size, i, j))` is in the battery (150 cases) and nothing asserts that a, b equal i, j.
- Expected: header of test_sets.py points 2 and 3.
- Fix idea: with NaN use `np.unique(..., equal_nan=False)`; for 'rows' `np.unique(axis=0)` and Python sets of tuples; check ia against `list.index`; assert the round trip of sub2ind/ind2sub; compare 'descend' with `sorted(reverse=True)`.

### 204. fplot: x and y pass 2 ULP off also where the curve is exact; test_curves and test_boxes skip two thirds and one third

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: PLAUSIBLE (read; the counts are measured)
- Where: alisti/tests/test_engine.py (check, draw: `INEXACT_ULPS if x["kind"] in ("polarplot", "fplot") and k in "xy"`); alisti/tests/test_plots.py:83, :126
- Got: for fplot of one function x is a linspace and midpoints, exact in both, and y is exact for `x`, `3 + 0 * x`, `abs(x)`, `floor(x)`, `sign(x)`, `max(x, 1)`; all 110 fplot value lines of 'curves' and 'pairs' get 2 ULP on both. test_curves: 30 lines compared, 66 skipped (`name not in fns or "1e3]" in text`), with 1e-10 and 1% of the span. test_boxes: 134 compared, 66 skipped (groups), 1e-12. test_stacks: isclose with atol 1e-9. These three are looser than test_lines, which is fine for a second check, but their skips are large.
- Expected: x exact for one function; a NumPy function for each of the 25 curves.
- Fix idea: limit by the functions in the handle, as for other lines; add the 15 missing curves to `fns`; group the boxes in the test with a dict.

### 205. oracle.functions_in skips the first value of every row of a matrix (for the reviewer of oracle.py)

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced: `functions_in(tree("g = [isvector(A) isrow(A)]"))` gives {'isrow'}; the row is a tuple of nodes and its first node is read as the tag)
- Where: alisti/tests/oracle.py:843-853
- Got: a function called in the first place of a row of `[ ]` is not seen. Here it only makes the limit 0 where 2 ULP was meant (stricter), and a distribution or an angle function there would not widen the limit. Noted because every limit in finding 1 comes from this function.
- Fix idea: walk every item when node[0] is a tuple.

### 206. Inputs the generators can never produce (the seed is fixed: harness.js:76)

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read and counted)
- Where: alisti/tests/*.test.js of the seven areas
- Got: pattern: letters outside "aabb1_ -\\n,;" in random text; any surrogate pair; expressions longer than 2 alternatives of 4 pieces; lookbehind of variable width; `\x`, `\o`, sets with ranges other than `[a-b1]` in the random part; regexprep with a cell of expressions in the random part; sscanf formats other than %f %d %g in the random part. sets: values that differ by 1 ULP; more than 12 values; 3 of 7 shapes are empty (so 211 of 315 NumPy-checked set cases have an empty side); texts outside 7 words; randi spans over 2^41. language: random programs use 6 kinds of error and never a function, a while, a switch, nargin or varargout; lines are a fixed list of 193. types: `single(-0)` in 'convert' (0 values); a single compared with the double it rounds from (singlecmp); arrays over 6 values except 'long'; mixed integer classes in the random arithmetic (only in the fixed 'session' part). plots: pie with more than 9 slices in the random part; boxplot labels in the random part; fplot handles outside the 25 curves. layout: lists over 64; keys of the prototype; path items that are text; NaN and Infinity (JSON drops them); a start state that breaks the rules for any function but clean. session: surrogate pairs; `__proto__` in check (never drawn); a session larger than 100 kB except the 4 limit cases; typed arrays of other kinds than 8 (Uint8ClampedArray, Float16Array); NaN with another bit pattern (harness maps every NaN to one).
- Fix idea: a second seed in CI now and then (the references are computed, not stored, so a new seed costs nothing but time), and the fixed additions named in findings 6, 9 and 12.
**Not covered (Part R)**
- common.py, harness.js, run_js.py, oracle.py, printf.py, audit.py: used, not reviewed (finding 17 is a side note for their reviewer).
- The parts of oracle.py that are the reference for scatter3, sgtitle, title/text options, bar options (they are in plots.json but not in plots_ref.py): only counted, not read.
- The elided middle of types.js (lanesOf, reduced, running): not read line by line.
- MATLAB's own behaviour for the non-ASCII and lookbehind cases of finding 6: unverified vs MATLAB.

### 207. `for k = (1:N)` with N over 1 000 000: the engine stops with `big`, the oracle runs the loop

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (reproduced; probe oracle-1.alt)
- Where: alisti/tests/oracle.py:5014 (loop_values; the tree has lost the parentheses in `_unparen`); alisti/src/engine.js:1305 (`tree.type === 'range' && !tree.paren`)
- Repro: program `for j = (1:1000001), end` then `j`
- Got: engine: error `big`. Oracle: no error, `j = 1000001`. Without parentheses (`for j = 1:1000001, end`) both run.
- Expected: one answer. MATLAB runs both forms. The battery has no `for` over a parenthesized range past MAX, so the two never met. Smaller parenthesized ranges agree (`for j = (1:3)` gives the same in both).
- Fix idea: decide the rule (simplest: drop `!tree.paren` in engine.js so `(a:b)` also steps one value at a time, as MATLAB runs it), make the other side match and add the case to program.test.js.

### 208. The reference crashes (Python ValueError) where the engine draws a contour with no levels

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (oracle: `ValueError: math domain error`; engine probe oracle-1.alt: draws, `levels: []`, no error)
- Where: alisti/tests/oracle.py:3940 (`_round_step`: `math.log10(raw)` with raw 0); alisti/src/figure.js:38-69 (roundStep/axis), alisti/src/engine.js:2112-2132 (levelsOf)
- Repro: `contour([0 5e-324; 0 5e-324])`
- Got: oracle: uncaught ValueError (span / count underflows to 0, log10(0)). Engine: a contour with an empty list of levels and no message (JS `Math.log10(0)` is -Infinity, the step becomes 0 or NaN and the loop adds nothing).
- Expected: the same outcome in both, and a defined one: either levels or an error. The case cannot be put in the battery today because the reference dies. The same `_round_step` serves every axis (`axis_ticks`), so a plot whose span divided by the tick count underflows hits the same line.
- Fix idea: guard a zero or subnormal step in roundStep (figure.js) and in `_round_step`, then add a subnormal-range case for contour and for plot axes.

### 209. The "third opinion" of Python's parser covers a quarter of the trees and none of MATLAB's own constructs

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (counted on syntax.json with a script)
- Where: alisti/tests/oracle.py:728-800 (python_tree); alisti/tests/test_syntax.py:82-99 (test_reference_is_python)
- Repro: for every parse case, count `oracle.python_tree(text) is not None` and the node kinds reached.
- Got: 3776 parse cases, 1971 valid trees, 488 confirmed by Python's ast (25%). The ast check reaches only `+ - * / ^ .* ./ .^`, unary plus and minus, numbers, names, calls and one-row matrices. It never reaches comparisons (`< <= == > >= ~=`), `& | && ||`, `~`, ranges, transpose (`'` and `.'`), `\`, cells, index chains (`() {} . .()`), a lone `:`, handles and anonymous functions, assignments (set, setindex, setget, multi), `;` (quiet), char and string, matrices with rows. There are no hand-written expected trees in test_syntax.py (only ERRORS: hand cases for error code and column).
- Expected: for the other 75% the only check is syntax.js against oracle.py's `_Parser`, one author, one grammar. A shared precedence mistake (for example unary minus against `^`, `~` against `==`, `:` against `+`, `&` against `|`, transpose against `^`) would pass.
- Fix idea: add a table of hand-written trees (text → `show` text) for each construct the ast cannot reach, with the precedence pairs above, written from MATLAB's documented operator precedence.

### 210. Error codes and their order agree by construction

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read side by side)
- Where: alisti/tests/oracle.py:3337-3388 (arguments_of ↔ engine.js valuesOf 991-1039), 2035-2197 (index/_pick/assign/_place ↔ engine.js pick/assign/place), 1438-1564 (put/assign_box/keep ↔ engine.js 353-465), 1592-1708 (cell_call ↔ cell.js), 4968-5039 (condition/single/matches/loop_values ↔ engine.js 1259-1319), 4814-4959 (program ↔ program.js parse)
- Repro: compare arguments_of with valuesOf: the same tables (TEXT_FIRST, STR_FIRST, COMPLEX_OK, BOX_FIRST...), the same sequence arity → fnop → refuse → complex → realonly → strop → text.
- Got: for a wrong call the test proves that the engine gives the code its own author wrote twice. NumPy raises nothing that is compared: no `except` maps a NumPy exception to these codes. Which of two errors wins (for example a wrong count against a wrong kind of argument) and whether a case is an error at all have no outside source. Findings 1, 12 and 13 are examples that pass for this reason.
- Expected: the README sentence "checked against NumPy" holds for values, not for which inputs are refused. No wrong code was found in the cases tried.
- Fix idea: say so in README ("errors are checked against a second copy of the rules"), and keep a short hand-written table of text → code for the documented differences from MATLAB, as test_syntax.py's ERRORS does for syntax.

### 211. Plot helpers with no outside reference

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read side by side)
- Where: alisti/tests/oracle.py:3937-3969 (axis_ticks/_round_step ↔ figure.js roundStep/axis 38-69), 3972-3995 (levels_of ↔ engine.js levelsOf 2112-2132), 4194-4254 (quiver_of ↔ quiverOf 2138-2197), 4257-4311 (errorbars_of), 1299-1307 (map_now ↔ figure.js colormap, `floor(v * 255 + 0.5)`), 2982-3008 (_gray/_hot/_jet/_cool ↔ figure.js maps 196-213)
- Repro: compare the formulas: `n = floor(3m/8)` for hot, `n = ceil(m/4)` and the same trapezoid for jet, the automatic scale of quiver, 1/2/5 steps for ticks and levels.
- Got: the same formula in both, step by step. The colormap values of MATLAB (`hot(8)`, `jet(8)`), its quiver scale and its automatic contour levels are not stored anywhere.
- Expected: at least a few literal rows (`jet(4)`, `hot(8)`, `gray(3)`, `cool(3)`) written from MATLAB's documentation, and a literal expected arrow for one quiver case. Tick positions are Alisti's own choice and need none.
- Fix idea: add literal cases to test_figure.py. Mark in README which plot numbers are Alisti's own (ticks, automatic levels, arrow scale).

### 212. MATLAB's layer of sprintf, num2str and str2double is one reading of the documentation written twice

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read side by side)
- Where: alisti/tests/printf.py:63-221, 224-365; alisti/src/text.js:161-452; alisti/tests/test_text.py
- Repro: compare SPEC/CODE regexes, ESCAPES, `fits`, the recycling loop, `num2str_rows`, and the str2double regular expression with text.js: the same expressions, the same branches.
- Got: test_text.py and the engine tests compare text.js with printf.py only. Digits are independent (Python `%` against BigInt code); rules are not. Findings 3, 8 and 9 passed for this reason.
- Expected: a small table of literal outputs written from MATLAB's documentation of sprintf, num2str and str2double (the documented examples), compared with both.
- Fix idea: add that table to test_text.py; it also serves finding 6.

### 213. The count of `a:s:b` has no outside check, and the last value can pass the stop

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (oracle and engine, probe oracle-2.alt)
- Where: alisti/tests/oracle.py:1279 and 5024 (`floor(q * (1 + 2**-50)) + 1`); alisti/src/matrix.js:534; alisti/tests/test_matrix.py:149-170 (test_colon takes n from oracle.colon itself)
- Repro: `x = 0:(3 - 2*eps)`; `x(end) > 3 - 2*eps`; `numel(1:(0.3/0.1))`
- Got: both: `x = [0 1 2 3]`, `true` (the last value is above the stop), and 3.
- Expected: README 103 says "a:s:b has MATLAB's count". The rule with 2^-50 is Alisti's own; whether MATLAB gives 4 values for `0:(3 - 2*eps)` is unverified vs MATLAB. numpy.arange gives 3 there (ceil((stop - start) / step)). test_colon checks the values against numpy.arange cut at the oracle's own n, so n is never compared with anything.
- Fix idea: hand-written counts for a few edge cases (0:0.1:0.3 is 4, 0:0.1:(0.3 - 1e-16), 0:(3 - 2*eps), 1:(0.3/0.1)) after checking them on MATLAB or Octave by hand; say in README that the count allows about 4 ULP of the quotient.

### 214. Tokenizer tables and the statement splitter exist three times, all from one source

- Priority: P3. Kind: weak or missing test. Found by: reviewer of the tests.
- Status: CONFIRMED (read side by side)
- Where: alisti/tests/oracle.py:264-481 (tokens, `_starts_value`), 4789-4811 (statements); alisti/src/syntax.js (tokenize, startsValue, statements); alisti/tests/test_syntax.py:62-65 (test_tokenize), 112-135 (test_statements: `split` is the same loop again)
- Repro: compare `_starts_value`/ENDS_VALUE/REACHES with syntax.js startsValue, and `split` in test_statements with oracle.statements and syntax.js statements.
- Got: the rule that decides whether a space inside `[ ]` separates two values (`[1 -2]` against `[1 - 2]`, `[a' b']`, `[x (1)]`) is the same table in each copy. No literal expected token list or statement list exists.
- Expected: literal cases for the space rule inside `[ ]` and `{ }`, written from MATLAB's documented behavior.
- Fix idea: a hand table in test_syntax.py: text → token kinds, for about 20 lines with spaces, signs, transposes and quotes inside brackets.
**Functions whose reference is a transcription of the JS (no NumPy call or exact value behind it) (Part O)**
- Documented ones: `dot2`/`matmul` (1219, 1242; checked against the exact sum), `colon` values (1267; checked against numpy.arange), `cov`/`corrcoef` sums (2772-2858; AUDIT lists the differences from numpy.cov).
- Not documented as such: `arguments_of` (3341 ↔ engine.js valuesOf 991); `subscript`, `_pick`, `assign`, `_place` rules and codes (1334, 2048, 2074, 2112 ↔ engine.js 244-348, 466-543); `reach`, `put`, `assign_box`, `keep` (1438-1564 ↔ engine.js 353-465); `size_args` (1310 ↔ sizeArgs 547); `cell_call` rules (1592 ↔ cell.js); `condition`, `single`, `matches`, `loop_values` with the count of a range (4968-5039 ↔ engine.js 1259-1319, matrix.js steps 530); `statements` (4789 ↔ syntax.js); `program` (4814 ↔ program.js parse, same KEYWORD and HEADER regexes); tokenizer tables and `_starts_value` (268, 391 ↔ syntax.js); `show` (803); `axis_ticks`/`_round_step` (3937-3969 ↔ figure.js 38-69); `levels_of` (3972 ↔ levelsOf 2112); `quiver_of` (4194 ↔ quiverOf 2138); `errorbars_of` (4257 ↔ errorbarsOf 2201); `map_now` (1299 ↔ figure.js colormap); `_gray`, `_hot`, `_jet`, `_cool` (2982-3008 ↔ figure.js maps 196-213); `color_of`, `line_spec`, `text_options`, `fill_options`, `line_options`, `limits_of`, `legend_of` (3826-4190, option rules); the count of `a:s:b` (1279); printf.py `pieces`, `fits`, `sprintf` rule layer (63-221 ↔ text.js 161-313), `num2str`, `cnum2str`, `num2str_rows`, `strtrim`, `strvcat`, `num2str_format`, the regular expression of `str2double`, `short` (224-365 ↔ text.js 316-452).
**Checked and found fine (Part O)**
- No tolerance, rounding or isclose inside oracle.py or printf.py.
- `test_engine.expected()` and test_program catch only the oracle's own error types; a Python exception in the reference fails the run.
- No place returns a value for an input NumPy would refuse by catching the exception: the only `except` blocks are 722 (_Fail, parser), 744 and 774 (python_tree), 1215 (OverflowError in dot_exact → ±Inf, right for an exact sum past the largest double), 3287-3333/3805/3810 (typed errors of the *_ref files), 3485-3494 (printf types), 4488 (finding 16).
- Data reductions, sort, unique, mode, median, cumtrapz, complex linspace, histogram counts, area stacks and bit functions are real NumPy or Python calls, not copies of data.js / figure.js.
- `L = [true false]; L(2) = 5` keeps logical in both, as MATLAB. `for q = zeros(0,3)` runs 3 times in both, as MATLAB.

## 5.8 Documents and rules

| # | P | Finding |
|---|---|---|
| 215 | P1 | The message of a wrong number of values is "Something went wrong inside Alisti" for 13 functions |
| 216 | P1 | Comments and README name MATLAB's .m files as the thing followed |
| 217 | P2 | AGENTS.md names one file with another license; two more files carry notices of other projects |
| 218 | P2 | "Checked against the examples of MATLAB's documentation" has nothing stored behind it |
| 219 | P3 | The output printed under a Doc example is not what the page prints |
| 220 | P3 | Two Doc examples give an error when run |
| 221 | P3 | Two test files lack the author block of the code header |
| 222 | P3 | The error text `celltext` is defined twice in each language, with two different texts |
| 223 | P3 | alisti/README.md does not name 29 of the 406 functions |
| 224 | P3 | `help` does not list about 60 of the 406 functions, in both languages |
| 225 | P3 | README names 9 functions that a variable may hide; the engine has 147 |
| 226 | P3 | Messages that point the wrong way |
| 227 | P3 | The header of workspace.js says text has the bytes of `numpy.array(text).tobytes()`, which is not so past U+FFFF |
| 228 | P3 | ode45, ode23 and ode15s stop with an error after 100000 steps, a limit no document gives |
| 229 | P3 | test_program compares the value of a quiet statement only the first 20 times it runs |

### 215. The message of a wrong number of values is "Something went wrong inside Alisti" for 13 functions

- Priority: P1. Kind: wrong document. Found by: reviewer of the language.
- Status: CONFIRMED (the keys are missing in both languages; the error code and count were reproduced)
- Where: alisti/src/language.js message() (`if (!errors[code]) code = ... "internal"`); `_data/i18n.yml` has no `arity3+`, `arity2_8`, `arity3_6`, `arity1_5`, `arity1_10`, `arity5_11`, `arity4_7`, `arity3_8`, `arity2_10`
- Repro: `q = integral(@(x) x, 0)` ; `regexprep('a')` ; `addMF(1)` ; `interp2(1, 2)` ; `ss()`... ; `step()` ; `integral2(@(x,y) x, 0, 1)` ; `lsqcurvefit(1)` ; `linprog(1)` ; `quadprog(1)`
- Got: error `arity` with count `3+`, `2_8`, `3_6`, `1_5`, `1_10`, `5_11`, `4_7`, `3_8`, `2_10`: the page shows the text of `internal` ("Something went wrong inside Alisti (integral). Your variables are kept. Please report it on GitHub.")
- Expected: A message such as "integral takes at least three values". Functions: integral, regexprep (3+), addMF (2_8), interp2 (3_6), ss (1_5), step, impulse, bode, nyquist (1_10), integral2 (5_11), lsqcurvefit (4_7), linprog (3_8), quadprog (2_10).
- Fix idea: Add the nine keys to `_data/i18n.yml` (EN and PT), or make message() fall back to a general text built from the count. Add a test that every [fewest, most] of every table has a text.
- Checked again: Checked in `_data/i18n.yml`. The keys `arity3+`, `arity2_8`, `arity3_6`, `arity1_5`, `arity1_10`, `arity5_11`, `arity4_7`, `arity3_8` and `arity2_10` are absent in both languages. `q = integral(@(x) x, 0)` gives the code `arity`.

### 216. Comments and README name MATLAB's .m files as the thing followed

- Priority: P1. Kind: wrong document. Found by: reviewer of the tests.
- Status: CONFIRMED (grep)
- Where: alisti/tests/printf.py:22 ("num2str is MATLAB's num2str.m"), 259-260 ("int2str.m", "num2str.m"); alisti/tests/oracle.py:3510; alisti/tests/test_text.py:18; alisti/src/text.js:318, 321, 371; alisti/src/engine.js:1131; alisti/README.md:196 ("as `num2str.m`"); also alisti/src/eigen.js:638 and alisti/tests/eigen_ref.py:622 ("roots.m"), alisti/src/functions.js:97 ("nthroot.m")
- Repro: `grep -n -F -e "num2str.m" -e "int2str.m" -e "roots.m" -e "nthroot.m" alisti/src/*.js alisti/tests/*.py alisti/README.md`
- Got: the text says the code is MATLAB's file. alisti/REFERENCES.md has no entry for them.
- Expected: AGENTS.md: "Never say Alisti has part of MATLAB or copies it", and every code followed goes in REFERENCES.md. The formats themselves (`%{d+7}.{d}g`, width from log10 of the largest value, 314 for Inf) are stated in MATLAB's public documentation of num2str, so the wording is the problem. Owner decision.
- Fix idea: say "as MATLAB's documentation of num2str describes" in those lines and list the documentation page in REFERENCES.md.
- Checked again: Checked with grep by the main review: the lines are there (text.js:318, 321, 371; engine.js:1131; eigen.js:638; printf.py:22; oracle.py:3510; eigen_ref.py:622; text.test.js:96; test_text.py:18; ROADMAP.md:127).

### 217. AGENTS.md names one file with another license; two more files carry notices of other projects

- Priority: P2. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: AGENTS.md (Alisti, the sentence on derived works); alisti/src/special.js (SPDX `BSD-3-Clause AND SunPro`); alisti/src/fourier.js (keeps the notice of Sun for k_sin.c and k_cos.c of fdlibm, SPDX `BSD-2-Clause` only)
- Repro: `grep -n SPDX alisti/src/*.js` and read the headers of special.js and fourier.js.
- Got: AGENTS.md says complex.js holds every function that follows glibc and "the rest stays BSD-2-Clause". special.js is not BSD-2-Clause. fourier.js keeps the notice of Sun but its SPDX line does not name that license. INSTALL.md and REFERENCES.md do name special.js.
- Expected: The rule in AGENTS.md and the SPDX line of each file say the same as the notices inside the files.
- Fix idea: Owner decision on the SPDX expression of fourier.js (the fdlibm notice is a permissive one). Then name the three files in AGENTS.md.

### 218. "Checked against the examples of MATLAB's documentation" has nothing stored behind it

- Priority: P2. Kind: wrong document. Found by: reviewer of the tests.
- Status: CONFIRMED (read)
- Where: alisti/tests/printf.py:24-25; alisti/README.md:191-192; alisti/tests/text.test.js:112-117; alisti/tests/test_text.py (num2str cases)
- Repro: look for an expected text of `num2str([2 3; 5 10; 20 100; 200 400])` or `num2str([0.538 -2.26; 1.83 0.862], 3)` in the tests.
- Got: the two examples are only inputs of the JS battery. test_text.py compares the JS output with `printf.num2str_rows`. No file holds the text MATLAB's documentation shows.
- Expected: the sentence means a stored comparison. Today it rests on a check done by hand once, which no test repeats.
- Fix idea: store the expected rows of the documented examples as literals in test_text.py and compare both printf.py and the JS output with them. Else change the sentence to "written from".

### 219. The output printed under a Doc example is not what the page prints

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: _data/alisti_doc.json (`out` of the examples), written in the one-line form of `save`
- Repro: Click Run on `1/0`, on `3:1` and on `zeros(2, 3)` in the Doc tab.
- Got: Doc: `ans = Inf`, `ans = zeros(1, 0)`, `ans = [0 0 0; 0 0 0]`. Command line: `= inf`, `= [] (1×0)` and a grid of 2 rows. 17 examples differ in the case of Inf or NaN. All 978 Run buttons were clicked with a clean memory: no JavaScript error, and no value differs.
- Expected: The same text in both places, or a line in the Doc that says its outputs are written as code.
- Fix idea: Owner decision: show in the Doc what the command line shows, or keep the code form and say so at the top of the Doc tab.

### 220. Two Doc examples give an error when run

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: _data/alisti_doc.json, entries `clear` and `save`
- Repro: Doc tab, Run on `clear a b` and on `save name a b` with an empty memory.
- Got: "Not in memory: a, b." for both.
- Expected: Examples that run alone, such as `a = 1; b = 2;` on a first line.
- Fix idea: Give each of the two examples its own variables.

### 221. Two test files lack the author block of the code header

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/tests/test_matrix.py, alisti/tests/test_random.py
- Repro: `grep -L __author__ alisti/tests/*.py`
- Got: Both files have the docstring header but no `__author__`, `__version__`, `__copyright__` and `__license__` lines.
- Expected: The header of AGENTS.md ("Code headers").
- Fix idea: Add the four lines.

### 222. The error text `celltext` is defined twice in each language, with two different texts

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: _data/i18n.yml, `js.errors.celltext`: EN lines 1647 and 1857, PT lines 3548 and 3758
- Repro: `grep -n "celltext:" _data/i18n.yml`
- Got: YAML keeps the last one. The first text ("{text} takes a cell array only when every value in it is one row of char…") is never shown; "In {text}, each cell must hold one row of text." wins.
- Expected: One key.
- Fix idea: Keep the text that says more and delete the other, in both languages.

### 223. alisti/README.md does not name 29 of the 406 functions

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/README.md
- Repro: Compare the names of `_data/alisti_doc.json` (outside Syntax and Commands, less pi, Inf and NaN) with the words of the README.
- Got: Not named: tan, atan, sinh, cosh, asinh, isinf, isfinite, int16, int32, uint16, trapmf, gauss2mf, gbellmf, sigmf, dsigmf, psigmf, smf, zmf, pimf, probor, addInput, addOutput, addMF, showrule, plotmf, yticks, yticklabels, yscale, zscale. Most are inside a phrase such as "the other membership functions".
- Expected: AGENTS.md: "The functions of each area are listed in the Doc tab and in alisti/README.md."
- Fix idea: Name them in the lists of their areas, or change the rule to say the Doc tab holds the full list.

### 224. `help` does not list about 60 of the 406 functions, in both languages

- Priority: P3. Kind: wrong document. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: _data/i18n.yml, `app.alisti.js.help` (402 strings per language)
- Repro: Compare the names of the Doc with the words of the help strings.
- Got: Missing in English and Portuguese: deg2rad, rad2deg, isreal, strtrim, strcat, strrep, replace, strsplit, strjoin, strcmp, strcmpi, strncmp, strfind, contains, startsWith, endsWith, regexpi, int2str, mat2str, ischar, isstring, iscellstr, iscell, structfun, num2cell, struct, isstruct, fieldnames, isfield, rmfield, islogical, isequal, isnumeric, and the 23 fuzzy functions (trimf to gensurf). complex, lower, not, and, or and class are missing in Portuguese and could not be told from plain words in English.
- Expected: The page says "help lists what Alisti does".
- Fix idea: Owner decision: keep `help` short and point to the Doc tab, or build the list of `help` from `_data/alisti_doc.json` so it cannot fall behind.

### 225. README names 9 functions that a variable may hide; the engine has 147

- Priority: P3. Kind: wrong document. Found by: reviewer of the language.
- Status: CONFIRMED (read; `eps = 1`, `nargin = 5`, `on = 1` and `area = [1 2 3]` were run)
- Where: alisti/README.md:151-153 and alisti/ROADMAP.md decision 66 against alisti/src/engine.js:104 (`FREE`)
- Repro: `eps = 1; a = eps` ; inside a function `nargin = 5; y = nargin` ; `step = 0.1` ; `zero = 0` ; `pad = 2` ; `split = 3`
- Got: All are taken: FREE holds 147 names, among them `error`, `warning`, `assert`, `nargin`, `nargout`, `tic`, `toc`, `eps`, `flip`, `step`, `zero`, `pole`, `series`, `split`, `join`, `pad`, `strip`, `magic`, `randi`, `union`.
- Expected: README says "A function cannot name a variable ... `area`, `colormap`, `cool`, `errorbar`, `gray`, `hot`, `jet`, `polarplot` and `shading` can". The real rule is: names of phases up to some point are kept, every later function may be hidden.
- Fix idea: Say the rule in README as it is (which names are kept), and add a test that compares the two lists, or drop the list of names from README.

### 226. Messages that point the wrong way

- Priority: P3. Kind: wrong document. Found by: reviewer of the language.
- Status: CONFIRMED
- Where: _data/i18n.yml (`fnargs`, `outputs`, `reshape`, `block`, `text`); alisti/src/engine.js where each is thrown
- Repro: `f = @(x) x; f(1, 2)` ; `c = {1, 2}; [a, b, d] = c{:}` ; `reshape(1:6, -2, -3)` ; `switch 1` / `case 1` / `otherwise` / `case 2` / `end` ; `error('a:b', 5)` ; `mean([1 NaN 3], 'omitnan')`
- Got: "f takes 1 inputs at most." ; "c gives at most two values here, such as [a, b] = c(x)." ; "reshape cannot turn 1×6 into 0×0." ; "case is outside any block." ; "sprintf takes its format as one row of text" ; "mean does not take text. Use double(x)..."
- Expected: One input; "c{:} has 2 values"; "reshape needs sizes of 0 or more"; "case cannot come after otherwise"; a message that names `error`; a message that names the flag.
- Fix idea: Small edits of texts and codes. Lowest priority of this list.

### 227. The header of workspace.js says text has the bytes of `numpy.array(text).tobytes()`, which is not so past U+FFFF

- Priority: P3. Kind: wrong document. Found by: reviewer of the language.
- Status: PLAUSIBLE (the two units were reproduced: `x = '😀'; numel(x)` is 2 and `double(x)` is [55357 56832]; the bytes were not compared with NumPy)
- Where: alisti/src/workspace.js:13 and :31 ("A char array takes 4 bytes a letter, as numpy.array(text).tobytes()"; "its UTF-16 code in 4 bytes")
- Repro: `x = '😀'` then the Memory tab
- Got: 8 bytes: the two UTF-16 units, 4 bytes each. `numpy.array("😀").tobytes()` is 4 bytes, one UTF-32 code.
- Expected: The two-unit count is right for MATLAB (char is UTF-16). Only the sentence about NumPy is too wide.
- Fix idea: Add "for letters up to U+FFFF" to the comment, or a line in README near the note on `whos`.

### 228. ode45, ode23 and ode15s stop with an error after 100000 steps, a limit no document gives

- Priority: P3. Kind: wrong document. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/solve.js:374, :462 (MAX_STEPS); alisti/src/optim.js:56, :117
- Repro: `[t, y] = ode45(@(t,y) -y, [0 1e6], 1)` (probe numerical-F3.alt)
- Got: Error `Alisti:odesteps`.
- Expected: MATLAB has no such limit and ends this one (about 3e5 steps, the stability limit of the pair). A limit is a fair choice for a browser, but README (lines 319-325) and ROADMAP do not say it, while the limits of `linprog`, `imagesc` and cell arrays are written down.
- Fix idea: Add the limit to "Differences from MATLAB". Optionally give the points found so far.

### 229. test_program compares the value of a quiet statement only the first 20 times it runs

- Priority: P3. Kind: wrong document. Found by: reviewer of the tests.
- Status: CONFIRMED (counted: program.json logs 498060 statements; test_program reports "24460 statements as NumPy")
- Where: alisti/tests/harness.js:137-142 (QUIET_RUNS = 20), 163; alisti/tests/test_program.py:50-54 (`isinstance(entry, int)`); README, Tests ("checks that the same statements ran, each gave the same value as NumPy")
- Repro: a statement that ends with ; keeps its value for its first 20 runs; later runs are a number in the log and only their text is compared. The comment in harness.js says so and gives the reason (memory); the README does not.
- Got: 4.9 % of the statements that ran in program.json have their value compared. The rest are covered by the order of the statements, the variables at the end and the plots. An error that shows only after the 20th pass of a loop and is overwritten before the end is not seen.
- Expected: the README states the cut.
- Fix idea: one sentence in the README; or compare a hash of the value (16 bytes a statement) for the later runs, so the cost stays low and every run is checked.

## 5.9 Improvements

| # | P | Finding |
|---|---|---|
| 230 | P4 | arrayfun over 1,000,000 values cannot be interrupted from inside the engine |
| 231 | P4 | Functions of plain MATLAB that scripts use and Alisti lacks |
| 232 | P4 | Missing call forms: find(X, n, direction), cumsum(x, 'reverse'), [f, e] = log2(x), [g, c, d] = gcd(a, b), [R, P] =… |
| 233 | P4 | gamma of 1,000,000 values takes 12 seconds |
| 234 | P4 | ndims, erfcinv and erfcx do not exist |
| 235 | P4 | Small MATLAB call forms that are refused and not written down |
| 236 | P4 | fft of a length with no small prime factor freezes the page for most of a minute |
| 237 | P4 | 17 transcendental functions keep 1 ULP of slack they do not use; x ^ y of complex values drops 521 signs of zero |
| 238 | P4 | tcdf, binopdf and poisspdf are hundreds of ULP off for small probabilities (documented) |
| 239 | P4 | A bare `except ValueError` becomes the code `histrange` |

### 230. arrayfun over 1,000,000 values cannot be interrupted from inside the engine

- Priority: P4. Kind: improvement. Found by: main review.
- Status: CONFIRMED (run by the main review)
- Where: alisti/src/cell.js, arrayfun and cellfun
- Repro: `arrayfun(@(n) sum(1:n), 1:1e6)` ; `arrayfun(@(n) 1:n, 1:1e6, 'UniformOutput', false)`
- Got: No answer in 25 s and no call of the tick. The second line builds 5e11 values in a cell and never meets the limit of 1,000,000 values of a matrix.
- Expected: The tick called once per call of the handle, and a limit on the total size of a cell built this way.
- Fix idea: Call the tick in the loop of arrayfun, cellfun and structfun. Decide a limit for the values a cell may hold.

### 231. Functions of plain MATLAB that scripts use and Alisti lacks

- Priority: P4. Kind: improvement. Found by: reviewer of the language.
- Status: CONFIRMED (each gives `notfn`, or `unexpected` for the command forms)
- Where: alisti/src/engine.js tables (no entry); `notfn`
- Repro: `deal(1, 2)` ; `cat(1, a, b)` ; `ndims(x)` ; `exist('a')` ; `isspace('a b')` ; `ismissing(s)` ; `strings(1, 2)` ; `cellstr(s)` ; `plus(1, 2)`, `minus`, `times`, `rdivide`, `ldivide`, `mtimes`, `power`, `mpower`, `uminus`, `transpose`, `ctranspose`, `colon`, `eq`, `ne`, `lt`, `ge` ; `figure(2)` ; `clf` ; `pause(0.1)` ; `drawnow` ; `box on`
- Got: `notfn` ("... is not a function"), `name` for `clf` and `drawnow`, `unexpected` for `box on`
- Expected: These are core MATLAB names. `[a, b] = deal(...)`, `figure(n)`, `pause` and `drawnow` are in many scripts copied from books; the function forms of the operators matter for `cellfun(@plus, ...)` and `arrayfun`.
- Fix idea: Add the cheap ones: the operator names (one table from name to operator), `deal`, `ndims`, `cat` for dims 1 and 2, `figure(n)` as `figure`, `pause` and `drawnow` as statements that do nothing. Not checked: whether the page handles `figure(2)` before the engine sees it.
- Also reported: reviewer of numbers and arrays ("cat does not exist").

### 232. Missing call forms: find(X, n, direction), cumsum(x, 'reverse'), [f, e] = log2(x), [g, c, d] = gcd(a, b), [R, P] = corrcoef, [v, m] = var

- Priority: P4. Kind: improvement. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js (results/outputs tables), alisti/src/functions.js, alisti/src/data.js
- Repro: `find([0 1 1 1], 2, 'last')` ; `cumsum([1 2 3], 'reverse')` ; `cummax([1 3 2], 'reverse')` ; `[f, e] = log2(8)` ; `[g, c, d] = gcd(12, 18)` ; `[r, p] = corrcoef([1 2 3], [1 2 4])` ; `[v, m] = var([1 2 3])`
- Got: Errors `arity`, `text`, `text`, `outputs`, `outputs`, `outputs`, `outputs`.
- Expected: MATLAB documents these forms. find(X, n, 'last') is the common one (last k hits). None is listed in the README as left out.
- Fix idea: Add find(X, n, 'first'|'last') first; the others as time allows, or list them in the README.

### 233. gamma of 1,000,000 values takes 12 seconds

- Priority: P4. Kind: improvement. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/special.js:276-306 (function wide, called by gamma at 299: one double-double product per unit of x, each through `scaled`, `frexp` and new arrays)
- Repro: `x = gamma(linspace(0.1, 170, 1000000));` (JS probe arrays-15.js, Chromium)
- Got: 12196 ms with the page blocked. erfinv of 1,000,000 values takes 231 ms and factorial 152 ms.
- Expected: A time nearer the other special functions. The cost is the recurrence gamma(x) = (x - 1)(x - 2)... gamma(t): up to 170 double-double products for one value, each making several small arrays. The result is right (within 1 ULP of mpmath on the values tried); only the time is the point.
- Fix idea: Keep the double-double state in plain numbers inside the loop (no arrays, one frexp at the end), or use a Stirling series in double-double for large x. Low priority.

### 234. ndims, erfcinv and erfcx do not exist

- Priority: P4. Kind: improvement. Found by: reviewer of numbers and arrays.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:41-186 (tables)
- Repro: `ndims(zeros(2, 3))` ; `erfcinv(0.5)` ; `erfcx(1)`
- Got: Error `notfn` for the three.
- Expected: ndims is always 2 in Alisti and costs one line; MATLAB code that checks ndims(A) == 2 stops here. erfcinv is erfinv(1 - x) done with care near 0, and erfcx is exp(x^2) erfc(x); both sit beside erfinv in MATLAB.
- Fix idea: Add ndims (2 for every value). Add erfcinv and erfcx with mpmath references when the area gets work.

### 235. Small MATLAB call forms that are refused and not written down

- Priority: P4. Kind: improvement. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/engine.js:93-98 (NUMERIC arities), alisti/src/fourier.js:218-226, alisti/src/solve.js:69-90, alisti/src/interp.js:23
- Repro: `eig([1 2;2 1], 'vector')`, `eig(A, B)`, `svd(A, 'vector')`, `fft([1 2 3], 0)`, `fft([1 2 3], [], 3)`, `optimset('fminsearch')`, `odeset('Rel', 1e-6)`, `[n, e, bin] = histcounts(x, 2)`, `polyval(p, x, S, mu)`, `interp2(V, 1.5, 1.5, 'Linear')`, `interp1(x, v, xq, 'Linear')`, `conv2([1 2], [3 4], [1 2; 3 4])`, `conv2([1 2; 3 4]*1i, [1 1i])` (probes numerical-H2acd, B1b, C1, D1, E1, F1, F2)
- Got: Errors `arity`, `svdopt`, `integer`, `dim`, `optpairs`, `optname`, `outputs`, `interp2method`, `method`, `convshape`, `complex`.
- Expected: MATLAB documents each: `eig(A, 'vector')` and `svd(A, "vector")` choose the output form, `eig(A, B)` is the generalized problem, `fft(x, 0)` is empty and `fft(x, [], 3)` of a matrix is x itself, `optimset('fminsearch')` gives the defaults of that solver, `odeset` takes the first letters of a name (optimset here already does), the third output of `histcounts` is the bin of each value. `conv2(u, v, A)` convolves the columns with u and the rows with v, and `conv2` takes complex values as `conv` does here (ROADMAP line 113 lists `conv` among the complex ones, nothing says `conv2` is real only). The battery expects some of these errors (`fft(x, 0)`, `odeset('Rel', 1)`, `optimset('fzero')`, `[a, b, c] = histcounts`), so they look chosen, but no document says so. The case of the method word (`'Linear'`) is unverified vs MATLAB. None is in README. Each one is small; together they are the forms a pasted MATLAB script is most likely to trip on in these files.
- Fix idea: Take the cheap ones (`'vector'`/`'matrix'` flags, fft with n = 0 and dim 3, odeset prefixes, the bin output) and list the rest in README.

### 236. fft of a length with no small prime factor freezes the page for most of a minute

- Priority: P4. Kind: improvement. Found by: reviewer of numerical methods.
- Status: CONFIRMED (reproduced)
- Where: alisti/src/fourier.js:107-160 (function transform: Bluestein only when n itself is prime)
- Repro: `s = sum(abs(fft(ones(1, 994009))))` (994009 = 997²) alone in probe numerical-H5-fft994009.alt: 47 s of wall time. `fft(ones(1, 63001))` (251²): 3.9 s. An empty probe takes about 1.2 s. `fft(ones(1, 65537))` (a prime, by Bluestein) is immediate.
- Got: The result is right (994009.0000000445), but the page does not answer for about 46 s. The cost is n·p for the smallest prime factor p: line 111 sends only a prime n to Bluestein, and a product of two large primes goes through the direct sums of lines 145-158, p² calls of `turn` for each k.
- Expected: The same order of time for every length: NumPy takes Bluestein for any prime factor that is large.
- Fix idea: Send a part to Bluestein when its smallest prime factor is over 32, prime or not (line 111: `p > 32` in place of `p === n && n > 32`). The battery has no such length (see the test finding).

### 237. 17 transcendental functions keep 1 ULP of slack they do not use; x ^ y of complex values drops 521 signs of zero

- Priority: P4. Kind: improvement. Found by: reviewer of the tests.
- Status: CONFIRMED (numbers from the run of 2026-12-25: .preview/review/out_test_functions.txt, out_test_complex.txt)
- Where: alisti/tests/test_functions.py:35 (ULPS = 1), 132 (`limit = 0 if name in EXACT else ULPS`); alisti/tests/test_complex.py:44-50 and 163-165 (zero_sign_only)
- Repro: every function of functions.json outside EXACT may differ from NumPy by 1 ULP. In this run sin, cos, tan, asin, acos, atan, sinh, cosh, asinh, acosh, atanh, exp, expm1, log, log10, log2, log1p and atan2 are "all bit for bit" (321 cases each, 741 for atan2); only tanh uses the slack (47 of 321 cases). The README says so ("Today only tanh does"), so this is a documented choice: but the test would not notice if one of the 17 moved by 1 ULP on some input, which is the event AUDIT.md exists to report. In test_complex, a result of `pow` with a NaN or infinite input may differ in the sign of a zero part: 521 of 13500 pow cases pass that way (documented at the top of the file: the sign comes from a NaN and depends on the CPU).
- Expected: the limit per function is what was measured (0 for the 17, 1 for tanh), so a change is seen and then decided.
- Fix idea: `ULPS = {"tanh": 1}` with default 0; for pow, pin the 521 cases by listing them in AUDIT.md (audit_complex) so a change in their number shows.

### 238. tcdf, binopdf and poisspdf are hundreds of ULP off for small probabilities (documented)

- Priority: P4. Kind: improvement. Found by: reviewer of the tests.
- Status: CONFIRMED (`probes/tm-stats-1.py`)
- Where: alisti/tests/test_stats.py:36-37 (LIMITS, GROWS), alisti/src/stats.js (side, binopdf, poisspdf)
- Repro: largest distance to the exact value over the 700 cases of each.
- Got: tcdf 304 ULP, binopdf 419, poisspdf 728 (relative 1.6e-13); 9 in 10 are within 8, 8 and 19 ULP. The bound grows by 4 or 3 ULP
  for each unit of abs(log p) and is used up to 0.81, 0.79 and 0.82: it was fitted to the code. README states this bound, so the test
  does what the document says.
- Expected: nothing by the rules; R and SciPy keep these within a few ULP with the same Loader steps in extended sums.
- Fix idea: carry the exponent of exp in two parts (as normpdf's bell does), then the growing part of the bound can go.
(M-15, "No test of the six has a least number of cases for its random groups", is the same as G-3 above and was folded into it.)
- Also reported: reviewer of text and applied areas ("binopdf and poisspdf lose hundreds of ULPs for very small probabilities, inside the bound ").

### 239. A bare `except ValueError` becomes the code `histrange`

- Priority: P4. Kind: improvement. Found by: reviewer of the tests.
- Status: CONFIRMED (read; reproduced the intended case `histogram([1 1+4e-16], 1000)` → `histrange`)
- Where: alisti/tests/oracle.py:4486-4489 (histogram)
- Repro: any ValueError of `np.histogram` (not only "Too many bins for data range") gives `histrange`.
- Got: the only place where a Python exception picks the expected engine code. If a later NumPy raises ValueError for another reason, the reference would ask the engine for `histrange` there.
- Expected: match the message, or test the condition itself (the bin width `(hi - lo) / bins` not larger than the spacing of doubles at hi) as figure.js does.
- Fix idea: `if "Too many bins" not in str(e): raise`.
(O-17, "The 2 ULP slack is given by name, also to lines that are exact", is the same as G-5 above and was folded into it.)

## 6. Mutation sampling

One operator was changed in a source file (for example `<` to `<=`), the battery of that file was run and then its Python test. "Caught" means the battery or the test failed. A change that was not caught was checked only by the battery of its own file, so another battery (engine, program, doc) might still catch it.

| File | Line | Change | Caught | Code |
|---|---|---|---|---|
| stats.js | 127 | `+ 1 -> + 2` | yes | `let c = (a / (a + 1)) * (lambda + 1);` |
| stats.js | 102 | `- 1 -> - 2` | **no** | `for (let k = RATIO.length - 1; k >= 0; k--) s = s / a + RATIO[k];` |
| stats.js | 78 | `=== 0 -> === 1` | yes | `if (sigma === 0) return (x < mu) === upper ? 1 : 0;` |
| data.js | 708 | `&& -> \|\|` | yes | `const zero = (p) => re[p] === 0 && im[p] === 0;` |
| data.js | 858 | `+ 1 -> + 2` | yes | `for (let j = i + 1; j < p; j++) {` |
| data.js | 339 | `=== 0 -> === 1` | yes | `if (r === 0 && c === 0) return mm.empty();` |
| sets.js | 269 | `!== -> ===` | yes | `else if (name === 'intersect') px = kx.map((_, i) => i).filter((i) => kx[i] !== null && fx.get(kx[i]) === i &&` |
| sets.js | 142 | `!== -> ===` | yes | `if (size !== undefined && !none(size)) {` |
| sets.js | 316 | `+ 1 -> + 2` | yes | `let cols = Array.from({ length: c }, (_, j) => j + 1);` |
| signal.js | 170 | `Math.floor( -> Math.ceil(` | yes | `const k = Math.floor(x * 0.6366197723675814 + 0.5);` |
| signal.js | 445 | `=== 0 -> === 1` | yes | `if (a[0] === 0) bad('firstzero');` |
| signal.js | 559 | `< -> <=` | **no** | `if (rest.length \|\| (rate !== null && !(rate > 0 && rate < Infinity))) bad('freqopt');` |
| cell.js | 50 | `&& -> \|\|` | yes | `if (size && (size[0] !== v.rows \|\| size[1] !== v.cols)) bad('structsize');` |
| cell.js | 74 | `!== -> ===` | yes | `if (option.toLowerCase() !== 'uniformoutput' \|\| (one !== 0 && one !== 1)) bad('cellfunopt');` |
| cell.js | 97 | `!== -> ===` | yes | `if (kinds[j] !== null && kinds[j] !== kindOf(v)) bad('uniform');` |
| numbers.js | 28 | `> -> >=` | yes | `for (a %= n; e > 0n; e >>= 1n) {` |
| numbers.js | 167 | `!== -> ===` | yes | `if (a !== 1 && b !== 1 && mm.shape(args[0]).join() !== mm.shape(args[1]).join()) bad('samesize');` |
| numbers.js | 141 | `&& -> \|\|` | yes | `if (!(Number.isInteger(x) && x >= 0)) bad('wholenum');` |
| interp.js | 187 | `!== -> ===` | yes | `if (method !== 'linear' && method !== 'nearest') bad('interp2method', String(method));` |
| interp.js | 245 | `>= -> >` | yes | `for (const x of v) if (x >= edges[0] && x <= edges[edges.length - 1]) counts[place(edges, x)]++;` |
| interp.js | 85 | `- 1 -> - 2` | yes | `a[n - 1] = last;` |
| control.js | 383 | `&& -> \|\|` | yes | `}).filter((w) => w > 1e-12 && w < 1e15);` |
| control.js | 711 | `&& -> \|\|` | yes | `while (num.length > 1 && den.length > 1 && num[num.length - 1] === 0 && den[den.length - 1] === 0) [num, den] ` |
| control.js | 690 | `!== -> ===` | yes | `if (mm.shape(a)[1] !== m \|\| mm.shape(b).join() !== [m, 1].join() \|\| mm.shape(c).join() !== [1, m].join() \|\| mm` |
| fuzzy.js | 197 | `- 1 -> - 2` | yes | `const mf = vars[j].mfs[Math.abs(k) - 1].name;` |
| fuzzy.js | 344 | `+ 1 -> + 2` | yes | `index[j] = m[3] && m[3] !== equal ? -(k + 1) : k + 1;` |
| fuzzy.js | 37 | `>= -> >` | yes | `if (a === b) return x >= a ? 1 : 0;` |
| types.js | 606 | `&& -> \|\|` | yes | `if (name === 'mat2str' && t && count > 1 && isText(list[count - 1])) {` |
| types.js | 191 | `&& -> \|\|` | yes | `if (op === '*' && !p && !q) {` |
| types.js | 210 | `<= -> <` | yes | `'==': (x, y) => x == y, '~=': (x, y) => x != y, '<': (x, y) => x < y, '<=': (x, y) => x <= y, '>': (x, y) => x` |
| linalg.js | 43 | `* 2 -> * 3` | yes | `return y * 2 ** -k;` |
| linalg.js | 526 | `&& -> \|\|` | yes | `if (option !== undefined && option !== 'upper' && option !== 'lower') fail('cholopt', 'chol');` |
| linalg.js | 431 | `< -> <=` | yes | `if (n < 2) return [write(f, m, c, complex)];` |
| optim.js | 217 | `+ 1 -> + 2` | yes | `const order = best === equal ? k : best === lower ? k - 1 : k + 1;` |
| optim.js | 96 | `+ 1 -> + 2` | yes | `const R = [new Array(k + 1).fill(1)];` |
| optim.js | 27 | `< -> <=` | yes | `const positive = (x) => x > 0 && x < Infinity;` |

2 of 36 changes passed the battery and the test of their file. In stats.js the change drops the last term of a series whose size is below the limit of the test. In signal.js it lets a sample rate of Inf through, and no case gives one.

## 7. Coverage per function

Counted over the json files of the batteries by the reviewer of the tests. Cases: lines or calls that name the function. Errors: cases whose expected result is an error. NaN, Empty, Complex: cases with such a value in the line. A 0 in a column means no battery reaches that kind of input for the function.

| Function | Section | Cases | Errors | NaN | Empty | Complex | Batteries |
|---|---|---|---|---|---|---|---|
| Inf | Math functions | 4406 | 1314 | 996 | 123 | 8 | types:1471 interp:1415 plots:416 pattern:361 sets:253 engine:176 |
| MException | Errors, calls and time | 16 | 8 | 0 | 1 | 0 | language:13 doc:3 |
| NaN | Math functions | 7804 | 3466 | 7804 | 681 | 471 | strings:1726 engine:1553 interp:1321 types:1258 plots:1047 sets:333 |
| abs | Math functions | 2638 | 67 | 65 | 16 | 72 | complex:1941 functions:321 engine:134 program:130 types:81 plots:10 |
| accumarray | Data and statistics | 938 | 159 | 74 | 377 | 1 | sets:927 program:6 doc:5 |
| acos | Math functions | 5342 | 48 | 64 | 2 | 36 | complex:4941 functions:321 engine:40 types:30 pattern:6 doc:3 |
| acosh | Math functions | 5330 | 29 | 52 | 1 | 26 | complex:4941 functions:321 engine:30 types:30 pattern:6 doc:2 |
| addInput | Fuzzy logic | 1067 | 6 | 0 | 0 | 0 | fuzzy:1043 doc:12 program:12 |
| addMF | Fuzzy logic | 3691 | 15 | 0 | 0 | 0 | fuzzy:3594 program:56 doc:41 |
| addOutput | Fuzzy logic | 774 | 1 | 0 | 0 | 0 | fuzzy:756 doc:11 program:7 |
| addRule | Fuzzy logic | 1069 | 22 | 0 | 2 | 0 | fuzzy:1030 program:29 doc:10 |
| all | Data and statistics | 1031 | 64 | 295 | 120 | 53 | data:824 engine:92 types:91 program:16 pattern:6 doc:2 |
| and | Logic | 202 | 80 | 8 | 25 | 5 | types:196 cell:3 engine:2 doc:1 |
| angle | Complex numbers | 2006 | 35 | 63 | 0 | 59 | complex:1941 engine:57 program:3 cell:2 doc:2 signal:1 |
| any | Data and statistics | 1027 | 73 | 299 | 124 | 58 | data:824 engine:107 types:83 pattern:7 doc:3 program:2 |
| area | Plots | 765 | 520 | 140 | 61 | 20 | engine:438 plots:315 program:8 doc:4 |
| arrayfun | Cell arrays and structs | 44 | 15 | 0 | 2 | 3 | interp:33 control:3 types:3 doc:2 language:1 program:1 |
| asin | Math functions | 5386 | 60 | 60 | 7 | 27 | complex:4941 functions:321 types:79 engine:33 pattern:6 doc:3 |
| asinh | Math functions | 5333 | 19 | 62 | 1 | 33 | complex:4941 functions:321 engine:33 types:30 pattern:6 doc:2 |
| assert | Errors, calls and time | 22 | 14 | 1 | 2 | 2 | language:19 doc:1 program:1 types:1 |
| atan | Math functions | 5343 | 21 | 56 | 1 | 37 | complex:4941 functions:321 engine:36 types:30 pattern:6 plots:4 |
| atan2 | Math functions | 960 | 151 | 49 | 24 | 6 | functions:741 types:209 engine:6 doc:2 program:2 |
| atanh | Math functions | 5335 | 37 | 54 | 1 | 29 | complex:4941 functions:321 engine:34 types:30 pattern:6 doc:3 |
| axis | Plots | 515 | 10 | 0 | 0 | 1 | figure:420 program:66 engine:25 doc:4 |
| bar | Plots | 713 | 467 | 99 | 65 | 16 | plots:602 engine:62 program:42 doc:6 types:1 |
| barh | Plots | 607 | 412 | 96 | 60 | 12 | plots:604 doc:2 program:1 |
| beta | Special functions and whole numbers | 2469 | 44 | 20 | 15 | 6 | numbers:2467 doc:2 |
| bin2dec | Bits and bases | 57 | 8 | 1 | 1 | 0 | engine:51 cell:2 doc:2 program:2 |
| binopdf | Probability | 721 | 2 | 2 | 0 | 1 | stats:716 program:3 doc:2 |
| bitand | Bits and bases | 277 | 168 | 10 | 26 | 5 | types:229 engine:37 program:6 cell:3 doc:2 |
| bitor | Bits and bases | 285 | 168 | 13 | 25 | 4 | types:252 engine:29 cell:3 doc:1 |
| bitshift | Bits and bases | 534 | 187 | 20 | 25 | 4 | types:437 engine:81 program:9 doc:4 cell:3 |
| bitxor | Bits and bases | 276 | 161 | 10 | 26 | 4 | types:244 engine:23 program:5 cell:3 doc:1 |
| bode | Control systems | 62 | 7 | 0 | 1 | 0 | control:61 doc:1 |
| boxplot | Plots | 886 | 585 | 174 | 76 | 15 | plots:883 doc:2 program:1 |
| butter | Signals and filters | 990 | 16 | 0 | 0 | 0 | signal:986 doc:3 program:1 |
| c2d | Control systems | 506 | 9 | 0 | 0 | 0 | control:503 doc:2 program:1 |
| cast | Number types | 247 | 146 | 10 | 30 | 5 | types:245 doc:2 |
| ceil | Math functions | 497 | 60 | 3 | 13 | 41 | functions:321 engine:114 types:49 pattern:6 program:6 doc:1 |
| cell | Cell arrays and structs | 127 | 73 | 2 | 16 | 3 | cell:75 types:49 doc:2 program:1 |
| cellfun | Cell arrays and structs | 316 | 241 | 0 | 27 | 11 | cell:296 doc:4 language:4 program:4 types:3 sets:2 |
| char | Text | 349 | 32 | 3 | 10 | 2 | interp:255 types:49 engine:34 program:5 doc:3 strings:2 |
| chol | Numerical methods | 1005 | 97 | 5 | 14 | 298 | linalg:917 engine:83 doc:3 cell:2 |
| circshift | Building arrays | 185 | 85 | 4 | 18 | 34 | types:98 engine:71 cell:8 program:5 doc:3 |
| class | Logic | 311 | 8 | 5 | 26 | 3 | language:136 strings:115 types:50 doc:6 control:3 fuzzy:1 |
| clim | Plots | 41 | 27 | 1 | 2 | 1 | engine:40 doc:1 |
| colorbar | Plots | 27 | 4 | 0 | 0 | 0 | program:14 engine:8 doc:5 |
| colormap | Plots | 234 | 175 | 8 | 15 | 7 | engine:218 figure:9 doc:4 program:3 |
| complex | Complex numbers | 1238 | 421 | 4 | 0 | 1178 | engine:1169 sets:60 doc:3 cell:2 program:2 strings:2 |
| cond | Numerical methods | 1144 | 165 | 38 | 28 | 319 | linalg:1061 engine:78 doc:3 cell:2 |
| conj | Complex numbers | 106 | 48 | 2 | 6 | 54 | engine:53 types:49 cell:2 doc:2 |
| contains | Text | 926 | 575 | 154 | 437 | 52 | strings:924 doc:2 |
| contour | Plots | 91 | 32 | 9 | 1 | 1 | engine:85 program:4 doc:2 |
| contourf | Plots | 73 | 25 | 6 | 0 | 0 | engine:70 program:2 doc:1 |
| conv | Numerical methods | 3414 | 13 | 63 | 50 | 392 | interp:1208 signal:1120 numeric:801 control:264 program:7 engine:6 |
| conv2 | Numerical methods | 997 | 109 | 11 | 18 | 1 | interp:600 numeric:301 engine:87 program:4 cell:3 doc:2 |
| cool | Plots | 56 | 22 | 1 | 2 | 1 | engine:53 cell:2 doc:1 |
| corrcoef | Data and statistics | 1544 | 924 | 678 | 202 | 397 | engine:1178 data:363 doc:3 |
| cos | Math functions | 2843 | 135 | 65 | 177 | 5 | complex:1941 functions:321 control:320 plots:142 program:52 types:30 |
| cosd | Math functions | 518 | 0 | 1 | 0 | 0 | functions:514 doc:2 interp:2 |
| cosh | Math functions | 2302 | 2 | 58 | 1 | 1 | complex:1941 functions:321 types:30 pattern:6 engine:2 doc:1 |
| cov | Data and statistics | 2084 | 848 | 910 | 257 | 501 | engine:1364 data:714 doc:4 program:2 |
| cross | Numerical methods | 266 | 240 | 8 | 26 | 36 | types:196 engine:64 cell:3 doc:2 program:1 |
| cummax | Data and statistics | 991 | 23 | 6 | 7 | 2 | interp:911 types:77 doc:2 program:1 |
| cummin | Data and statistics | 602 | 0 | 0 | 1 | 0 | interp:601 doc:1 |
| cumprod | Data and statistics | 1175 | 72 | 407 | 116 | 238 | data:824 complex:188 engine:86 types:74 program:2 doc:1 |
| cumsum | Data and statistics | 1330 | 154 | 404 | 131 | 250 | data:824 types:196 complex:188 engine:108 program:11 doc:2 |
| cumtrapz | Data and statistics | 1454 | 66 | 504 | 157 | 395 | data:1354 engine:98 doc:2 |
| dcgain | Control systems | 173 | 1 | 0 | 0 | 0 | control:171 doc:1 program:1 |
| dec2bin | Bits and bases | 145 | 39 | 2 | 7 | 2 | engine:86 types:49 program:5 doc:3 cell:2 |
| dec2hex | Bits and bases | 99 | 3 | 0 | 0 | 0 | engine:92 program:3 cell:2 doc:2 |
| deconv | Numerical methods | 619 | 7 | 1 | 2 | 1 | signal:617 doc:2 |
| defuzz | Fuzzy logic | 636 | 14 | 0 | 1 | 0 | fuzzy:626 program:8 doc:2 |
| deg2rad | Math functions | 516 | 0 | 1 | 0 | 0 | functions:514 doc:1 interp:1 |
| det | Numerical methods | 569 | 46 | 113 | 43 | 201 | numeric:501 types:49 engine:11 doc:3 program:3 cell:2 |
| detrend | Signals and filters | 621 | 7 | 1 | 1 | 1 | signal:619 doc:2 |
| deval | Numerical methods | 345 | 71 | 3 | 10 | 6 | solve:336 program:7 doc:2 |
| diag | Building arrays | 106 | 50 | 1 | 5 | 56 | engine:86 program:14 doc:4 cell:2 |
| diff | Data and statistics | 1370 | 194 | 410 | 163 | 255 | data:824 types:231 complex:188 engine:104 program:12 pattern:8 |
| disp | Text | 87 | 9 | 2 | 7 | 1 | types:49 engine:15 doc:6 language:6 program:6 cell:3 |
| dot | Numerical methods | 270 | 240 | 8 | 34 | 38 | types:196 engine:68 cell:3 doc:3 |
| double | Text | 113 | 10 | 3 | 8 | 2 | types:53 program:35 engine:19 doc:4 cell:1 pattern:1 |
| dsigmf | Fuzzy logic | 187 | 28 | 4 | 6 | 2 | fuzzy:185 doc:1 program:1 |
| eig | Numerical methods | 1392 | 24 | 6 | 3 | 511 | eigen:1350 engine:29 program:6 doc:5 cell:2 |
| endsWith | Text | 905 | 569 | 150 | 443 | 52 | strings:904 doc:1 |
| eps | Math functions | 330 | 32 | 3 | 6 | 2 | sets:268 types:52 doc:5 program:5 |
| erase | Text | 793 | 149 | 18 | 72 | 6 | pattern:792 doc:1 |
| erf | Special functions and whole numbers | 1608 | 12 | 2 | 5 | 2 | numbers:1604 doc:2 program:2 |
| erfc | Special functions and whole numbers | 1605 | 12 | 2 | 5 | 2 | numbers:1603 doc:2 |
| erfinv | Special functions and whole numbers | 1567 | 12 | 2 | 5 | 2 | numbers:1565 doc:2 |
| error | Errors, calls and time | 63 | 57 | 0 | 2 | 0 | language:62 types:1 |
| errorbar | Plots | 554 | 376 | 91 | 42 | 18 | engine:551 program:2 doc:1 |
| evalfis | Fuzzy logic | 1054 | 17 | 1 | 1 | 0 | fuzzy:1042 program:9 doc:3 |
| evalfr | Control systems | 333 | 5 | 0 | 0 | 324 | control:332 doc:1 |
| exp | Math functions | 2451 | 21 | 57 | 10 | 8 | complex:1941 functions:321 types:79 program:58 doc:12 plots:11 |
| expm | Numerical methods | 807 | 37 | 2 | 7 | 226 | linalg:748 engine:53 doc:4 cell:2 |
| expm1 | Math functions | 5333 | 17 | 55 | 1 | 32 | complex:4941 functions:321 engine:33 types:30 pattern:6 doc:1 |
| extractAfter | Text | 794 | 133 | 18 | 72 | 6 | pattern:792 doc:2 |
| extractBefore | Text | 796 | 133 | 18 | 187 | 6 | pattern:793 doc:2 program:1 |
| extractBetween | Text | 861 | 226 | 24 | 80 | 8 | pattern:859 doc:2 |
| eye | Building arrays | 739 | 206 | 7 | 79 | 5 | optim:492 types:147 engine:71 matrix:16 program:7 doc:6 |
| factor | Special functions and whole numbers | 190 | 25 | 1 | 5 | 2 | numbers:188 doc:2 |
| factorial | Special functions and whole numbers | 88 | 58 | 3 | 11 | 3 | types:49 numbers:32 program:5 doc:2 |
| false | Building arrays | 1496 | 740 | 2 | 116 | 12 | types:622 strings:267 engine:233 plots:208 cell:105 numbers:17 |
| feedback | Control systems | 348 | 7 | 0 | 0 | 0 | control:338 program:9 doc:1 |
| feval | Errors, calls and time | 22 | 8 | 0 | 0 | 0 | language:19 doc:2 program:1 |
| fft | Numerical methods | 236 | 54 | 3 | 72 | 48 | fourier:150 types:49 engine:25 program:7 doc:3 cell:2 |
| fft2 | Signals and filters | 617 | 5 | 0 | 1 | 1 | signal:615 doc:1 program:1 |
| fftshift | Signals and filters | 619 | 4 | 0 | 3 | 1 | signal:616 doc:2 program:1 |
| fieldnames | Cell arrays and structs | 86 | 67 | 0 | 4 | 0 | cell:81 control:1 doc:1 language:1 solve:1 strings:1 |
| fill | Plots | 146 | 124 | 12 | 15 | 4 | plots:135 engine:10 doc:1 |
| filter | Numerical methods | 716 | 42 | 3 | 2 | 279 | numeric:700 engine:6 program:5 cell:3 doc:2 |
| filtfilt | Signals and filters | 315 | 7 | 1 | 2 | 1 | signal:313 doc:1 program:1 |
| find | Data and statistics | 1137 | 101 | 373 | 131 | 103 | data:800 types:149 complex:94 engine:58 program:31 doc:4 |
| fix | Math functions | 533 | 75 | 4 | 18 | 65 | functions:321 engine:153 types:49 pattern:6 doc:2 program:2 |
| flintmax | Number types | 54 | 47 | 2 | 6 | 1 | types:52 doc:2 |
| flip | Building arrays | 577 | 5 | 2 | 8 | 2 | sets:519 types:49 program:5 doc:4 |
| fliplr | Building arrays | 182 | 83 | 2 | 12 | 37 | cell:84 types:49 engine:45 doc:2 program:2 |
| flipud | Building arrays | 57 | 1 | 2 | 7 | 2 | types:49 engine:4 cell:3 doc:1 |
| floor | Math functions | 603 | 80 | 3 | 16 | 60 | functions:321 engine:138 program:82 types:49 pattern:6 plots:6 |
| fminbnd | Numerical methods | 446 | 142 | 9 | 24 | 16 | solve:442 doc:3 program:1 |
| fminsearch | Numerical methods | 378 | 87 | 6 | 15 | 10 | solve:375 doc:2 program:1 |
| fplot | Plots | 584 | 442 | 44 | 50 | 11 | plots:577 program:4 doc:3 |
| fprintf | Text | 101 | 7 | 0 | 0 | 5 | program:76 engine:19 language:3 doc:2 cell:1 |
| freqz | Signals and filters | 749 | 11 | 0 | 2 | 1 | signal:741 control:5 doc:2 program:1 |
| fsolve | Numerical methods | 507 | 191 | 9 | 73 | 18 | optim:503 doc:3 program:1 |
| func2str | Errors, calls and time | 23 | 2 | 0 | 0 | 0 | language:20 doc:2 program:1 |
| fzero | Numerical methods | 154 | 105 | 5 | 17 | 13 | solve:127 engine:12 program:8 doc:4 cell:3 |
| gamma | Special functions and whole numbers | 2309 | 49 | 4 | 11 | 3 | numbers:2258 types:49 doc:2 |
| gammaln | Special functions and whole numbers | 1748 | 14 | 2 | 5 | 2 | numbers:1746 doc:2 |
| gauss2mf | Fuzzy logic | 205 | 29 | 4 | 6 | 2 | fuzzy:203 doc:1 program:1 |
| gaussmf | Fuzzy logic | 174 | 30 | 4 | 6 | 2 | fuzzy:172 doc:1 program:1 |
| gbellmf | Fuzzy logic | 177 | 30 | 4 | 6 | 2 | fuzzy:175 doc:1 program:1 |
| gcd | Math functions | 3227 | 197 | 9 | 25 | 5 | functions:3007 types:196 engine:21 doc:2 pattern:1 |
| gensurf | Fuzzy logic | 17 | 3 | 0 | 0 | 0 | fuzzy:9 program:7 doc:1 |
| gradient | Numerical methods | 631 | 10 | 1 | 2 | 1 | signal:627 doc:3 program:1 |
| gray | Plots | 68 | 24 | 1 | 2 | 1 | engine:57 program:7 cell:2 doc:2 |
| grid | Plots | 153 | 1 | 0 | 0 | 0 | program:145 engine:7 doc:1 |
| hamming | Signals and filters | 89 | 1 | 1 | 0 | 0 | signal:88 doc:1 |
| hann | Signals and filters | 108 | 7 | 0 | 0 | 0 | signal:104 doc:2 program:2 |
| hex2dec | Bits and bases | 63 | 5 | 0 | 0 | 0 | engine:57 cell:2 doc:2 program:2 |
| histcounts | Data and statistics | 2423 | 16 | 2 | 2 | 1 | interp:2420 doc:2 program:1 |
| histogram | Plots | 650 | 252 | 119 | 36 | 9 | plots:315 figure:309 engine:15 program:9 doc:2 |
| hold | Plots | 98 | 5 | 0 | 0 | 0 | program:84 engine:9 doc:4 cell:1 |
| horzcat | Building arrays | 237 | 51 | 8 | 27 | 25 | types:196 engine:34 cell:5 doc:2 |
| hot | Plots | 70 | 25 | 1 | 2 | 1 | engine:61 program:5 cell:2 doc:2 |
| hypot | Math functions | 4105 | 202 | 53 | 41 | 13 | functions:3741 types:211 engine:130 program:20 doc:3 |
| idivide | Number types | 442 | 303 | 18 | 42 | 7 | types:440 doc:2 |
| ifft | Numerical methods | 164 | 2 | 0 | 54 | 49 | fourier:158 engine:3 cell:2 doc:1 |
| ifft2 | Signals and filters | 306 | 1 | 0 | 1 | 0 | signal:304 doc:1 program:1 |
| ifftshift | Signals and filters | 605 | 0 | 0 | 0 | 0 | signal:603 doc:1 program:1 |
| imag | Complex numbers | 122 | 55 | 3 | 6 | 62 | engine:58 types:49 program:10 cell:2 doc:2 interp:1 |
| imagesc | Plots | 74 | 10 | 1 | 1 | 1 | program:48 engine:19 doc:7 |
| impulse | Control systems | 349 | 0 | 0 | 0 | 0 | control:347 doc:2 |
| ind2sub | Building arrays | 162 | 10 | 0 | 1 | 0 | sets:158 doc:2 program:2 |
| inf | Math functions | 85 | 27 | 12 | 1 | 10 | engine:83 doc:1 program:1 |
| int16 | Number types | 630 | 18 | 32 | 14 | 1 | types:628 doc:2 |
| int2str | Text | 95 | 44 | 6 | 15 | 2 | types:49 strings:43 doc:3 |
| int32 | Number types | 651 | 19 | 24 | 14 | 1 | types:645 doc:5 program:1 |
| int64 | Number types | 1805 | 620 | 27 | 19 | 2 | types:1803 doc:2 |
| int8 | Number types | 11405 | 6865 | 365 | 1887 | 175 | types:11396 doc:9 |
| integral | Numerical methods | 739 | 209 | 11 | 30 | 21 | solve:726 program:9 doc:4 |
| integral2 | Numerical methods | 491 | 288 | 12 | 36 | 24 | optim:485 program:4 doc:2 |
| interp1 | Numerical methods | 6636 | 2105 | 1647 | 20 | 306 | interp:5767 numeric:701 types:147 engine:10 doc:6 cell:3 |
| interp2 | Numerical methods | 1433 | 21 | 3 | 2 | 1 | interp:1429 doc:2 program:2 |
| intersect | Sets | 863 | 0 | 1 | 1 | 851 | sets:861 doc:2 |
| intmax | Number types | 1111 | 610 | 2 | 14 | 1 | types:1107 doc:2 program:2 |
| intmin | Number types | 625 | 363 | 4 | 16 | 2 | types:623 doc:2 |
| inv | Numerical methods | 518 | 3 | 111 | 37 | 199 | numeric:500 engine:12 cell:2 doc:2 language:1 program:1 |
| iqr | Data and statistics | 514 | 3 | 1 | 1 | 0 | stats:511 program:2 doc:1 |
| isa | Number types | 101 | 37 | 4 | 12 | 2 | types:98 doc:2 control:1 |
| iscell | Cell arrays and structs | 156 | 63 | 2 | 12 | 1 | cell:103 types:49 doc:2 control:1 interp:1 |
| iscellstr | Text | 116 | 7 | 3 | 29 | 1 | strings:114 doc:2 |
| ischar | Text | 85 | 7 | 5 | 14 | 2 | types:49 strings:34 doc:2 |
| iscolumn | Building arrays | 254 | 0 | 0 | 0 | 0 | sets:252 doc:2 |
| isempty | Logic | 209 | 97 | 2 | 32 | 11 | cell:150 types:49 engine:6 doc:3 control:1 |
| isequal | Logic | 1658 | 184 | 163 | 470 | 59 | strings:945 fuzzy:500 types:200 doc:4 control:3 engine:2 |
| isfield | Cell arrays and structs | 90 | 53 | 0 | 3 | 0 | cell:86 doc:2 control:1 language:1 |
| isfinite | Logic | 54 | 8 | 4 | 6 | 2 | types:49 cell:2 engine:2 doc:1 |
| isfloat | Number types | 51 | 0 | 2 | 6 | 1 | types:49 doc:2 |
| isinf | Logic | 54 | 8 | 3 | 6 | 2 | types:49 cell:2 engine:2 doc:1 |
| isinteger | Number types | 51 | 0 | 2 | 6 | 1 | types:49 doc:2 |
| islogical | Logic | 59 | 1 | 2 | 6 | 1 | types:49 cell:4 engine:3 doc:2 interp:1 |
| ismatrix | Building arrays | 302 | 0 | 2 | 7 | 1 | sets:252 types:49 doc:1 |
| ismember | Sets | 1076 | 181 | 9 | 27 | 6 | sets:875 types:196 doc:4 program:1 |
| isnan | Logic | 65 | 9 | 9 | 6 | 2 | types:49 engine:8 cell:3 program:3 doc:2 |
| isnumeric | Logic | 84 | 7 | 5 | 14 | 2 | types:49 strings:33 doc:2 |
| isprime | Special functions and whole numbers | 186 | 18 | 1 | 5 | 2 | numbers:184 doc:2 |
| isreal | Complex numbers | 59 | 18 | 2 | 7 | 6 | types:49 doc:4 engine:4 cell:2 |
| isrow | Building arrays | 256 | 1 | 0 | 0 | 0 | sets:254 doc:2 |
| isscalar | Building arrays | 305 | 0 | 2 | 6 | 1 | sets:254 types:49 doc:2 |
| isstring | Text | 35 | 7 | 3 | 8 | 1 | strings:33 doc:2 |
| isstruct | Cell arrays and structs | 106 | 74 | 0 | 5 | 0 | cell:102 doc:2 control:1 language:1 |
| isvector | Building arrays | 308 | 0 | 2 | 8 | 1 | sets:257 types:49 doc:2 |
| jet | Plots | 65 | 23 | 1 | 2 | 1 | engine:60 cell:2 program:2 doc:1 |
| join | Text | 735 | 96 | 12 | 233 | 4 | pattern:731 doc:3 program:1 |
| kron | Numerical methods | 272 | 233 | 8 | 36 | 39 | types:196 engine:71 cell:3 doc:2 |
| kurtosis | Data and statistics | 509 | 2 | 0 | 164 | 0 | stats:508 doc:1 |
| lcm | Math functions | 3018 | 11 | 0 | 1 | 0 | functions:3000 engine:16 doc:2 |
| legend | Plots | 254 | 20 | 1 | 2 | 0 | program:200 engine:51 doc:3 |
| length | Building arrays | 58 | 1 | 2 | 7 | 2 | types:49 engine:5 cell:2 doc:2 |
| linprog | Numerical methods | 830 | 272 | 12 | 228 | 24 | optim:826 doc:2 program:2 |
| linspace | Building arrays | 1655 | 358 | 23 | 58 | 323 | engine:625 matrix:500 types:196 control:160 program:103 solve:53 |
| log | Math functions | 2354 | 5 | 56 | 1 | 1 | complex:1941 functions:321 program:30 types:30 plots:8 doc:7 |
| log10 | Math functions | 2312 | 2 | 58 | 1 | 1 | complex:1941 functions:321 types:30 program:11 pattern:6 engine:2 |
| log1p | Math functions | 5331 | 19 | 62 | 1 | 27 | complex:4941 functions:321 engine:31 types:30 pattern:6 doc:2 |
| log2 | Math functions | 2315 | 2 | 59 | 1 | 0 | complex:1941 functions:321 types:30 program:14 pattern:6 engine:2 |
| logical | Logic | 66 | 27 | 3 | 7 | 3 | types:50 engine:12 cell:3 doc:1 |
| loglog | Plots | 70 | 25 | 1 | 4 | 2 | engine:47 program:22 doc:1 |
| logspace | Building arrays | 42 | 21 | 1 | 6 | 1 | engine:30 program:6 cell:3 doc:3 |
| lower | Text | 117 | 20 | 3 | 32 | 1 | strings:115 doc:1 program:1 |
| lsim | Control systems | 503 | 8 | 0 | 165 | 0 | control:499 doc:2 program:2 |
| lsqcurvefit | Numerical methods | 970 | 192 | 8 | 162 | 16 | optim:967 doc:2 program:1 |
| lu | Numerical methods | 984 | 28 | 4 | 10 | 303 | linalg:888 engine:91 doc:3 cell:2 |
| magic | Building arrays | 100 | 37 | 1 | 4 | 1 | engine:48 sets:46 doc:4 program:2 |
| mamfis | Fuzzy logic | 370 | 10 | 0 | 0 | 0 | fuzzy:351 doc:13 program:6 |
| margin | Control systems | 392 | 1 | 0 | 0 | 0 | control:382 program:8 doc:2 |
| mat2str | Text | 1889 | 197 | 47 | 678 | 197 | strings:1688 types:198 doc:3 |
| max | Data and statistics | 2300 | 310 | 459 | 314 | 232 | data:1265 types:469 program:202 engine:161 complex:120 sets:40 |
| mean | Data and statistics | 1443 | 164 | 422 | 164 | 250 | data:824 types:204 complex:188 engine:92 program:79 sets:51 |
| median | Data and statistics | 1176 | 111 | 426 | 121 | 258 | data:824 complex:188 engine:109 types:49 doc:3 program:2 |
| mesh | Plots | 5 | 1 | 1 | 1 | 0 | engine:4 doc:1 |
| meshgrid | Building arrays | 418 | 14 | 0 | 7 | 1 | interp:350 engine:27 program:27 doc:12 cell:2 |
| min | Data and statistics | 1438 | 168 | 398 | 177 | 185 | data:824 types:323 complex:120 engine:95 program:65 pattern:8 |
| mod | Math functions | 3087 | 112 | 53 | 25 | 8 | functions:2741 types:259 program:53 engine:29 doc:3 pattern:2 |
| mode | Data and statistics | 1279 | 14 | 413 | 169 | 2 | data:1224 engine:40 cell:11 doc:4 |
| movmean | Data and statistics | 535 | 12 | 5 | 1 | 0 | stats:531 doc:3 program:1 |
| nan | Math functions | 296 | 196 | 296 | 11 | 24 | engine:287 solve:5 program:3 optim:1 |
| nargin | Errors, calls and time | 21 | 5 | 0 | 0 | 0 | language:21 |
| narginchk | Errors, calls and time | 6 | 4 | 0 | 0 | 0 | language:6 |
| nargout | Errors, calls and time | 14 | 1 | 0 | 0 | 0 | language:13 doc:1 |
| nchoosek | Special functions and whole numbers | 606 | 255 | 11 | 39 | 12 | numbers:403 types:196 program:5 doc:2 |
| nnz | Data and statistics | 318 | 22 | 3 | 7 | 2 | sets:264 types:49 program:3 doc:2 |
| norm | Numerical methods | 1799 | 198 | 134 | 3 | 777 | eigen:945 numeric:801 engine:29 program:15 doc:6 cell:2 |
| normcdf | Probability | 1421 | 4 | 1 | 0 | 0 | stats:1417 doc:3 program:1 |
| norminv | Probability | 712 | 3 | 1 | 0 | 0 | stats:710 doc:2 |
| normpdf | Probability | 725 | 9 | 2 | 1 | 1 | stats:723 doc:2 |
| not | Logic | 54 | 22 | 2 | 6 | 2 | types:49 cell:2 engine:2 doc:1 |
| nthroot | Math functions | 2392 | 47 | 41 | 16 | 4 | functions:2253 engine:137 doc:2 |
| null | Numerical methods | 607 | 24 | 1 | 6 | 192 | linalg:529 engine:73 doc:3 cell:2 |
| num2cell | Cell arrays and structs | 208 | 86 | 2 | 21 | 7 | cell:157 types:49 doc:2 |
| num2str | Text | 2619 | 66 | 78 | 20 | 16 | text:2384 types:149 engine:76 doc:6 program:2 cell:1 |
| numel | Building arrays | 414 | 166 | 10 | 49 | 2 | cell:186 program:88 types:49 sets:46 engine:14 interp:10 |
| nyquist | Control systems | 30 | 1 | 0 | 0 | 0 | control:28 doc:1 program:1 |
| ode15s | Numerical methods | 498 | 223 | 11 | 110 | 20 | optim:494 doc:2 program:2 |
| ode23 | Numerical methods | 600 | 205 | 12 | 45 | 51 | solve:598 doc:1 program:1 |
| ode45 | Numerical methods | 625 | 209 | 12 | 46 | 51 | solve:595 program:15 engine:8 doc:7 |
| odeset | Numerical methods | 945 | 340 | 19 | 60 | 74 | solve:655 optim:284 program:5 doc:1 |
| ones | Building arrays | 976 | 226 | 16 | 57 | 6 | optim:565 types:245 engine:82 program:67 control:7 doc:5 |
| optimset | Numerical methods | 760 | 317 | 17 | 98 | 34 | solve:569 optim:187 program:3 doc:1 |
| or | Logic | 5 | 3 | 0 | 1 | 0 | cell:3 doc:1 engine:1 |
| orth | Numerical methods | 614 | 23 | 2 | 5 | 206 | linalg:529 engine:81 cell:2 doc:2 |
| pad | Text | 925 | 245 | 30 | 203 | 10 | pattern:922 doc:2 program:1 |
| parallel | Control systems | 5 | 1 | 0 | 0 | 0 | control:4 doc:1 |
| patch | Plots | 457 | 384 | 40 | 50 | 10 | plots:454 doc:2 program:1 |
| pchip | Numerical methods | 705 | 2 | 0 | 0 | 0 | interp:702 program:2 doc:1 |
| perms | Special functions and whole numbers | 40 | 11 | 1 | 5 | 2 | numbers:38 doc:2 |
| pi | Math functions | 556 | 153 | 0 | 29 | 11 | engine:375 program:131 doc:30 strings:10 signal:4 solve:3 |
| pie | Plots | 526 | 312 | 32 | 40 | 8 | plots:522 doc:2 program:1 types:1 |
| pimf | Fuzzy logic | 179 | 29 | 4 | 6 | 2 | fuzzy:177 doc:1 program:1 |
| pinv | Numerical methods | 698 | 20 | 3 | 6 | 123 | linalg:657 engine:36 doc:3 cell:2 |
| plot | Plots | 1072 | 499 | 28 | 68 | 22 | engine:369 types:246 plots:216 program:206 doc:32 cell:3 |
| plot3 | Plots | 110 | 78 | 3 | 8 | 3 | engine:104 program:4 doc:2 |
| plotmf | Fuzzy logic | 22 | 6 | 0 | 0 | 0 | fuzzy:11 program:9 doc:2 |
| poisspdf | Probability | 715 | 2 | 1 | 0 | 0 | stats:712 doc:2 program:1 |
| polarplot | Plots | 475 | 298 | 117 | 30 | 18 | engine:469 doc:3 program:3 |
| pole | Control systems | 334 | 2 | 0 | 0 | 0 | control:328 program:5 doc:1 |
| polyder | Numerical methods | 925 | 10 | 0 | 1 | 1 | signal:922 doc:3 |
| polyfit | Numerical methods | 527 | 118 | 500 | 1 | 179 | numeric:500 program:17 engine:5 cell:3 doc:2 |
| polyint | Numerical methods | 315 | 6 | 2 | 2 | 0 | signal:313 doc:2 |
| polyval | Numerical methods | 1325 | 31 | 34 | 37 | 313 | numeric:801 solve:500 program:11 engine:7 cell:3 doc:3 |
| prctile | Data and statistics | 509 | 1 | 0 | 0 | 0 | stats:507 doc:1 program:1 |
| primes | Special functions and whole numbers | 237 | 73 | 3 | 11 | 3 | numbers:186 types:49 doc:2 |
| probor | Fuzzy logic | 12 | 2 | 0 | 3 | 0 | fuzzy:10 doc:2 |
| prod | Data and statistics | 1307 | 142 | 411 | 134 | 249 | data:824 types:198 complex:188 engine:93 doc:3 program:1 |
| psigmf | Fuzzy logic | 196 | 28 | 4 | 6 | 2 | fuzzy:195 doc:1 |
| qr | Numerical methods | 1061 | 80 | 6 | 20 | 311 | linalg:974 engine:82 doc:3 cell:2 |
| quadprog | Numerical methods | 806 | 253 | 11 | 270 | 22 | optim:802 doc:2 program:2 |
| quantile | Data and statistics | 580 | 61 | 5 | 9 | 2 | stats:529 types:49 doc:2 |
| quiver | Plots | 202 | 102 | 30 | 9 | 2 | engine:198 doc:2 program:2 |
| rad2deg | Math functions | 516 | 0 | 1 | 0 | 0 | functions:514 doc:1 interp:1 |
| rand | Building arrays | 77 | 0 | 0 | 0 | 0 | program:51 random:10 engine:9 doc:7 |
| randi | Building arrays | 103 | 12 | 0 | 0 | 1 | sets:93 program:7 doc:3 |
| randn | Building arrays | 76 | 0 | 0 | 0 | 0 | program:60 random:9 engine:4 doc:3 |
| randperm | Building arrays | 68 | 6 | 0 | 0 | 0 | engine:63 program:3 doc:2 |
| rank | Numerical methods | 702 | 23 | 4 | 10 | 123 | linalg:657 engine:40 doc:3 cell:2 |
| real | Complex numbers | 142 | 51 | 3 | 6 | 75 | engine:69 types:49 program:20 cell:2 doc:2 |
| realmax | Math functions | 59 | 48 | 2 | 6 | 1 | types:51 sets:6 doc:2 |
| realmin | Math functions | 104 | 80 | 4 | 12 | 2 | types:99 sets:3 doc:2 |
| regexp | Text | 6960 | 1502 | 24 | 322 | 2508 | pattern:6951 doc:5 program:4 |
| regexpi | Text | 65 | 47 | 6 | 8 | 2 | pattern:64 doc:1 |
| regexprep | Text | 3064 | 1002 | 21 | 644 | 7 | pattern:3060 doc:3 program:1 |
| rem | Math functions | 3025 | 117 | 51 | 26 | 5 | functions:2741 types:256 engine:25 doc:2 pattern:1 |
| replace | Text | 1621 | 1025 | 151 | 874 | 52 | strings:1619 doc:2 |
| repmat | Building arrays | 449 | 133 | 22 | 71 | 4 | matrix:200 types:147 cell:84 engine:14 doc:2 program:2 |
| reshape | Building arrays | 652 | 308 | 34 | 422 | 38 | engine:278 matrix:200 types:157 program:10 cell:4 doc:3 |
| residue | Numerical methods | 629 | 7 | 1 | 9 | 3 | signal:625 doc:3 program:1 |
| rethrow | Errors, calls and time | 26 | 26 | 0 | 0 | 0 | language:26 |
| rlim | Plots | 41 | 27 | 1 | 2 | 1 | engine:40 doc:1 |
| rlocus | Control systems | 217 | 5 | 0 | 0 | 0 | control:215 doc:2 |
| rmfield | Cell arrays and structs | 89 | 74 | 0 | 1 | 0 | cell:86 control:1 doc:1 language:1 |
| rng | Building arrays | 144 | 10 | 0 | 0 | 0 | program:66 engine:62 doc:13 cell:3 |
| roots | Numerical methods | 550 | 10 | 3 | 2 | 210 | eigen:522 engine:16 program:6 doc:4 cell:2 |
| rot90 | Building arrays | 566 | 4 | 2 | 8 | 2 | sets:513 types:49 doc:3 program:1 |
| round | Math functions | 1231 | 97 | 4 | 22 | 47 | functions:945 engine:217 types:49 pattern:8 program:7 doc:3 |
| scatter | Plots | 50 | 34 | 0 | 2 | 1 | engine:43 program:5 doc:2 |
| scatter3 | Plots | 364 | 323 | 32 | 40 | 8 | plots:361 doc:2 program:1 |
| semilogx | Plots | 9 | 0 | 0 | 0 | 0 | program:5 engine:3 doc:1 |
| semilogy | Plots | 76 | 26 | 1 | 4 | 2 | engine:48 program:27 doc:1 |
| series | Control systems | 5 | 1 | 0 | 0 | 0 | control:4 doc:1 |
| setdiff | Sets | 866 | 3 | 1 | 1 | 850 | sets:863 doc:2 program:1 |
| setxor | Sets | 855 | 0 | 0 | 0 | 850 | sets:854 doc:1 |
| sgtitle | Plots | 587 | 547 | 52 | 65 | 13 | plots:585 doc:1 program:1 |
| shading | Plots | 35 | 24 | 1 | 2 | 1 | engine:31 program:3 doc:1 |
| showrule | Fuzzy logic | 1012 | 3 | 0 | 0 | 0 | fuzzy:1007 doc:3 program:2 |
| sigmf | Fuzzy logic | 189 | 29 | 4 | 6 | 2 | fuzzy:187 doc:1 program:1 |
| sign | Math functions | 583 | 61 | 13 | 11 | 65 | functions:321 engine:152 types:96 pattern:6 plots:6 doc:2 |
| sin | Math functions | 4617 | 1857 | 198 | 287 | 61 | complex:1941 strings:604 types:600 plots:492 functions:321 engine:252 |
| sind | Math functions | 528 | 5 | 2 | 1 | 1 | functions:514 interp:12 doc:2 |
| single | Number types | 9470 | 4901 | 663 | 1135 | 117 | types:9458 program:7 doc:5 |
| sinh | Math functions | 2303 | 2 | 58 | 1 | 1 | complex:1941 functions:321 types:30 pattern:6 engine:2 program:2 |
| size | Building arrays | 430 | 65 | 4 | 13 | 2 | optim:151 cell:92 program:76 types:50 engine:48 doc:7 |
| skewness | Data and statistics | 517 | 3 | 1 | 108 | 0 | stats:514 doc:2 program:1 |
| smf | Fuzzy logic | 169 | 30 | 4 | 6 | 2 | fuzzy:165 program:3 doc:1 |
| sort | Data and statistics | 3996 | 159 | 1370 | 375 | 562 | data:2848 interp:510 complex:240 types:234 engine:137 program:16 |
| sortrows | Data and statistics | 1025 | 9 | 2 | 2 | 1 | sets:1021 doc:3 program:1 |
| spline | Numerical methods | 1415 | 7 | 0 | 2 | 1 | interp:1411 doc:2 program:2 |
| split | Text | 1971 | 500 | 15 | 279 | 5 | pattern:1966 doc:4 program:1 |
| sprintf | Text | 15821 | 1667 | 286 | 1022 | 1558 | text:9480 pattern:5430 strings:608 types:156 engine:117 program:23 |
| sqrt | Math functions | 2611 | 90 | 60 | 13 | 73 | complex:1941 functions:321 engine:151 program:93 types:79 pattern:6 |
| ss | Control systems | 188 | 12 | 1 | 1 | 0 | control:185 program:2 doc:1 |
| sscanf | Text | 1197 | 342 | 21 | 123 | 5 | pattern:1190 doc:5 program:2 |
| stairs | Plots | 84 | 28 | 1 | 4 | 1 | engine:51 program:32 doc:1 |
| startsWith | Text | 929 | 568 | 150 | 447 | 53 | strings:928 doc:1 |
| std | Data and statistics | 941 | 100 | 284 | 118 | 50 | data:800 engine:86 types:49 program:4 doc:2 |
| stem | Plots | 64 | 27 | 1 | 4 | 1 | engine:51 program:12 doc:1 |
| step | Control systems | 445 | 18 | 0 | 1 | 0 | control:422 program:20 doc:2 signal:1 |
| str2double | Text | 2089 | 8 | 10 | 3 | 1 | text:2055 engine:15 pattern:9 doc:5 program:4 strings:1 |
| str2func | Errors, calls and time | 17 | 7 | 0 | 1 | 0 | language:15 doc:2 |
| strcat | Text | 1545 | 912 | 169 | 708 | 58 | strings:1346 types:196 doc:3 |
| strcmp | Text | 881 | 59 | 147 | 429 | 51 | strings:879 doc:2 |
| strcmpi | Text | 881 | 66 | 148 | 427 | 51 | strings:880 doc:1 |
| strfind | Text | 1364 | 693 | 155 | 551 | 53 | strings:1264 types:98 doc:2 |
| string | Text | 2443 | 1161 | 1754 | 415 | 51 | strings:1172 interp:511 plots:416 pattern:152 sets:100 types:51 |
| strip | Text | 1491 | 239 | 27 | 36 | 9 | pattern:1489 doc:2 |
| strjoin | Text | 790 | 418 | 11 | 354 | 2 | strings:786 doc:3 program:1 |
| strlength | Text | 318 | 45 | 2 | 8 | 1 | interp:251 types:49 engine:15 doc:2 cell:1 |
| strncmp | Text | 1337 | 166 | 153 | 610 | 53 | strings:1336 doc:1 |
| strrep | Text | 990 | 638 | 151 | 478 | 53 | strings:983 program:5 doc:2 |
| strsplit | Text | 763 | 245 | 11 | 232 | 5 | strings:759 doc:4 |
| strtrim | Text | 96 | 21 | 4 | 15 | 1 | strings:94 doc:2 |
| struct | Cell arrays and structs | 3920 | 1878 | 68 | 1122 | 105 | cell:2020 types:621 strings:600 plots:208 optim:124 solve:123 |
| structfun | Cell arrays and structs | 21 | 10 | 0 | 0 | 2 | interp:17 doc:2 language:1 types:1 |
| sub2ind | Building arrays | 164 | 15 | 0 | 1 | 151 | sets:162 doc:2 |
| subplot | Plots | 377 | 4 | 0 | 0 | 1 | program:365 engine:8 doc:4 |
| sugfis | Fuzzy logic | 172 | 1 | 0 | 0 | 0 | fuzzy:170 doc:1 program:1 |
| sum | Data and statistics | 1909 | 225 | 414 | 173 | 272 | data:824 types:276 solve:274 complex:188 program:152 engine:134 |
| surf | Plots | 35 | 10 | 0 | 0 | 1 | engine:16 program:11 doc:7 cell:1 |
| svd | Numerical methods | 2251 | 15 | 4 | 13 | 749 | eigen:2215 engine:25 doc:5 program:4 cell:2 |
| tan | Math functions | 2313 | 3 | 48 | 1 | 1 | complex:1941 functions:321 types:30 plots:7 pattern:6 doc:3 |
| tand | Math functions | 516 | 0 | 1 | 0 | 0 | functions:514 doc:1 interp:1 |
| tanh | Math functions | 2303 | 2 | 57 | 1 | 1 | complex:1941 functions:321 types:30 pattern:6 engine:2 program:2 |
| tcdf | Probability | 720 | 5 | 1 | 0 | 0 | stats:716 doc:2 program:2 |
| text | Plots | 2550 | 2438 | 221 | 279 | 57 | plots:2475 engine:54 program:18 doc:2 types:1 |
| tf | Control systems | 747 | 28 | 1 | 2 | 2 | control:717 doc:26 program:4 |
| thetalim | Plots | 41 | 28 | 1 | 2 | 1 | engine:40 doc:1 |
| throw | Errors, calls and time | 6 | 6 | 0 | 0 | 0 | language:6 |
| tic | Errors, calls and time | 12 | 1 | 0 | 0 | 0 | language:9 doc:2 program:1 |
| title | Plots | 1078 | 594 | 54 | 77 | 14 | plots:588 program:428 types:49 engine:10 doc:2 cell:1 |
| toc | Errors, calls and time | 20 | 9 | 0 | 0 | 0 | language:17 doc:2 program:1 |
| trace | Numerical methods | 49 | 27 | 0 | 1 | 36 | engine:43 cell:2 doc:2 program:2 |
| trapmf | Fuzzy logic | 182 | 29 | 4 | 6 | 2 | fuzzy:177 program:4 doc:1 |
| trapz | Data and statistics | 3562 | 83 | 1430 | 326 | 650 | data:2840 complex:585 engine:120 program:14 doc:3 |
| tril | Building arrays | 46 | 22 | 0 | 0 | 27 | engine:40 cell:2 doc:2 program:2 |
| trimf | Fuzzy logic | 188 | 30 | 4 | 6 | 2 | fuzzy:177 program:10 doc:1 |
| triu | Building arrays | 64 | 36 | 1 | 5 | 32 | engine:55 program:5 cell:2 doc:2 |
| true | Building arrays | 4207 | 1967 | 74 | 449 | 74 | types:1148 strings:802 cell:487 interp:438 plots:416 engine:392 |
| typecast | Number types | 285 | 100 | 15 | 12 | 2 | types:278 program:4 doc:3 |
| uint16 | Number types | 630 | 13 | 29 | 14 | 1 | types:629 doc:1 |
| uint32 | Number types | 638 | 10 | 35 | 15 | 1 | types:632 program:5 doc:1 |
| uint64 | Number types | 2595 | 1069 | 117 | 251 | 41 | types:2594 doc:1 |
| uint8 | Number types | 1794 | 662 | 28 | 36 | 4 | types:1786 doc:6 program:2 |
| union | Sets | 878 | 8 | 1 | 2 | 851 | sets:875 doc:3 |
| unique | Data and statistics | 4727 | 139 | 2722 | 549 | 759 | data:3358 interp:1007 types:178 engine:166 program:9 doc:8 |
| unwrap | Signals and filters | 621 | 5 | 2 | 4 | 2 | signal:620 doc:1 |
| upper | Text | 165 | 57 | 6 | 23 | 3 | strings:112 types:49 doc:2 interp:1 program:1 |
| var | Data and statistics | 2162 | 104 | 840 | 230 | 431 | data:1624 complex:376 engine:104 types:49 program:5 doc:4 |
| vertcat | Building arrays | 218 | 89 | 8 | 25 | 4 | types:196 engine:17 cell:4 doc:1 |
| view | Plots | 19 | 9 | 1 | 0 | 1 | engine:14 program:3 doc:2 |
| warning | Errors, calls and time | 231 | 8 | 0 | 1 | 0 | language:227 doc:4 |
| xcorr | Signals and filters | 833 | 11 | 1 | 2 | 1 | signal:830 doc:2 program:1 |
| xlabel | Plots | 805 | 516 | 48 | 60 | 12 | plots:540 program:262 engine:2 doc:1 |
| xlim | Plots | 47 | 23 | 1 | 2 | 1 | engine:40 program:5 cell:1 doc:1 |
| xline | Plots | 256 | 200 | 15 | 43 | 15 | engine:242 program:12 doc:1 plots:1 |
| xor | Logic | 208 | 81 | 9 | 25 | 5 | types:196 engine:4 program:4 cell:3 doc:1 |
| xscale | Plots | 49 | 43 | 4 | 5 | 1 | plots:46 program:2 doc:1 |
| xticklabels | Plots | 50 | 20 | 4 | 5 | 1 | plots:46 doc:3 program:1 |
| xticks | Plots | 55 | 37 | 4 | 6 | 1 | plots:52 program:2 doc:1 |
| ylabel | Plots | 231 | 0 | 0 | 1 | 0 | program:227 doc:3 engine:1 |
| ylim | Plots | 47 | 22 | 1 | 2 | 1 | engine:40 program:4 doc:3 |
| yline | Plots | 205 | 157 | 14 | 39 | 14 | engine:199 program:5 doc:1 |
| yscale | Plots | 48 | 43 | 4 | 5 | 1 | plots:46 doc:1 program:1 |
| yticklabels | Plots | 49 | 21 | 4 | 5 | 1 | plots:46 doc:2 program:1 |
| yticks | Plots | 48 | 34 | 4 | 5 | 1 | plots:46 doc:1 program:1 |
| yyaxis | Plots | 54 | 47 | 4 | 5 | 1 | plots:50 doc:2 program:2 |
| zero | Control systems | 328 | 0 | 0 | 0 | 0 | control:327 doc:1 |
| zeros | Building arrays | 3747 | 1467 | 75 | 2860 | 162 | types:1232 sets:673 strings:598 optim:352 solve:260 plots:210 |
| zlabel | Plots | 552 | 518 | 48 | 60 | 12 | plots:540 program:7 engine:4 doc:1 |
| zlim | Plots | 41 | 22 | 1 | 2 | 1 | engine:40 doc:1 |
| zmf | Fuzzy logic | 184 | 30 | 4 | 6 | 2 | fuzzy:182 doc:1 program:1 |
| zscale | Plots | 48 | 43 | 4 | 5 | 1 | plots:46 doc:1 program:1 |
| zscore | Data and statistics | 518 | 4 | 1 | 166 | 0 | stats:515 doc:2 program:1 |

## 8. What was not verified

- MATLAB was run only for the lines of section 9 (MATLAB Online, R2026b Update 2). A finding with a line "MATLAB R2026b:" was checked there. Every other statement about what MATLAB does comes from memory of its public documentation. Its own source was never read.
- The fuzzy functions were not available in the MATLAB session, so nothing about them was run there (findings 117 and 118).
- The `function` forms (`function y = f(~)`, the same name twice in a header, `clear` inside a function) need a file and were not run in MATLAB.
- The page findings marked "by reading" or "plausible" with no "Checked again" line were not tried in a browser: #63, #64, #79, #55, #56, #70, #81, #82, #73.
- No screen reader, no real phone and no touch input were used. The phone size was a 375 px window of desktop Chromium. Firefox and Safari were not tried.
- The exported PDF, PNG and JPG files were checked for existing and for their type, not opened and looked at.
- Contrast was computed from the palette, not measured on the page: muted text on the background 6.5:1, on a surface 6.1:1, purple on the background 5.9:1.
- Only six of the 211 example plots were looked at as pictures. The overlap of labels in the others comes from measuring the boxes of the texts.
- The reference files (`*_ref.py`, `oracle.py`) were not compared line by line with the JavaScript. They were classed as copies from their headers, their structure and the bit-equal results.
- complex.js was not compared line by line with glibc. Its evidence is the battery (139,112 cases, passing).
- The large batteries (engine, program, cell, strings, data, text, syntax, workspace, figure, complex) were counted through their json, not read line by line.
- The mutation sampling changed 36 lines out of 18,798. It says where to look, not how good the tests are as a whole.
- `alisti/INSTALL.md` was read, not followed on a clean machine.
- Running time and memory were measured only where a finding says so.

## 9. Checked in MATLAB R2026b

About 220 lines were typed in the Command Window of MATLAB Online (R2026b Update 2) and the outputs read. No file of MATLAB was opened or read. The same lines were then run in Alisti. The fuzzy functions were not available in that session.

### 9.1 What it did to the findings

- Checked and standing: the 56 findings that now carry a line "MATLAB R2026b:" in chapter 5. The value MATLAB gave is in that line.
- Withdrawn, because MATLAB does what Alisti does: 26 (`magic(2)`), 88 (`ok || error(...)`), 96 (assigning into `[]`), 108 (`max(zeros(0,0), [], 1)`), 124 (`mat2str` of text), 125 (the variable of a loop that never ran).
- Narrowed: 2 (`fzero` from 5e-324 gets no answer in MATLAB either), 17 (`quadprog`: MATLAB does not solve the case either), 97 (only `1:[]` and `a:b:c:d`), 99 (only `trapz([])`), 102 (only the forms with `[]`), 103 (only `diff` of a scalar), 110 (only `polyval`).
- Decision D2 is settled by the run: MATLAB refuses `**`, × ÷ −, `_x` and a repeated name.

### 9.2 Lines where Alisti and MATLAB agree

Alisti gives the same as MATLAB R2026b in each line below. Where the README says "not checked against MATLAB" for one of them, that note can go.

| Line | Both give |
|---|---|
| `magic(2)` | [1 3; 4 2] |
| `k after for k = 1:0, end` | 0×0 |
| `assert('a')` | passes |
| `x = [true false]; x(2) = 5` | logical [1 1] |
| `x = []; x(1) = 'a'; class(x)` | 'double' |
| `x >= 0 \|\| error('...') ; true && disp(1)` | an error: the right side gives no value |
| `mat2str('abc')` | 'abc' in single quotes |
| `size(max(zeros(0,0), [], 1))` | [0 0] |
| `diff([1 2 4; 3 7 15], 2)` | 0×3 |
| `sprintf('a%db')` | 'a' |
| `[1 2]:5` | error |
| `conv([], [1 2])` | error |
| `bitand(uint8(7), 2.5)` | error |
| `[gamma(-1), gamma(0), beta(0,0)]` | [Inf Inf NaN] |
| `factor(0), factor(1)` | 0, 1 |
| `nchoosek(3, 5)` | error |
| `size(regexp('abc', 'x')) ; with 'match', 'once'` | 0×0 ; '' 0×0 for char, <missing> for a string |
| `replace('abcd', {'ab', 'abc'}, {'X', 'Y'})` | 'Xcd' (the first of the list wins) |
| `[c, ia] = unique([3 1 3 1], 'stable', 'last')` | c = [3 1], ia = [3; 4] |
| `num2str([1.5 2.25; 3 4])` | '1.5        2.25' ; '  3           4' |
| `num2str(pi), num2str(0.1 + 0.2), num2str(123456789.123), num2str(-0), num2str([1 NaN Inf])` | '3.1416', '0.3', '123456789.123', '0', '1  NaN  Inf' |
| `num2str(1+2i) ; num2str(single(0.1))` | '1+2i' ; '0.1' |
| `sprintf('%d', 1.5) ; sprintf('%d %d\|', 1)` | '1.500000e+00' ; '1 ' |
| `strcmp('', sprintf(''))` | 0 |
| `1 ./ cummax([-0 0])` | [-Inf -Inf] |
| `eps(realmax)` | 1.9958e+292 |
| `sort([3 NaN 1], 'descend')` | [NaN 3 1] |
| `[int8(2.5), int8(-2.5), int8(200)] ; uint8(3) - uint8(5) ; int8(5) / int8(2)` | [3 -3 127] ; 0 ; 3 |
| `class(sum(int8([100 100]))) ; class(single(1) + 1)` | 'double' ; 'single' |
| `isreal(fft([1 1]))` | true |
| `[mod(5, 0), rem(5, 0), mod(-1, 3), mod(5, Inf), mod(-5, Inf)]` | [5 NaN 2 5 Inf] |
| `[0^0, Inf^0, 0*Inf]` | [1 1 NaN] |
| `numel(0:0.1:0.3) ; 2^3^2` | 4 ; 64 |
| `sum([]), prod([]), mean([]), max([]), all([]), any([])` | 0, 1, NaN, [], true, false |
| `size(sum(zeros(0,3))), size(max(zeros(0,3))), size(cumsum(zeros(0,3))), size(max(zeros(3,0)))` | [1 3], [0 3], [0 3], [1 0] |
| `size(zeros(0,3) * zeros(3,2))` | [0 2] |
| `A = [1 2; 3 4; 5 6]; A(:, :) = []; size(A)` | [0 2] |
| `rank([NaN 1; 0 1])` | error |

### 9.3 Differences the run found

"README" means the difference is written in the README today as a choice. "new" means nothing said it. By the owner's rule (conventions follow MATLAB), the proposal of decision D18 is to change each line of this table to what MATLAB gives.

| Line | MATLAB R2026b | Alisti | Known before |
|---|---|---|---|
| `round(2.5), round(-2.5), round(0.5)` | 3, -3, 1 | 2, -2, 0 | README (as numpy.round) |
| `int2str(2.5) ; round(single(2.5))` | '3' ; 3 | '2' ; 2 | README |
| `linspace(1, 2, 1)` | 2 | 1 | README |
| `[var(5), std(5), cov(5)]` | [0 0 0] | [NaN NaN NaN] | README |
| `[any(NaN), all(NaN)]` | [0 1] | [1 1] | README |
| `NaN^0` | NaN | 1 | new |
| `atan2(0, -0)` | 0 | pi | new |
| `hypot(Inf, NaN)` | NaN | Inf | new |
| `str2double('1d3') ; str2double(5)` | NaN ; NaN | 1000 ; error | README |
| `strcat('a ', "b") ; strcat({'a '}, 'b ')` | "ab" ; {'a b'} | "a b" ; {'a b '} | README (not checked) |
| `isequal(@(x) x, @(x) x) ; isequal("a", 1)` | false ; false | error ; error | README |
| `size(unique([])) ; size(union([], [2 1]))` | [0 1] ; [2 1] | [0 0] ; [1 2] | README |
| `mat2str(false(0,0))` | '[]' | 'false(0,0)' | README (not checked) |
| `expm([NaN 1; 0 1])` | a matrix of NaN | error | README |
| `quantile([1 2 Inf], 0.5)` | 2 | NaN | README (as numpy.quantile) |
| `unwrap([0 NaN 7])` | [0 NaN 0.7168] | [0 NaN NaN] | README (as numpy.unwrap) |
| `[x, fv, flag] = fminbnd(@(x) x.^2, 2, 1)` | x = [], flag = -2 | error | README |
| `int8(2) .^ -1` | error ("Integers can only be raised to positive integral powers") | 1 | new |
| `A = magic(3); A(1:3, 1:2) = []` | error ("A null assignment can have only one non-colon index") | deletes the two columns | new |
| `class(tic)` | 'uint64' | 'double' | README |

Other lines where the two differ are already findings: the empties (27, 100, 105, 103), `num2str` of large numbers (30), `zscore` (115), `round(x, n)` (126), `A \ b` with dependent columns (16), the scales (18 to 21), `interp2`, `xcorr`, `dcgain`, `tcdf` (24, 25, 28, 29), and the language forms of chapter 5.5.

### 9.4 Left as they are

Where MATLAB runs its own algorithm, the values differ by design and the README says so: the bins of `histcounts` and `histogram` (for `[1 2 3 4 10]` MATLAB makes the edges 0.5 to 10.5), the points of `fplot`, the order of `eig`, `rng`, `rand` and `randn`. These are not plain conventions (decision D20).

## 10. Fixes

What each phase of the plan fixed, with the finding numbers. A finding not listed here is still open.

### Phase 55: hangs, crashes and internal errors

| Finding | What changed |
|---|---|
| 6, 4 | `eig` and `roots` scale a matrix that is not symmetric before the balancing, by two powers of 2: up when its largest value is below 2^-300, and down to just under 2^459 when it is 2^459 or more, as LAPACK's `dgeev` does. The scale of a row in the balancing stays inside 2^-970 to 2^970. `eig(1e200*[1 2; 3 4])` is 1e200 times `[-0.3723; 5.3723]`, `eig([1 1e250; 1e-100 1])` is `[1e75; -1e75]`, and the two `rlocus` lines end. `eig([1 1e308; 1e-320 1])` ends with `[1; 1]`, as NumPy gives: the exact values are 1.000001 and 0.999999, and the 1e-320 is lost to the scale. This also covers the scales of findings 18 and 21 for `eig` and `roots`. |
| 18 | The two last eigenvalues of a block take a scale of their own when the block is below 2^-480. `eig([1 1 0; 0 2e-200 3e-200; 0 4e-200 5e-200])` gave 3.5e-200 and 5e-200 for the small block and now gives -2.749e-201 and 7.275e-200. `test_eigen.py` has a new test, 13 matrices whose values differ much in size against the exact eigenvalues: at most 7.8 eps, where NumPy is as far as 100,000 eps. |
| 7 | `expm` no longer searches for a scaling when a power of `A` or its 1-norm has overflowed. A symmetric or Hermitian `A` goes through `eig`: `expm(-1e308*[1 1; 1 1])` is `[0.5 -0.5; -0.5 0.5]` within 2 ULP. Any other `A` is scaled by a power of 2 and squared back. |
| 2 | `fzero` starts its search with a step of at least the smallest normal double. |
| 3 | `binopdf` and `poisspdf` take `n`, `k` and `lambda` up to the largest double. The battery for it showed a second fault, wrong values past 2^100, where what `n p` and `n - k` lose to rounding is larger than the standard deviation. Both are fixed, and the exact reference now works with as many bits as the size of `n` asks. |
| 5, 23 | Every norm of an empty matrix is 0. |
| 1 | `A([1 2 3], :) = []` of a 3 × 2 matrix gives 0 × 2. |
| 9 | `dec2bin` and `dec2hex` take the width in a loop, and refuse a result of more than 1,000,000 letters. |
| 10, 11, 12 | `nchoosek`, `num2str`, `int2str`, `sprintf`, `sscanf`, `save`, the tokens of `regexp` and `filtfilt` no longer pass every value to one call of JavaScript. |
| 40, 63 | The page builds long text in pieces, takes the limits of a box plot and of bars in a loop, and shows each result of a run on its own: one that fails says so and the others, and the memory, still show. |
| 8 | A line with some hundreds of nested `( )`, `[ ]`, `{ }`, calls or handles gives the error `nesting`. |
| 215 | The nine texts of `arity` are in both languages. `test_language.py` calls every function with 0 to 40 values and fails when a count has no text or a call ends in a JavaScript error. |
| 41 | A second Stop is next to Run in the Editor, and Ctrl+C stops a run from the Editor too. Run says it is busy to screen readers. |

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, no subagents. Tokens from the commit of the report to the last test of the phase (2026-12-26, 03:45 to 05:31 UTC): 162 answers, 328 of input not cached, 602,690 written to the cache, 37,377,714 read from the cache, 208,520 of output.

The first scale written for `eig` took the largest value to 1. The diff of `engine.json` showed six old cases with new results, and the exact values showed why: a matrix with 1e270 beside values near 1 lost three digits, and `eig([1 1e250; 1e-100 1])` gave 1 and 1. The scale to 2^459 and the test above took its place before the commit.

Checked: the 35 batteries and the 35 `test_*.py` pass, and `audit.py` wrote AUDIT.md again. The page was driven in Chromium for each fix on it.

Not changed in this phase: `eig([530 .197249 -2 .8012572; 9 3714452921032448343 895 -7; -7 50460404977375029525 -9 61.70e168; 8 5 1e7 3])` still ends in the error `converge`, where NumPy answers with two of its four values wrong. `expm` of a matrix that is not Hermitian and whose powers overflow can give 0, Inf or NaN. `A(1:3, 1:2) = []`, which MATLAB refuses, still deletes the two columns (section 9.3, Phase 57). The limit MATLAB puts on nested brackets was not checked.

### Phase 56: the test bench

| Finding | What changed |
|---|---|
| 128, 134 | Each JSON file has `made_from`, the SHA-256 of `src/`, `harness.js` and its battery, and its `seed`. A test refuses a file that is missing, made from other code, made with another seed, or that holds another number of cases than its `count`. A battery that died can no longer pass. |
| 129 | `floors.json` has the number of cases that each of the 331 checks saw. A check that sees fewer fails, and one with no line in the file fails too. `ALISTI_FLOORS=write` writes it again. |
| 130 | The generators of `numeric.test.js` take the index. `interp1`, `polyfit` and the matrices get real numbers, and `test_numeric.py` reports each function on its own. |
| 127 | `run_js.py --seed N` and `ALISTI_SEED=N`. Every battery and every test ran with the seeds 777 and 31337 too, and all pass. What the two seeds showed, one by one: `erfinv` is 2 ULP from the exact value in about 1 case in 1000, and its limit is now 2. `norm(v, p)` took its powers apart from `pow`, and now both sides use the same one. `poisspdf` lost up to 59 ULP in the series of the deviance: the series now keeps what each sum loses to rounding (two-sum), and the old bound holds. `residue` has its rule written down: 99 points in 100 within 1e-6, the rest within 10% (the worst seen is 5%). `[V, D] = eig(A)` with two values of a column equal in size but for rounding: either may be the one made real. `tanh` is finding 246 below. |
| 140 | `test_eigen.py` asks for the one-output case of each `[V, D] = eig(A)`, compares the diagonal of `D` with it, and checks that the balanced matrix is `D^-1 A D` exactly. One eigenpair written n times now fails. This check found finding 240. |
| 141, 142, 161, 160 | `test_linalg.py`: `P` must be a permutation, `Y = lu(A)` and `R = qr(A)` must be the values of the call with more outputs (311 and 218 cases tied), `R` of `chol` must be triangular with a positive diagonal and the right size, `cond` of an exactly singular matrix must be Inf, and `rank` leaves a case out only when an exact singular value is within a factor of 4 of tol (20 cases). |
| 143 | Every compare is written so that a NaN fails (`not err <= bound`), in `test_eigen.py`, `test_linalg.py` and `test_fourier.py`. Two `expm` cases give NaN where e^A is finite (finding 20, Phase 57). They are listed by name in `test_linalg.py`, and the test fails when one stops being wrong. |
| 135, 136, 144, 180 | The slack follows the value. `oracle.py` says which functions each value came from, in its line or in the lines that made its variables. Only a value after a function with no single right answer (`INEXACT`) may differ: by 2 ULP, or by 32 after a distribution. The passes of 1e-7 (`test_solve.py`, `test_optim.py`) and of 1e-12 (`bode`, `margin`, `freqz`, the curved fuzzy sets) are gone. In three seeds, 608,890 values have no such function behind them and none differs. Of 84,371 values after an inexact function, 57 differ, each by 1 ULP. Of 477 after a distribution, 198 differ, by 21 ULP at most. |
| 146 | An error must name what the reference names, for 278 of the 331 codes the batteries reach (40,172 errors). The other 53 codes show a size or a piece of the line that `oracle.py` does not build, and are listed in `test_engine.py`. A table of 35 lines has the column of the mark. |
| 133, 156 | `test_page.py` builds the site, opens the page of Alisti in headless Chromium and types lines. It checks results, errors, the rows of Memory, the plots and each command of the worker but `load`. `test_doc.py` reads the list of commands from the page, and the worker must know each one. Parts (b) and (c) of finding 133, the gaps in the figure batteries, are still open. |
| 138 | `bits.test.js` and `test_bits.py`, 9,409 cases against NumPy's `uint64` operators, `binary_repr`, `base_repr` and Python's `int(text, base)`. `special.js` stays with `numbers.test.js`, which has from 1,535 to 2,381 cases for each of its functions. |
| 137 | `audit.py` has a new section, Lines and scripts. It reads every value that the tests compare in `engine.json`, `numbers.json`, `stats.json`, `interp.json`, `program.json` and `doc.json`, matrices and several outputs too, and lists each one that is not the double of the reference. |
| 132, 148 | `matlab.test.js` and `test_matlab.py`: the 62 lines of chapter 9, run in MATLAB R2026b, each with the result typed by hand. Alisti agrees in 39. The other 23 wait for D18 and for findings 13, 14 and 27, and the test fails when one of them stops differing. |
| 131 | Not fixed. `matrix` and `complex` still need more than 1.1 GB. The README now says the memory the batteries and the tests ran with. |

New findings of this phase:

| Finding | State | What |
|---|---|---|
| 240 | Fixed | The balancing of `eig` scaled the diagonal value of a row down and up again, and lost it when the first product fell below the smallest double. `balance` and `cbalance` now leave the diagonal alone. Two complex cases of `eigen.json` changed in the last digit. |
| 241 | Fixed | `x ^ 2` and `x ^ 0.5`. Chromium gives `x * x` and `sqrt(x)`, and the reference took C's `pow`, which is 1 ULP off for some `x`. Five `ode45` and `ode23` lines differed by up to 146,252 ULP, under the pass of 1e-7. The rule is now written in `arithmetic.js` and in `numeric_ref.power`, with 4,091 cases. |
| 242 | Fixed | An error of `fft2` named `fft`. |
| 243 | Fixed | An error of `.^` on integers or single named `^`. |
| 244 | Fixed in Phase 68 | `rlocus(tf(1e308, [1 2 0]), [0 1 5])`: the error `finite` names `roots`, which the line does not have. Listed in `test_engine.py` (`KNOWN_TEXT`). The error names `rlocus` now. |
| 245 | Fixed in Phase 58 | `save` with one variable says "Saved 1 variables". |
| 246 | Fixed | `Math.tanh` is 2 ULP from the exact value in 1 case in 200 (303 of 60,000 random values). Alisti has its own `tanh` in `special.js`: `expm1`, with the sum and the quotient kept exact. It is within 1 ULP in all 60,000, and rounded correctly in 85 of 100, where `Math.tanh` has 72. Its steps are in `numeric_ref.tanh1`, bit for bit, which is the reference of every line that calls `tanh`. |

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, no subagents. Tokens from the last test of Phase 55 to the last test of this phase (2026-12-26, 05:31 to 10:27 UTC): 209 answers, 420 of input not cached, 800,102 written to the cache, 45,893,046 read from the cache, 274,872 of output.

The first `tanh` of this phase made one example script fail, `A jump from 3000 m`: `ode45` chooses its steps from the values, so 1 ULP in `tanh` became 2^26 ULP at the end. A limit in ULP cannot hold for a script that feeds a value back. So the reference of `tanh` is Alisti's own steps in Python, as for `eig` or `A \ b`, and NumPy's `tanh` and the exact value check the function itself.

Checked: the 37 batteries and the 38 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again.

Not changed in this phase: `x ^ -1` is C's `pow`, where `numpy.power` with one exponent gives `1 / x` (3 of 3,000 values differ). The second checks of `test_plots.py` keep their tolerances, since `plots_ref.py` is compared bit for bit before them.

### Phase 57: wrong results of the engine

| Finding | What changed |
|---|---|
| 16, 19 (D19) | `A \ b` by least squares and `polyfit` use Householder QR with column pivoting. The rank is the count of values on the diagonal of `R` above `max(size(A)) * eps * abs(R(1, 1))`, and the answer is a basic one, with 0 for each column past the rank, as MATLAB's: `[1 0; 0 0; 0 0] \ [1; 2; 3]` is `[1; 0]`, `[1 1; 1 1; 1 1] \ [1; 2; 3]` is `[2; 0]` and `ones(2,3) / ones(2,3)` is `[1 0; 1 0]`. `A` and `b` are first scaled by powers of 2^500, so `[1e200 1e200; 1e200 -1e200; 1e200 2e200] \ [1e200; 2e200; 3e200]` is `[1.8571; 0.2143]`. `fsolve`, `lsqcurvefit` and `quadprog` call the same code. `test_numeric.py` has a new test on 715 systems, 289 with dependent columns and 156 far from 1: no more columns than `numpy.linalg.matrix_rank`, the residual of `numpy.linalg.lstsq`, and the values of `numpy.linalg.lstsq` on the columns picked. AUDIT.md has a new section with the difference from `numpy.linalg.lstsq`, which gives the shortest answer. |
| 18, 21 | Already fixed in Phase 55, with the scaling of `eig` and `roots`. Measured again at the start of this phase. |
| 20 | `expm` of a triangular matrix writes its diagonal and the line above it again after each squaring, from their exact formulas (Code Fragment 2.1 of Al-Mohy and Higham). A lower triangular matrix goes as its transpose. `expm([1 1e200; 0 1])` is `[e 1e200 e; 0 e]`. When a result has a NaN, the matrix is balanced first and the result scaled back, which gives `expm([0 1e300; -1e-300 0])` as `[cos(1) 1e300 sin(1); -1e-300 sin(1) cos(1)]`. `test_linalg.py` checks 497 triangular matrices against exact values: the diagonal within 2 ULP, the line above it within 8. |
| 17 | `quadprog` takes a direction as flat when its eigenvalue of `H` is at most `4 n eps` times the largest. The rule was 1e-11. `quadprog([1 0; 0 1e-14], [0; -1])` gives `[0; 1e14]` with flag 1. |
| 24 | `interp2` at a point on a line of the grid takes only the values on that line. `interp2([1 2; 3 NaN], 1, 1)` is 1. |
| 25 | `xcorr(x, maxlag, 'unbiased')` gives 0 at the lags from the length on. `test_signal.py` now checks the unbiased scale against `numpy.correlate`: the reference had the same division by 0. |
| 28 | `tcdf` with `t^2` past the largest double works from `t^2 / nu`. `tcdf(1e155, 1e300)` is 1. `binopdf(5, 1e308, 0.5)` was fixed in Phase 55. |
| 29 | `dcgain` of a discrete system takes out each pole and zero at z = 1 before the ratio. `dcgain(tf([1 0 -1], [1 -1], 1))` is 2. |
| 31 | `A(rows, cols) = B` is an error when `B` has another shape, once the sizes of 1 are left out. New error `assignshape`, in English and Portuguese. |
| 13 | A 1×1 char or logical indexed with a column or a matrix takes the shape of the index, as a 1×1 double already did. |
| 14, 34 | `sort` of logical values gives logical values. `sort(x, 1, 2)` is an error. |
| 15 | A function of a script named `disp`, `fprintf` or as a plot function is the one called. |
| 22 | `clear`, `who`, `whos` and `save` inside a function act on the variables of that function. `test_page.py` runs a script with them from the Editor. `clear all` is finding 43, Phase 58. |
| 33, 37 | `fzero` with NaN or Inf at an end of the interval is an error, and so is `interp1` with a sample point that is not finite. |
| 101 | `fft` of real values is conjugate symmetric value by value, and `ifft` of conjugate symmetric values is real, so `ifft(fft(x))` of a real `x` is real. `ifft(X, 'symmetric')` and `'nonsymmetric'` are taken. `test_fourier.py` checks 1,718 columns and rows against `numpy.fft.irfft` and `numpy.fft.ifft`. |
| 36 | An integer class takes whole powers from 0 up: `int8(2) .^ -1` and `int8(2) ^ 0.5` are errors (`intpower`). This is one of the lines of D18. |
| 35 | Already right at the start of this phase: `dec2bin` of a huge length gives the error `big`. |
| 38 | `session.decode` refuses a mark with a key more, and an array with a value that is not a finite number or one of the four words. 12 new cases. |
| 39 | `layout.resize` takes a path of whole numbers only. `'0'` resized a split and `'length'` threw. |


MATLAB R2026b was run again at the end of this phase, for the choices that the fixes had to make. Alisti gives the same in each of these: `interp2` on a line of the grid beside a NaN (`[3 3.5 4]` and `1.5`), `fzero` with NaN or Inf at an end ("Function values at interval endpoints must be finite and real"), `sort([3 1 2], 1, 2)` (an error), `ifft` with `'symmetric'` (four lines, and the error for another word), `int8(2)^0.5`, `2 .^ int8(-1)`, `int8(2) .^ NaN` and `int8(2) .^ -Inf` (errors), `2.5 .^ int8(2)` (6) and `int8(2) .^ Inf` (127), `interp1` with Inf or NaN among the sample points (an error), `A(1, 1:3) = [1; 2; 3]` (taken) and `A(:, [1 3]) = [1 2 3 4]` (an error), `dcgain` with a double pole at 1 (1, Inf and 0), `xcorr` of two vectors with `'unbiased'`, three systems with dependent columns (`[0; 0.5]`, `[0.5; 0]`, `[0; 1.8; -0.5]`, with MATLAB's tol equal to `max(size(A)) * eps * abs(R(1, 1))`), `zeros(3, 2) \ [1; 2; 3]` (`[0; 0]`), `expm([1 1e200; 0 1])` and `expm([0 1e300; -1e-300 0])`. Two results that looked like faults are MATLAB's too: `eig([0 1e300; -1e-300 0])` is `[0; 0]` (NumPy gives the same, the exact values are ±i), and `expm` of the complex symmetric `[-1e200+1e200i 1e200; 1e200 -1e200+1e200i]` is NaN.

`test_matlab.py` has 91 lines now: the marks of findings 13 and 14 and of `int8(2) .^ -1` are off, and 29 lines of this phase went in. Alisti agrees in 69. The other 22 wait for D18 and for findings 27, 247 and 248.

New findings of this phase:

| Finding | State | What |
|---|---|---|
| 247 | Fixed in D18 | `max`, `min` and `cummax` of logical values give double. MATLAB R2026b gives logical (`class(max([true false]))`, `min`, `max(true, false)`, `cummax`), and double for `max(true, 2)`. A convention, so it goes with D18. |
| 248 | Open | Least squares with a NaN or Inf in `A` gives NaN in every place. MATLAB's values depend on where it is: `[Inf 0; 0 1; 0 0] \ [1; 2; 3]` is `[0; 0]` (rank 0, tol Inf), `[NaN 0; 0 1; 0 0] \ [1; 2; 3]` is `[NaN; 2]` and `[1 0; 0 Inf; 0 0] \ [1; 2; 3]` is `[NaN; NaN]`. Proposed: keep NaN and say so in the README, as now. |
| 249 | Fixed in Phase 58 | `A \ b` with dependent columns shows no note where MATLAB warns "Rank deficient" (the note of D19). The engine has no way to send a note to the page yet. Phase 58. |
| 250 | Open | `polyfit` with the same `x` more than once: Alisti gives a basic answer (`polyfit([1 1 1], [1 2 3], 1)` is `[2 0]`), MATLAB warns that the fit is ill-conditioned and gives two values near 4e16. In the README. |
| 251 | Fixed in Phase 68 | `stats_ref.py`: the second library of `normcdf` (MPFR) gives 0 where the exact value is below its range of exponents (`tcdf(1.5e154, Inf, 'upper')`), and the reference stops with an error. Alisti gives 0 there, which is the right double. No case of the battery reaches it. The reference takes the value of mpmath there, which is below 2^(1 - 10^9). |
| 252 | Fixed in Phase 68 | `fft2` and `ifft2` do not make their result conjugate symmetric or real as `fft` and `ifft` do now. `isreal(ifft2(fft2(magic(5))))` is true in MATLAB. They do now, and `ifft2` takes `'symmetric'` and `'nonsymmetric'`. |

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, no subagents. MATLAB R2026b ran in MATLAB Online, in headless Chromium. Tokens from the last test of Phase 56 to the last test of this phase (2026-12-26, 10:27 to 13:56 UTC): 207 answers, 414 of input not cached, 718,507 written to the cache, 45,708,551 read from the cache, 244,023 of output.

Checked: the 37 batteries and the 38 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 609,285 values have no inexact function behind them and none differs. Of 84,371 values after an inexact function, 57 differ, each by 1 ULP. Of 477 after a distribution, 198 differ, by 21 ULP at most. The batteries reach 334 error codes, and 281 of them must name what the reference names.

Not changed in this phase: the lines of D18 (chapter 9.3) but `int8(2) .^ -1`, which have no phase of their own. `A \ b` with fewer rows than columns is still an error.

### D18: the conventions that follow MATLAB

Decision D18 had no phase of its own. It went in after Phase 57. Each line of the table of chapter 9.3 now gives what MATLAB R2026b gives, and so does finding 247. The reference of each one is written from MATLAB's behavior with NumPy's functions, as AGENTS.md asks, and the numeric values stay NumPy's.

| Line of 9.3 | What changed |
|---|---|
| `round(2.5)`, `int2str(2.5)`, `round(single(2.5))` | A tie goes away from 0, in `round(x)`, `round(x, n)`, single, each part of a complex value and `int2str`. `numeric_ref.round_away` writes the rule with `numpy.trunc`. `test_functions.py` has a new test: outside a tie, `round` must be `numpy.round` bit for bit. |
| `linspace(1, 2, 1)` | One point is the end `b`. `logspace(1, 2, 1)` is 100. |
| `var(5)`, `std(5)`, `cov(5)` | 0 for one value, also along a dim of length 1, for complex values and in `zscore`. `var(NaN)` and `var(Inf)` stay NaN. `cov(5, 7)` is a 2×2 of zeros. |
| `any(NaN)` | `any` leaves NaN out, also a complex value with a NaN part, and in single. `all` and `nnz` did not change. |
| `NaN^0` | A NaN on either side of `^` or `.^` gives NaN: `1^NaN` too. A complex `z^0` with a NaN part is `NaN + NaNi`. `[NaN 1; 1 1]^0` is all NaN. `1^Inf` stays 1. |
| `atan2(0, -0)` | `atan2` of two zeros is 0 for any signs, and so is `angle` of a zero. |
| `hypot(Inf, NaN)` | NaN, and so is `abs(complex(Inf, NaN))`. |
| `str2double('1d3')`, `str2double(5)` | The exponent is `e` or `E` only. A value that is not text gives NaN, and so does a place of a cell array with no text. |
| `strcat('a ', "b")` | A row of char loses the white space at its end, also beside a string or a cell array. One text is taken. `strcat(' ', ' ')` is 1×0. |
| `isequal(@(x) x, @(x) x)`, `isequal("a", 1)` | No errors. A handle equals itself and its copies. A string against char or a cell array of char compares the texts, and against anything else is false. The codes `fnequal` and `strequal` are gone. |
| `size(unique([]))`, `size(union([], [2 1]))` | The result is a row only when the values are rows, and `[]` is 0×0: `unique([])` is 0×1 and `union([], [2 1])` is 2×1. `intersect`, `setdiff` and `setxor` the same. |
| `mat2str(false(0,0))` | `[]` for 0×0 and `zeros(m,n)` for the other empties, of any class. `mat2str(int8([]), 'class')` is `int8([])`. |
| `expm([NaN 1; 0 1])` | NaN in every place, for NaN and for Inf. |
| `quantile([1 2 Inf], 0.5)` | With an infinite value, `quantile`, `prctile`, `iqr` and the quartiles of `boxplot` give what `numpy.interp` gives on the same points. It matched the 30 values measured in MATLAB. |
| `unwrap([0 NaN 7])` | A NaN or an Inf stays in its place and the finite angles are unwrapped across it. |
| `fminbnd(f, 2, 1)` | `x` and `fval` are `[]`, the flag is -2, and the output has 0 iterations and 0 calls. |
| `int8(2) .^ -1` | Done in Phase 57 (finding 36). |
| `A(1:3, 1:2) = []` | A null assignment takes one list and a lone `:`. `A(1:3, 1) = []`, `v(1, 2) = []` and `x(1, 1) = []` are errors. `A(k) = []` of a matrix always gives a row, so `A([]) = []` makes `magic(3)` 1×9. |
| `class(tic)` | `tic` gives a `uint64`. `toc(t)` takes a `uint64` only. |
| Finding 247 | `max`, `min`, `cummax` and `cummin` of logical values give logical values. `max(true, false)` is logical, `max(true, 2)` is double, and the places are double. |

MATLAB R2026b ran twice more in MATLAB Online for this note, 366 lines in all, each one with its number so that no answer could pair with another line. Its Drive was not touched. The answers are in the notes of the review, not in the repository. Alisti gives the same in 290 of them now. The others are the new findings below, and names that Alisti lacks.

`test_matlab.py` has 113 lines now: the 19 marks of D18 and the mark of finding 247 are off, and 22 lines went in. Alisti agrees in 111. The other 2 wait for findings 27 and 248. The batteries got 234 groups of lines of D18, in `engine`, `strings`, `sets`, `stats`, `signal`, `solve` and `language`, and cases of their own in `types`, `functions`, `linalg` and `text`.

AUDIT.md has a new section, "Conventions that follow MATLAB", which counts the cases of `round`, `atan2` and `hypot` where Alisti gives MATLAB's value and NumPy another. The README moved each of these lines from "as NumPy" to "as MATLAB", and AGENTS.md says `round(2.5)` is 3.

New findings of this note:

| Finding | State | What |
|---|---|---|
| 253 | Fixed in Phase 67 | A NaN or an Inf in a matrix is the error `finite` in `eig`, `svd`, `cond`, `pinv`, `A^p` with a `p` that is not whole, `A^NaN`, `A^Inf` and `s^A`. MATLAB gives NaN in every place, and `[1 2; 3 4]^Inf` is all Inf. `[1 NaN; 0 1]^-1` is `[1 NaN; 0 1]` in MATLAB and all NaN in Alisti. The README said "an error, as MATLAB" for `eig` and `svd`. It is corrected. A finite matrix to the power `Inf` is still the error `finite`. |
| 254 | Fixed in Phase 63 | `linspace` and `logspace` with a count that is not whole or is negative are the error `count`. MATLAB floors it: `linspace(1, 2, 2.5)` is `[1 2]` and `linspace(1, 2, -1)` is 1×0. With an infinite end MATLAB gives `linspace(1, Inf, 3)` as `[1 Inf Inf]` and `linspace(-Inf, Inf, 3)` as `[-Inf 0 Inf]`. Alisti gives `[NaN Inf Inf]` and `[NaN NaN Inf]`, as `numpy.linspace`. |
| 255 | Fixed in Phase 68 | `corrcoef(5, 7)` is 1 in MATLAB. Alisti gives a 2×2 of NaN. It is 1 now. |
| 256 | Fixed in Phase 68 | `var(x, w)` with a vector of weights is the error `weight`. `var([1 2 3], [1 1 1])` is 0.6667 in MATLAB. The weights go in now, and `[v, m] = var(x)` gives the mean too. |
| 257 | Fixed in Phase 68 | `str2double` gives NaN for texts that MATLAB reads: hexadecimal (`'0x10'` is 16, `'0x1p3'` is 8), the imaginary part first or with `*` (`'i+1'`, `'2*i'`, `'1+i*2'`), a space before `i` (`'2 i'`), and a comma in any place (`',1'` is 1, `'1e1,0'` is 1e10). Alisti reads them all now. 650 texts typed in MATLAB give the same number. |
| 258 | Fixed in Phase 68 | `imag(log(complex(-0, 0)))` is pi and `imag(log(complex(-0, -0)))` is -pi, as `numpy.log`. MATLAB gives 0 for both, as its `angle`. Alisti gives 0 now, and the sign of a zero no longer chooses the side of a cut in `sqrt`, `asin`, `acos`, `atan` and the others. |
| 259 | Fixed in Phase 67 | `strcat` with a char matrix is the error `textrow`. MATLAB joins row by row: `strcat(['a'; 'b'], ['c'; 'd'])` is `['ac'; 'bd']`. |
| 260 | Fixed in Phase 68 | `isequal("abc", ['a'; 'b'; 'c'])` is true in MATLAB and false in Alisti. It is true now. |
| 261 | Fixed in Phase 64 | `mat2str(x, 'class')` of an empty double or logical array leaves the class out. MATLAB writes `double([])`, `double(zeros(0,3))` and `logical(zeros(0,3))`. An empty char array that is not 0×0 is `zeros(0,3)` in MATLAB and `''` in Alisti. |
| 262 | Fixed in Phase 68 | Only a literal `[]` deletes in MATLAB. `e = []; A(:, 1) = e` and `A(2) = zeros(0, 0)` are errors there. Alisti deletes with any 0×0 value. Alisti does the same now. |
| 263 | Fixed in Phase 65 | `max('a', 'b')` and `max(true, 'a')` are errors in MATLAB, which reads a second value of char as an option. Alisti compares the codes. |
| 264 | Fixed in Phase 69, but for `logm` | `strings(m, n)`, `logm`, `poly` and `power` do not exist. They join finding 231. `strings` came in Phase 67, `poly` and `power` in Phase 69. |

Model and configuration of this note: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, no subagents. MATLAB R2026b ran in MATLAB Online, in headless Chromium. Tokens from the last test of Phase 57 to the last run of `audit.py` of this note (2026-12-26, 13:56 to 17:01 UTC): 192 answers, 392 of input not cached, 685,291 written to the cache, 44,945,484 read from the cache, 227,612 of output.

Checked: the 37 batteries and the 38 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 611,009 values have no inexact function behind them and none differs. Of 84,428 values after an inexact function, 57 differ, each by 1 ULP. Of 477 after a distribution, 198 differ, by 21 ULP at most. The batteries reach 332 error codes, and 279 of them must name what the reference names.

Two programs of the bench stopped on the new cases and were fixed: `test_linalg.py` and `audit.py` asked mpmath for the exact `expm` of a matrix with a NaN, which never ends. Both now check that such a matrix gives NaN in every place.

Not changed in this note: findings 253 to 264, and `round(x, n)` where the product `x * 10^n` is not exact (finding 126: `round(1.005, 2)` is 1, MATLAB gives 1.01).

### Phase 58: the page

Decisions D3, D4, D11 and D12 (the Share link) are in. The rules that MATLAB does not document were found by typing 114 lines in MATLAB R2026b: the forms of `figure`, `close`, `clf`, `hold`, `pause`, `drawnow` and `clear` that it takes and refuses, which figure is current after a `close`, where `hold` is kept, and what `axis auto` and `axis tight` do with `yyaxis`. 30 of the lines it refused are in `tests/matlab_refused.json` and 18 of the lines it took are in `tests/matlab_values.json`.

| Finding | What changed |
|---|---|
| 45 (D3) | `hold` belongs to its axes. A new figure, a new subplot and the axes after `clf` start with it off. `hold on` with no plot opens one, and `hold on` of a figure of `bode` holds its two axes. The page keeps the order in which the figures were current, so `close` goes back to the one before, as MATLAB. A session keeps the `hold` of each axes, and one saved before this phase gives its one switch to the current axes. |
| 43, 58, 61 (D4) | `clear all`, `clear variables`, `clear classes` and `clearvars` empty the memory, and `clearvars -except a b` keeps `a` and `b`. A variable with one of these names comes first, as MATLAB. `clear functions`, `clear global`, `clear import`, `clear java` and `clear mex` delete nothing. `figure(n)`, `close(n)`, `clf`, `drawnow`, `drawnow limitrate`, `pause`, `pause(s)` and `hold all` are statements of the engine now, read by `oracle.py` too, so they work in a script, in a loop and in a function. `pause` and `drawnow` do nothing. `figure(n)` takes 1 to 999. After `figure(n)` of an open plot, the next plot is drawn there. `format compact` and `format loose` do nothing. `help name` and `doc name` show the entry in the Doc tab. The forms MATLAB refuses are errors: `figure(0)`, `figure(1.5)`, `close(0)`, `pause(true)`, `drawnow(1)`, `r = drawnow`. Some forms it takes are errors too, and the README lists them: `h = figure`, `close([1 2])`, `close all force`, `clf reset`, `pause('on')`, `pause(Inf)`. The Doc tab has the entries `clf`, `drawnow` and `pause` in Commands. |
| 59 | `save f a zz` with no `zz` in memory stops with the error `savemissing` and writes no file, as MATLAB. `clear a zz` deletes `a` and says that `zz` is not in memory, as a note. MATLAB says nothing there. |
| 42 | The Data table and the tooltip of `quiver` show x, y, u and v as they were given. |
| 46 | With `yyaxis right`, `axis auto` and `axis tight` change x and the y axis on the right. The left one keeps its limits, as MATLAB. |
| 47 | `subplot(m, n, p)` alone shows its empty axes. A figure with no axes says "Plot n has no axes to save" at each export. |
| 48 | A range a few doubles wide gives the ticks of one value: `plot([1e16 1e16+2 1e16+4])` has no repeated tick. `figure.test.js` has 9 such ranges. |
| 49 | Tab leaves the command line when it has nothing to complete and nothing to list. |
| 50 | The About and Profiles windows close only when the press and the click are both outside them. |
| 51 | The page reads a Share link once and takes `#code=` out of the address. A link pasted in a tab that is already open is read too (`hashchange`). A script that is already in the Editor is shown, not opened again. |
| 52 | A file with CRLF or CR line ends opens with LF: no mark of changes, and a second Open shows the same tab. Session files the same. |
| 53 | Save stores the clean state. The Editor says once when the browser stops keeping its files. It writes them 400 ms after the last key, and when the page is hidden. |
| 54 (D11) | `save` and a session write `single(-0)` with its sign. A handle that kept values is written as `feval(@(a) (@(t) a * t), 2)`: the values go in as inputs of an outer handle, so the handle that comes back has them, in MATLAB too. The handles of a cell array and of a struct the same. `engine.test.js` saves 12 such handles, changes the variables, runs the saved text and calls the handle. |
| 55 (D11) | `check` takes the `memory` of a session only when every statement is `name = value`. A command, a call alone, a loop, an `if` or a function is not a session. While the variables come back the page shows no output and starts no download. When one stops at an error, the page says its line and its message. |
| 56 | `check` reads the shape of each axes: the series and their kinds, the texts, the flags, the labels, the limits and the view. `session_ref.py` does the same and `session.test.js` has the cases. A plot drawn later, when its panel gets a size, is inside the same guard: it closes with the note that it was lost. |
| 57 | PNG and JPG say when the image could not be made. Control characters are taken out of the texts of the SVG. |
| 65 (D12) | A Share link holds up to 8,000 characters. A longer script gets a message that says to use Save. |
| 66 | The Editor has a status line (`role="status"`) next to its buttons for what Open, Save, Share and Run have to say. The log of the command line gets the same text. |
| 67 | The PDF clips polar axes by their circle. A coordinate past ±32767 is cut there and a point that is not a number breaks its line. Letters outside Windows-1252 still come out as `?`, and the README says so. |
| 68 | The Screen menu skips the items that CSS hides, so the arrows wrap and End works below 900 px. |
| 69 | After Hide, and after the last tab of a group closes, the focus goes to the active tab of a group. |
| 70 | A tab drag ends on `pointercancel` and when the button is let go outside the window. The split drag removes both of its listeners. |
| 71, 245 | "Data lists its values". `load` has its own text, with its limit of 8 MB. "Saved 1 variable" and "Ran 1 line". `help` no longer says `round(2.5)` is 2. |
| 249 (D19) | `A \ b` and `b / A` with dependent columns show a note with the rank and the count of columns, where MATLAB warns. The engine keeps the notes of a statement (`numeric.takeNotes`), the worker sends them and the page shows them, also when the line ends with `;`. `numeric_ref.py` gives the same notes, and `test_numeric.py` compares the rank with `numpy.linalg.matrix_rank`. |

`test_page.py` types these lines on the built page in headless Chromium and has 9 new tests: the words of `clear`, `help name` and `doc`, `figure(n)` and `close(n)`, what the page refuses, `hold` in each axes, the data of `quiver`, the note of the rank, Tab, a CRLF file, Share and its limit, a link in the address, and three session files (one that is refused, one that stops and one that comes back).

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Its Drive was not touched. Tokens from the last run of Phase 66 to the last run of this phase (2026-12-27, 06:32 to 08:51 UTC): 214 answers, 428 of input not cached, 769,367 written to the cache, 46,979,567 read from the cache, 228,421 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 624,759 values have no inexact function behind them and none differs. Of 84,402 values after an inexact function, 57 differ, each by 1 ULP. Of 450 after `binopdf`, `poisspdf`, `tcdf`, `normcdf` or `normpdf`, 201 differ, by 30 ULP at most. The batteries reach 343 error codes, and 289 of them must name what the reference names. `session.test.js` checks each of its 49 texts of variables and each of its 67 changed plots once, whatever the seed. The preview board of the page is clean. The page looks the same when it opens, so the demo was not recorded again.

Not changed in this phase. What depends on the plots on the screen is said by the page as an error line and the script goes on, where MATLAB stops: `close(n)` of a plot that is not open, `rlim` outside polar axes. The plots are in the page and the engine does not see them. A plot with `hold off` still opens a new tab, unless it comes after `figure(n)`, `subplot` or an empty figure. `pause` does not wait. A PNG is drawn with the fonts the browser has for an image, which were not compared with the page's. The note of the rank cannot be turned off. The Editor still writes every file at each save to the browser.

### Phase 59: documents and wording

Decisions D1, D13, D14 and D16 are in. Two findings of the list needed code: 226 (two messages) and 227 (a comment in `src/`).

| Finding | What changed |
|---|---|
| 216 (D1) | No comment names a `.m` file of MATLAB now. `roots` says where its method is written: the eigenvalues of the companion matrix, in the Algorithms section of MATLAB's documentation of `roots`, read again for this phase. The comment of `nthroot` says only what Alisti does. The lines on `num2str` and `int2str` had been rewritten in Phase 64. REFERENCES.md already named the documentation of these functions. |
| 217 (D16) | The SPDX line of `src/fourier.js` is `BSD-2-Clause AND SunPro`, since the file keeps Sun's notice for the two polynomials of fdlibm. AGENTS.md names the three files that are not plain BSD-2-Clause, and so do the README of Alisti, the README of the site, INSTALL.md and REFERENCES.md. |
| 218 | The comment of `printf.py` says what checks the layouts of `num2str`: the calls typed in MATLAB R2026b, kept in `tests/matlab_values.json` (Phase 64). |
| 219 (D14) | The note at the top of the Doc tab says that each result is written as code, the form that `save` writes. |
| 220 | The Doc examples of `clear` and `save` make their own variables first. |
| 221, 30 | Done in Phases 63 and 64. |
| 222 | `celltext` is once in each language, with the text that says more. |
| 223, 224 (D13) | The Doc tab is the full list of functions. AGENTS.md and the README say so, and `help` says it is short and points to the Doc tab. |
| 225 | The README says the rule as it is: a variable may take only the names in `FREE` of `src/engine.js`. |
| 226 | `f(1, 2)` with one input: "Too many inputs for f, which takes 1." `[a, b, d] = c{:}` with two values is the new error `listfew`, which says how many values the list gave. `error('a:b', 5)`, `warning` and `assert` the same, are the error `errortext`, which names the function typed. The text of `reshape` says that a size below 0 counts as 0, and the text of `block` covers a `case` after `otherwise`. `engine.test.js` has 24 lines for the two changes of code, and `oracle.py` and `language_ref.py` follow them. |
| 227 | The header of `workspace.js` says that the bytes of text are NumPy's up to U+FFFF. A letter past it is two letters, as MATLAB counts it. |
| 228 | The README has the limit of 100000 steps of `ode45`, `ode23` and `ode15s`. |
| 229 | The README says that a statement with `;` keeps its value in the log for its first 20 runs. |

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode. One subagent (Claude Haiku 5.5, `claude-haiku-5-5`) read the public page of MATLAB's documentation of `roots`. The page of `nthroot` did not open, so nothing is said about it. MATLAB was not run in this phase. Tokens from the last run of Phase 58 to the last run of this phase (2026-12-27, 08:52 to 10:24 UTC): 54 answers, 110 of input not cached, 110,587 written to the cache, 13,959,832 read from the cache, 40,296 of output. The subagent: 2 answers, 4 of input not cached, 11,798 written to the cache, 4,486 read from the cache, 1,575 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 624,783 values have no inexact function behind them and none differs. Of 84,402 values after an inexact function, 57 differ, each by 1 ULP. Of 450 after `binopdf`, `poisspdf`, `tcdf`, `normcdf` or `normpdf`, 201 differ, by 30 ULP at most. The batteries reach 344 error codes, and 290 of them must name what the reference names. The preview board of the page is clean.

Not changed in this phase: `mean([1 NaN 3], 'omitnan')` still says that `mean` does not take text. The flag comes in Phase 61. The rule of `roots` for zeros at the two ends of `p` is Alisti's own, since the documentation does not give one. It was not typed in MATLAB.

### Phase 60: MATLAB forms of the language

Decision D5 is in, in its order. Every form was typed in MATLAB R2026b first: 582 lines in 13 groups. `tests/matlab_values.json` keeps 360 of them with what MATLAB printed, and `tests/matlab_refused.json` keeps 91 where MATLAB stopped. The other 131 are lines that Alisti refuses, or lines that read the screen with `evalc`, which Alisti lacks. The sessions of `engine.test.js` hold those calls without `evalc`.

| Finding | What changed |
|---|---|
| 83 | `end` inside a function called in an index is the last place of that index: `x(floor(end / 2))`, `x(max(1, end - 2):end)`. Inside the index of another variable it is the end of that variable. With a handle, as `x(f(end))`, it stays an error. MATLAB reads it as the end of `f`. |
| 84 | A handle gives several outputs when its expression is one call or a list: `f = @(x) max(x); [m, i] = f(x)`, `g = @(c) c{:}`. A list with fewer values is the error `listfew`. MATLAB also takes `@(x) [max(x)]`, and `a = f()` with a `c{:}` body. Alisti refuses both. |
| 85 | A handle, `cellfun`, `arrayfun`, `structfun` and `feval` alone on a line call for no output, so `f = @(x) disp(x); f(3)` and `arrayfun(@(k) fprintf('%d\n', k), 1:3)` run. `ans` keeps its value. A function that gives a value in some calls and none in others is the new error `someval`, as MATLAB stops there. The engine gives `{ acts }` for such a line, and `program.js` hands each one to the page. |
| 86 | `'a':'e'` is text, and so is `'a':2:'k'`. Both ends are one character and the step is a whole double. `97:'e'`, `'a':101` and a logical step are the new error `colontext`, as MATLAB stops at each. An empty end and a step `Inf` are errors in Alisti only. |
| 87 | `fprintf(1, ...)` and `fprintf(2, ...)` write to the screen. Any other number is the new error `fid`. `fprintf(true, ...)` is an error, as in MATLAB. `n = fprintf(...)` stays an error. |
| 88 | Withdrawn. MATLAB also stops at `cond \|\| error(...)` used as a value, so there is nothing to follow. |
| 90 | `A .\ B` is `B ./ A`. |
| 91 | `~` takes the place of an input that is not used, in `@(~, y) y` and in `function f(~, x)`. |
| 92 | A comma may end a row of `[ ]` and `{ }`: `[1, 2, ]`, `[1, 2,; 3, 4,]`. Two commas in a row and a comma at the start stay errors. MATLAB takes the second. |
| 93 | `for (k = 1:3)` is `for k = 1:3`. What follows the `)` is a statement. |
| 94 | A statement may come right after the condition of `if`, `elseif` and `while`, and after the values of `for`: `if x > 2 r = 1; end`. The condition is the longest expression that can be read, as MATLAB reads it. `try ... catch ... end` on one line stays an error. `switch 2 case 2 ...` on one line is an error in MATLAB too. |
| 95 | `0x1F` and `0b101` are integers of the smallest unsigned class that holds the digits written. `0xFFs8` and `0x1Fu16` name the class. `1d3` is `1e3`. Digits that do not fit the class are an error. |
| 98 | `<`, `<=`, `>` and `>=` of strings go by the UTF-16 codes. With `<missing>` they are false. `s{k}` of a string array is the text of string `k`. `s{k} = 'xy'` stays an error. |
| 32 (D2) | Done in Phase 65. |

The Python reference follows every form: `oracle.py` has its own reader for the new tokens, `with_end`, the outputs of a handle, the calls with no value, the range of letters, the order of strings and the one-line blocks, and `types_ref.py` has `literal`. `engine.test.js` has 10 new sessions with 389 lines, `program.test.js` 87 programs, `syntax.test.js` 62 lines and `literal.test.js` 20 numbers with `d`. The Doc tab shows the forms in 11 entries with 12 new examples, and the README lists each difference from MATLAB that stays.

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode. No subagent. MATLAB R2026b ran in MATLAB Online, in a browser driven from the session: 582 lines to measure, then 362 again in the form that the two files keep. Tokens from the last run of Phase 59 to the last check of this phase (2026-12-27, 10:25 to 12:38 UTC): 176 answers, 352 of input not cached, 636,400 written to the cache, 36,540,349 read from the cache, 195,667 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 627,004 values have no inexact function behind them and none differs. Of 84,417 values after an inexact function, 57 differ, each by 1 ULP. Of 450 after `binopdf`, `poisspdf`, `tcdf`, `normcdf` or `normpdf`, 201 differ, by 30 ULP at most. The batteries reach 348 error codes, and 294 of them must name what the reference names. `test_page.py` types four of the new forms in the page itself and reads what it shows. The preview board of the page is clean.

Not changed in this phase: a comma at the start of a row, `@(x) [max(x)]` with several outputs, one-line `try`, `n = fprintf(...)`, `nargin(f)` of a handle, `1:[]:3` and `s{k} = ...` run in MATLAB and are errors in Alisti. Each is in "Differences from MATLAB" of the README. The demo GIF was not recorded again, since the page looks the same.

### Phase 61: words and forms of the functions

Decision D6 is in. Every form was typed in MATLAB R2026b first: 928 lines in 11 groups. `tests/matlab_values.json` keeps 706 of them with what MATLAB printed, and `tests/matlab_refused.json` keeps 120 where MATLAB stopped. Of the other 102, Alisti refuses 95 that MATLAB takes, 3 were already in the file, 3 differ in a value that follows NumPy, and 1 was a line that does not test what it meant to.

| Finding | What changed |
|---|---|
| 89 | `'all'` stands in the place of the dimension in `sum`, `prod`, `mean`, `median`, `mode`, `var`, `std`, `any`, `all`, `max` and `min`, and so does the vector `[1 2]`. `max(A, [], 'all')` gives the place in `A(:)` as its second output. `'omitnan'` and `'includenan'` come after the dimension, once, in `sum`, `prod`, `mean`, `median`, `var`, `std`, `cumsum`, `cumprod`, `max`, `min`, `cummax` and `cummin`. `'omitmissing'` and `'includemissing'` mean the same. A word in a wrong place is the new error `flag`. `cat(dim, A, B, ...)` joins along `dim` 1 or 2, and any other `dim` is the new error `catdim`. `[a, b] = deal(x)` and `[a, b] = deal(x, y)` fill names, and a wrong count is the new error `deal`. |
| 104 | `rng default`, the command, is `rng('default')`. The word is read in any case. `rng('shuffle')`, a generator name and `s = rng` stay errors. |
| 112 | `interp1(v, xq)`, `interp1(v, xq, method)` and the forms with `'extrap'` or a value take 1, 2, 3 and so on as the points. A logical `v` is an error, as in MATLAB. |
| 232, partly | `find(X, n, 'first')` and `find(X, n, 'last')`. Any other third value is the new error `findside`. |
| 234, partly | `ndims` exists. It is 2 for every value. |
| 226, one message | The text of `outtype` names every word that `sum` and `prod` take. |

Rules that MATLAB does not document, each fitted to what it printed: `max` and `min` of an empty matrix with `'all'` give 0×0 for `[]`, 0×1 for 0×n and 1×0 for n×0. With `'omitnan'`, one value left gives a variance of 0, and a mean with nothing left is `NaN`, with no imaginary part for complex values. With `'includenan'`, `max` and `min` give the value that holds the NaN, the first one, and its place: `max([NaN + 1i, 3], [], 'includenan')` is `NaN + 1i`. `cat` skips only `[]`, where `[ ]` skips every empty piece.

The numeric values follow NumPy. `'omitnan'` is `numpy.nansum`, `numpy.nanprod`, `numpy.nanmean`, `numpy.nanvar`, `numpy.nancumsum` and `numpy.nancumprod`, and the median is `numpy.median` of what is left in each lane. `data.test.js` has 260 matrices with NaN and 120 complex ones, and `test_data.py` compares 13,640 new cases in 34 groups with those functions, bit for bit. The first run showed one difference: the complex `numpy.nanvar` squares each value as a complex product, with a fused multiply-add, where `numpy.var` squares each part. `nanvariance` of `src/data.js` now does the same.

The Python reference follows every form: `oracle.py` has `flagged`, with the same steps as the engine, `cat`, `deal`, `ndims`, the side of `find` and the short form of `interp1`. `engine.test.js` has 10 new sessions with 1,286 lines, `interp.test.js` 150 sessions where each short form of `interp1` must give what the full form gives, `types.test.js` 3,087 lines with single, integers and text in each place of the new calls, and `language.test.js` and `strings.test.js` the lines of `deal` and `ndims`. The Doc tab has 3 new entries, 18 with new forms and 26 new examples. The count is 409 functions.

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode. No subagent. MATLAB R2026b ran in MATLAB Online, in a browser driven from the session: 836 lines first, then 92 more of complex and single values, after a test claimed a rule that had not been typed. Those 92 lines showed that `max` and `min` with `'includenan'` gave a plain `NaN` for complex values, and that was fixed. Tokens from the end of Phase 60 to the last check of this phase (2026-12-27, 12:43 to 16:47 UTC): 186 answers, 378 of input not cached, 699,270 written to the cache, 41,084,994 read from the cache, 254,647 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337, twice, the second time after the fix above. `audit.py` wrote AUDIT.md again. In the three seeds, 637,538 values have no inexact function behind them and none differs. Of 84,426 values after an inexact function, 57 differ, each by 1 ULP. Of 450 after `binopdf`, `poisspdf`, `tcdf`, `normcdf` or `normpdf`, 201 differ, by 30 ULP at most. The batteries reach 352 error codes, and 298 of them must name what the reference names. `test_page.py` types five lines with the new forms in the page itself and reads what it shows. The preview board of the home page and of the page of Alisti is clean.

Not changed in this phase: `strncmpi`, the function forms of the operators, `erfcinv`, `erfcx`, `filter` with initial conditions, the outputs of `polyfit`, option names in any case, the control and fuzzy forms, the third output of `size`, `cumsum(x, 'reverse')` and `rng('shuffle')`. These run in MATLAB and are errors in Alisti: a word cut short, as `'omit'`, `mean`, `median`, `std`, `var`, `mode` and `find` of text, `median`, `std`, `var` and `mode` of single and integers, `mode`, `cummax` and `cummin` of complex values, `cat` along a third dimension, `deal` with `c{:}` or `s.a` on the left, `find(X, Inf)`, and `interp1` with a matrix `v` or a method in capitals. Each is in "Differences from MATLAB" of the README. Three values differ from MATLAB because they follow NumPy: the last bit of `var([1+2i NaN 3], 'omitnan')`, and `randn` and `randperm` after `rng default`. The demo GIF was not recorded again, since the page looks the same.

### Phase 62: small screens and improvements (first part)

This phase ran in two parts, on two models. This note covers the first part, which ran on Claude Fable 5.2. On 2026-12-27 the owner moved the rest to another model, because the usage limit of this one was almost reached. The note of the second part comes next. Both parts are in one commit.

| Finding | What changed in the first part |
|---|---|
| 44, D15 | A grid of `subplot` becomes one column when each axes would be less than 220 px wide, as two side by side on a phone. D15 said "below about 600 px". The plot panel of the usual desktop layout is 533 px wide, so that rule would also undo a 2 by 2 grid there. The rule by the width of each axes keeps it. Tick labels that would overlap are left out, one in every two or more, and the marks and the grid lines stay. A legend name wider than the axes is cut with an ellipsis, and the legend ends inside the frame. |
| 62, 81, D15 | In a Doc panel under 600 px the 20 section links become one list. The header that stays on top went from 328 px to 121 px at 375 px. The page measures it, so a section stops 8 px below it. In the Editor, the colored copy of the text stopped 10 px short at the end of a long script. It now follows the text to the end. |
| 60 | Several lines pasted in the command line run in order. What comes after the last line break stays in the line. |
| 64 | A worker that breaks outside a run is told once, and the page is free again with its variables. |
| 72 | `pie` of a matrix reads it down the columns, as MATLAB R2026b: `pie([1 2; 3 4])` draws 10%, 30%, 20%, 40%. |
| 74, 75, 78 | The line being typed comes back after ArrowUp and ArrowDown. The Doc search puts the function with the name typed first. With every panel hidden, the screen says how to show one. |
| 77 | `x(k)` and `x(i, j)` with one place of a matrix of numbers are read and written at their address in memory, with no copy of `x`. A figure that several events change is drawn once for each group of events. On the page, `computing/queue` went from 13.1 s to 0.43 s and `numerical/terrain` from 4.4 s to 0.67 s. `ai/neural/regularization` went from 3.8 s to 2.6 s and is still the slowest. |
| 79 | The worker sends the values of the variables that a statement set, and the page keeps its copy of the others. A loop of 2,000,000 steps with three matrices of 1000 by 1000 in memory went from 5.1 s to 3.4 s. With an empty memory it takes 3.5 s. |
| 230, partly | With `'UniformOutput', false`, `arrayfun`, `cellfun` and `structfun` stop with the error `big` when the cell array passes the limit of values, in place of using up the memory. The tick inside the loop was not added: Stop ends the worker in any case. |
| 233 | `gamma` of 1,000,000 values went from 9.6 s to 2.1 s. The product is the same steps in plain numbers. A hash of the bits of 320,017 results is the same before and after. |
| 236 | `fft` sends a length to Bluestein when its smallest prime factor is above 32, prime or not. The battery has three such lengths now: 1369, 1517 and 2738. |

Measured on the 211 examples, on the page, before and after. At 375 px: tick labels that overlap in 38 examples, then in 2 (the boxes of the labels touch by a few pixels in a 3-D plot and in a polar plot). Legends that left the frame in 12, then in none. Axes side by side in 53, then in none. At 1280 px: overlaps in 6, then in 1. Legends in 2, then in none. Grids that stay side by side: 53, then 52.

Checked in the first part: the batteries and the tests of `workspace`, `engine`, `plots`, `fourier` and `cell` pass with the seed of the repository, with the new cases (a model of the new calls of the workspace in Python, a session of about 150 lines for the places read and written one by one, `pie` of a matrix, the new lengths of `fft`). The second part checked the rest.

Not changed, and not planned for this phase: the rest of findings 231, 232 and 235 and the functions `erfcinv` and `erfcx` (234), which need new functions or lines typed in MATLAB. The size of the marker in `scatter3` and a message of its own for `sgtitle` (82). Finding 237: `AUDIT.md` already counts the differences of each function, and a limit of 0 ULP would fail on a CPU where NumPy takes another path. Finding 238, which the README states. Finding 239 was already gone since the rewrite of the histogram. Finding 80 was not reproduced.

Model and configuration of the first part: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code, auto permission mode. No subagent. MATLAB was not run. Tokens from the end of Phase 61 to the writing of this note (2026-12-27, 16:48 to 18:13 UTC, 1 h 25): 150 answers, 308 of input not cached, 407,031 written to the cache, 35,826,735 read from the cache, 152,851 of output.

### Phase 62: small screens and improvements (second part)

This part ran on Claude Opus 5.6. It ended the phase: tests of the page, fixes they led to, texts and the full check.

| Finding | What changed in the second part |
|---|---|
| 64 | A worker that never loads is told once too, and the page stays free. The next line typed starts a new worker and is told if that one breaks. An error with no text of its own names the file `alisti-worker.js`. When the last message of a run cannot be sent, the next one takes every variable again. |
| 230, 82 | The README says where `cellfun`, `arrayfun` and `structfun` stop with `'UniformOutput', false`. It also says that `subplot` takes grids up to 4 by 4 and one place, and that a grid becomes one column on a narrow plot. |
| 79 | The README says that, after Stop, large variables can be up to 2 s old. |
| 236 | The comment at the top of `fourier.js` says which lengths go to Bluestein. |

`test_page.py` has 8 new tests, 24 in all. They read the page at 1280 px and at 375 px for the grid of `subplot`, the tick labels and the Doc list. They also cover the order of the Doc search, the line kept while walking in the history, the pasted lines, a figure drawn once for a group of events, the variables sent in parts, a worker that breaks or never loads, and the screen with every panel hidden.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337. In the run of the first seed `test_page.py` failed, because of a quote inside its own story. It was fixed and passed alone, and then in the runs of the other two seeds. In the three seeds, 637,643 values have no inexact function behind them and none differs. Of 84,582 values after an inexact function, 57 differ, each by 1 ULP. Of 450 after `binopdf`, `poisspdf`, `tcdf`, `normcdf` or `normpdf`, 201 differ, by 30 ULP at most. The batteries reach 352 error codes, and 298 of them must name what the reference names. `audit.py` wrote AUDIT.md again, where only a count of lines changed. The preview board of the home page and of the page of Alisti is clean. The home page is the same image as before. The machine went down during the texts and the preview board. Both ran again from the start after it came back, and every battery file was checked against the source it came from.

In `floors.json` one number went down: the cases of `ifft of symmetric lanes`, from 1718 to 1688. The new lengths of `fft` moved the random draw of the battery. The number of `fft` and `ifft` calls is the same.

Model and configuration of the second part: Claude Opus 5.6 (`claude-opus-5-6`), effort level `xhigh`, adaptive thinking, Claude Code, auto permission mode. No subagent. MATLAB R2026b was run in this time, but only to prepare Phase 67. Tokens from 2026-12-27, 18:24 to 19:50, and 2026-12-28, 02:04 to 02:22 UTC (1 h 44): 149 answers, 310 of input not cached, 1,193,607 written to the cache, 28,498,695 read from the cache, 230,832 of output. This count also holds the first work on Phase 67, done while the batteries ran, and the time spent on why the machine went down.
