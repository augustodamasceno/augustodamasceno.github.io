# Alisti references

All of Alisti's JavaScript is written here, with no libraries. This file lists every source it follows. The comments
in `src/` say which function follows which source.

## Code followed step by step

These functions take the same steps as another project's code, so they give the same doubles. Each file keeps an
open source license that the source allows for a derived work. So `src/complex.js`, which holds every function that
follows glibc, is LGPL-2.1-or-later (text in `LICENSE.LGPL-2.1`). `src/special.js` keeps the notices of fdlibm and FreeBSD
(BSD-3-Clause AND SunPro), `src/fourier.js` the notice of fdlibm (BSD-2-Clause AND SunPro), and `src/schur.js` the notice of LAPACK
(BSD-2-Clause AND BSD-3-Clause). The rest of Alisti is BSD-2-Clause.

| Source | License | Used in Alisti |
|--------|---------|----------------|
| fdlibm, Sun Microsystems, 1993: `k_sin.c`, `k_cos.c` | Sun's notice, kept in `src/fourier.js` | Sine and cosine polynomials for the twiddle factors of `fft` (`src/fourier.js`), also used by `butter`, `freqz` and the windows (`src/signal.js`) |
| fdlibm, Sun Microsystems, 1993, as in FreeBSD's `lib/msun`: `s_erf.c`, `e_lgamma_r.c`, `s_tanh.c` | Sun's notice, kept in `src/special.js` | `erf`, `erfc` and `gammaln` (`src/special.js`). `tanh` takes the ranges and the two formulas from `expm1` of `s_tanh.c`, and keeps the sum and the quotient exact with the two-sum of Knuth and the product of T. J. Dekker, "A floating-point technique for extending the available precision", Numerische Mathematik 18, 224–242, 1971 |
| FreeBSD `lib/msun/bsdsrc/b_tgamma.c`, by P. McIlroy, The Regents of the University of California, 1992 and 1993 | BSD-3-Clause, kept in `src/special.js` | The rational function of `gamma` between 1.066 and 2.066, for `gamma` and `beta` (`src/special.js`) |
| GNU C Library (glibc) 2.41: `math/s_csqrt_template.c`, `s_cexp`, `s_clog`, `s_csinh`, `s_ccosh`, `s_csin`, `s_ccos`, `s_ctanh`, `s_ctan`, `s_casinh_template.c`, `k_casinh_template.c`, `s_casin`, `s_cacos`, `s_cacosh`, `s_catan`, `s_catanh`, `__x2y2m1` | LGPL-2.1-or-later | Complex `sqrt`, `exp`, `log`, `sin`, `cos`, `tan`, `sinh`, `cosh`, `tanh`, `asin`, `acos`, `atan`, `asinh`, `acosh` and `atanh` (`src/complex.js`) |
| glibc 2.41: `sysdeps/ieee754/dbl-64/e_hypot.c` | LGPL-2.1-or-later | `hypot` (`src/complex.js`) |
| NumPy 2.5.5: `loops_utils.h.src` (`DOUBLE_pairwise_sum`, `CDOUBLE_pairwise_sum`) | BSD-3-Clause | `sum` and every sum under `mean`, `var`, `std` (`src/data.js`, `src/numeric.js`) |
| NumPy 2.5.5: `_methods.py`, `lib/_function_base_impl.py`, `lib/_nanfunctions_impl.py` (`nansum`, `nanprod`, `nanmean`, `nanvar`, `nanmedian` of one lane, `nancumsum`, `nancumprod`), `loops_minmax.dispatch.c.src` | BSD-3-Clause | `mean`, `var`, `std`, `median`, `max`, `min`, and each of them with `'omitnan'` or `'includenan'` (`src/data.js`, `src/engine.js`), `quantile` (`src/stats.js`), `gradient`, `unwrap`, `polydiv` (`src/signal.js`) |
| NumPy 2.5.5: `multiarray/calculation.c` | BSD-3-Clause | `round(x, n)` (`src/functions.js`) |
| NumPy 2.5.5: `lib/_function_base_impl.py` (`cov`, `corrcoef`), `lib/_arraysetops_impl.py` (`unique`) | BSD-3-Clause | `cov`, `corrcoef`, `unique` and `mode` (`src/data.js`) |
| SciPy: `integrate/_quadrature.py` (`cumulative_trapezoid`) | BSD-3-Clause | `cumtrapz` (`src/data.js`) |
| NumPy 2.5.5: `linalg/_linalg.py` (`pinv`: each row of U' times 1 / s, then the product) | BSD-3-Clause | The order of the steps of `pinv` (`src/linalg.js`) |
| NumPy 2.5.5: `linalg/_linalg.py` (`matrix_power`, `cond`) | BSD-3-Clause | The order of the products of `A^p` for a whole p, and `cond(A, p)` (`src/linalg.js`) |
| LAPACK: `dgeqr2`, `dlarfg`, `dorg2r`, `zgeqr2`, `zlarfg`, `zung2r`, `dpotf2` | BSD-3-Clause (modified BSD) | The steps and signs of `qr`, and the order of the steps of `chol` (`src/linalg.js`) |
| LAPACK 3.12: `dgehd2`, `zgehd2`, `dsytd2`, `zhetd2`, `dsteqr`, `dlaev2`, `dlartg`, `dlahqr`, `zlahqr`, `dlanv2`, `dlarfg`, `zlarfg`, `zlacn2` | BSD-3-Clause (modified BSD), kept in `src/schur.js` | `schur`, `hess`, and the Schur form behind `sqrtm` and `logm` (`src/schur.js`) |
| NumPy 2.5.5: `multiarray/ctors.c`, `function_base.py` | BSD-3-Clause | `a:s:b` and `linspace` (`src/matrix.js`) |
| NumPy 2.5.5: `loops_umath_fp.dispatch.c.src`, `loops_arithm_fp.dispatch.c.src`, `npy_math_complex.c.src`, `loops_unary_complex.dispatch.c.src`, `funcs.inc.src` | BSD-3-Clause | `^`, and complex products, quotients, `^`, `abs` and `expm1` (`src/arithmetic.js`, `src/complex.js`) |
| NumPy 2.5.5: `random/src/mt19937/mt19937.c` and the legacy normal of `RandomState` | BSD-3-Clause | `rng`, `rand` and `randn` (`src/random.js`) |
| NumPy 2.5.5: `random/mtrand.pyx` (`RandomState.shuffle`, `permutation`) and `random/src/legacy/legacy-distributions.c` (`random_interval`, by a mask and redraws) | BSD-3-Clause | `randperm` (`src/random.js`) |
| NumPy 2.5.5: `npy_remainder` in `npy_math_internal.h.src`, the complex `sign` loop of `loops.c.src`, and the order of products in `numpy.cross` | BSD-3-Clause | `mod` (`src/functions.js`), `sign` of a complex value (`src/complex.js`), `cross` (`src/engine.js`) |
| LAPACK: `dgetf2`, `dgeqr2`, `izamax`, the deflation test of `dlahqr`, `zlahqr`, `ztrevc`, `zgesvj` | BSD-3-Clause (modified BSD) | LU for `det`, `inv` and `A \ b`, `lu`, Householder QR for `polyfit` and least squares (`src/numeric.js`), complex `eig` and `svd` (`src/eigen.js`) |
| EISPACK: `balanc`, `balbak`, `orthes`, `ortran`, `hqr`, `hqr2`, `cbal` | Freely distributed on Netlib | Balancing, Hessenberg form and Francis QR for `eig` and `roots` (`src/eigen.js`) |
| LAPACK: `dgebal`, `zgebal` (the limits `sfmin1` and `sfmax1` of the scale of a row), `dgeev`, `zgeev` (the largest value of the matrix scaled to `bignum`) | BSD-3-Clause (modified BSD) | The test that keeps the scale of a row inside 2^-970 to 2^970 in the balancing of `eig`, and the scale that takes the largest value of a matrix to just under 2^459 (`src/eigen.js`). Written from the description of the routines |
| JAMA, a Java matrix package by MathWorks and NIST: `hqr2` and its complex division | Public domain | The way `src/eigen.js` writes EISPACK's `hqr2` and the eigenvectors |

## Publications

| Publication | Used in Alisti |
|-------------|----------------|
| M. Matsumoto and T. Nishimura, "Mersenne Twister: a 623-dimensionally equidistributed uniform pseudo-random number generator", ACM TOMACS 8(1), 3–30, 1998 | `rand` (`src/random.js`) |
| G. Marsaglia and T. A. Bray, "A convenient method for generating normal variables", SIAM Review 6(3), 260–264, 1964 (the polar method) | `randn` (`src/random.js`) |
| D. W. Scott, "On optimal and data-based histograms", Biometrika 66(3), 605–610, 1979 (the width `3.5 * std / n^(1/3)`) | The bins of `histogram(x)` and `histcounts(x)` with no count (`src/figure.js`) |
| C. F. Borges, "An Improved Algorithm for hypot(a,b)", arXiv:1904.09481, 2019 | `hypot` (`src/complex.js`) |
| T. Ogita, S. M. Rump and S. Oishi, "Accurate sum and dot product", SIAM Journal on Scientific Computing 26(6), 1955–1988, 2005 (Dot2) | `A * B`, `dot`, `cov` and `corrcoef` (`src/matrix.js`, `src/engine.js`, `src/data.js`), and `chol` and `A^p` (`src/linalg.js`) |
| T. J. Dekker, "A floating-point technique for extending the available precision", Numerische Mathematik 18, 224–242, 1971 | Exact products (`src/functions.js`, `src/complex.js`) |
| S. Boldo and G. Melquiond, "Emulation of FMA and correctly rounded sums: proved algorithms using rounding to odd", IEEE Transactions on Computers 57(4), 462–471, 2008 | Fused complex products (`src/complex.js`) |
| R. L. Smith, "Algorithm 116: Complex division", Communications of the ACM 5(8), 435, 1962 | Complex division (`src/complex.js`, `src/eigen.js`, `src/matrix.js`) |
| L. I. Bluestein, "A linear filtering approach to the computation of discrete Fourier transform", IEEE Transactions on Audio and Electroacoustics 18(4), 451–455, 1970 | `fft` of a length with a prime factor above 32 (`src/fourier.js`) |
| C. G. J. Jacobi, "Über ein leichtes Verfahren, die in der Theorie der Säcularstörungen vorkommenden Gleichungen numerisch aufzulösen", Journal für die reine und angewandte Mathematik 30, 51–94, 1846 | `eig` of a symmetric or Hermitian matrix (`src/eigen.js`) |
| W. H. Press, S. A. Teukolsky, W. T. Vetterling and B. P. Flannery, Numerical Recipes, 3rd ed., Cambridge University Press, 2007, section 11.1 | The update formulas of a Jacobi rotation, with `tau = s / (1 + c)` (`src/eigen.js`). Only the formulas, not the book's code |
| M. R. Hestenes, "Inversion of matrices by biorthogonalization and related results", Journal of SIAM 6(1), 51–90, 1958 | One-sided Jacobi for `svd` (`src/eigen.js`) |
| J. G. F. Francis, "The QR transformation", The Computer Journal 4(3), 265–271, 1961, and 4(4), 332–345, 1962 | Francis QR for `eig` and `roots` (`src/eigen.js`) |
| B. T. Smith et al., Matrix Eigensystem Routines: EISPACK Guide, Lecture Notes in Computer Science 6, Springer, 1976 | The EISPACK steps above |
| M. Ahues and F. Tisseur, "A new deflation criterion for the QR algorithm", LAPACK Working Note 122, 1997 | The test for a small subdiagonal value in `eig` (`src/eigen.js`) |
| Euclid, Elements, Book VII, propositions 1 and 2 (Euclid's algorithm) | `gcd` and `lcm` (`src/functions.js`) |
| R. P. Brent, Algorithms for Minimization without Derivatives, Prentice-Hall, 1973 | `fzero` (`src/numeric.js`) and `fminbnd` (`src/solve.js`) |
| C. Moler, Experiments with MATLAB, MathWorks, 2011, chapter 10, "Magic Squares" | The three rules of `magic`: odd sides, sides divisible by 4 and the other even sides (`src/sets.js`) |
| C. de Boor, A Practical Guide to Splines, Springer, 1978 | `spline` and its not-a-knot ends (`src/interp.js`) |
| F. N. Fritsch and J. Butland, "A method for constructing local monotone piecewise cubic interpolants", SIAM Journal on Scientific and Statistical Computing 5(2), 300–304, 1984 | The slopes of `pchip` (`src/interp.js`) |
| J. R. Dormand and P. J. Prince, "A family of embedded Runge-Kutta formulae", Journal of Computational and Applied Mathematics 6(1), 19–26, 1980 | `ode45` (`src/solve.js`) |
| P. Bogacki and L. F. Shampine, "A 3(2) pair of Runge-Kutta formulas", Applied Mathematics Letters 2(4), 321–325, 1989 | `ode23` (`src/solve.js`) |
| L. F. Shampine, "Vectorized adaptive quadrature in MATLAB", Journal of Computational and Applied Mathematics 211(2), 131–140, 2008 | `integral` and `quadgk` (`src/solve.js`) |
| A. S. Kronrod, Nodes and Weights of Quadrature Formulas, Consultants Bureau, 1965 (the rule of 7 and 15 points) | `integral` and `quadgk` (`src/solve.js`) |
| W. Gander and W. Gautschi, "Adaptive quadrature, revisited", BIT Numerical Mathematics 40(1), 84–101, 2000 | `quad`, `quadl` and `quadv` (`src/solve.js`): the rules of Simpson, and of Lobatto and Kronrod, on intervals that split |
| R. A. Fisher, "On the 'probable error' of a coefficient of correlation deduced from a small sample", Metron 1, 3–32, 1921 | The intervals `RL` and `RU` of `corrcoef` (`src/data.js`) |
| J. C. Lagarias, J. A. Reeds, M. H. Wright and P. E. Wright, "Convergence properties of the Nelder-Mead simplex method in low dimensions", SIAM Journal on Optimization 9(1), 112–147, 1998 | `fminsearch` (`src/solve.js`) |
| L. F. Shampine and M. W. Reichelt, "The MATLAB ODE Suite", SIAM Journal on Scientific Computing 18(1), 1–22, 1997 | The step control and output points of `ode45` and `ode23`, and `deval` (`src/solve.js`). The formulas, coefficients and step control of `ode15s` (`src/optim.js`) |
| J. J. Moré, "The Levenberg-Marquardt algorithm: implementation and theory", Numerical Analysis, Lecture Notes in Mathematics 630, 105–116, 1978 | The scaling in `fsolve` and `lsqcurvefit` (`src/optim.js`) |
| R. G. Bland, "New finite pivoting rules for the simplex method", Mathematics of Operations Research 2(2), 103–107, 1977 | `linprog`, so that it always ends (`src/optim.js`) |
| J. Nocedal and S. J. Wright, Numerical Optimization, 2nd edition, Springer, 2006 (chapters 13 and 16) | The simplex method of `linprog` and the active set method of `quadprog` (`src/optim.js`) |
| H. H. Robertson, "The solution of a set of reaction rate equations", in Numerical Analysis: An Introduction, Academic Press, 178–182, 1966 | `examples/numerical/stiff.alt`, and a test of `ode15s` |
| H. Markowitz, "Portfolio Selection", The Journal of Finance 7(1), 77–91, 1952 | `examples/optimization/portfolio.alt` |
| G. K. Zipf, Human Behavior and the Principle of Least Effort, Addison-Wesley, 1949 | `examples/ai/language/zipf.alt` |
| Commission on Isotopic Abundances and Atomic Weights, "Standard Atomic Weights", IUPAC (abridged values) | `examples/materials/molar_mass.alt` |
| J. W. Tukey, Exploratory Data Analysis, Addison-Wesley, 1977 (the box plot) | `boxplot` in `src/plots.js` |
| A. A. Michelson, "Experimental Determination of the Velocity of Light", Astronomical Papers 1, 109–145, 1880 (the 100 measures) | `examples/statistics/michelson.alt` |
| T. H. Fay, "The Butterfly Curve", The American Mathematical Monthly 96(5), 442–443, 1989 | `examples/math/fplot_curves.alt` |
| W. Sierpinski, "Sur une courbe dont tout point est un point de ramification", Comptes Rendus 160, 302–305, 1915 | `examples/geometry/sierpinski.alt` |
| W. Kahan, "Pracniques: further remarks on reducing truncation errors", Communications of the ACM 8(1), 40, 1965 | `examples/numerical/single_sum.alt` |
| C. Lomont, "Fast inverse square root", Purdue University, 2003 (the method and its constant) | `examples/computing/float_bits.alt` |
| A. H. Al-Mohy and N. J. Higham, "A new scaling and squaring algorithm for the matrix exponential", SIAM Journal on Matrix Analysis and Applications 31(3), 970–989, 2009 | `expm`: Algorithm 5.1, the theta_m of Table 3.1 and ell(A, m), and Code Fragment 2.1 for a triangular matrix, which writes the diagonal and the line above it again after each squaring (`src/linalg.js`) |
| P. Businger and G. H. Golub, "Linear least squares solutions by Householder transformations", Numerische Mathematik 7, 269–276, 1965 | The column pivoting of the QR behind `A \ b` by least squares and `polyfit`: the column with the largest norm goes first, and the rank is read on the diagonal of `R` (`src/numeric.js`) |
| G. H. Golub and C. F. Van Loan, "Matrix Computations", 4th edition, Johns Hopkins University Press, 2013, section 5.5 (the basic solution of a least squares problem whose columns are dependent) | The answer of `A \ b` with dependent columns, 0 for the columns past the rank (`src/numeric.js`) |
| N. J. Higham and L. Lin, "A Schur–Padé algorithm for fractional powers of a matrix", SIAM Journal on Matrix Analysis and Applications 32(3), 1056–1078, 2011 | `A ^ p` of a matrix with too few eigenvectors, for a `p` that is not whole: the Schur form, square roots until the matrix is near the identity, the Padé formula of (1 - x)^p, and squarings with the diagonal written again (`src/linalg.js`) |
| Å. Björck and S. Hammarling, "A Schur method for the square root of a matrix", Linear Algebra and its Applications 52/53, 127–140, 1983 | The square root of a triangular matrix in `A ^ p` (`src/linalg.js`), and `sqrtm` and `logm` (`src/schur.js`) |
| N. J. Higham, Functions of Matrices: Theory and Computation, SIAM, 2008 | The numbers `alpha` and `condest` of `sqrtm`, and the function of a normal matrix from its Schur form (`src/schur.js`) |
| A. H. Al-Mohy and N. J. Higham, "Improved inverse scaling and squaring algorithms for the matrix logarithm", SIAM Journal on Scientific Computing 34(4), C153–C169, 2012 | `logm`: square roots of the Schur form, a Padé approximant as a sum of fractions, and the exact diagonal and line above it (`src/schur.js`) |
| A. H. Al-Mohy, "A more accurate Briggs method for the logarithm", Numerical Algorithms 59, 393–402, 2012 | The root of an eigenvalue less 1, with no cancellation, in `logm` (`src/schur.js`) |
| N. J. Higham, "Computing real square roots of a real matrix", Linear Algebra and its Applications 88/89, 405–430, 1987 | The condition number of the root, `condest` of `sqrtm` (`src/schur.js`) |
| N. J. Higham, "FORTRAN codes for estimating the one-norm of a real or complex matrix, with applications to condition estimation", ACM Transactions on Mathematical Software 14(4), 381–396, 1988 | The same number past 16 rows (`src/schur.js`) |
| C. L. Lawson and R. J. Hanson, Solving Least Squares Problems, Prentice-Hall, 1974, chapter 23 | `lsqnonneg` (`src/optim.js`) |
| N. J. Higham, "The scaling and squaring method for the matrix exponential revisited", SIAM Journal on Matrix Analysis and Applications 26(4), 1179–1193, 2005 | The evaluation of the Padé numerator and denominator in `expm` (`src/linalg.js`) |
| R. Penrose, "A generalized inverse for matrices", Proceedings of the Cambridge Philosophical Society 51(3), 406–413, 1955 | `pinv` (`src/linalg.js`) |
| M. E. Newell, R. G. Newell and T. L. Sancha, "A solution to the hidden surface problem", Proceedings of the ACM Annual Conference, 443–450, 1972 (the painter's order) | The faces of `surf` and `mesh`, drawn from the back to the front (`assets/js/pages/alisti.js`) |
| W. E. Lorensen and H. E. Cline, "Marching cubes: a high resolution 3D surface construction algorithm", Computer Graphics (SIGGRAPH 87) 21(4), 163–169, 1987, in its 2-D form (marching squares), with the saddle decided by the mean of the four corners. The order of the lines and of their points follows a rule found with 349 levels typed in MATLAB | `contour` and `contourf` (`src/figure.js`) |
| C. G. J. Jacobi, "Ueber eine neue Auflösungsart der bei der Methode der kleinsten Quadrate vorkommenden linearen Gleichungen", Astronomische Nachrichten 22, 297–306, 1845 (Jacobi's iteration) | The example `examples/materials/heat.alt` |
| S. Shalev-Shwartz, Y. Singer and N. Srebro, "Pegasos: Primal Estimated sub-GrAdient SOlver for SVM", Proceedings of the 24th International Conference on Machine Learning (ICML), 807–814, 2007 | The example `examples/ai/learning/svm.alt` |
| D. P. Kingma and J. Ba, "Adam: A Method for Stochastic Optimization", International Conference on Learning Representations (ICLR), 2015, arXiv:1412.6980 | The example `examples/ai/neural/optimizers.alt` |
| D. Hendrycks and K. Gimpel, "Gaussian Error Linear Units (GELUs)", 2016, arXiv:1606.08415 (the form with tanh) | The example `examples/ai/neural/activations.alt` |
| K. He, X. Zhang, S. Ren and J. Sun, "Delving Deep into Rectifiers: Surpassing Human-Level Performance on ImageNet Classification", IEEE International Conference on Computer Vision (ICCV), 2015, arXiv:1502.01852 (the size of the weights for ReLU) | The example `examples/ai/neural/vanishing.alt` |
| A. Vaswani et al., "Attention Is All You Need", Advances in Neural Information Processing Systems (NIPS), 2017, arXiv:1706.03762 | The examples `attention.alt`, `multihead.alt` and `positions.alt` in `examples/ai/language/` |
| J. Su et al., "RoFormer: Enhanced Transformer with Rotary Position Embedding", 2021, arXiv:2104.09864 | The example `examples/ai/language/positions.alt` |
| O. Levy and Y. Goldberg, "Neural Word Embedding as Implicit Matrix Factorization", Advances in Neural Information Processing Systems (NIPS), 2014 (word vectors by the svd of positive PMI) | The example `examples/ai/language/embedding.alt` |
| A. Holtzman et al., "The Curious Case of Neural Text Degeneration", 2019, arXiv:1904.09751 (top-p) | The example `examples/ai/language/softmax.alt` |
| J. L. Ba, J. R. Kiros and G. E. Hinton, "Layer Normalization", 2016, arXiv:1607.06450 | The example `examples/ai/language/layernorm.alt` |
| B. Zhang and R. Sennrich, "Root Mean Square Layer Normalization", 2019, arXiv:1910.07467 | The example `examples/ai/language/layernorm.alt` |
| E. J. Hu et al., "LoRA: Low-Rank Adaptation of Large Language Models", 2021, arXiv:2106.09685 | The example `examples/ai/language/lora.alt` |
| A. Radford et al., "Language Models are Unsupervised Multitask Learners", OpenAI, 2019 (the shapes of GPT-2) | The example `examples/ai/language/scaling.alt` |
| J. Kaplan et al., "Scaling Laws for Neural Language Models", 2020, arXiv:2001.08361 (6 operations for each parameter and token) | The example `examples/ai/language/scaling.alt` |
| J. Hoffmann et al., "Training Compute-Optimal Large Language Models", 2022, arXiv:2203.15556 (about 20 tokens for each parameter) | The example `examples/ai/language/scaling.alt` |
| P. E. Hart, N. J. Nilsson and B. Raphael, "A Formal Basis for the Heuristic Determination of Minimum Cost Paths", IEEE Transactions on Systems Science and Cybernetics 4(2), 100–107, 1968 (A*) | The example `examples/ai/search/maze.alt` |
| D. E. Knuth and R. W. Moore, "An analysis of alpha-beta pruning", Artificial Intelligence 6(4), 293–326, 1975 | The example `examples/ai/search/minimax.alt` |
| P. Auer, N. Cesa-Bianchi and P. Fischer, "Finite-time Analysis of the Multiarmed Bandit Problem", Machine Learning 47, 235–256, 2002 (UCB; the script uses a smaller bonus, sqrt(log(t) / (2 n))) | The example `examples/ai/search/bandit.alt` |
| C. J. C. H. Watkins and P. Dayan, "Q-learning", Machine Learning 8, 279–292, 1992 | The example `examples/ai/search/qlearning.alt` |
| S. Kirkpatrick, C. D. Gelatt and M. P. Vecchi, "Optimization by Simulated Annealing", Science 220(4598), 671–680, 1983 | The example `examples/ai/search/annealing.alt` |
| J. Kennedy and R. Eberhart, "Particle Swarm Optimization", Proceedings of ICNN'95, International Conference on Neural Networks, 1942–1948, 1995 | The example `examples/ai/search/swarm.alt` |
| M. J. Wichura, "Algorithm AS 241: The Percentage Points of the Normal Distribution", Applied Statistics 37(3), 477–484, 1988 (the coefficients) | The first value of `erfinv` and `norminv`, before a Newton step (`src/special.js`, `src/stats.js`) |
| C. Loader, "Fast and Accurate Computation of Binomial Probabilities", 2000 | `binopdf` and `poisspdf`: the deviance and the error of Stirling's formula (`src/stats.js`). Written from the paper. The series of the deviance keeps what each sum loses to rounding with the two-sum of D. E. Knuth, "The Art of Computer Programming", volume 2, section 4.2.2, the same step that Dot2 uses |
| A. R. DiDonato and A. H. Morris, "Algorithm 708: Significant digit computation of the incomplete beta function ratios", ACM Transactions on Mathematical Software 18(3), 360–373, 1992, and the NIST Digital Library of Mathematical Functions, section 8.17 | The continued fraction and the series of `tcdf` (`src/stats.js`). Only the formulas |
| W. J. Lentz, "Generating Bessel functions in Mie scattering calculations using continued fractions", Applied Optics 15(3), 668–671, 1976 | How `tcdf` works out its continued fraction (`src/stats.js`) |
| S. Butterworth, "On the Theory of Filter Amplifiers", Experimental Wireless and the Wireless Engineer 7, 536–541, 1930, and A. V. Oppenheim and R. W. Schafer, *Discrete-Time Signal Processing*, chapter 7 (bilinear transform) | `butter` (`src/signal.js`). Only the formulas |
| F. Gustafsson, "Determining the initial states in forward-backward filtering", IEEE Transactions on Signal Processing 44(4), 988–992, 1996 | `filtfilt` (`src/signal.js`). Alisti uses the simpler steady state at each end, as `scipy.signal.filtfilt` does by default |
| W. J. Cody and W. Waite, *Software Manual for the Elementary Functions*, 1980 | Angles less a whole number of quarter turns, in `freqz` (`src/signal.js`), with fdlibm's three parts of pi / 2 |
| J. P. Gram's orthogonal polynomials on equally spaced points | `detrend` (`src/signal.js`) |
| R. Rehman and I. C. F. Ipsen, "La Budde's Method for Computing Characteristic Polynomials", arXiv:1104.3769, 2011 | The denominator of `tf(S)` for an `ss` (`src/control.js`). Written from the formulas |
| T. J. Dekker, "A floating-point technique for extending the available precision", Numerische Mathematik 18, 224–242, 1971 | Numbers with twice the digits, for `tf(S)` (`src/control.js`) |
| C. F. Van Loan, "Computing integrals involving the matrix exponential", IEEE Transactions on Automatic Control 23(3), 395–404, 1978 | One matrix exponential for the step of the state and of the input, in `step`, `lsim` and `c2d` (`src/control.js`) |
| K. Ogata, *Modern Control Engineering*, and G. F. Franklin, J. D. Powell and M. L. Workman, *Digital Control of Dynamic Systems* | `feedback`, `margin`, `rlocus`, `nyquist` and the rules of `c2d` (`src/control.js`). Only the formulas |
| R. J. Hyndman and Y. Fan, "Sample Quantiles in Statistical Packages", The American Statistician 50(4), 361–365, 1996 | Definition 5, the one of `quantile`, `prctile` and `iqr` (`src/stats.js`) |
| J. Sorenson and J. Webster, "Strong pseudoprimes to twelve prime bases", Mathematics of Computation 86, 985–1003, 2017 | `isprime` and `factor`: Miller-Rabin with 12 bases is a proof up to 2^53 (`src/numbers.js`) |
| L. A. Zadeh, "Fuzzy sets", Information and Control 8(3), 338–353, 1965 | Degrees, and `and`, `or` and `not` of them (`src/fuzzy.js`) |
| E. H. Mamdani and S. Assilian, "An experiment in linguistic synthesis with a fuzzy logic controller", International Journal of Man-Machine Studies 7(1), 1–13, 1975 | `mamfis` and `evalfis` (`src/fuzzy.js`) |
| T. Takagi and M. Sugeno, "Fuzzy identification of systems and its applications to modeling and control", IEEE Transactions on Systems, Man, and Cybernetics SMC-15(1), 116–132, 1985 | `sugfis` and `evalfis` (`src/fuzzy.js`) |
| A. D. Booth, "A Signed Binary Multiplication Technique", Quarterly Journal of Mechanics and Applied Mathematics 4(2), 236–240, 1951 (the script uses the later form with 2 bits per step) | The example `examples/fpga/multiplier.alt` |
| Y. Li and W. Chu, "A New Non-Restoring Square Root Algorithm and Its VLSI Implementations", IEEE International Conference on Computer Design (ICCD), 1996 | The example `examples/fpga/divide_sqrt.alt` |
| J. E. Volder, "The CORDIC Trigonometric Computing Technique", IRE Transactions on Electronic Computers EC-8(3), 330–334, 1959 | The example `examples/fpga/cordic.alt` |
| F. Gray, "Pulse Code Communication", US patent 2,632,058, 1953 (expired) | The example `examples/fpga/gray.alt` |
| E. B. Hogenauer, "An economical class of digital filters for decimation and interpolation", IEEE Transactions on Acoustics, Speech, and Signal Processing 29(2), 155–162, 1981 | The example `examples/fpga/cic.alt` |
| J. Tierney, C. M. Rader and B. Gold, "A digital frequency synthesizer", IEEE Transactions on Audio and Electroacoustics 19(1), 48–57, 1971 | The example `examples/fpga/dds.alt` |
| R. Ginosar, "Metastability and Synchronizers: A Tutorial", IEEE Design & Test of Computers 28(5), 23–35, 2011 | The example `examples/fpga/metastability.alt` |
| C. E. Cummings, "Simulation and Synthesis Techniques for Asynchronous FIFO Design", Synopsys Users Group (SNUG), San Jose, 2002 (the pointers in Gray code) | The example `examples/fpga/fifo_depth.alt` |
| AMD, 7 Series FPGAs Clocking Resources (UG472) and Artix-7 data sheet (DS181): the ranges of M, D, O and of the VCO | The example `examples/fpga/pll.alt` |
| VESA, Display Monitor Timing standard (DMT): the clocks and lines of each screen | The example `examples/fpga/vga.alt` |
| C. Moler, "Origins of Colormaps", Cleve's Corner, MathWorks blog, 2015 (where the straight parts of `jet` begin and end) | `jet` (`src/figure.js`) |
| G. M. Machado, M. M. Oliveira and L. A. F. Fernandes, "A Physiologically-based Model for Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 1291–1298, 2009 (its matrices for no L, M or S cones) | The check of the line colors of each palette (`tests/test_colors.py`) |
| B. Ottosson, "A perceptual color space for image processing", bottosson.github.io, 2020 (OKLab; its code is in the public domain) | The distance between two colors and the lightness of a color map (`tests/test_colors.py`) |
| W. O. Kermack and A. G. McKendrick, "A contribution to the mathematical theory of epidemics", Proceedings of the Royal Society A 115(772), 700–721, 1927 | The example `examples/math/epidemic.alt` |
| C. A. Balanis, Antenna Theory: Analysis and Design, 4th ed., Wiley, 2016 (the array factor, chapter 6) | The example `examples/electromagnetism/antenna.alt` |
| P. Prusinkiewicz and A. Lindenmayer, The Algorithmic Beauty of Plants, Springer, 1990 (turtle graphics; the plant is from figure 1.24) | The example `examples/geometry/turtle.alt` |

## Data

| Data | License | Used in Alisti |
|------|---------|----------------|
| Measured X-ray pattern of an Fe-C sample, `mixed/materials/drx/data.txt` of the owner's [knowledge-journal](https://github.com/augustodamasceno/knowledge-journal) | BSD-2-Clause | `examples/materials/xrd.alt`, which finds the peaks by the rule of SciPy's `find_peaks` |

## Standards

| Standard | Used in Alisti |
|----------|----------------|
| IEEE 754-2019, floating-point arithmetic | Every number |
| ISO C11, Annex F and Annex G | `^`, and the special values of the complex functions (`src/arithmetic.js`, `src/complex.js`) |
| ECMAScript (tc39.es/ecma262) | Where `Math` and `**` differ from C (`src/arithmetic.js`, `src/functions.js`) |
| IEC 61966-2-1 (sRGB), CIE 15 (L*) and WCAG 2 (contrast ratio) | The color map (`src/figure.js`): its lightness grows (`tests/test_figure.py`), and its first color has 2:1 contrast with the plot surface. The text and the lines of each palette of the Colors menu (`tests/test_colors.py`) |

## Interface

Names, call forms, defaults and the layout of text follow MATLAB's documentation (mathworks.com/help/matlab), such as
`sprintf`, `num2str`, `int2str`, `str2double`, `roots`, `fzero`, `ode45`, `fminsearch` (its first simplex and stopping rule), `imagesc` (the scaled color index),
`viewmtx` (the 3-D view), `contour` (its levels, its options and the layout of its matrix), `bar` and `scatter` (the colors of `CData`), `quiver` (its scaling), `errorbar`, `area`, `polarplot`, `colormap`, `shading`, `pie`, `boxplot`, `fplot`, `patch`, `yyaxis`, `diag` (a column of the diagonal) and `unique` (its options `'rows'`, `'first'` and
`'last'`, each `NaN` and `<missing>` apart). Those of `src/fuzzy.js`, with the formula of each membership function, follow
the documentation of the Fuzzy Logic Toolbox (mathworks.com/help/fuzzy). Alisti has none of MATLAB's code. `unique` of complex values, strings and
rows is Alisti's own stable sort; the tests compare it with `numpy.lexsort` and `numpy.unique(A, axis=0)`.

Some rules are not in MATLAB's documentation. They were found by typing calls in MATLAB R2026b and fitting a rule to what it
printed. The calls and their results are in `tests/matlab_ranges.json` and `tests/matlab_values.json`, and the tests compare
Alisti with each one. The calls where MATLAB stopped with an error are in `tests/matlab_refused.json`:

| Rule | Calls typed | Used in Alisti |
|------|-------------|----------------|
| The values of `a:s:b`, built from both ends, and of `linspace` | 806 | `src/matrix.js` |
| `mod` and `rem` of a quotient next to a whole number, for double and single | 575 | `src/functions.js`, `src/types.js` |
| The slope of `gradient` between the two neighbours | 32 | `src/signal.js` |
| `polyval`, `beta`, `poisspdf`, `binopdf`, `evalfr`, `trapz`, `fft` and complex arithmetic with `Inf` and `NaN`, and the side of the cut of `atanh` | 415 | `src/numeric.js`, `src/special.js`, `src/stats.js`, `src/control.js`, `src/data.js`, `src/arithmetic.js`, `src/engine.js` |
| `inv` and `\` of a matrix that is singular to the last bit | 39 | `src/numeric.js` |
| The edges of `histcounts` and `histogram`: the left edge, the round width, whole numbers and one value | 528 | `src/figure.js` |
| `lsim` with no method: hold or lines by the largest jump of the input | 82 | `src/control.js` |
| The tokens of `regexp` and `regexprep` | 118 | `src/pattern.js` |
| `tf` with nothing in the numerator, `residue` with zeros in `k`, a whole number typed in `int64( )` | 69 | `src/control.js`, `src/signal.js`, `src/types.js` |
| `rng(0)`, `rng('default')` and the filling of `rand` and `randi` by columns | 43 | `src/engine.js`, `src/sets.js` |
| The count of `linspace` and `logspace`: its whole part, none under 1, one `NaN` for `NaN` | 47 | `src/engine.js` |
| `cond` of a matrix of zeros, and of a matrix with `NaN` or `Inf` | 36 | `src/linalg.js` |
| `for k = a:s:b`: each value is `a + k * s` | 38 | `src/engine.js`, `src/matrix.js` |
| `sprintf` and `fprintf`: an empty value, `%s` with numbers, a string with `%f`, the whole number conversions, flags, `*`, the escapes and a format cut at a wrong one | 1,066 | `src/text.js` |
| `num2str` of a number, of a complex number and of a matrix, and the passes of `num2str(A, format)` | 555 | `src/text.js`, `src/engine.js` |
| `string` of numbers, and `char` of an empty string | 232 | `src/engine.js`, `src/text.js` |
| `mat2str`: zeros, complex values, text with line breaks, `'class'`, int64 and uint64 | 403 | `src/strings.js`, `src/types.js` |
| Where MATLAB stops: a logical value or text in a function of numbers, text joined with a logical value, a string compared with a number, a size vector in a column, the values of `nthroot`, `trapz`, `optimset` and `MException`, the plots, and the forms it does not read | 720, and 67 next to them that it takes | `src/engine.js`, `src/syntax.js`, `src/program.js`, `src/solve.js`, `src/language.js`, `src/plots.js`, `src/signal.js`, `src/control.js`, `src/numeric.js`, `src/linalg.js` |
| The size and the class of `[ ]` when pieces are empty, alone, with cell arrays and with strings | 1,179 | `src/matrix.js`, `src/engine.js` |
| The sizes of `find`, `diff`, `movmean`, `extractBetween`, `conv`, `conv2` and `trapz` with one value or none | 809 | `src/data.js`, `src/engine.js`, `src/stats.js`, `src/pattern.js`, `src/numeric.js` |
| Logical values that stay logical in `median`, `mode`, `meshgrid`, `primes`, `roots`, `accumarray` and the third output of `find`, and `mode` with `NaN` | 259 | `src/engine.js`, `src/data.js`, `src/eigen.js`, `src/numbers.js`, `src/sets.js` |
| Rows and columns of `freqz` and `xcorr`, and `strrep` with a string | 351 | `src/signal.js`, `src/strings.js` |
| Forms of the language: `end` inside a call in an index, the outputs of a handle, calls that give no value, `~` for an input that is not used, a comma that ends a row, `.\`, numbers in base 16 and 2 with their class, `1d3`, ranges of letters, `fprintf(1, ...)`, the order of strings, `s{k}`, `for (k = 1:3)` and a statement right after a condition | 451, and 131 more that Alisti refuses or that print through `evalc` | `src/engine.js`, `src/syntax.js`, `src/program.js`, `src/cell.js`, `src/types.js`, `src/literal.js` |
| `figure`, `close`, `clf`, `hold`, `pause`, `drawnow` and `clear`: the forms MATLAB takes, the figure that is current after `close`, `hold` kept by each axes, `axis auto` and `axis tight` with `yyaxis` | 114 | `src/engine.js`, `src/syntax.js`, and the page (`assets/js/pages/alisti.js`, `alisti-worker.js`) |
| The words `'all'`, `'omitnan'` and `'includenan'` of the data functions (where each one goes, what is left when every value is `NaN`, the sizes of `max` and `min` of an empty matrix), `cat`, `deal`, `ndims`, `find(X, n, 'last')`, `interp1(v, xq)` and `rng default` | 706, and 120 that MATLAB refuses | `src/engine.js`, `src/data.js`, `src/language.js`, `src/strings.js`, `src/syntax.js` |
| The class of each result with `single`, integers, text, complex, logical and empty values in each place of a function, and integers near the limits of their class | 16,678 | `src/types.js`, `src/engine.js` |
| Matrices to a power that is not whole, logarithms and cuts with a zero part, symmetric transforms, weights of `var` and `std`, the texts of `str2double`, `isequal` of strings, and what deletes in `A(k) = []` | 2,618 | `src/linalg.js`, `src/complex.js`, `src/fourier.js`, `src/data.js`, `src/text.js`, `src/strings.js`, `src/engine.js` |
| The 59 functions of `src/helpers.js` and `src/strings.js` that scripts use around the main ones: what each odd value gives, the white space of `deblank` and `strtok`, the letters of `isstrprop`, the order of `orderfields`, `missing` alone in each place | 2,228 | `src/helpers.js`, `src/strings.js`, `src/engine.js` |
| The rule of `del2`, how far `integral` goes and how it takes x near the ends, the first points and the limits of `quad`, `quadl` and `quadv`, and the values that the new outputs of `filter`, `polyfit`, `polyval`, `corrcoef`, `histcounts` and `log2` take and give | 1,345 | `src/signal.js`, `src/solve.js`, `src/numeric.js`, `src/data.js`, `src/interp.js`, `src/engine.js` |
| `'MissingPlacement'` and `'ComparisonMethod'` in `sort`, `sortrows`, `issorted`, `max` and `min`, `'reverse'` in `cumsum` and the like, `single` in `\`, `/` and `^`, `A \ b` with fewer rows than columns, and the settings of `rng` | 2,338 | `src/engine.js`, `src/types.js`, `src/data.js`, `src/numeric.js`, `src/random.js` |
| Lists of places on the left, as in `[c{:}] = deal(0)`, the first value of a list, what a line shows when it sets a name twice, `eval`, and the stack of an error | 296 | `src/engine.js`, `src/program.js`, `src/language.js` |
| The ends and the ticks of an axis, the room beside bars, stems and boxes, the limits of the colors, the words of `axis`, and what `r = xlim` and the others give | 1,176 | `src/axes.js`, `src/engine.js` |
| The objects of plots: which calls give them, the class of each, the properties and their first values, what `set` takes, what stays after `delete`, `cla` and `hold off`, and the order in which `findobj` and `Children` give them | 1,224 | `src/handles.js`, `src/axes.js`, `src/engine.js` |
| The look of plots: what `EdgeColor`, `FaceAlpha`, `LineWidth` and the others take and give for each kind, what `shading` changes, the sizes that `FontSize` of an axes sets, what `grid minor` and `grid off` switch, and which limits `linkaxes` gives | 229 | `src/handles.js`, `src/axes.js`, `src/engine.js` |
| The lines of `contour`: the order of the lines and of their points, the levels, the cells with `NaN`, the properties of the plot, the slices and the texts of `pie`, and strings from `arrayfun` and `cellfun` | 300 | `src/figure.js`, `src/engine.js`, `src/handles.js`, `src/cell.js` |

## Tests only

The tests in `tests/` run on NumPy 2.5.5 (BSD-3-Clause), SciPy (BSD-3-Clause), mpmath (BSD-3-Clause), gmpy2 with MPFR (LGPL-3.0-or-later)
and headless Chromium. None of them ships with the site.
