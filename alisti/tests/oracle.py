#!/usr/bin/env python3
"""
  Alisti Test Oracle

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Reference for syntax and engine. Each line is read by a parser written here, from the grammar at the top of
# syntax.js, with another method (precedence climbing) than the recursive descent of syntax.js. For the lines Python
# can read (no matrices of rows, no :, no ', no end, no chained ^), Python's own parser gives a second reference:
# python_tree() turns the tokens into Python, with ^ as **, .* as @ and ./ as // (same precedence as * and /).
# NumPy computes the tree: numbers are numpy.float64, arrays are 2-D float64 arrays, as MATLAB keeps them.

import ast
import functools
import math
import operator
import re
import time
import warnings
from fractions import Fraction

import numpy as np

import exact
import eigen_ref
import fourier_ref
import linalg_ref
import numeric_ref
import printf
from common import Cell, Handle, ObjectFields, Ref, Struct, Typed, objects
from common import tidy as _tidy

# Numbers as Alisti writes them. Python also reads 1_000, 0x10 and 1j, which Alisti does not.
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?", re.ASCII)
# A whole number in base 16 or 2, with a class or none, as syntax.js: 0x1F, 0b101, 0xFFs8.
BASED = re.compile(r"0(?:[xX][0-9A-Fa-f]+|[bB][01]+)(?:[suSU](?:8|16|32|64))?(?![A-Za-z0-9_]|\.[0-9])", re.ASCII)
# A name starts with a letter, as in MATLAB. ** and the signs of SIGNS are not operators there: Alisti stops at them.
NAME = re.compile(r"[A-Za-z][A-Za-z0-9_]*", re.ASCII)
SIGNS = "−×÷"
WORDS_OF_LANGUAGE = frozenset("if elseif else end for while break continue function return switch case otherwise".split())
SYMBOLS = {"+": "+", "-": "-", "*": "*", "/": "/", "\\": "\\", "^": "^", "(": "(", ")": ")",
           ",": ",", "=": "=", "[": "[", "]": "]", ";": ";", ":": ":", "~": "~", "<": "<", ">": ">", "&": "&",
           "|": "|", "@": "@", "{": "{", "}": "}"}
TWO = ("==", "~=", "<=", ">=", "&&", "||")
# Binding power of the logic operators, lowest first, as MATLAB: || && | & and the comparisons, all left to right.
LOGIC = {"||": 1, "&&": 2, "|": 3, "&": 4, "==": 5, "~=": 5, "<": 5, "<=": 5, ">": 5, ">=": 5}
ENDS_VALUE = {"num", "name", ")", "]", "}", "'", "~", "str", "field"}
# What a { for an index, or a . for a field, may follow with no space.
REACHES = {"name", ")", "}", "field"}
FIELD = re.compile(r"\.[A-Za-z][A-Za-z0-9_]*", re.ASCII)
# A text in quotes: two quotes in a row are one quote inside it. *+ never gives back a pair of quotes, so 'a'' has no
# closing quote, as MATLAB reads it (Python 3.11 or later).
TEXT = {"'": re.compile(r"'(?:[^']|'')*+'"), '"': re.compile(r'"(?:[^"]|"")*+"')}
# A ' right after one of these, with no space, is the transpose. Any other ' starts a text.
ENDS_BEFORE_QUOTE = re.compile(r"[A-Za-z0-9_)\]}.'\"]")
OPS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.MatMult: ".*", ast.FloorDiv: "./"}
def _mod(x, y):
    """mod by MATLAB's rule (numeric_ref.mod): numpy.mod, mod(x, 0) = x, and 0 for a quotient next to a whole number."""
    return numeric_ref.mod(x, y)


FUNCTIONS = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan,
    # tanh: the steps of special.js on NumPy's expm1. numpy.tanh is within 2 ULP of it (test_functions.py).
    "sinh": np.sinh, "cosh": np.cosh, "tanh": numeric_ref.tanh, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh,
    "exp": np.exp, "expm1": np.expm1, "log": np.log, "log10": np.log10, "log2": np.log2, "log1p": np.log1p,
    "sqrt": np.sqrt, "abs": np.abs, "floor": np.floor, "ceil": np.ceil,
    "round": numeric_ref.round_away,
    "atan2": numeric_ref.atan2, "hypot": numeric_ref.hypot,
    # mod as numpy.mod, but mod(x, 0) is x, as MATLAB defines it (NumPy gives NaN). rem is numpy.fmod, fix numpy.trunc.
    "mod": lambda x, y: _mod(x, y), "rem": lambda x, y: numeric_ref.rem(x, y), "sign": np.sign, "fix": np.trunc,
    "deg2rad": np.deg2rad, "rad2deg": np.rad2deg,
    # sind, cosd and tand: the exact value, rounded once.
    **{name: np.vectorize(functools.partial(exact.degrees, name), otypes=[np.float64]) for name in ("sind", "cosd", "tand")},
    # gcd and lcm of whole numbers, exact with Python integers, then rounded once to a double.
    "gcd": np.vectorize(lambda x, y: float(math.gcd(int(x), int(y))), otypes=[np.float64]),
    "lcm": np.vectorize(lambda x, y: float(math.lcm(int(x), int(y))), otypes=[np.float64]),
    # NumPy has no nthroot: the reference is the exact value, rounded once.
    "nthroot": np.vectorize(exact.nthroot, otypes=[np.float64]),
}
# Values each function takes, as (fewest, most), as in MATLAB.
ARITY = {name: (1, 1) for name in FUNCTIONS} | {"round": (1, 2), "atan2": (2, 2), "hypot": (2, 2), "nthroot": (2, 2),
                                               "mod": (2, 2), "rem": (2, 2), "gcd": (2, 2), "lcm": (2, 2)}
# Functions that build or move arrays, and products of vectors and matrices, as (fewest, most) values.
ARRAY = {"fliplr": (1, 1), "flipud": (1, 1), "circshift": (2, 3), "horzcat": (0, np.inf), "vertcat": (0, np.inf), "cat": (1, np.inf),
         "meshgrid": (1, 2), "logspace": (2, 3), "dot": (2, 3), "cross": (2, 3), "kron": (2, 2), "trace": (1, 1),
         "diag": (1, 2), "triu": (1, 2), "tril": (1, 2), "gray": (0, 1), "hot": (0, 1), "jet": (0, 1), "cool": (0, 1)}
# The names that a script may use for its own variables and functions.
FREE = {"area", "colormap", "cool", "errorbar", "gray", "hot", "jet", "polarplot", "shading", "box", "cummax", "cummin", "histcounts",
        "interp2", "spline", "pchip", "arrayfun", "structfun", "sind", "cosd", "tand", "deg2rad", "rad2deg", "deval", "ishold", "xlim", "ylim",
        "zlim", "clim", "rlim", "thetalim", "xline", "yline", "strings", "missing", "ismissing", "nnz", "flip", "rot90", "sub2ind", "ind2sub",
        "accumarray", "ismember", "union", "intersect", "setdiff", "setxor", "sortrows", "randi", "magic",
        "isvector", "isrow", "iscolumn", "isscalar", "ismatrix", "eps", "realmax", "realmin",
        "error", "warning", "MException", "throw", "rethrow", "assert", "nargin", "nargout", "narginchk",
        "feval", "eval", "func2str", "str2func", "tic", "toc",
        "quantile", "prctile", "iqr", "skewness", "kurtosis", "movmean", "zscore",
        "normpdf", "normcdf", "norminv", "tcdf", "binopdf", "poisspdf",
        "polyder", "polyint", "deconv", "residue", "gradient", "fftshift", "ifftshift", "fft2", "ifft2", "xcorr", "hann", "hamming",
        "butter", "freqz", "filtfilt", "detrend", "unwrap",
        "tf", "ss", "feedback", "series", "parallel", "pole", "zero", "dcgain", "evalfr", "c2d", "step", "impulse", "lsim", "bode", "nyquist", "rlocus", "margin",
        "integral2", "quadgk", "quad", "quadl", "quadv", "del2", "ode15s", "fsolve", "lsqcurvefit", "lsqnonneg", "linprog", "quadprog",
        "hess", "schur", "sqrtm", "logm", "rref",
        "regexp", "regexpi", "regexprep", "sscanf", "split", "join", "extractBetween", "extractBefore", "extractAfter", "pad", "strip", "erase",
        "barh", "pie", "scatter3", "fplot", "boxplot", "patch", "xticks", "yticks", "xticklabels", "yticklabels", "xscale", "yscale", "zscale", "sgtitle", "yyaxis"}
# The functions of types.js (types_ref.py), as (fewest, most) values, and how many more values some others take for a class.
TYPES = {**dict.fromkeys(["single", "int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64"], (1, 1)), "cast": (2, 3), "typecast": (2, 2),
         "idivide": (2, 3), "intmax": (0, 2), "intmin": (0, 2), "flintmax": (0, 2), "isinteger": (1, 1), "isfloat": (1, 1), "isa": (2, 2)}
TYPES_EXTRA = {"zeros": 2, "ones": 2, "eye": 2, "eps": 0, "realmax": 2, "realmin": 2, "sum": 1, "prod": 1}
FREE |= set(TYPES)
# Data functions (data.js), as (fewest, most) values.
DATA = {"sum": (1, 2), "prod": (1, 2), "mean": (1, 2), "median": (1, 2), "cumsum": (1, 2), "cumprod": (1, 2),
        "cummax": (1, 2), "cummin": (1, 2), "var": (1, 3), "std": (1, 3), "max": (1, 3), "min": (1, 3), "sort": (1, 3), "find": (1, 3), "any": (1, 2),
        "all": (1, 2), "diff": (1, 3), "trapz": (1, 3), "cumtrapz": (1, 3), "mode": (1, 2), "unique": (1, 4),
        "cov": (1, 4), "corrcoef": (1, 6)}
# MATLAB takes these over all the values of [] when no dim is given: numpy with axis=None.
REDUCE = {"sum", "prod", "mean", "median", "var", "std", "any", "all", "mode"}
# Functions of the engine itself.
SPECIAL = {"linspace": (2, 3), "size": (1, np.inf), "numel": (1, np.inf), "length": (1, 1), "zeros": (0, 2),
           "NaN": (0, 2), "nan": (0, 2), "Inf": (0, 2), "inf": (0, 2),
           "ones": (0, 2), "eye": (0, 2), "rand": (0, 2), "randn": (0, 2), "rng": (1, 1), "reshape": (2, 3),
           "repmat": (2, 3), "true": (0, 2), "false": (0, 2), "randperm": (1, 2),
           "strings": (0, 2), "missing": (0, 0), "ishold": (0, 0)}
# Functions that end in sizes, with how many values they take before a third size. Sizes of 1 after the second change
# nothing, as MATLAB: zeros(2, 3, 1) is zeros(2, 3).
SIZED = {**dict.fromkeys(("zeros", "ones", "NaN", "nan", "Inf", "inf", "eye", "rand", "randn", "true", "false", "strings", "cell"), 2),
         "randi": 3, "reshape": 3, "repmat": 3}
# Functions that are the same on the real and on the imaginary part, and the places of the values that may be complex.
LINEAR = {"deg2rad": (0,), "rad2deg": (0,), "detrend": (0,), "gradient": (0,), "polyint": (0, 1), "polyder": (0,), "conv2": (0, 1),
          "movmean": (0,), "accumarray": (1,), "spline": (1,), "xcorr": (0, 1)}
# The place of the dimension in the functions that take one, beside those of FLAG_AT. trapz has it at the end.
DIM_AT = {"sort": 1, "quantile": 2, "prctile": 2, "iqr": 1, "skewness": 2, "kurtosis": 2, "zscore": 2, "movmean": 2, "fft": 2, "ifft": 2,
          "trapz": -1, "cumtrapz": -1}
# Functions on text (text.js and the engine), as (fewest, most) values.
TEXT_FNS = {"double": (1, 1), "char": (0, np.inf), "num2str": (1, 2), "sprintf": (1, np.inf), "fprintf": (1, np.inf),
            "disp": (1, 1), "string": (0, 1), "strlength": (1, 1), "str2double": (1, 1)}
# Functions whose first value may be text, and those where any value may be. Others give the error text.
TEXT_FIRST = {"isnan", "isinf", "isfinite", "isempty", "islogical", "size", "numel", "length", "reshape", "repmat", "sum", "sort", "double", "char", "num2str", "disp",
              "string", "strlength", "str2double", "fliplr", "flipud", "circshift", "unique", "diag", "triu", "tril",
              "bin2dec", "hex2dec"}
# Functions whose first value may be a string array. Any other use of a string is the error strop.
STR_FIRST = {"size", "numel", "length", "reshape", "repmat", "char", "disp", "string", "strlength", "isempty", "islogical",
             "sort", "double", "str2double", "fliplr", "flipud", "circshift", "unique", "bin2dec", "hex2dec"}
# Bits and bases of whole numbers (bits.js), as (fewest, most) values.
BITS = {"bitand": (2, 2), "bitor": (2, 2), "bitxor": (2, 2), "bitshift": (2, 2), "dec2bin": (1, 2), "dec2hex": (1, 2),
        "bin2dec": (1, 1), "hex2dec": (1, 1)}
# Logic functions, as (fewest, most) values. They give logical arrays: NumPy bool.
LOGIC_FNS = {"logical": (1, 1), "not": (1, 1), "and": (2, 2), "or": (2, 2), "xor": (2, 2), "isnan": (1, 1), "isinf": (1, 1),
             "isfinite": (1, 1), "isempty": (1, 1), "islogical": (1, 1)}
# Functions that take a logical array as it is; the rest take its 0 and 1 as float64.
KEEP_LOGICAL = {"size", "numel", "length", "reshape", "repmat", "logical", "not", "and", "or", "xor", "isempty",
                "islogical", "string", "any", "all", "fliplr", "flipud", "circshift", "horzcat", "vertcat", "cat", "unique", "diag",
                "triu", "tril", "meshgrid"}
# Functions that keep their first value logical, to give logical values back.
LOGICAL_FIRST = {"sort", "max", "min", "cummax", "cummin", "find", "median", "mode", "roots"}
COMPARE = {"==": np.equal, "~=": np.not_equal, "<": np.less, "<=": np.less_equal, ">": np.greater, ">=": np.greater_equal}
# Functions of numbers that take text as the codes of its letters, and those where the second value may be text too.
TEXT_CODES = set("sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh exp expm1 log log1p log2 log10 sqrt abs floor ceil round fix sign "
                 "max min mod rem any all diff".split())
TEXT_PAIR = {"max", "min", "mod", "rem"}
TEXT_ANY = {"sprintf", "fprintf", "horzcat", "vertcat", "cat", "meshgrid", "numel"}
# Functions of cell arrays and structs (cell.js), as (fewest, most) values, and the others that take one: as the first
# value, or as any value.
CELLS = {"cell": (1, 2), "iscell": (1, 1), "cellfun": (2, np.inf), "arrayfun": (2, np.inf), "structfun": (2, 4), "num2cell": (1, 2), "struct": (0, np.inf),
         "isstruct": (1, 1), "fieldnames": (1, 1), "isfield": (2, 2), "rmfield": (2, 2)}
# Functions on text and on the kind of a value (strings.js), as (fewest, most) values.
STRINGS = {"upper": (1, 1), "lower": (1, 1), "strtrim": (1, 1), "strcat": (1, np.inf), "strrep": (3, 3), "strsplit": (1, 4),
           "strjoin": (1, 2), "strcmp": (2, 2), "strcmpi": (2, 2), "strncmp": (3, 3), "strncmpi": (3, 3), "strfind": (2, 2), "contains": (2, 4),
           "startsWith": (2, 4), "endsWith": (2, 4), "replace": (3, 3), "int2str": (1, 1), "mat2str": (1, 3),
           "ischar": (1, 1), "isstring": (1, 1), "isnumeric": (1, 1), "iscellstr": (1, 1), "isequal": (2, np.inf), "isequaln": (2, np.inf),
           "class": (1, 1), "ndims": (1, 1), "ismissing": (1, 2)}
# Fuzzy logic (fuzzy.js, fuzzy_ref.py), as (fewest, most) values. plotmf and gensurf draw when alone on a line.
FUZZY = {**{name: (2, 2) for name in ("trimf", "trapmf", "gaussmf", "gauss2mf", "gbellmf", "sigmf", "dsigmf", "psigmf", "smf",
                                      "zmf", "pimf")}, "probor": (1, 1), "defuzz": (3, 3), "mamfis": (0, np.inf),
         "sugfis": (0, np.inf), "addInput": (1, 4), "addOutput": (1, 4), "addMF": (2, 8), "addRule": (2, 2), "evalfis": (2, 2),
         "showrule": (1, 3), "plotmf": (3, 4), "gensurf": (1, 1)}
FUZZY_PLOTS = ("plotmf", "gensurf")
# gamma, erf, primes and the like (numbers.js, numbers_ref.py), as (fewest, most) values.
NUMBERS = {"gamma": (1, 1), "gammaln": (1, 1), "beta": (2, 2), "erf": (1, 1), "erfc": (1, 1), "erfinv": (1, 1),
           "factorial": (1, 1), "nchoosek": (2, 2), "primes": (1, 1), "isprime": (1, 1), "factor": (1, 1), "perms": (1, 1)}
# integral, fminbnd, ode45 and the like (solve.js, solve_ref.py), as (fewest, most) values.
SOLVE = {**{name: (3, float("inf")) for name in ("integral", "quadgk", "quad", "quadl", "quadv")}, "fminbnd": (3, 4), "fminsearch": (2, 3), "fzero": (2, 3), "deval": (2, 3), "ode45": (3, 4), "ode23": (3, 4),
         "odeset": (0, float("inf")), "optimset": (0, float("inf"))}
# spline, interp2 and the like (interp.js, interp_ref.py), as (fewest, most) values.
INTERP = {"spline": (3, 3), "pchip": (3, 3), "interp2": (3, 6), "histcounts": (1, 2)}
# plus, count, cell2mat, range and the like (helpers.js, helpers_ref.py), as (fewest, most) values.
HELPERS = {**{name: (2, 2) for name in ("plus", "minus", "times", "rdivide", "ldivide", "power", "mtimes", "mrdivide", "mldivide", "mpower",
                                        "eq", "ne", "lt", "gt", "le", "ge")},
           "uminus": (1, 1), "uplus": (1, 1), "transpose": (1, 1), "ctranspose": (1, 1), "colon": (2, 3),
           "deblank": (1, 1), "blanks": (1, 1), "newline": (0, 0), "splitlines": (1, 1), "count": (2, 4), "insertAfter": (3, 3),
           "insertBefore": (3, 3), "eraseBetween": (3, 5), "reverse": (1, 1), "isspace": (1, 1), "isletter": (1, 1), "isstrprop": (2, 2),
           "strtok": (1, 2), "str2num": (1, 1), "isStringScalar": (1, 1), "cellstr": (1, 1), "isvarname": (1, 1), "iskeyword": (0, 1),
           "cell2mat": (1, 1), "getfield": (2, np.inf), "setfield": (3, np.inf), "orderfields": (1, 2), "struct2cell": (1, 1),
           "cell2struct": (2, 3), "height": (1, 1), "width": (1, 1), "range": (1, 2), "bounds": (1, 3), "issorted": (1, 3),
           "issymmetric": (1, 2), "ishermitian": (1, 2), "isdiag": (1, 1), "istril": (1, 1), "istriu": (1, 1), "ndgrid": (1, 2), "poly": (1, 1)}
FREE |= {*HELPERS, "strncmpi", "isequaln"}
# The functions of the objects of plots (handles_ref.py).
HANDLES = {"gca": (0, 0), "gcf": (0, 0), "axes": (0, np.inf), "cla": (0, 2), "linkaxes": (1, 2), "clabel": (2, 2), "get": (1, 2), "set": (2, np.inf), "delete": (1, 1), "findobj": (0, np.inf),
           "isgraphics": (1, 2), "ishandle": (1, 1), "ishghandle": (1, 2), "isvalid": (1, 1), "isprop": (2, 2), "gobjects": (0, 2)}
FREE |= set(HANDLES)
# Functions for which missing alone is no text, in any place, as MATLAB. string(missing) is a string, and they take it.
NO_ABSENT = set(("sort unique sortrows union intersect setdiff setxor ismember strtrim strip pad contains startsWith endsWith strcat join "
                 "strjoin split strsplit replace erase extractBefore extractAfter extractBetween eraseBetween regexp regexpi regexprep").split())
# Arrays and sets (sets.js, sets_ref.py), as (fewest, most) values.
SETS = {"nnz": (1, 1), "flip": (1, 2), "rot90": (1, 2), "sub2ind": (2, np.inf), "ind2sub": (2, 2), "accumarray": (2, 5),
        "ismember": (2, 3), "union": (2, 4), "intersect": (2, 4), "setdiff": (2, 4), "setxor": (2, 4), "sortrows": (1, 3),
        "randi": (1, 3), "magic": (1, 1), "isvector": (1, 1), "isrow": (1, 1), "iscolumn": (1, 1), "isscalar": (1, 1),
        "ismatrix": (1, 1), "eps": (0, 1), "realmax": (0, 0), "realmin": (0, 0)}
# Errors, calls and time (language.js, language_ref.py), as (fewest, most) values.
LANGUAGE = {"error": (1, np.inf), "warning": (1, np.inf), "MException": (2, np.inf), "throw": (1, 1), "rethrow": (1, 1),
            "assert": (1, np.inf), "nargin": (0, 0), "nargout": (0, 0), "narginchk": (2, 2), "feval": (1, np.inf), "eval": (1, 2), "deal": (1, np.inf),
            "func2str": (1, 1), "str2func": (1, 1), "tic": (0, 0), "toc": (0, 1)}
# Quantiles, moments and distributions (stats.js, stats_ref.py), as (fewest, most) values.
STATS = {"quantile": (2, 3), "prctile": (2, 3), "iqr": (1, 2), "skewness": (1, 3), "kurtosis": (1, 3), "movmean": (2, 7), "zscore": (1, 3),
         "normpdf": (1, 3), "normcdf": (1, 4), "norminv": (1, 3), "tcdf": (2, 3), "binopdf": (3, 3), "poisspdf": (2, 2)}
# Polynomials and signals (signal.js, signal_ref.py), as (fewest, most) values.
SIGNAL = {"polyder": (1, 2), "polyint": (1, 2), "deconv": (2, 2), "residue": (2, 3), "gradient": (1, 3), "del2": (1, 3), "fftshift": (1, 2), "ifftshift": (1, 2),
          "fft2": (1, 3), "ifft2": (1, 4), "xcorr": (1, 4), "hann": (1, 2), "hamming": (1, 2), "butter": (2, 4), "freqz": (2, 5),
          "filtfilt": (3, 3), "detrend": (1, 2), "unwrap": (1, 3)}
# Control systems (control.js, control_ref.py), as (fewest, most) values.
CONTROL = {"tf": (1, 3), "ss": (1, 5), "feedback": (2, 3), "series": (2, 2), "parallel": (2, 2), "pole": (1, 1), "zero": (1, 1), "dcgain": (1, 1),
           "evalfr": (2, 2), "c2d": (2, 3), "step": (1, 10), "impulse": (1, 10), "lsim": (2, 5), "bode": (1, 10), "nyquist": (1, 10),
           "rlocus": (1, 2), "margin": (1, 1)}
# integral2, ode15s, linprog and the like (optim.js, optim_ref.py), as (fewest, most) values.
OPTIM = {"integral2": (5, 11), "ode15s": (3, 4), "fsolve": (2, 3), "lsqcurvefit": (4, 7), "lsqnonneg": (2, 3), "linprog": (3, 8), "quadprog": (2, 10)}
# The matrix functions of schur.js (schur_ref.py), as (fewest, most) values.
SCHUR = {"hess": (1, 1), "schur": (1, 2), "sqrtm": (1, 1), "logm": (1, 1), "rref": (1, 2)}
# regexp, sscanf, split and the like (pattern.js, pattern_ref.py), as (fewest, most) values.
PATTERN = {"regexp": (2, np.inf), "regexpi": (2, np.inf), "regexprep": (3, np.inf), "sscanf": (2, 3), "split": (1, 3), "join": (1, 3),
           "extractBetween": (3, 5), "extractBefore": (2, 2), "extractAfter": (2, 2), "pad": (1, 4), "strip": (1, 3), "erase": (2, 2)}
CONTROL_PLOTS = {"step", "impulse", "lsim", "bode", "nyquist", "rlocus", "margin", "freqz"}
# These use atan2 and log10, so their angles and sizes in dB may differ by a tiny part: see near in test_engine.py.
ANGLES = {"bode", "margin", "freqz"}
# The reference of these is the exact value, so alisti may differ by a few ULPs: see test_stats.py.
DISTRIBUTIONS = {"normpdf", "normcdf", "norminv", "tcdf", "binopdf", "poisspdf"}
ACTIONS = {"error", "warning", "throw", "rethrow", "assert", "narginchk"}  # they give no value
BOX_FIRST = {"size", "numel", "length", "isempty", "islogical", "reshape", "repmat", "fliplr", "flipud", "circshift", "disp",
             "horzcat", "vertcat", "cat"}
BOX_ANY = {"horzcat", "vertcat", "cat", "polyval"}
# These take a function by its name or as text.
QUADS = {"quad", "quadl", "quadv"}
# These take a cell array of text as their first value.
CELL_TEXT = {"sort", "unique", "string", "char", "str2double", "strlength", "bin2dec", "hex2dec"}
# Words MATLAB does not take as a field name.
RESERVED = {"if", "elseif", "else", "end", "for", "while", "break", "continue", "function", "return", "switch", "case",
            "otherwise", "try", "catch", "global", "persistent", "parfor", "spmd", "classdef"}
DEEP = 100  # most levels of cells and structs
BARE = {"zeros", "ones", "eye", "rand", "randn", "true", "false", "strings", "missing"}
STATEMENTS = {"rng", "disp", "fprintf", "plot", "semilogy", "loglog", "scatter", "bar", "histogram", "title",
              "xlabel", "ylabel", "legend", "grid", "hold", "box", "axis", "subplot", "plot3", "surf", "mesh", "imagesc", "text",
              "colorbar", "view", "zlabel", "semilogx", "stairs", "stem", "fill", "quiver", "contour", "contourf",
              "errorbar", "area", "polarplot", "colormap", "shading", "xlim", "ylim", "zlim", "clim", "rlim", "thetalim", "xline",
              "barh", "pie", "scatter3", "fplot", "boxplot", "patch", "xticks", "yticks", "xticklabels", "yticklabels", "xscale", "yscale", "zscale",
              "sgtitle", "yyaxis", "yline", "error", "warning", "throw", "rethrow", "assert", "narginchk",
              "figure", "close", "clf", "drawnow", "pause"}
KEYWORDS = {"end"}
INT_MAX = 2 ** 31 - 1
MAX = 1000000  # most values in one matrix
WORK = 50000000  # most multiply-adds in one matrix product
NAN, INF = np.float64(np.nan), np.float64(np.inf)
CONSTANTS = {"pi": np.float64(np.pi), "Inf": INF, "inf": INF, "NaN": NAN, "nan": NAN}
# The imaginary unit, as MATLAB's i and j. A variable may take these names.
UNITS = {"i", "j"}
# Functions on complex numbers, as (fewest, most) values, and the functions that take complex values at all.
COMPLEX_FNS = {"real": (1, 1), "imag": (1, 1), "conj": (1, 1), "angle": (1, 1), "complex": (1, 2), "isreal": (1, 1)}
COMPLEX_OK = {"cov", "corrcoef", "size", "numel", "length", "reshape", "repmat", "isempty", "islogical", "isnan", "isinf", "isfinite",
              "double", "disp", "sum", "prod", "mean", "cumsum", "cumprod", "diff", "real", "imag", "conj", "angle",
              "isreal", "abs", "sqrt", "exp", "log", "log10", "log2", "sin", "cos", "tan", "sinh", "cosh", "tanh",
              "round", "floor", "ceil", "fft", "ifft", "asin", "acos", "atan", "asinh", "acosh", "atanh", "expm1",
              "log1p", "max", "min", "sort", "det", "inv", "median", "var", "std", "find", "any", "all", "trapz",
              "hypot", "polyval", "polyfit", "interp1", "conv", "filter", "norm", "eig", "roots", "svd", "linspace",
              "num2str", "string", "sprintf", "fprintf", "sign", "fix", "fliplr", "flipud", "circshift", "horzcat",
              "vertcat", "cat", "meshgrid", "dot", "cross", "kron", "trace", "cumtrapz", "rank", "pinv", "expm",
              "lu", "qr", "chol", "cond", "null", "orth",
              "unique", "diag", "triu", "tril"}
# Complex versions: NumPy's ufuncs on complex128. numpy.emath gives a complex result for a negative real value.
CFN = {"sqrt": np.sqrt, "exp": np.exp, "log": np.log, "log10": np.log10, "log2": np.log2, "sin": np.sin, "cos": np.cos,
       "tan": np.tan, "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "asin": np.arcsin, "acos": np.arccos,
       "atan": np.arctan, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh, "expm1": np.expm1,
       "log1p": numeric_ref.clog1p, "sign": np.sign}
# A real value out of these domains gives a complex result, as numpy.emath: the value + 0i, through the complex ufunc.
OUTSIDE = {"sqrt": lambda x: x < 0, "log": lambda x: x < 0, "log10": lambda x: x < 0, "log2": lambda x: x < 0,
           "log1p": lambda x: x < -1, "asin": lambda x: abs(x) > 1, "acos": lambda x: abs(x) > 1,
           "atanh": lambda x: abs(x) > 1, "acosh": lambda x: x < 1}
# MATLAB takes the lower side of the cut for asin and acos past 1: the value - 0i. acos takes -0i in [-1, 1] too, so
# its imaginary part is +0.
# atanh below -1 takes the lower side too: atanh(-2.5) is -0.4236 - 1.5708i in MATLAB.
ZERO_SIDE = {"asin": lambda x: x > 1, "acos": lambda x: x >= -1, "atanh": lambda x: x < -1}


def one_side(name, z):
    """z with the signs of its zeros that put it on MATLAB's side of a branch cut. MATLAB gives one value there, whatever
    the sign of the zero part. With a zero imaginary part it is the value of the real number. On the imaginary axis atan
    has the real part of -0 above 1i, and asinh under -1i."""
    re, im = z.real.copy(), z.imag.copy()
    if name in OUTSIDE:
        for k in np.ndindex(z.shape):
            if im[k] == 0 and OUTSIDE[name](float(re[k])):
                im[k] = -0.0 if name in ZERO_SIDE and ZERO_SIDE[name](float(re[k])) else 0.0
    if name in ("atan", "asinh"):
        re = np.where((re == 0) & (im != 0), np.where(im > 1 if name == "atan" else im < -1, -0.0, 0.0), re)
    return pack_complex(re, im)


def complex_fn(name, z):
    """A function of a complex value: NumPy on complex128, on MATLAB's side of a branch cut. The log of any zero is
    -Inf + 0i, as MATLAB."""
    out = np.array(CFN[name](one_side(name, z)), dtype=np.complex128)
    if name in ("log", "log2", "log10"):
        out[z == 0] = complex(-np.inf, 0.0)
    return plain_nan(z, out)


def plain_nan(z, out):
    """A NaN with no imaginary part gives NaN + 0i in every complex function, as MATLAB: asin([2 NaN]) has NaN + 0i."""
    out = np.array(out, dtype=np.complex128)
    out[np.isnan(z.real) & (z.imag == 0)] = complex(np.nan, 0.0)
    return out
# Functions without one right answer in doubles: Alisti and the reference may round them differently, so a value that
# comes from one of them may differ by a few ULP (test_engine.py says how many). Every other function, and every
# operator, is compared bit for bit: IEEE 754, NumPy's round, or the same steps in the same order on both sides.
INEXACT = ({"sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "exp", "expm1",
            "log", "log10", "log2", "log1p", "atan2", "sind", "cosd", "tand", "logspace", "angle", "norm", "expm", "randn",
            "gaussmf", "gauss2mf", "gbellmf", "sigmf", "dsigmf", "psigmf"}
           | (set(NUMBERS) - {"factorial", "nchoosek", "primes", "isprime", "factor", "perms"}) | DISTRIBUTIONS)
# Workspace key: for each variable, the functions of INEXACT and ANGLES that its value came from.
CAME = "#came"
_used = set()  # the functions of INEXACT and ANGLES that the statement running now called, or read a result of


def reads(names, name):
    """A statement reads a variable: what made the variable also made the values of this statement."""
    table = names.get(CAME)
    if table and name in table:
        _used.update(table[name])


def marks(names, name, part=False, used=None):
    """A statement gives a variable its value. part: only some of its values, so what made the others stays."""
    table = names.setdefault(CAME, {})
    now = frozenset(_used if used is None else used) | (table.get(name, frozenset()) if part else frozenset())
    if now:
        table[name] = now
    else:
        table.pop(name, None)


def came_from(names, name):
    """The functions of INEXACT and ANGLES that the value of a variable came from."""
    return names.get(CAME, {}).get(name, frozenset())


class Result(tuple):
    """What run gives, and .used: the functions of INEXACT and ANGLES that its values came from."""

    def __new__(cls, items, used=frozenset()):
        self = super().__new__(cls, items)
        self.used = frozenset(used)
        return self


# Workspace keys that are not variables: the random generator, and a list with the last color map given, or None.
RNG = "#rng"
MAP = "#map"
FIGS = "#figures"  # the figures that are open (axes_ref.py)
STATE = "#state"  # the start of tic, and the warnings turned off


def utf16(text, i):
    return len(text[:i].encode("utf-16-le")) // 2


def _starts_value(text, i):
    c = text[i]
    if c == "~":
        return text[i + 1:i + 2] != "="
    if re.match(r"[0-9A-Za-z_(\[{@'\"]", c):
        return True
    if c == ".":
        return bool(re.match(r"[0-9]", text[i + 1:i + 2]))
    if c in "+-":
        return i + 1 < len(text) and not text[i + 1].isspace()
    return False


def texts(text):
    """The (start, end) of each text in quotes in a line, as MATLAB reads it. One with no closing quote runs to the
    end of the line."""
    spans, i, before = [], 0, ""
    while i < len(text):
        c = text[i]
        if c == '"' or (c == "'" and not ENDS_BEFORE_QUOTE.fullmatch(before or " ")):
            m = TEXT[c].match(text, i)
            end = m.end() if m else len(text)
            spans.append((i, end))
            before, i = c, end
            continue
        # The ) of the inputs of a handle ends no value: @(x)'a' has a text.
        before = "" if c.isspace() or (c == ")" and re.search(r"@\s*\([\w\s,~]*$", text[:i], re.ASCII)) else c
        i += 1
    return spans


def uncomment(text):
    """The line up to its first % outside a text."""
    inside = {k for a, b in texts(text) for k in range(a, b)}
    return next((text[:k] for k, c in enumerate(text) if c == "%" and k not in inside), text)


KEYWORD_START = re.compile(r"^\s*(?:if|elseif|else|end|for|while|break|continue|function|return|switch|case|otherwise)"
                           r"(?![A-Za-z0-9_])")


def code_end(text):
    """(where the code of a line ends, does the statement go on): at its first % or ... outside a text."""
    inside = {k for a, b in texts(text) for k in range(a, b)}
    for k in range(len(text)):
        if k not in inside and (text[k] == "%" or text[k:k + 3] == "..."):
            return k, text[k] == "."
    return len(text), False


def logical_lines(source):
    """The lines of a script with those that go on joined, as syntax.lines: ([(text, parts, code)], open). parts: (where
    in text, line) for each line of the script. open: None, or (code, line)."""
    # Lines from %{ to %} hold nothing, and may hold other such blocks.
    blocks, clean = [], []
    for n, line in enumerate(re.split(r"\r\n|\n|\r", source), 1):
        mark = line.strip()
        inner = bool(blocks)
        if mark == "%{":
            blocks.append(n)
        elif blocks and mark == "%}":
            blocks.pop()
        clean.append("" if inner or mark == "%{" else line)
    out, k, dots = [], 0, None
    while k < len(clean):
        text, parts, count = "", [], 0
        while k < len(clean):
            end, more = code_end(clean[k])
            piece = clean[k][:end]
            k += 1
            parts.append((len(text), k))
            text += piece
            count += bool(piece.strip()) or more
            if not all(TEXT[piece[a]].fullmatch(piece[a:b]) for a, b in texts(piece)):
                break
            if more:
                dots = k if k == len(clean) else None
                text += " "
            elif _in_list(text):
                text += "\n"
            else:
                break
        text = text.rstrip("\n")
        if text.strip():
            out.append((text, parts, count))
    return out, ("blockcomment", blocks[0]) if blocks else ("more", dots) if dots else None


def _in_list(text):
    """Is the last ( [ { still open in a text a [ or the { of a cell array? Read from the tokens of its last statement,
    without its keyword."""
    pieces = statements(text)
    piece = KEYWORD_START.sub(" ", pieces[-1], count=1) if pieces else ""
    toks = tokens(piece)
    while isinstance(toks, dict):
        # A character that is no token counts as a symbol.
        at = len(piece.encode("utf-16-le", "surrogatepass")[:2 * toks["pos"]].decode("utf-16-le", "surrogatepass"))
        piece = piece[:at] + "," + piece[at + 1:]
        toks = tokens(piece)
    stack, before, inputs = [], None, False
    for kind, _, _ in toks:
        if kind in ("(", "["):
            stack.append("@" if kind == "(" and before == "@" else kind)
        elif kind == "{":
            stack.append("i" if before in REACHES and not inputs else kind)
        inputs = False
        if kind in (")", "]", "}") and stack:
            inputs = stack.pop() == "@"
        before = kind
    return bool(stack) and stack[-1] in ("[", "{")


def place(parts, at):
    """The line of the script of the character at of a joined line."""
    return next(line for start, line in reversed(parts) if start <= at)


def one_line(text):
    """A handle as one line, as syntax.js: a new row inside [ ] or { } is written with ;."""
    def row(m):
        return "" if text[m.start() - 1] in "[{;" or text[m.end():m.end() + 1] in ("]", "}", ";") else "; "
    return re.sub(r"[\s,]*\n\s*", row, text)


def tokens(text):
    """Reference tokenizer, written from the rules in syntax.js. [type, text, pos], pos in UTF-16 units as JavaScript,
    or {'error': 'char' | 'quote', 'pos', 'text'}."""
    text = uncomment(text)
    out, open_, i, last_end = [], [], 0, -1
    inputs = -1  # the place in out of the ) that closed the inputs of a handle: it ends no value
    while i < len(text):
        # A transpose follows a value with no space between.
        after = bool(out) and out[-1][0] in ENDS_VALUE and out[-1][0] != "~" and last_end == i
        if re.match(r"\s", text[i]):
            at = i
            while i < len(text) and re.match(r"\s", text[i]):
                i += 1
            if open_ and open_[-1] in ("[", "{") and "\n" in text[at:i]:
                out.append([";", "\n", utf16(text, text.index("\n", at))])
                continue
            if (open_ and open_[-1] in ("[", "{") and out and out[-1][0] in ENDS_VALUE and inputs != len(out) - 1
                    and i < len(text) and _starts_value(text, i)):
                out.append([",", " ", utf16(text, at)])
            continue
        reaches = after and out[-1][0] in REACHES and inputs != len(out) - 1
        m = FIELD.match(text, i) if reaches else None
        if m:
            out.append(["field", m[0], utf16(text, i)])
            i = m.end()
            last_end = i
            continue
        if reaches and text[i:i + 2] == ".(":
            out.append([".", ".", utf16(text, i)])
            i += 1
            continue
        m = BASED.match(text, i)
        if m:
            # Digits that the class does not hold are an error.
            if types_ref().literal(m[0]) is None:
                return {"error": "unexpected", "pos": utf16(text, i), "text": m[0]}
            out.append(["num", m[0], utf16(text, i)])
            i = m.end()
            last_end = i
            continue
        m = NUMBER.match(text, i)
        if m:
            n = m[0]
            if n.endswith(".") and text[i + len(n):i + len(n) + 1] in ("*", "/", "^", "'", "\\") and text[i + len(n):i + len(n) + 1]:
                n = n[:-1]
            # 2i and 2j are imaginary, unless a name goes on.
            if text[i + len(n):i + len(n) + 1] in ("i", "j") and not re.match(r"[A-Za-z0-9_]", text[i + len(n) + 1:i + len(n) + 2]):
                n += text[i + len(n)]
            out.append(["num", n, utf16(text, i)])
            i += len(n)
            last_end = i
            continue
        m = NAME.match(text, i)
        if m:
            out.append(["name", m[0], utf16(text, i)])
            i = m.end()
            last_end = i
            continue
        two = text[i:i + 2]
        if text[i] == "_":
            glued = i > 0 and text[i - 1] in "0123456789."
            return {"error": "unexpected" if glued else "namestart", "pos": utf16(text, i), "text": re.match(r"_[A-Za-z0-9_]*", text[i:], re.ASCII)[0]}
        if two == "**":
            return {"error": "starstar", "pos": utf16(text, i), "text": ""}
        if text[i] in SIGNS:
            return {"error": "sign", "pos": utf16(text, i), "text": text[i]}
        if two in TWO:
            out.append([two, two, utf16(text, i)])
            i += 2
            last_end = i
        elif two in (".*", "./", ".^", ".\\"):
            out.append([two, two, utf16(text, i)])
            i += 2
        elif after and two == ".'":
            out.append(["'", two, utf16(text, i)])
            i += 2
            last_end = i
        elif after and inputs != len(out) - 1 and text[i] == "'":
            out.append(["'", "'", utf16(text, i)])
            i += 1
            last_end = i
        elif text[i] in "'\"":
            m = TEXT[text[i]].match(text, i)
            if not m:
                return {"error": "quote", "pos": utf16(text, i), "text": ""}
            out.append(["str", m[0], utf16(text, i)])
            i = m.end()
            last_end = i
        elif text[i] in SYMBOLS:
            c = text[i]
            # Spaces separate values inside [ and { but not inside ( nor the { of an index, kept as "i".
            if c in "([":
                open_.append("@" if c == "(" and out and out[-1][0] == "@" else c)
            if c == "{":
                index_ = bool(out) and out[-1][0] in REACHES and inputs != len(out) - 1
                open_.append("i" if index_ else c)
            if c in ")]}" and open_ and open_.pop() == "@":
                inputs = len(out)
            out.append([SYMBOLS[c], c, utf16(text, i)])
            i += 1
            last_end = i
        else:
            return {"error": "char", "pos": utf16(text, i), "text": text[i]}
    return out + [["end", "", utf16(text, len(text))]]



class _Fail(Exception):
    pass


# Binding power of the binary operators: + - 10, * / .* ./ 20. Unary + - parse their operand at 30, above * and
# below ^. ^ .^ and ' are 40, left to right. The right side of ^ is signs and one primary.
BINARY = {"+": 10, "-": 10, "*": 20, "/": 20, "\\": 20, ".*": 20, "./": 20, ".\\": 20}
UNARY = {"-": "neg", "+": "pos", "~": "not"}


class _Parser:
    """Precedence climbing over the tokens of one line. Raises _Fail on any error."""

    def __init__(self, toks):
        self.toks, self.k, self.source = toks, 0, ""
        # How many ( ) or { } of an index or a call are open: end has a value only inside one.
        self.indexed = 0

    def peek(self, ahead=0):
        return self.toks[min(self.k + ahead, len(self.toks) - 1)][0]

    def take(self, kind=None):
        t = self.toks[self.k]
        if kind is not None and t[0] != kind:
            raise _Fail(t)
        self.k += 1
        return t

    def logic(self, least=1):
        left = self.range()
        while self.peek() in LOGIC and LOGIC[self.peek()] >= least:
            kind = self.take()[0]
            left = (kind, left, self.logic(LOGIC[kind] + 1))
        return left

    def range(self):
        start = self.climb(0)
        if self.peek() != ":":
            return start
        self.take()
        second = self.climb(0)
        if self.peek() != ":":
            return ("range", start, second)
        self.take()
        return ("range", start, second, self.climb(0))

    def climb(self, least):
        kind = self.peek()
        if kind in UNARY:
            self.take()
            left = (UNARY[kind], self.climb(30))
        else:
            left = self.primary()
        while True:
            kind = self.peek()
            if kind == "'" and 40 >= least:
                t = self.take()
                left = (".'" if t[1] == ".'" else "'", left)
            elif kind in ("^", ".^") and 40 >= least:
                self.take()
                left = (kind, left, self.operand())
            elif kind in BINARY and BINARY[kind] >= least:
                self.take()
                left = (kind, left, self.climb(BINARY[kind] + 1))
            else:
                return left

    def operand(self):
        kind = self.peek()
        if kind in UNARY:
            self.take()
            return (UNARY[kind], self.operand())
        return self.primary()

    def primary(self):
        kind, text, _ = self.take()
        if kind == "num":
            return ("num", text)
        if kind == "str":
            return ("char" if text[0] == "'" else "string", text)
        if kind == "name":
            if text == "end" and not self.indexed:
                raise _Fail()
            steps = []
            while self.peek() in ("(", "{", "field", "."):
                # After ( ) only a field may come, as MATLAB.
                if steps and steps[-1][0] == "()" and self.peek() in ("(", "{"):
                    break
                t = self.take()
                if t[0] == "field":
                    steps.append((".", t[1][1:]))
                elif t[0] == ".":
                    self.take("(")
                    steps.append((".()", self.logic()))
                    self.take(")")
                else:
                    steps.append(self.indexes(t[0]))
            if not steps:
                return ("name", text)
            if len(steps) == 1 and steps[0][0] == "()":
                return ("call", text, *steps[0][1:])
            return ("get", text, *steps)
        if kind == "(":
            inside = self.logic()
            self.take(")")
            return ("paren", inside)
        if kind == "@":
            at = self.toks[self.k - 1][2]
            if self.peek() == "name":
                return ("handle", self.take()[1])
            self.take("(")
            params = []
            if self.peek() != ")":
                while True:
                    # ~ is an input that is not used: @(~, y) y.
                    if self.peek() == "~":
                        params.append(self.take()[1])
                    else:
                        params.append(self.take("name")[1])
                        # An input is a name, and not a word of the language such as end; each name once.
                        if params[-1] in params[:-1] or params[-1] in WORDS_OF_LANGUAGE:
                            raise _Fail()
                    if self.peek() != ",":
                        break
                    self.take()
            self.take(")")
            # The body is outside the index where the handle is written.
            outer, self.indexed = self.indexed, 0
            body = self.logic()
            self.indexed = outer
            # The source of the handle, to show it as written: from @ to the end of the last token of the body.
            last = self.toks[self.k - 1]
            return ("lambda", tuple(params), body, one_line(self.source[at:last[2] + len(last[1])]))
        if kind in ("[", "{"):
            shut = "]" if kind == "[" else "}"
            rows, items = [], []
            while self.peek() not in (shut, "end"):
                if self.peek() == ";":
                    self.take()
                    if items:
                        rows.append(tuple(items))
                    items = []
                    continue
                items.append(self.logic())
                if self.peek() == ",":
                    self.take()
                    # A , may end a row, as in [1, 2, ] and [1, 2,; 3, 4]. Two in a row are an error.
                    if self.peek() in (",", "end"):
                        raise _Fail()
                elif self.peek() not in (";", shut):
                    raise _Fail()
            if items:
                rows.append(tuple(items))
            self.take(shut)
            return ("matrix" if kind == "[" else "cell", *rows)
        raise _Fail()

    def indexes(self, kind):
        """The step ("()", *args) or ("{}", *args), with its ( or { already read. { } needs one value at least."""
        shut = ")" if kind == "(" else "}"
        args = []
        self.indexed += 1
        if self.peek() != shut or kind == "{":
            while True:
                if self.peek() == ":" and self.peek(1) in (",", shut):
                    self.take()
                    args.append(("all",))
                else:
                    args.append(self.logic())
                if self.peek() != ",":
                    break
                self.take()
        self.indexed -= 1
        self.take(shut)
        return (kind + shut, *args)


def _unparen(node):
    """The tree without the marks of parentheses."""
    if not isinstance(node, tuple) or not node:
        return node
    if node[0] == "paren":
        return _unparen(node[1])
    return tuple(_unparen(n) for n in node)


def _outputs(p, toks):
    """('multi', targets, value, paren) for [a, ~, b(2)] = value, None (~) for a skipped output, paren True when value is in
    ( ). None when the line does not start with a [ whose matching ] is followed by =."""
    if toks[0][0] != "[":
        return None
    depth, close = 0, None
    for j, (kind, _, _) in enumerate(toks):
        if kind in ("[", "(", "{"):
            depth += 1
        elif kind in ("]", ")", "}"):
            depth -= 1
            if depth == 0:
                close = j
                break
    if close is None or toks[close + 1][0] != "=":
        return None
    p.take("[")
    names = []
    while True:
        if p.peek() == "~":
            p.take()
            names.append(None)
        elif p.peek() == "name":
            names.append(p.primary())
        else:
            raise _Fail()
        kind = p.take()[0]
        if kind == "]":
            break
        if kind != ",":
            raise _Fail()
    p.take("=")
    value = p.logic()
    return ("multi", tuple(names), value, value[0] == "paren")


def tree(text, partial=False):
    """The tree as tuples, or None if Alisti must reject the line. partial: the line may go on after the tree, as the
    condition of if x > 2 r = 1; then (tree, stop), stop the place in text where the rest starts, or None.

    ('num', text) | ('name', name) | ('call', name, *args) | ('all',) for a lone : | ('matrix', *rows), each row a
    tuple of nodes | ('range', start, stop) | ('range', start, step, stop) | ('neg' | 'pos' | "'", arg) |
    (op, left, right) | ('set', name, value) for name = value | ('setindex', ('call', name, *args), value) for
    x(i) = value | ('cell', *rows) for { } | ('get', name, *steps) for c{k}, s.a and longer, each step ('()', *args),
    ('{}', *args), ('.', field) or ('.()', expr) | ('setget', get, value) for s.a = value | ('quiet', line) for a line
    that ends with ;.
    """
    toks = tokens(text)
    if isinstance(toks, dict):
        return None
    p = _Parser(toks)
    p.source = uncomment(text)
    try:
        if p.peek() == "end":
            return None
        node = _outputs(p, toks) or p.logic()
        if node[0] != "multi" and p.peek() == "=":
            p.take()
            if node[0] not in ("name", "call", "get"):
                return None
            value = p.logic()
            node = (("set", node[1], value) if node[0] == "name"
                    else ("setindex" if node[0] == "call" else "setget", node, value))
        quiet = p.peek() == ";"
        if quiet:
            p.take()
        stop = None
        if p.peek() != "end":
            if not partial:
                return None
            # The place of the token in text, from its place in UTF-16 units.
            stop = next(i for i in range(len(p.source) + 1) if utf16(p.source, i) == toks[p.k][2])
    except _Fail:
        return None
    node = _unparen(node)
    node = ("quiet", node) if quiet else node
    return (node, stop) if partial else node


PYTHON = {"^": "**", ".^": "**", ".*": "@", "./": "//"}


def _expr(toks):
    """Tree of a list of tokens with Python's parser, or None. Kept as a second, independent reference for the
    lines Python can read (see python_tree)."""
    parts, marked, at = [], set(), 0
    for kind, text, _ in toks:
        piece = PYTHON.get(kind, text if kind in ("num", "name") else kind)
        if kind == ".^":
            marked.add(at)
        parts.append(piece)
        at += len(piece) + 1
    src = " ".join(parts)
    try:
        root = ast.parse(src, mode="eval").body
    except SyntaxError:
        return None

    def walk(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            text = ast.get_source_segment(src, node)
            if not NUMBER.fullmatch(text):
                raise ValueError(text)
            return ("num", text)
        if isinstance(node, ast.Name):
            return ("name", node.id)
        if isinstance(node, ast.List):
            if any(isinstance(a, ast.Starred) for a in node.elts):
                raise ValueError("starred")
            return ("vec", *(walk(a) for a in node.elts))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            if any(isinstance(a, ast.Starred) for a in node.args):
                raise ValueError("starred")
            return ("call", node.func.id, *(walk(a) for a in node.args))
        if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.USub, ast.UAdd):
            return ("neg" if isinstance(node.op, ast.USub) else "pos", walk(node.operand))
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow):
            op_at = src.index("**", node.left.end_col_offset)
            return (".^" if op_at in marked else "^", walk(node.left), walk(node.right))
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            return (OPS[type(node.op)], walk(node.left), walk(node.right))
        raise ValueError(type(node).__name__)

    try:
        return walk(root)
    except ValueError:
        return None



def python_tree(text):
    """The tree from Python's own parser, for lines without : ' ; (inside [ ]), = and text, or None."""
    toks = tokens(text)
    if isinstance(toks, dict):
        return None
    toks = toks[:-1]
    if any(t[0] in (":", "'", ";", "=", "str", "~", "@", "\\", "{", "}", "field", ".") or t[0] in LOGIC for t in toks):
        return None
    if any(a == "," and b in (")", "]") for a, b in zip([t[0] for t in toks], [t[0] for t in toks][1:])):
        return None
    node = _expr(toks)
    return None if node is None else _vec_to_matrix(node)


def _vec_to_matrix(node):
    """Python's lists as Alisti's one-row matrices."""
    if not isinstance(node, tuple):
        return node
    if node[0] == "vec":
        items = tuple(_vec_to_matrix(n) for n in node[1:])
        return ("matrix", items) if items else ("matrix",)
    return tuple(_vec_to_matrix(n) for n in node)


def show(node):
    """Same text as show() in syntax.js."""
    kind = node[0]
    if kind in ("num", "name", "char", "string"):
        return node[1]
    if kind == "all":
        return ":"
    if kind == "quiet":
        return f"(; {show(node[1])})"
    if kind == "matrix":
        rows = node[1:]
        vec = lambda items: "(" + " ".join(["vec", *(show(n) for n in items)]) + ")"
        return vec(rows[0] if rows else ()) if len(rows) <= 1 else "(rows " + " ".join(vec(r) for r in rows) + ")"
    if kind == "range":
        return "(: " + " ".join(show(n) for n in node[1:]) + ")"
    if kind == "call":
        return "(" + " ".join([node[1], *(show(n) for n in node[2:])]) + ")"
    if kind == "set":
        return f"(= {node[1]} {show(node[2])})"
    if kind in ("setindex", "setget"):
        return f"(= {show(node[1])} {show(node[2])})"
    if kind == "cell":
        return "(" + " ".join(["cell", *("(" + " ".join(["vec", *(show(n) for n in items)]) + ")" for items in node[1:])]) + ")"
    if kind == "get":
        def step(t):
            if t[0] == ".":
                return "." + t[1]
            if t[0] == ".()":
                return f".({show(t[1])})"
            return t[0][0] + " ".join(show(n) for n in t[1:]) + t[0][1]
        return "(" + " ".join(["get", node[1], *(step(t) for t in node[2:])]) + ")"
    if kind == "multi":
        return "(= [" + " ".join(show(n) if n else "~" for n in node[1]) + f"] {show(node[2])})"
    if kind == "handle":
        return "@" + node[1]
    if kind == "lambda":
        return "(@ (" + " ".join(node[1]) + f") {show(node[2])})"
    return "(" + " ".join([kind, *(show(n) for n in node[1:])]) + ")"


def functions_in(node):
    """Names of the functions a tree calls, and '*' when it may multiply two matrices."""
    if not isinstance(node, tuple) or not node or node[0] in ("num", "name", "all", "char", "string", "handle"):
        return set()
    if not isinstance(node[0], str):  # a row of a matrix: a tuple of nodes
        return set().union(*(functions_in(n) for n in node))
    out = {node[1]} if node[0] in ("call", "get") else set()
    if node[0] == "*":
        out.add("*")
    for n in node[1:]:
        if isinstance(n, tuple):
            out |= functions_in(n)
    return out


class EngineError(Exception):
    """Same codes as engine.js."""

    def __init__(self, code, name=""):
        super().__init__(f"{code}: {name}")
        self.code, self.name = code, name


class Fn(Handle):
    """A function handle: @(params) body with the variables it read when it was made, or @name."""

    def __init__(self, params=(), body=None, captured=None, text="", name=None):
        self.params, self.body, self.captured, self.text, self.name = params, body, captured or {}, text, name
        self.came = frozenset()  # what made the variables it keeps: see CAME


def is_fn(v):
    return isinstance(v, Fn)


SCOPE = "#scope"  # the functions of the script, the call depth and the workspace of the command line


def scope_of(names):
    return names.get(SCOPE) or {"functions": {}, "depth": 0, "invoke": None, "emit": None}


def child(names):
    """A new workspace for a call, one level deeper, with the same random generator, as MATLAB has one."""
    scope = scope_of(names)
    if scope["depth"] >= 100:
        raise EngineError("recursion")
    return {RNG: generator(names), MAP: names.setdefault(MAP, [None]), FIGS: figures(names), STATE: language_ref().state_of(names),
            SCOPE: {**scope, "depth": scope["depth"] + 1, "missing": set(), "nargin": None, "nargout": None}}


def emit(names, out):
    """What an expression drew or changed goes out at once, before what its line gives. ("quiet", (kind, what)) for a statement that
    ends with ;, and ("object", None) for a change of an object, which only the page needs."""
    go = scope_of(names).get("emit")
    if go:
        go(out)


def axes_ref():
    import axes_ref as module
    return module


def handles_ref():
    import handles_ref as module
    return module


def figures(names):
    """The figures of a workspace, which the calls inside it share."""
    if FIGS not in names:
        names[FIGS] = axes_ref().Figures()
    return names[FIGS]


def told(node, names, n=1):
    """The outputs of xlim, axis, ishold and the others that read the current axes, or None for a call that sets something."""
    name, args = node[1], node[2:]
    words, at = axes_ref(), None
    if name not in words.READS:
        return None
    if args and args[0][0] in ("name", "call", "get") and (args[0][1] in names or args[0] == ("name", "gca")):
        # The axes first, as xlim(ax).
        v = evaluate(args[0], names)
        if is_objects(v):
            handled = handles_ref()
            found = handled.find(figures(names), handled.refs_of(v)[0]) if v.v.size == 1 else None
            if v.v.size == 1 and not found:
                raise EngineError("gone", name)
            if not found or not isinstance(found[0], words.Axes):
                raise EngineError("axesneed", name)
            at, args = found[0], args[1:]
    if len(args) > 1:
        return None
    if args and name == "ishold":
        raise EngineError("axesneed", name)
    if args:
        if name not in words.WITH_MODE or not (args[0][0] in ("char", "string", "value") or args[0][0] == "name" and args[0][1] in names):
            return None
        v = evaluate(args[0], names)
        if not (is_char(v) and np.shape(v)[0] == 1 and text_of(v).lower() == "mode" or is_str(v) and v.size == 1 and (v[0, 0] or "").lower() == "mode"):
            return None
    if n > 1 + (name == "view"):
        raise EngineError("outputs", name)
    if name == "view" and n < 2:
        return None
    figs = figures(names)
    got = figs.at(at, lambda: figs.read(name, bool(args), lambda code: EngineError(code, name)))
    if name == "view":
        return [np.float64(t) for t in got]
    if isinstance(got, (bool, np.bool_)):
        return [np.array([[got]], dtype=bool)]
    if isinstance(got, str):
        return [text_value(got)]
    return [np.zeros((0, 0)) if not len(got) else np.float64(got[0]) if len(got) == 1 else np.array([got], dtype=np.float64)]


def language_ref():
    import language_ref as module
    return module


def sets_ref():
    import sets_ref as module
    return module


def helpers_ref():
    import helpers_ref as module
    return module


def control_ref():
    import control_ref as module
    return module


def types_ref():
    import types_ref as module
    return module


def object_of(v):
    """The class of a struct that MATLAB has as an object, or None."""
    if control_ref().is_system(v):
        return "tf" if v.fields[0] == "Numerator" else "ss"
    if is_objects(v):
        return "graphics"
    return "MException" if language_ref().is_exception(v) else None


def variadic(names_, name):
    return bool(names_) and names_[-1] == name


def enter(w, params, args, name=""):
    """Puts the values of a call in the variables of its inputs. varargin, when last, takes the others in a cell array."""
    rest = variadic(params, "varargin")
    fixed = params[:-1] if rest else params
    if len(args) > len(fixed) and not rest:
        raise EngineError("fnargs", name)
    for p, v in zip(fixed, args):
        if p != "~":  # an input that is not used
            w[p] = v
    if rest:
        more = args[len(fixed):]
        keep(w, "varargin", Cell(objects(1 if more else 0, len(more), more)))
    w[SCOPE]["missing"] = set(fixed[len(args):])


def user_fn(names, name):
    return name in scope_of(names)["functions"]


def names_in(node):
    """The names a tree reads, for the variables a handle keeps."""
    out = set()
    if isinstance(node, tuple) and node:
        # A node starts with its kind; a row of a matrix is a tuple of nodes.
        if not isinstance(node[0], str):
            for n in node:
                out |= names_in(n)
            return out
        if node[0] in ("name", "call", "get") and isinstance(node[1], str):
            out.add(node[1])
        for n in node[1:]:
            if isinstance(n, tuple):
                out |= names_in(n)
    return out


def call_fn(fn, args, names, n):
    """f(args) for a handle: @name calls the function, @(a) body runs the body with the kept variables."""
    w = child(names)
    _used.update(fn.came)
    if fn.name is not None:
        for i, v in enumerate(args):
            w[f"#{i}"] = v
        return results(("call", fn.name, *(("name", f"#{i}") for i in range(len(args)))), w, n)
    if len(args) > len(fn.params) and not variadic(fn.params, "varargin"):
        raise EngineError("fnargs")
    w.update(fn.captured)
    enter(w, fn.params, args)
    # Several outputs come from the call that the body is, or from its list: [m, i] = f(x) with f = @(x) max(x).
    if n > 1:
        if fn.body[0] == "call":
            return results(fn.body, w, n)
        if fn.body[0] != "get":
            raise EngineError("outputs")
        values = reach(fn.body, w, n)
        if len(values) < n:
            raise EngineError("listfew", fn.body[1])
        return values[:n]
    return [evaluate(fn.body, w)]


def do_fn(fn, args, names):
    """A handle called for no output, as engine.js doFn: what its body does as a statement, as _run gives it, or
    ("value", v) when the body has a value."""
    w = child(names)
    _used.update(fn.came)
    if fn.name is not None:
        for i, v in enumerate(args):
            w[f"#{i}"] = v
        body = ("call", fn.name, *(("name", f"#{i}") for i in range(len(args))))
    else:
        if len(args) > len(fn.params) and not variadic(fn.params, "varargin"):
            raise EngineError("fnargs")
        w.update(fn.captured)
        enter(w, fn.params, args)
        body = fn.body
    kind, what = _run(body, w)
    if kind == "multi":
        return "value", what[-1][1]
    if kind == "object":
        return "rng", None
    if body[0] == "name" and body[1] in w:
        return "value", what
    return (kind, what) if kind in ("draw", "#parts", "#acts", "figure", "rng", "disp", "print") else ("value", what)


CALLERS = {"cellfun", "arrayfun", "structfun", "feval"}


def do_caller(node, names, quiet):
    """cellfun, arrayfun, structfun and feval alone on a line, as engine.js doCaller: with a function that gives no
    value, what each call did goes out one by one. With no place to call it at, nothing is given."""
    values = arguments(node, names)
    if node[1] == "feval":
        return language_ref().run("feval", values, 0, names)[0]
    outs = cell_call(node[1], values, names, 0, lambda out: emit(names, ("quiet", out) if quiet else out))
    return ("value", outs[0]) if outs else ("rng", None)


def is_cell(v):
    return isinstance(v, Cell)


def is_struct(v):
    return isinstance(v, Struct)


def is_objects(v):
    """An array of objects of plots, as h = plot(x) gives (handles_ref.py)."""
    return isinstance(v, Struct) and isinstance(v.fields, ObjectFields)


def is_typed(v):
    """A single or integer array (types_ref.py)."""
    return isinstance(v, Typed)


def is_box(v):
    return isinstance(v, (Cell, Struct, Typed))


def plain_typed(v):
    """A single or integer array as double, for the places where only the number counts."""
    return tidy(v.v.astype(np.float64)) if is_typed(v) else v


def named(what, f, *args):
    """f(*args), with what as the name of an error that comes without one: the function or the operator of the line."""
    try:
        return f(*args)
    except EngineError as e:
        if e.name != "":
            raise
        raise EngineError(e.code, what) from None


def refuse(what, *vals):
    """Stops when a value is a handle, a cell array or a struct, which what does not take."""
    for there, code in ((is_fn, "fnop"), (is_cell, "cellop"), (is_objects, "handleop"), (is_struct, "structop")):
        if any(there(v) for v in vals):
            raise EngineError(code, what)


def is_mat(v):
    return isinstance(v, np.ndarray)


# Text is a char array, as in MATLAB: a 2-D NumPy array of dtype <U1, one UTF-16 code unit in each place, as JavaScript
# keeps it. A char array stays an array even when it is 1×1.
def is_char(v):
    return isinstance(v, np.ndarray) and v.dtype.kind == "U"


# A string array is a 2-D NumPy array of dtype object: each place a str of UTF-16 code units, one Python letter a
# unit as JavaScript keeps it, or None for <missing>.
def is_str(v):
    return isinstance(v, np.ndarray) and v.dtype == object


class Absent(np.ndarray):
    """What missing gives: a string array of <missing> that is NaN beside numbers. Its class is missing in MATLAB."""


def absent(rows=1, cols=1):
    return np.full((rows, cols), None, dtype=object).view(Absent)


def packed(x, like):
    """x in one piece of memory, still missing when like is."""
    out = np.ascontiguousarray(x)
    return out.view(Absent) if is_absent(like) else out


def is_absent(v):
    return isinstance(v, Absent)


# A logical array is a 2-D NumPy array of dtype bool. It stays an array even when it is 1×1.
def is_logical(v):
    return isinstance(v, np.ndarray) and v.dtype == bool


def to_logical(v):
    """numpy.array(v, dtype=bool) in two dimensions; NaN is the error nanlogic, as MATLAB."""
    if is_logical(v):
        return v
    if is_typed(v):
        return v.v != 0 if not np.isnan(v.v).any() else to_logical(np.array([[np.nan]]))
    if is_complex(v):
        raise EngineError("complexlogic")
    a = as2d(codes(v))
    if np.isnan(a).any():
        raise EngineError("nanlogic")
    return a != 0


def is_complex(v):
    return isinstance(v, np.ndarray) and v.dtype.kind == "c"


def narrow(v):
    """A complex array whose imaginary parts are all 0 becomes real, as MATLAB after arithmetic; an empty one too."""
    v = np.asarray(v)
    if v.ndim < 2:
        v = v.reshape(1, -1) if v.ndim == 1 else v.reshape(1, 1)
    if v.dtype.kind != "c":
        return tidy(v.astype(np.float64))
    if v.size == 0 or np.all(v.imag == 0):
        return tidy(np.ascontiguousarray(v.real, dtype=np.float64))
    return v


def pack_complex(re, im):
    """A complex128 array with these exact parts (NaN and -0 kept)."""
    re, im = np.broadcast_arrays(np.asarray(re, dtype=np.float64), np.asarray(im, dtype=np.float64))
    out = np.zeros(re.shape, dtype=np.complex128)
    out.real, out.imag = re, im
    return out


def plain(v):
    """A logical array as float64 0 and 1; anything else as it is."""
    return tidy(v.astype(np.float64)) if is_logical(v) else v


def strings(rows, cols, items):
    out = np.empty((rows, cols), dtype=object)
    out.reshape(-1)[:] = list(items) if items is not None else []
    return out


def units(s):
    """A Python str as its UTF-16 code units, one letter each, as JavaScript reads it."""
    b = s.encode("utf-16-le", "surrogatepass")
    return "".join(chr(int.from_bytes(b[i:i + 2], "little")) for i in range(0, len(b), 2))


def to_str(v):
    """MATLAB's string(v): a char array gives one string a row ('' gives ""); each number its own num2str text, NaN
    <missing>, a complex one a+bi (<missing> with a NaN part); logical values "true" and "false"."""
    if is_str(v):
        return np.array(v, dtype=object) if is_absent(v) else v
    if is_typed(v):
        return strings(*v.v.shape, [types_ref().text_one(x) for x in v.v.reshape(-1)])
    if is_complex(v):
        # A complex number with a NaN part is <missing>, as a NaN is. The imaginary part stays when it is zero.
        return strings(v.shape[0], v.shape[1], [None if np.isnan(z.real) or np.isnan(z.imag) else printf.cnum2str(z.real, z.imag, None, True)
                                                for z in v.reshape(-1)])
    if is_logical(v):
        return strings(v.shape[0], v.shape[1], ["true" if x else "false" for x in v.reshape(-1)])
    if is_char(v):
        if v.shape[0] == 0:
            return strings(1, 1, [""])
        return strings(v.shape[0], 1, ["".join(ch or "\0" for ch in row) for row in v])
    one = lambda x: None if np.isnan(x) else printf.num2str(x)  # noqa: E731
    if not is_mat(v):
        return strings(1, 1, [one(v)])
    return strings(v.shape[0], v.shape[1], [one(x) for x in v.reshape(-1)])


def tidy(x):
    """common.tidy, but text and strings stay as they are. The result is in C order, row by row, as Alisti keeps every
    matrix: NumPy adds a matrix in column order in another order, and the last bit of a sum may change."""
    if is_absent(x):
        return np.ascontiguousarray(x).view(Absent)
    if isinstance(x, np.ndarray) and x.ndim == 2:
        x = np.ascontiguousarray(x)
    if is_complex(x):
        # An empty complex value is real, as MATLAB's isreal([]).
        return x if x.size else np.zeros(x.shape)
    return x if is_char(x) or is_str(x) or is_logical(x) else _tidy(x)


def codes(v):
    """The codes of a char array, or the 0 and 1 of a logical one, as a 2-D float64 array, not tidied; other values as
    they are."""
    if is_logical(v):
        return v.astype(np.float64)
    if not is_char(v):
        return v
    # NumPy keeps the letter char(0) as '', as it drops trailing NULs.
    return np.array([ord(ch) if ch else 0 for ch in v.reshape(-1)], dtype=np.float64).reshape(v.shape)


def to_double(v):
    """MATLAB's double: the codes of the letters, the 0 and 1 of a logical array."""
    if is_typed(v):
        return plain_typed(v)
    return tidy(codes(v)) if is_char(v) or is_logical(v) else v


def to_char(v):
    """Whole codes as a char array; a number becomes 1×1."""
    if is_char(v):
        return v
    a = as2d(v)
    # As MATLAB, a fraction is cut, NaN and a number below 0 give char(0), and one past 65535 gives char(65535).
    a = np.clip(np.floor(np.where(np.isnan(a), 0, a)), 0, 65535)
    return np.array([chr(int(x)) for x in a.reshape(-1)], dtype="<U1").reshape(a.shape)


def text_rows(rows, cols):
    """Rows of the same length (str of UTF-16 units) as a char array."""
    if not rows:
        return np.zeros((0, 0), dtype="<U1")
    return np.array([list(r) for r in rows], dtype="<U1").reshape(len(rows), cols)


def text_value(s):
    """A Python str as a 1×n char array of its UTF-16 code units; '' is 0×0, as in matrix.js."""
    units = s.encode("utf-16-le")
    letters = [chr(int.from_bytes(units[i:i + 2], "little")) for i in range(0, len(units), 2)]
    return np.array([letters], dtype="<U1") if letters else np.zeros((0, 0), dtype="<U1")


def text_of(v):
    """The letters of a char array, row by row, as str (lone surrogates kept)."""
    return "".join(ch or "\0" for ch in v.reshape(-1))


def down_text(v):
    """The letters of a char array read down its columns, as MATLAB's x(:)'."""
    return text_of(v.ravel(order="F"))


def literal(text):
    """The value of a char literal from its source text: no outer quotes, '' as one quote."""
    return text[1:-1].replace("''", "'")


def as2d(v):
    if is_mat(v):
        return v
    return np.array([[v]], dtype=np.complex128 if isinstance(v, (complex, np.complexfloating)) else np.float64)


def shape(v):
    return v.shape if is_mat(v) else v.v.shape if is_box(v) else (1, 1)


def numel(v):
    return v.size if is_mat(v) else v.v.size if is_box(v) else 1


def is_vector(v):
    return not is_mat(v) or v.shape[0] == 1 or v.shape[1] == 1


def whole(x, lo, hi):
    return bool(np.isfinite(x) and x == np.floor(x) and lo <= x <= hi)


def integer(x):
    return bool(np.isfinite(x) and x == np.floor(x))


def broadcast(a, b):
    """The shape of a op b with NumPy broadcasting, or EngineError('size'), or 'big'."""
    (ar, ac), (br, bc) = shape(a), shape(b)
    dim = lambda x, y: x if x == y else (y if x == 1 else (x if y == 1 else -1))
    r, c = dim(ar, br), dim(ac, bc)
    if r < 0 or c < 0:
        raise EngineError("size")
    if r * c > MAX:
        raise EngineError("big")
    return r, c


def pow_c(a, b):
    """x .^ y value by value, as arithmetic.js pow: numeric_ref.power, the C pow with x * x for 2 and sqrt(x) for 0.5.
    numpy.power on an array changes its rule with the shape of the exponent, so each value goes alone."""
    if not is_mat(a) and not is_mat(b):
        return numeric_ref.power(a, b)
    return numeric_ref.powers(a, b)


ARITHMETIC = {"+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, ".*": np.multiply, "./": np.divide,
              "^": pow_c, ".^": pow_c}


def dot_exact(xs, ys):
    """The dot product rounded once from its exact value (fractions), or None with infinity, NaN or a product past
    the largest double. The reference of test_matrix.py and audit.py for Dot2."""
    xs, ys = [float(x) for x in xs], [float(y) for y in ys]
    if not all(np.isfinite(x * y) for x, y in zip(xs, ys)):
        return None
    total = sum((Fraction(x) * Fraction(y) for x, y in zip(xs, ys)), Fraction(0))
    try:
        return np.float64(float(total))
    except OverflowError:
        return INF if total > 0 else -INF


def dot2(xs, ys):
    """Dot2 of Ogita, Rump and Oishi (2005), step by step as matrix.js, in Python floats (IEEE 754 doubles).
    numpy.matmul sends the product to BLAS, whose last bit depends on the machine. Alisti follows this algorithm
    instead; test_matrix.py checks it against the exact value (dot_exact), within 1 ULP."""
    split = 134217729.0
    s = c = 0.0
    for x, y in zip(xs, ys):
        x, y = float(x), float(y)
        p = x * y
        t = s + p
        z = t - s
        ca = split * x
        ah = ca - (ca - x)
        al = x - ah
        cb = split * y
        bh = cb - (cb - y)
        bl = y - bh
        e = ((ah * bh - p) + ah * bl + al * bh) + al * bl
        c += ((s - (t - z)) + (p - z)) + (e if np.isfinite(e) else 0.0)
        s = t
    return np.float64(s + c if np.isfinite(s) else s)


def matmul(a, b):
    """A * B, each value by dot2."""
    if a.shape[1] != b.shape[0]:
        raise EngineError("inner")
    if a.shape[0] * b.shape[1] > MAX or a.shape[0] * b.shape[1] * a.shape[1] > WORK:
        raise EngineError("big")
    if is_complex(a) or is_complex(b):
        # Each part is one dot2 over 2n products: re = sum(ar br - ai bi), im = sum(ar bi + ai br).
        a, b = a.astype(np.complex128), b.astype(np.complex128)
        out = np.zeros((a.shape[0], b.shape[1]), dtype=np.complex128)
        for i in range(a.shape[0]):
            x = np.ravel(np.column_stack([a[i, :].real, a[i, :].imag]))
            for j in range(b.shape[1]):
                br, bi = b[:, j].real, b[:, j].imag
                re = dot2(x, np.ravel(np.column_stack([br, -bi])))
                im = dot2(x, np.ravel(np.column_stack([bi, br])))
                out[i, j] = pack_complex(re, im)
        return narrow(out)
    out = np.zeros((a.shape[0], b.shape[1]))
    for i in range(a.shape[0]):
        for j in range(b.shape[1]):
            out[i, j] = dot2(a[i, :], b[:, j])
    return tidy(out)


def odd_range(a, s, b):
    """a:s:b with a part that is not finite, or None when all are finite. As MATLAB: one NaN with a NaN and for Inf:Inf, a alone
    with an infinite step, and an error with an infinite end. A step that goes away from b gives no value."""
    a, s, b = float(a), float(s), float(b)
    if np.isfinite(a) and np.isfinite(s) and np.isfinite(b):
        return None
    if np.isnan(a) or np.isnan(s) or np.isnan(b):
        return np.array([[np.nan]])
    if a != b and (s == 0 or (a > b if s > 0 else a < b)):
        return np.zeros((1, 0))
    if a == b and np.isinf(a):
        # Inf:Inf is NaN, also down. Inf:Inf:Inf adds to Inf, and a step of 0 or away from it has no values.
        return np.array([[np.nan]]) if np.isnan(a + s + b) else np.zeros((1, 0)) if s == 0 else np.array([[np.nan]])
    if np.isfinite(a) and np.isinf(s):
        return np.array([[a]], dtype=np.float64)
    raise EngineError("range")


def colon_count(a, s, b):
    """How many values a:s:b has, by the same rule as colon, with no limit: a for loop does not hold them."""
    odd = odd_range(a, s, b)
    if odd is not None:
        return odd.size
    a, s, b = float(a), float(s), float(b)
    if s == 0 or (a > b if s > 0 else a < b):
        return 0
    if a == math.floor(a) and s == 1 and abs(a) < 2.0 ** 53:
        if b - a == INF:
            raise EngineError("big")
        return math.floor(b - a) + 1
    tol = 2.0 * 2.0 ** -52 * max(abs(a), abs(b))
    sig = 1.0 if s > 0 else -1.0
    d = b - a
    q = d / s if math.isfinite(d) else b / s - a / s
    if q == INF:
        raise EngineError("big")

    def end(m):
        return a + m * s if math.isfinite(m * s) else (a + (m // 2) * s) + (m - m // 2) * s

    n = max(0, math.floor(q))
    if sig * ((a + (n + 1) * s) - b) <= tol:
        n += 1
    if n > 0 and sig * (end(n) - b) > tol:
        n -= 1
    return n + 1


def colon(a, s, b):
    """a:s:b by MATLAB's rule, as matrix.js (steps): see the comment there. Plain float64 steps, one at a time."""
    odd = odd_range(a, s, b)
    if odd is not None:
        return tidy(odd)
    a, s, b = float(a), float(s), float(b)
    if s == 0 or (a > b if s > 0 else a < b):
        return np.zeros((1, 0))
    whole = a == math.floor(a) and s == math.floor(s) and abs(a) < 2.0 ** 53 and abs(s) < 2.0 ** 53
    if whole and s == 1:
        m = b - a
        if m == INF or math.floor(m) + 1 > MAX:
            raise EngineError("big")
        return tidy(np.array([a] + [a + k for k in range(1, math.floor(m) + 1)], dtype=np.float64))
    tol = 2.0 * 2.0 ** -52 * max(abs(a), abs(b))
    sig = 1.0 if s > 0 else -1.0
    d = b - a
    q = d / s if math.isfinite(d) else b / s - a / s
    if q == INF:
        raise EngineError("big")

    def end(m):
        return a + m * s if math.isfinite(m * s) else (a + (m // 2) * s) + (m - m // 2) * s

    n = max(0, math.floor(q))
    if sig * ((a + (n + 1) * s) - b) <= tol:
        n += 1
    c = end(n)
    if n > 0 and sig * (c - b) > tol:
        n -= 1
        c = end(n)
    if n + 1 > MAX:
        raise EngineError("big")
    if whole:
        return tidy(np.array([a] + [a + k * s for k in range(1, n + 1)], dtype=np.float64))
    if sig * (c - b) > -tol:
        c = b
    y = np.empty(n + 1)
    half = n // 2
    for k in range(half + 1):
        y[k] = a + k * s
        y[n - k] = c - k * s
    if n % 2 == 0 and n > 0:
        y[half] = (a + c) / 2 if (a < 0) != (c < 0) else a + (c - a) / 2
    y[0] = a
    if n > 0:
        y[n] = c - 0 * s
    return tidy(y)


class Twister(np.random.RandomState):
    """NumPy's generator, with the seed that rng took."""
    named = 0

    def __deepcopy__(self, memo):
        """The copy that audit.py makes of a workspace keeps the seed too."""
        g = Twister()
        g.set_state(self.get_state())
        g.named = self.named
        return g


def generator(names):
    if RNG not in names:
        names[RNG] = Twister(5489)  # as MATLAB starts, and as rng(0) and rng('default') leave it
    return names[RNG]


# The second number of a pair of randn, for each state that s = rng gave while it waited.
WAITING = {}


def rng(node, names, wanted=False):
    """rng(s), rng('default'), rng('shuffle'), rng(settings) and s = rng, on the state of numpy.random.RandomState. MATLAB's
    struct has the 624 words and the place of the next one. The place is 625 more when a number of randn waits."""
    g, before = generator(names), None
    if wanted:
        _, words, pos, waits, spare = g.get_state()
        state = np.append(words, pos + 625 * waits).astype(np.uint32)
        if waits:
            WAITING[state.tobytes()] = spare
        rec = {"Type": text_value("twister"), "Seed": Typed(np.array([[g.named]], dtype=np.uint32)), "State": Typed(state.reshape(-1, 1))}
        before = Struct(list(rec), objects(1, 1, [rec]))
    args = evaluate_all(node[2:], names)
    if not args:
        return before
    if len(args) > 2:
        raise EngineError("arity", "rng")

    def lower(v):
        w = word_of(v) if is_char(v) or is_str(v) else None
        return None if w is None else w.lower()

    def start(s):
        g.named = s
        g.seed(s or 5489)
        return before
    s = args[0]
    if is_struct(s) and len(args) == 1:
        if s.v.size != 1 or sorted(s.fields) != ["Seed", "State", "Type"]:
            raise EngineError("rngstate", "rng")
        rec = s.v.reshape(-1)[0]
        seed, state = plain_typed(rec["Seed"]), rec["State"]
        fits = lower(rec["Type"]) == "twister" and not is_mat(seed) and not is_box(seed) and not is_fn(seed) and whole(seed, 0, 2 ** 32 - 1)
        if not fits or not is_typed(state) or state.kind != "uint32" or state.v.size != 625 or 1 not in state.v.shape:
            raise EngineError("rngstate", "rng")
        words = state.v.reshape(-1).copy()
        waits = int(words[624] > 625)
        spare = WAITING.get(words.tobytes()) if waits else None
        place = int(words[624]) - 625 * waits
        if not 1 <= place <= 624:
            raise EngineError("rngstate", "rng")
        g.named = int(seed)
        g.set_state(("MT19937", words[:624], place, int(spare is not None), spare or 0.0))
        return before
    w = lower(s)
    if len(args) > 1 and (lower(args[1]) != "twister" or w in ("default", "twister")):
        raise EngineError("rngtype", "rng")
    if w is not None:
        if w in ("default", "twister"):
            return start(0)
        if w == "shuffle":
            return start(int(time.time() * 100) % (2 ** 31 - 1))
        raise EngineError("rngtype", "rng")
    refuse("rng", *(v for v in args if not is_typed(v)))
    if is_typed(s) and numel(s) == 1:
        s = to_double(s)
    if is_mat(s) or is_box(s) or not whole(s, 0, 2 ** 32 - 1):
        raise EngineError("integer", "rng")
    return start(int(s))


def map_now(names):
    """The last map given to colormap, else the map of the page: whole numbers from 0 to 255 between three colors."""
    rgb = names.setdefault(MAP, [None])[0]
    if rgb is not None:
        return rgb
    anchors = np.array([[0x55, 0x33, 0x96], [0xB0, 0x69, 0xFF], [0xF1, 0xE8, 0xFF]], dtype=np.float64)
    s = np.arange(256, dtype=np.float64) / 255 * 2
    part = np.minimum(1, np.floor(s)).astype(int)
    return np.floor(anchors[part] + (anchors[part + 1] - anchors[part]) * (s - part)[:, None] + 0.5) / 255


def size_args(name, values, square=True):
    """Sizes for zeros, ones, eye, rand, randn, reshape and repmat, as engine.js."""
    if not values:
        dims = [1, 1]
    elif len(values) == 1 and is_mat(values[0]):
        # The size vector is a row, as MATLAB asks. zeros([]) is 0x0.
        if values[0].size and (values[0].size < 2 or values[0].shape[0] != 1):
            raise EngineError("sizes", name)
        dims = list(values[0].reshape(-1)) if values[0].size else [0, 0]
    elif len(values) == 1:
        if not square:
            raise EngineError("arity", name)
        dims = [values[0], values[0]]
    else:
        # A size with no value is 0, as MATLAB: zeros([], 3) is 0x3.
        dims = [np.float64(0) if is_mat(v) and not v.size else v for v in values]
        if any(is_mat(v) for v in dims):
            raise EngineError("integer", name)
    # A size under 0 is 0, whole or not: zeros(-2.5) is 0x0. Sizes of 1 after the second change nothing.
    dims = [0.0 if d < 0 else d for d in dims]
    if not all(integer(d) for d in dims):
        raise EngineError("integer", name)
    while len(dims) > 2 and dims[-1] == 1:
        dims.pop()
    if len(dims) > 2:
        raise EngineError("dims2", name)
    m, n = (int(d) for d in dims)
    if m > MAX or n > MAX or m * n > MAX:
        raise EngineError("big", name)
    return m, n


def subscript(arg, names, end):
    """None for a lone :, else the value of the subscript with end set. Text gives its codes."""
    if arg[0] == "all":
        return None
    k = plain_typed(evaluate(arg, names, end))
    refuse("()", k)
    if is_str(k):
        raise EngineError("strop", "()")
    if is_complex(k):
        raise EngineError("complexindex")
    # A logical index picks the places where it is true, as MATLAB's x(find(L)).
    if is_logical(k):
        return _find(k.astype(np.float64), None)[0]
    return codes(k)


def _numbered(v, first=0):
    """The places of a string array as numbers first + 1, first + 2... row by row, in its shape; 1×1 is a number."""
    return tidy(np.arange(first + 1, first + v.size + 1, dtype=np.float64).reshape(v.shape))


def _strings_at(k, items, like):
    """Numbers from _numbered back to strings of items; 0, a place made by growing, is <missing>. missing keeps its class."""
    k = as2d(k)
    out = strings(k.shape[0], k.shape[1], [items[int(i) - 1] if i else None for i in k.reshape(-1)])
    return out.view(Absent) if is_absent(like) else out


def _items(v):
    """The values of a cell array, or the dicts of a struct array, row by row."""
    return list(v.v.reshape(-1))


def _items_f(v):
    """The same, down the columns, as MATLAB lists c{:}."""
    return list(v.v.reshape(-1, order="F"))


def _box(like, rows, cols, items):
    """rows×cols items as a cell array, or as a struct array with the fields of like."""
    if is_typed(like):
        return Typed(np.array(items, dtype=like.v.dtype).reshape(rows, cols))
    v = objects(rows, cols, items)
    return Cell(v) if is_cell(like) else Struct(like.fields, v)


def _box_at(k, items, like):
    """Numbers from _numbered back to a cell or struct array. 0, a place made by growing, is [] or a struct of []."""
    k = as2d(k)
    none = lambda: (0 if is_typed(like) else np.zeros((0, 0)) if is_cell(like) else {"ref": handles_ref().HOLE} if is_objects(like)  # noqa: E731
                    else {f: np.zeros((0, 0)) for f in like.fields})
    return _box(like, k.shape[0], k.shape[1], [items[int(i) - 1] if i else none() for i in k.reshape(-1)])


# What a literal [] and a literal '' put on the right of x(k) = . Only these two objects delete places: a variable that holds
# [] does not, as MATLAB. NOTEXT puts "" in a string array.
NOTHING = np.zeros((0, 0))
NOTEXT = np.zeros((0, 0), dtype="<U1")


def empty_literal(node):
    """NOTHING for a literal [] or [[]], NOTEXT for '' or [''], else None."""
    if node == ("char", "''"):
        return NOTEXT
    if node[0] != "matrix" or len(node) > 2:
        return None
    if len(node) == 1:
        return NOTHING
    return empty_literal(node[1][0]) if len(node[1]) == 1 else None


def is_none(v):
    """[]: a real 0×0 array of numbers, which any kind of value may grow from."""
    return is_mat(v) and not is_char(v) and not is_str(v) and not is_logical(v) and v.shape == (0, 0)


def with_fields(s, fields, only=False):
    """s with these fields too, after its own, [] in each. only: the fields in this order, or None when s has others."""
    if only:
        if is_objects(s) and isinstance(fields, ObjectFields):
            return s
        if sorted(fields) != sorted(s.fields):
            return None
        order = fields
    else:
        order = s.fields + [f for f in fields if f not in s.fields]
    recs = [{f: rec.get(f, np.zeros((0, 0))) for f in order} for rec in _items(s)]
    return Struct(order, objects(*s.v.shape, recs))


def word_of(v):
    """The text of one string or one row of char, or None."""
    if is_str(v):
        return v.reshape(-1)[0] if v.size == 1 else None
    return text_of(v) if is_char(v) and v.shape[0] <= 1 else None


def field_name(s):
    return s is not None and re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", s, re.ASCII) is not None and s not in RESERVED


def field_of(step, names):
    """The field of a step .name or .(expr)."""
    name = step[1] if step[0] == "." else word_of(evaluate(step[1], names))
    if not field_name(name):
        raise EngineError("fieldname")
    return name


def evaluate_all(args, names, end=None):
    """The values of the nodes. c{:} and s.a of a struct array give a list, each a value of its own."""
    out = []
    for a in args:
        out.extend(reach(a, names, 1) if a[0] == "get" else [evaluate(a, names, end)])
    return out


def spread(args, names):
    """The nodes of an index with those lists written out as ("value", v)."""
    out = []
    for a in args:
        out.extend([("value", v) for v in reach(a, names, 1)] if a[0] == "get" else [a])
    return tuple(out)


def reach(node, names, n):
    """The values of ("get", name, *steps): a list, longer than one for c{:} or a field of a struct array."""
    name, steps = node[1], node[2:]
    if name in names:
        reads(names, name)
        values = [names[name]]
    elif steps[0][0] == "()":
        values = [results(("call", name, *steps[0][1:]), names, 1)[0]]
        steps = steps[1:]
    else:
        values = [evaluate(("name", name), names)]
    for i, step in enumerate(steps):
        if len(values) != 1:
            raise EngineError("list", name)
        v = values[0]
        if step[0] == "()":
            if is_fn(v):
                values = call_fn(v, evaluate_all(step[1:], names), names, n if i == len(steps) - 1 else 1)
            else:
                values = [index(name, v, step[1:], names)]
        elif step[0] == "{}" and is_str(v):
            # s{k} of a string array: the text of its string k as a row of chars.
            picked = index(name, v, step[1:], names).reshape(-1, order="F")
            if any(s is None for s in picked):
                raise EngineError("missing", name)
            values = [np.array([list(s)], dtype="<U1") if s else np.zeros((0, 0), dtype="<U1") for s in picked]
        elif step[0] == "{}":
            if not is_cell(v):
                raise EngineError("notcell", name)
            values = _items_f(index(name, v, step[1:], names))
        else:
            field = field_of(step, names)
            if not is_struct(v):
                raise EngineError("notstruct", name)
            if is_objects(v):
                # h.LineWidth: a property of each object.
                values = [handles_ref().get(names, rec["ref"], field, name) for rec in _items_f(v)]
                continue
            if field not in v.fields:
                raise EngineError("nofield", field)
            values = [rec[field] for rec in _items_f(v)]
    return values


def put_in(name, old, steps, rhs, names):
    """put for a variable, whose name goes in the error of an object that is gone."""
    try:
        return put(old, steps, rhs, names)
    except EngineError as e:
        if e.name or e.code not in ("gone", "structarray", "notstruct", "notcell") or not (is_objects(old) or e.code == "gone"):
            raise
        raise EngineError(e.code, name) from None


def put(old, steps, rhs, names):
    """old after old step step... = rhs. old None, [] or '': the first step makes it, a dict or an object array."""
    step, rest = steps[0], steps[1:]
    fresh = old is None or (is_mat(old) and not is_str(old) and not is_logical(old) and old.shape in ((0, 0), (1, 0)))
    if step[0] in (".", ".()"):
        field = field_of(step, names)
        s = Struct([], objects(1, 1, [{}])) if fresh else old
        if not is_struct(s):
            raise EngineError("notstruct")
        if is_objects(s):
            # h.LineWidth = 2 changes the object, and h stays the same. In a.Title.String = 'x' the title is the one that changes.
            if s.v.size != 1:
                raise EngineError("structarray")
            r = s.v[0, 0]["ref"]
            now = handles_ref().get(names, r, field, "") if rest else None
            new = put(now, rest, rhs, names) if rest else rhs
            if now is None or not is_objects(now):
                handles_ref().put_in(names, r, field, np.zeros((0, 0)) if new is NOTHING else new, "")
            return s
        if object_of(s):
            raise EngineError("exceptionset" if language_ref().is_exception(s) else "systemset")
        if s.v.size != 1:
            raise EngineError("structarray")
        rec = s.v[0, 0]
        new = put(rec.get(field), rest, rhs, names) if rest else rhs
        return Struct(s.fields + ([] if field in rec else [field]), objects(1, 1, [{**rec, field: new}]))
    args = spread(step[1:], names)
    if step[0] == "()" and not rest:
        return assign(("call", "", *args), rhs, names, old)
    cell = step[0] == "{}"
    if not fresh and not (is_cell(old) if cell else is_struct(old)):
        raise EngineError("notcell" if cell else "notstruct")
    if not cell and not fresh and is_objects(old):
        # h(2).LineWidth = 3: the object at that place changes.
        put(index("", old, args, names), rest, rhs, names)
        return old
    base = old if not fresh else Cell(objects(0, 0, [])) if cell else Struct([], objects(0, 0, []))
    if len(args) > 2:
        raise EngineError("dims")
    r, c = base.v.shape
    sizes = [r * c] if len(args) == 1 else [r, c]
    ks = [subscript(a, names, np.float64(size)) for a, size in zip(args, sizes)]
    count = 1
    for k, size in zip(ks, sizes):
        count *= size if k is None else numel(k)
    if count != 1:
        raise EngineError("cellone" if cell else "structarray")
    fixed = tuple(("all",) if k is None else ("value", k) for k in ks)
    if cell and not rest:
        return assign_box(fixed, Cell(objects(1, 1, [rhs])), names, base)
    firsts = [(as2d(k).reshape(-1)[0], size) for k, size in zip(ks, sizes) if k is not None]
    past = any(whole(k, 1, np.inf) and k > size for k, size in firsts)
    now = None if past else index("", base, fixed, names)
    if cell:
        value = put(None if now is None else now.v[0, 0], rest, rhs, names)
        return assign_box(fixed, Cell(objects(1, 1, [value])), names, base)
    if now is None:
        now = Struct(base.fields, objects(1, 1, [{f: np.zeros((0, 0)) for f in base.fields}]))
    value = put(now, rest, rhs, names)
    return assign_box(fixed, value, names, with_fields(base, value.fields))


def unfold(t, names):
    """The places that one target of [a, b] = f(x) stands for, each as a target of its own, as unfold of engine.js: c{1:3} is
    three of them, and s.a of a struct array is one for each struct."""
    if t is None or t[0] != "get":
        return [t]
    now, steps = names.get(t[1]), []
    for i, step in enumerate(t[2:]):
        rest = t[3 + i:]
        if step[0] in (".", ".()"):
            field = field_of(step, names)
            if now is not None and is_struct(now) and now.v.size != 1 and not rest:
                return [("get", t[1], *steps, ("()", ("value", np.float64(k + 1))), (".", field)) for k in range(now.v.size)]
            steps.append((".", field))
            now = now.v[0, 0].get(field) if now is not None and is_struct(now) and now.v.size == 1 else None
            continue
        cell = step[0] == "{}"
        args = spread(step[1:], names)
        r, c = (0, 0) if now is None else shape(now)
        sizes = [r * c] if len(args) == 1 else [r, c, *[1] * len(args)]
        ks = [subscript(a, names, np.float64(size)) for a, size in zip(args, sizes)]
        if cell and now is None and any(k is None for k in ks):
            raise EngineError("listnew")
        lists = [[float(p + 1) for p in range(size)] if k is None else [float(x) for x in as2d(k).reshape(-1, order="F")] for k, size in zip(ks, sizes)]
        count = math.prod(len(x) for x in lists)
        if count != 1 and 0 < len(lists) < 3 and (not rest if cell else len(rest) == 1 and rest[0][0] in (".", ".()")):
            spots = [(p,) for p in lists[0]] if len(lists) == 1 else [(p, q) for q in lists[1] for p in lists[0]]
            after = [(".", field_of(s, names)) for s in rest]
            return [("get", t[1], *steps, (step[0], *(("value", np.float64(p)) for p in spot)), *after) for spot in spots]
        steps.append((step[0], *(("all",) if k is None else ("value", k) for k in ks)))
        at = None
        if now is not None and count == 1 and (is_cell(now) if cell else is_struct(now)) and len(lists) < 3:
            spot = [int(x[0]) - 1 if whole(x[0], 1, np.inf) else -1 for x in lists]
            p, q = (spot[0] % r, spot[0] // r) if len(spot) == 1 and r else (spot[0], spot[1] if len(spot) > 1 else 0)
            if min(spot) >= 0 and p < r and q < c:
                at = now.v[p, q] if cell else Struct(now.fields, objects(1, 1, [now.v[p, q]]))
        now = at
    return [("get", t[1], *steps)]


def assign_box(args, rhs, names, old):
    """x(args) = rhs of a cell array or a struct array, as assignBox of engine.js."""
    base = _box(rhs, 0, 0, []) if old is None else old
    remove = rhs is NOTHING
    if not is_cell(base) and not is_struct(base):
        refuse("()", rhs)
    if not remove and is_cell(base) and not is_cell(rhs):
        raise EngineError("cellassign")
    if not remove and is_struct(base):
        if control_ref().is_system(base) or control_ref().is_system(rhs):
            raise EngineError("systemjoin")
        if not is_struct(rhs):
            raise EngineError("structassign")
        rhs = with_fields(rhs, base.fields, only=True)
        if rhs is None:
            raise EngineError("fields")
    n = base.v.size
    out = _place(("call", "", *args), rhs if remove else _numbered(rhs.v, n), names,
                 _numbered(base.v), fresh=old is None)
    return _box_at(out, _items(base) + ([] if remove else _items(rhs)), base)


def weight(value):
    """How many values a value holds, as weigh of matrix.js: one for each array, cell or struct, plus the values of
    each array. The count stops past MAX."""
    total = [0]

    def go(x, depth):
        if total[0] > MAX:
            return
        total[0] += 1
        if depth > DEEP:
            return
        if is_cell(x) or is_struct(x):
            for item in _items(x):
                for y in item.values() if is_struct(x) else [item]:
                    go(y, depth + 1)
        else:
            total[0] += numel(x)
    go(value, 0)
    return total[0]


def keep(names, name, value, part=False):
    """Puts a value in a variable. A cell or a struct has a limit of values and of levels, as engine.js. part: the
    statement changed only some values of the variable."""
    if is_cell(value) or is_struct(value):
        total = [0, 0]

        def weigh(x, depth):
            if total[0] > MAX:
                return
            total[0] += 1
            total[1] = max(total[1], depth)
            if depth > DEEP:
                return
            if is_cell(x) or is_struct(x):
                for item in _items(x):
                    for y in item.values() if is_struct(x) else [item]:
                        weigh(y, depth + 1)
            else:
                total[0] += numel(x)
        weigh(value, 0)
        if total[1] > DEEP:
            raise EngineError("deep")
        if total[0] > MAX:
            raise EngineError("big")
    names[name] = value
    marks(names, name, part)


def _join_boxes(rows):
    """[a b; c d] with a cell array or a struct in it. With a cell array, other values go in a cell, and an empty one
    becomes an empty cell array of its size, as MATLAB."""
    every = [v for items in rows for v in items]
    if any(is_cell(v) for v in every):
        hollow = lambda v: (is_mat(v) or is_typed(v)) and numel(v) == 0  # noqa: E731
        rows = [[v if is_cell(v) else Cell(objects(*shape(v), [])) if hollow(v) else Cell(objects(1, 1, [v])) for v in items]
                for items in rows]
        like = Cell(objects(0, 0, []))
    else:
        every = [v for v in every if not is_none(v)]
        if len(every) > 1 and any(control_ref().is_system(v) for v in every):
            raise EngineError("systemjoin")
        if not all(is_struct(v) for v in every):
            raise EngineError("structop", "[]")
        like = every[0]
        rows = [[with_fields(v, like.fields, only=True) for v in items if not is_none(v)] for items in rows]
        if any(v is None for items in rows for v in items):
            raise EngineError("fields", "[]")
    pool, numbers = [], []
    for items in rows:
        numbers.append([])
        for v in items:
            numbers[-1].append(_numbered(v.v, len(pool)) if v.v.size else np.zeros(v.v.shape))
            pool.extend(_items(v))
    return _box_at(join_values(numbers), pool, like)


def cell_call(name, values, names, n, acts=None):
    """The functions of cell.js, with dicts and object arrays, in the order of their checks."""
    a = values[0] if values else None
    flag = lambda yes: np.array([[bool(yes)]])  # noqa: E731
    words = lambda v: (list(v.reshape(-1)) if is_str(v)  # noqa: E731
                       else [word_of(x) for x in _items(v)] if is_cell(v) else [word_of(v)])
    if name == "iscell":
        return [flag(is_cell(a))]
    if name == "isstruct":
        return [flag(is_struct(a) and not object_of(a))]
    if name == "cell":
        r, c = size_args(name, values)
        return [Cell(objects(r, c, [np.zeros((0, 0)) for _ in range(r * c)]))]
    if name == "num2cell":
        if is_fn(a):
            raise EngineError("fnop", name)
        if is_box(a):
            return [Cell(objects(*a.v.shape, [_box(a, 1, 1, [x]) for x in _items(a)]))]
        A = as2d(a)
        parts = [A[i:i + 1, j:j + 1].copy() for i in range(A.shape[0]) for j in range(A.shape[1])]
        return [Cell(objects(*A.shape, [p if is_char(a) or is_str(a) or is_logical(a) or is_complex(a) else tidy(p)
                                        for p in parts]))]
    if name == "struct":
        if len(values) == 1 and is_mat(values[0]) and not is_str(values[0]) and values[0].shape == (0, 0):
            return [Struct([], objects(0, 0, []))]
        if len(values) % 2:
            raise EngineError("structargs", name)
        size, fields = None, {}
        for key, v in zip(values[::2], values[1::2]):
            key = word_of(key)
            if not field_name(key) or key in fields:
                raise EngineError("fieldname", name)
            fields[key] = v
            if is_cell(v) and v.v.size != 1:
                if size not in (None, v.v.shape):
                    raise EngineError("structsize", name)
                size = v.v.shape
        r, c = size or (1, 1)
        at = lambda v, k: v if not is_cell(v) else _items(v)[0 if v.v.size == 1 else k]  # noqa: E731
        return [Struct(fields, objects(r, c, [{f: at(v, k) for f, v in fields.items()} for k in range(r * c)]))]
    if name in ("cellfun", "arrayfun", "structfun"):
        f, cells, uniform = a, values[1:], True
        if not is_fn(f):
            raise EngineError("fnarg", name)
        option = word_of(cells[-2]) if len(cells) > 2 else None
        if option is not None:
            v = cells[-1]
            single = not (is_box(v) or is_fn(v) or is_char(v) or is_str(v) or is_complex(v)) and numel(v) == 1
            if option.lower() != "uniformoutput" or not single or float(as2d(v)[0, 0]) not in (0.0, 1.0):
                raise EngineError("cellfunopt", name)
            uniform = bool(as2d(v)[0, 0])
            cells = cells[:-2]
        if name == "structfun" and len(cells) != 1:
            raise EngineError("cellfunopt", name)
        if name == "cellfun":
            # A string array goes as a cell array of char arrays, with '' for <missing>, as MATLAB.
            cells = [Cell(objects(*v.shape, [_one_text(s or "") for s in v.reshape(-1)])) if is_str(v) else v for v in cells]
        if name == "cellfun" and not all(is_cell(v) for v in cells):
            raise EngineError("cellarg", name)
        if name == "arrayfun" and any(is_fn(v) for v in cells):
            raise EngineError("fnop", name)
        fields = None
        if name == "structfun":
            if not is_struct(cells[0]) or object_of(cells[0]) or cells[0].v.size != 1:
                raise EngineError("structone", name)
            fields = list(cells[0].fields)
            rec = _items(cells[0])[0]
            cells = [Cell(objects(len(fields), 1, [rec[w] for w in fields]))]
        elif name == "arrayfun":
            # Each array as a cell array of its values.
            cells = [cell_call("num2cell", [v], names, 1)[0] for v in cells]
        size = cells[0].v.shape
        if any(v.v.shape != size for v in cells):
            raise EngineError("cellsize", name)
        count = max(n, 1)
        outs = [np.empty(size, dtype=object) for _ in range(count)]
        kinds = [set() for _ in range(count)]
        weights = [1] * count
        # n is 0 for a call alone on its line: then f may give no value, and what it did goes to acts. A value from
        # some calls and none from others is an error.
        silent = done = 0
        for j in range(size[1]):
            for i in range(size[0]):
                if n:
                    got = call_fn(f, [v.v[i, j] for v in cells], names, count)
                else:
                    kind, what = do_fn(f, [v.v[i, j] for v in cells], names)
                    got = [what] if kind == "value" else []
                    if (silent != done) if not got else silent:
                        raise EngineError("someval", name)
                    done += 1
                    if not got:
                        acts((kind, what))
                        silent += 1
                        continue
                for q in range(count):
                    v = got[q]
                    if uniform:
                        if (is_box(v) and not is_typed(v) and not is_objects(v)) or is_fn(v) or numel(v) != 1:
                            raise EngineError("uniform", name)
                        kinds[q].add(v.kind if is_typed(v) else "graphics" if is_objects(v) else "string" if is_str(v) else "char" if is_char(v) else "logical" if is_logical(v) else "number")
                        if len(kinds[q]) > 1:
                            raise EngineError("uniform", name)
                    else:
                        weights[q] += weight(v)
                        if weights[q] > MAX:
                            raise EngineError("big")
                    outs[q][i, j] = v
        if not n and (silent or not outs[0].size):
            return []
        if not uniform:
            if fields is not None:
                return [Struct(fields, objects(1, 1, [dict(zip(fields, v.reshape(-1)))])) for v in outs]
            return [Cell(v) for v in outs]

        def flat(v, kind):
            if v.size and (is_typed(v[0, 0]) or is_objects(v[0, 0])):
                return _box(v[0, 0], *size, [x.v[0, 0] for x in v.reshape(-1)])
            if v.size and is_str(v[0, 0]):
                return objects(*size, [x[0, 0] for x in v.reshape(-1)])
            items = [as2d(x)[0, 0] for x in v.reshape(-1)]
            if kind == {"char"}:
                return to_char(np.array([[float(x) for x in as2d(codes(y)).reshape(-1)] for y in v.reshape(-1)]).reshape(size))
            if kind == {"logical"}:
                return np.array(items, dtype=bool).reshape(size)
            if any(is_complex(x) for x in v.reshape(-1)):
                return narrow(np.array(items, dtype=np.complex128).reshape(size))
            return tidy(np.array(items, dtype=np.float64).reshape(size))
        return [flat(v, k) for v, k in zip(outs, kinds)]
    if name == "isfield":
        if not is_struct(a) or object_of(a):
            return [flag(False)]
        size = values[1].v.shape if is_cell(values[1]) else values[1].shape if is_str(values[1]) else (1, 1)
        return [np.array([w in a.fields for w in words(values[1])], dtype=bool).reshape(size)]
    if not is_struct(a) or (object_of(a) and not (name == "fieldnames" and language_ref().is_exception(a))):
        raise EngineError("structarg", name)
    if name == "fieldnames":
        return [Cell(objects(len(a.fields), 1, [text_value(f) for f in a.fields]))]
    gone = words(values[1])  # rmfield
    if None in gone:
        raise EngineError("needtext", name)
    if any(w not in a.fields for w in gone):
        raise EngineError("nofield", name)
    kept = [f for f in a.fields if f not in gone]
    return [Struct(kept, objects(*a.v.shape, [{f: rec[f] for f in kept} for rec in _items(a)]))]


# White space for strtrim: NUL and Unicode's White_Space, less the four MATLAB keeps: 133, 160, 8199 and 8239.
TRIM = "\0" + "".join(chr(k) for k in range(0x10000) if (9 <= k <= 13 or (k > 31 and chr(k).isspace()))
                      and k not in (133, 160, 8199, 8239))


def _one_text(s):
    return text_rows([s], len(s)) if s else np.zeros((0, 0), dtype="<U1")


def _texts(name, v):
    """(kind, shape, texts row by row) of a row of char, a string array or a cell array of rows of char."""
    if is_str(v):
        return "string", v.shape, list(v.reshape(-1))
    if not is_char(v) and not is_cell(v):
        raise EngineError("needtext", name)
    items = [v] if is_char(v) else _items(v)
    if not all(is_char(x) for x in items):
        raise EngineError("celltext", name)
    if any(x.shape[0] > 1 for x in items):
        raise EngineError("textrow", name)
    return ("char", (1, 1), [text_of(v)]) if is_char(v) else ("cell", v.v.shape, [text_of(x) for x in items])


def _back(kind, size, items):
    if kind == "char":
        return _one_text(items[0])
    return strings(*size, items) if kind == "string" else Cell(objects(*size, [_one_text(s) for s in items]))


def _single(name, v):
    if not (is_char(v) and v.shape[0] <= 1) and not (is_str(v) and v.size == 1):
        raise EngineError("onetext", name)
    s = word_of(v)
    if s is None:
        raise EngineError("missing", name)
    return s


def _on_off(name, v):
    plain_one = not (is_box(v) or is_fn(v) or is_char(v) or is_str(v) or is_complex(v)) and numel(v) == 1
    if not plain_one or float(as2d(v)[0, 0]) not in (0.0, 1.0):
        raise EngineError("textopt", name)
    return bool(as2d(v)[0, 0])


def _unescape(s):
    return re.sub(r"\\([\\0abfnrtv])", lambda m: dict(zip("\\0abfnrtv", "\\\0\a\b\f\n\r\t\v"))[m.group(1)], s)


def _upper(s):
    return "".join(c.upper() if len(c.upper()) == 1 else c for c in s)


def _lower(s):
    return "".join(c.lower() if len(c.lower()) == 1 else c for c in s)


def overlapping(s, part):
    """Every place where part starts in s, from 0: a regular expression that takes no letters."""
    return [m.start() for m in re.finditer("(?=" + re.escape(part) + ")", s)] if part else []


def strrep_ref(s, old, new):
    """Each match writes new where it starts; the letters inside any match go."""
    at = set(overlapping(s, old))
    gone = {i + k for i in at for k in range(len(old))}
    return "".join((new if i in at else "") + ("" if i in gone else c) for i, c in enumerate(s))


def as_strings(v, down=False):
    """A value as (shape, texts) beside a string array in isequal: a string array, one row of char as one string, or
    a cell array of rows of char. None for any other value, which is equal to no string. down: a char array of more rows
    is one string too, read down its columns, as MATLAB does in a call with two values."""
    if is_str(v):
        return v.shape, list(v.reshape(-1))
    if is_char(v):
        return ((1, 1), [down_text(v)]) if v.shape[0] <= 1 or down else None
    if is_cell(v) and all(is_char(x) and x.shape[0] <= 1 for x in _items(v)):
        return v.v.shape, [text_of(x) for x in _items(v)]
    return None


def same_strings(p, q, nan=False):
    return p is not None and q is not None and p[0] == q[0] and (nan or None not in p[1]) and p[1] == q[1]


def same_value(a, b, nan=False):
    """MATLAB's isequal of two values, with numpy.array_equal for numbers, logical values and letters. nan: isequaln, for
    which NaN is equal to NaN and <missing> to <missing>. missing alone is a NaN beside numbers."""
    if nan and is_absent(a) != is_absent(b):
        gone, other = (a, b) if is_absent(a) else (b, a)
        if class_of(other) in ("double", "single"):
            return same_value(np.full(gone.shape, np.nan), other, True)
    if isinstance(a, Ref) or isinstance(b, Ref):
        return a is b
    if is_fn(a) or is_fn(b):
        # A handle made with @(x) is equal to itself and its copies only; a named one to the same name.
        return is_fn(a) and is_fn(b) and (a is b or (a.name is not None and a.name == b.name))
    if is_str(a) or is_str(b):
        return same_strings(as_strings(a, True), as_strings(b, True), nan)
    if is_struct(a) or is_struct(b):
        if not (is_struct(a) and is_struct(b)) or a.v.shape != b.v.shape or set(a.fields) != set(b.fields):
            return False
        return all(same_value(x[f], y[f], nan) for x, y in zip(_items(a), _items(b)) for f in a.fields)
    if is_cell(a) or is_cell(b):
        return is_cell(a) and is_cell(b) and a.v.shape == b.v.shape and all(same_value(x, y, nan) for x, y in zip(_items(a), _items(b)))
    if is_typed(a) or is_typed(b):
        return shape(a) == shape(b) and types_ref().same(a, b, nan)
    a, b = as2d(codes(a)), as2d(codes(b))
    if nan:
        # Part by part: NaN + 1i is not NaN + 2i.
        return all(np.array_equal(f(a), f(b), equal_nan=True) for f in (np.real, np.imag))
    return bool(np.array_equal(a, b))


BREAKS = (0, 10, 11, 12, 13)  # the codes that mat2str takes out of the quotes, as char(10)


def mat2str_ref(v, digits, named=False):
    """The code of a matrix, each number with Python's %.{n}g, as MATLAB R2026b writes it. A zero is 0 whatever its
    sign. A complex value with a zero imaginary part shows its real part; an imaginary part that is not finite is
    +1i*Inf, -1i*Inf or +1i*NaN. Text shows the codes of BREAKS as char(n), in brackets. An empty value is [] when
    0 x 0 and zeros(m,n) for the others, text too ('' is ''). named puts double( ) or logical( ) around the code."""
    rows, cols = shape(v)
    num = lambda x: printf.convert(float(x) + 0.0, "", None, str(digits), "g")  # noqa: E731
    sized = f"zeros({rows},{cols})" if rows or cols else "[]"

    def grid(items):
        if len(items) == 1:
            return items[0]
        return "[" + ";".join(" ".join(items[i * cols:(i + 1) * cols]) for i in range(rows)) + "]"
    if is_str(v):
        return grid(['"' + s.replace('"', '""') + '"' for s in v.reshape(-1)])
    if is_char(v):
        if rows * cols == 0:
            return sized if rows or cols else "''"
        quote = lambda s: "'" + s.replace("'", "''") + "'"  # noqa: E731
        lines, broken = [], False
        for i in range(rows):
            parts, run = [], ""
            for ch in (c or "\0" for c in v[i]):
                if ord(ch) in BREAKS:
                    parts += [quote(run), f"char({ord(ch)})"]
                    run, broken = "", True
                else:
                    run += ch
            lines.append(" ".join(parts + [quote(run)]))
        return "[" + ";".join(lines) + "]" if rows > 1 or broken else lines[0]
    wrap = lambda text: f"{'logical' if is_logical(v) else 'double'}({text})" if named else text  # noqa: E731
    if rows * cols == 0:
        return wrap(sized)
    if is_logical(v):
        return wrap(grid([str(bool(x)).lower() for x in v.reshape(-1)]))
    if is_complex(v):
        def one(z):
            if z.imag == 0:
                return num(z.real)
            sign = "-" if z.imag < 0 else "+"
            if not np.isfinite(z.imag):
                return f"{num(z.real)}{sign}1i*{'NaN' if np.isnan(z.imag) else 'Inf'}"
            return num(z.real) + sign + num(abs(z.imag)) + "i"
        return wrap(grid([one(z) for z in v.reshape(-1)]))
    return wrap(grid([num(x) for x in as2d(v).reshape(-1)]))


def class_of(v):
    if is_objects(v) or handles_ref().is_onoff(v):
        return handles_ref().class_of(v)
    return (v.kind if is_typed(v) else "function_handle" if is_fn(v) else "cell" if is_cell(v) else object_of(v) or "struct" if is_struct(v) else "missing" if is_absent(v) else "string" if is_str(v)
            else "char" if is_char(v) else "logical" if is_logical(v) else "double")


def is_codes(v):
    """Is v numbers that can stand for the codes of letters?"""
    return not is_box(v) and not is_fn(v) and not (is_char(v) or is_str(v) or is_logical(v) or is_complex(v))


def is_row(v):
    """Numbers, text or logical values, for strfind and strrep on the values of a row."""
    return not (is_box(v) or is_fn(v) or is_str(v) or is_complex(v))


def hits(s, part):
    """Every place where the values of part start in s, from 0."""
    k = len(part)
    return [i for i in range(len(s) - k + 1) if np.array_equal(s[i:i + k], part)] if k else []


def strcat_rows(values):
    """strcat of char arrays, and of numbers beside them, each number the letter of that code. Rows go side by side, and one row
    goes beside every row of the others. A char array loses the columns of white space and char(0) at its end, and numbers
    those of 0."""
    full = [(to_char(v), is_codes(v), as2d(v)) for v in values if numel(v)]
    rows = max((w.shape[0] for w, _, _ in full), default=0)
    if any(w.shape[0] not in (1, rows) for w, _, _ in full):
        raise EngineError("cmpsize", "strcat")
    if not rows:
        return _one_text("")
    kept = []
    for w, numbers, own in full:
        blank = own == 0 if numbers else np.isin(w, list(" \t\n\v\f\r") + [""])
        solid = np.flatnonzero(~blank.all(axis=0))
        kept.append(np.repeat(w[:, :solid[-1] + 1 if solid.size else 0], rows // w.shape[0], axis=0))
    return np.hstack(kept)


def missing_ref(v, marks, name):
    """ismissing(A): numpy.isnan, <missing> and an empty text in a cell array. ismissing(A, marks) looks for the values of marks."""
    if is_fn(v):
        return np.array([[False]])
    given = marks is not None
    if given and is_absent(marks) and not (is_cell(v) or is_struct(v) or is_str(v) or is_char(v) or is_logical(v)) and not (is_typed(v) and v.kind != "single"):
        marks = np.float64(np.nan)  # missing as a mark is NaN for numbers
    named_ = given and (is_str(marks) or is_char(marks) or is_cell(marks))
    if is_str(v) or is_cell(v):
        items = list(v.reshape(-1)) if is_str(v) else _items(v)
        found = _texts(name, marks)[2] if named_ else None
        if given and not named_:
            raise EngineError("needtext", name)
        if is_str(v):
            out = [s in found if found is not None else s is None for s in items]
        else:
            out = [is_char(x) and (text_of(x) in found if found is not None else not x.size) for x in items]
        return np.array(out, dtype=bool).reshape(shape(v))
    if named_:
        _texts(name, marks)
    if is_struct(v):
        return np.zeros(v.v.shape, dtype=bool)
    if given and (is_box(marks) or is_fn(marks) or is_str(marks) or is_char(marks) != is_char(v)):
        raise EngineError("markkind", name)
    nan = np.isnan(as2d(v.v.astype(np.float64) if is_typed(v) else codes(v)))
    if not given:
        return nan
    list_ = np.asarray(as2d(to_double(marks)), dtype=np.float64).reshape(-1)
    x = np.real(as2d(to_double(v)))
    return np.where(nan, np.isnan(list_).any(), np.isin(x, list_[~np.isnan(list_)]))


def string_call(name, values):
    """The functions of strings.js, with Python's str and re, in the order of their checks."""
    a = values[0]
    if name == "ismissing":
        return [missing_ref(a, values[1] if len(values) > 1 else None, name)]
    flag = lambda yes: np.array([[bool(yes)]])  # noqa: E731
    fail = lambda code: EngineError(code, name)  # noqa: E731
    if name in ("ischar", "isstring", "isnumeric"):
        if name == "isnumeric" and is_typed(a):
            return [flag(True)]
        return [flag(class_of(a) == {"ischar": "char", "isstring": "string", "isnumeric": "double"}[name])]
    if name == "iscellstr":
        return [flag(is_cell(a) and all(is_char(x) for x in _items(a)))]
    if name == "ndims":
        return [np.float64(2)]
    if name == "class":
        return [_one_text(class_of(a))]
    if name in ("isequal", "isequaln"):
        # With a string array in the call, every value is read as one: isequal('a', "a", 97) is false.
        nan = name == "isequaln"
        if len(values) > 2 and any(is_str(v) for v in values) and not (nan and any(is_absent(v) for v in values)):
            return [flag(all(same_strings(as_strings(a), as_strings(v), nan) for v in values[1:]))]
        return [flag(all(same_value(a, v, nan) for v in values[1:]))]
    if name in ("upper", "lower"):
        case = _upper if name == "upper" else _lower
        letters = lambda x: text_rows([case(text_of(x[i:i + 1])) for i in range(x.shape[0])], x.shape[1])  # noqa: E731
        if is_char(a):
            return [letters(a)]
        if is_str(a):
            return [strings(*a.shape, [None if s is None else case(s) for s in a.reshape(-1)])]
        if not is_cell(a):
            return [a]  # upper(5) is 5, as MATLAB
        if not all(is_char(x) for x in _items(a)):
            raise fail("celltext")
        return [Cell(objects(*a.v.shape, [letters(x) if x.shape[0] else x for x in _items(a)]))]
    if name == "strtrim":
        if is_char(a) and a.shape[0] > 1:
            lines = [text_of(a[i:i + 1]) for i in range(a.shape[0])]
            left = min(len(s) - len(s.lstrip(TRIM)) for s in lines)
            right = max(len(s.rstrip(TRIM)) for s in lines)
            return [text_rows([s[left:right] for s in lines], right - left) if right > left else _one_text("")]
        kind, size, items = _texts(name, a)
        return [_back(kind, size, [None if s is None else s.strip(TRIM) for s in items])]
    if name == "strcat":
        if any(is_codes(v) for v in values) and not all(is_codes(v) or is_char(v) for v in values):
            raise fail("needtext")
        if all(is_codes(v) or is_char(v) for v in values) and any(is_codes(v) or v.shape[0] > 1 for v in values):
            return [strcat_rows(values)]
        # A row of char loses the white space at its end, also beside a string array or a cell array, as MATLAB.
        sides = [(k, s, [t[0].rstrip(" \t\n\v\f\r\0")] if k == "char" else t) for k, s, t in (_texts(name, v) for v in values)]
        kinds = {k for k, _, _ in sides}
        if kinds == {"char"}:
            joined = "".join(t[0] for _, _, t in sides)
            # Nothing left of rows of char: 1 × 0, and 0 × 0 when every one was 0 × 0.
            if not joined and any(v.shape[0] > 0 for v in values):
                return [np.zeros((1, 0), dtype="<U1")]
            return [_one_text(joined)]
        sizes = {s for _, s, t in sides if len(t) != 1}
        if len(sizes) > 1:
            raise fail("cmpsize")
        size = sizes.pop() if sizes else (1, 1)
        rows = [t * (size[0] * size[1]) if len(t) == 1 else t for _, _, t in sides]
        return [_back("string" if "string" in kinds else "cell", size,
                      [None if None in parts else "".join(parts) for parts in zip(*rows)])]
    if name == "strrep":
        plain_ = [is_row(v) and not is_char(v) for v in values]
        if plain_[0] or (any(plain_[1:]) and is_char(a) and is_row(values[1]) and is_row(values[2])):
            # The values of a row in place of the letters. A letter among the three makes the result text.
            a, old, new = (_one_text(_single(name, v)) if is_str(v) else v for v in values)
            if not all(is_row(v) for v in (a, old, new)):
                raise fail("needtext")
            if any(shape(v)[0] > 1 for v in (old, new)):
                raise fail("textrow")
            s, o, w = (np.asarray(as2d(to_double(v)), dtype=np.float64).reshape(-1, order="F") for v in (a, old, new))
            at = hits(s, o)
            if not at:
                return [values[0]]
            gone = {i + k for i in at for k in range(o.size)}
            out = [x for i in range(s.size) for x in ([*w] if i in at else []) + ([] if i in gone else [s[i]])]
            out = np.array([out], dtype=np.float64)
            return [to_char(out) if any(is_char(v) for v in (a, old, new)) else tidy(out)]
        if is_str(a) and any(is_codes(v) for v in values[1:]):
            return string_call(name, [a, *(to_char(v) if is_codes(v) else v for v in values[1:])])
        kind, size, items = _texts(name, a)
        old, new = _single(name, values[1]), _single(name, values[2])
        # A string among the three values makes the result strings, as MATLAB: a char array gives one string.
        kind = "string" if is_str(values[1]) or is_str(values[2]) else kind
        return [_back(kind, size, [None if s is None else strrep_ref(s, old, new) for s in items])]
    if name == "replace":
        (kind, size, items), (_, osize, olds), (_, nsize, news) = [_texts(name, v) for v in values]
        if None in olds or None in news:
            raise fail("missing")
        if "" in olds:
            raise fail("emptytext")
        if len(news) != 1 and osize != nsize:
            raise fail("cmpsize")
        if not olds:
            return [_back(kind, size, items)]
        rule = re.compile("|".join(f"({re.escape(o)})" for o in olds))
        put_new = lambda m: news[0 if len(news) == 1 else m.lastindex - 1]  # noqa: E731
        return [_back(kind, size, [None if s is None else rule.sub(put_new, s) for s in items])]
    if name == "strsplit":
        s, rest, collapse = _single(name, a), values[1:], True
        if len(rest) > 1:
            if (word_of(rest[-2]) or "").lower() != "collapsedelimiters":
                raise fail("textopt")
            collapse, rest = _on_off(name, rest[-1]), rest[:-2]
        marks = list(" \f\n\r\t\v")
        if rest:
            marks = _texts(name, rest[0])[2]
            if None in marks:
                raise fail("missing")
            # An empty delimiter splits nothing, as MATLAB.
            marks = [_unescape(m) for m in marks if _unescape(m)]
        parts = [s] if not marks else re.split("((?:" + "|".join(map(re.escape, marks)) + ")" + ("+" if collapse else "") + ")", s)
        kind = "string" if is_str(a) else "cell"
        return [_back(kind, (1, len(p)), p) for p in (parts[::2], parts[1::2])]
    if name == "strjoin":
        if is_char(a):
            raise fail("celltext")
        kind, size, items = _texts(name, a)
        if kind == "string" and size[0] != 1 and items:
            raise fail("joinrow")
        down = lambda size, t: list(objects(*size, t).reshape(-1, order="F"))  # noqa: E731
        items, gaps = down(size, items), " "
        if len(values) > 1:
            d = values[1]
            if is_cell(d) or (is_str(d) and d.size != 1):
                _, gsize, gaps = _texts(name, d)
                if None in gaps:
                    raise fail("missing")
                if len(gaps) != max(len(items) - 1, 0):
                    raise fail("joincount")
                gaps = down(gsize, gaps)
            else:
                gaps = _unescape(_single(name, d))
        if None in items:
            out = None
        elif isinstance(gaps, str):
            out = gaps.join(items)
        else:
            out = "".join(s + g for s, g in zip(items, [*gaps, ""]))
        return [strings(1, 1, [out]) if kind == "string" else _one_text(out)]
    if name in ("strcmp", "strcmpi", "strncmp", "strncmpi"):
        n = None
        if name.startswith("strn"):
            n = values[2]
            if is_box(n) or is_fn(n) or is_mat(n) or np.isnan(n):
                raise fail("integer")
            n = int(min(max(np.floor(n), 0), 2 ** 53))
        x, y = values[:2]
        if not all(is_char(v) or is_str(v) or is_cell(v) for v in (x, y)):
            return [flag(False)]
        if is_char(x) != is_char(y) and any(is_char(v) and v.shape[0] > 1 for v in (x, y)):
            raise fail("textrow")
        grid = lambda v: objects(1, 1, [v]) if is_char(v) else v if is_str(v) else v.v  # noqa: E731
        x, y = grid(x), grid(y)
        if x.size != 1 and y.size != 1 and x.shape != y.shape:
            raise fail("cmpsize")

        def equal(p, q):
            if not all(isinstance(v, str) or is_char(v) for v in (p, q)):
                return False
            rows = max(1 if isinstance(v, str) else v.shape[0] for v in (p, q))
            s, t = (v if isinstance(v, str) else text_of(v) for v in (p, q))
            if n is not None:
                if rows > 1:
                    raise fail("textrow")
                return s[:n] == t[:n] if name == "strncmp" else _lower(s[:n]) == _lower(t[:n])
            if isinstance(p, str) or isinstance(q, str):
                if rows > 1:
                    return False
            elif p.shape != q.shape:
                return False
            return _lower(s) == _lower(t) if name == "strcmpi" else s == t
        size = y.shape if x.size == 1 else x.shape
        count = size[0] * size[1]
        wide = lambda v: list(v.reshape(-1)) * (count if v.size == 1 else 1)  # noqa: E731
        return [np.array([equal(p, q) for p, q in zip(wide(x), wide(y))], dtype=bool).reshape(size)]
    if name == "strfind":
        b = values[1]
        if is_row(a) and is_row(b) and not (is_char(a) and is_char(b)):
            if any(shape(v)[0] > 1 for v in (a, b)):
                raise fail("textrow")
            at = hits(as2d(to_double(a)).reshape(-1), as2d(to_double(b)).reshape(-1))
            return [tidy(np.array([at], dtype=np.float64) + 1) if at else np.zeros((0, 0))]
        kind, size, items = _texts(name, a)
        part = _single(name, to_char(b) if is_codes(b) else b)
        found = [np.array([overlapping(s or "", part)], dtype=np.float64) + 1 for s in items]
        found = [tidy(f) if f.size else np.zeros((0, 0)) for f in found]
        return [found[0] if kind == "char" or (kind == "string" and len(found) == 1) else Cell(objects(*size, found))]
    if name in ("contains", "startsWith", "endsWith"):
        _, size, items = _texts(name, a)
        parts = [p for p in _texts(name, values[1])[2] if p is not None]
        if len(values) > 2:
            if len(values) != 4 or (word_of(values[2]) or "").lower() != "ignorecase":
                raise fail("textopt")
            if _on_off(name, values[3]):
                items, parts = [None if s is None else _lower(s) for s in items], [_lower(p) for p in parts]
        has = {"contains": lambda s: any(p in s for p in parts), "startsWith": lambda s: s.startswith(tuple(parts)),
               "endsWith": lambda s: s.endswith(tuple(parts))}[name]
        return [np.array([s is not None and has(s) for s in items], dtype=bool).reshape(size)]
    # int2str and mat2str write numbers: other kinds stop with the codes of the engine.
    refuse(name, a)
    if name == "int2str":
        if is_str(a):
            raise fail("strop")
        # Of a complex value, the real part alone, as MATLAB.
        x = np.asarray(numeric_ref.round_away(np.real(as2d(codes(a))).astype(np.float64))).reshape(shape(a))
        if not x.size:
            return [_one_text("")]
        if x.size == 1:
            return [_one_text(printf.whole(x[0, 0]))]
        lines = printf.num2str_rows(x, None, True)
        return [text_rows(lines, len(lines[0]))]
    # mat2str(A, n, 'class'): the digits and the word class, once each, in any order.
    digits, named, seen = 15, False, False
    for opt in values[1:]:
        if is_char(opt) or is_str(opt):
            if (word_of(opt) or "").lower() != "class" or named:
                raise fail("textopt")
            named = True
        else:
            if seen or is_box(opt) or is_fn(opt) or is_mat(opt) or not whole(opt, 1, 100):
                raise fail("integer")
            digits, seen = opt, True
    if is_str(a) and None in a.reshape(-1):
        raise fail("missing")
    return [_one_text(mat2str_ref(a, int(digits), named))]


def fuzzy_ref():
    """fuzzy_ref.py, which uses this file, so it is read on the first call."""
    import fuzzy_ref as ref
    return ref


def picks(k, most, code, name):
    """Places from 0, row by row through k. Each must be a whole number from 1 to most."""
    values = as2d(k).reshape(-1)
    if not all(whole(i, 1, most) for i in values):
        raise EngineError(code, name)
    return values.astype(np.int64) - 1


def index(name, v, args, names):
    """x(k) and x(i, j). Text stays text; strings stay strings, and cell and struct arrays too."""
    args = spread(args, names)
    if is_box(v):
        return _box_at(_pick(name, _numbered(v.v), args, names), _items(v), v)
    if is_str(v):
        return _strings_at(_pick(name, _numbered(v), args, names), list(v.reshape(-1)), v)
    out = _pick(name, codes(v), args, names)
    if is_complex(v):
        return out if out.size else np.zeros(out.shape)
    return to_char(out) if is_char(v) else to_logical(out) if is_logical(v) else out


def _pick(name, v, args, names):
    V = as2d(v)
    r, c = V.shape
    if not args:
        return v
    if len(args) > 2:
        raise EngineError("dims", name)
    if len(args) == 1:
        n = r * c
        k = subscript(args[0], names, np.float64(n))
        flat = V.flatten(order="F")
        if k is None:
            return tidy(flat.reshape(n, 1))
        got = flat[picks(k, n, "index", name)]
        if not is_mat(k):
            return got[:1].reshape(1, 1) if is_complex(V) else np.float64(got[0])
        if is_mat(v) and n != 1 and (r == 1 or c == 1) and is_vector(k):
            return tidy(got.reshape(1, -1) if r == 1 else got.reshape(-1, 1))
        return tidy(got.reshape(k.shape))
    ki = subscript(args[0], names, np.float64(r))
    rows = np.arange(r) if ki is None else picks(ki, r, "index2", name)
    kj = subscript(args[1], names, np.float64(c))
    cols = np.arange(c) if kj is None else picks(kj, c, "index2", name)
    return tidy(V[np.ix_(rows, cols)])


def assign(target, rhs, names, old):
    """x(k) = v and x(i, j) = v, as engine.js. Returns the new value of x. Text stays text, and a number put in it is the
    letter of that code. A new x takes the kind of v. old: the value of x, None when there is none."""
    name = target[1]
    target = (*target[:2], *spread(target[2:], names))
    if rhs is NOTEXT and not is_str(old):
        rhs = NOTHING
    if is_fn(rhs) or is_fn(old):
        raise EngineError("fnop", "()")
    if is_cell(rhs) and is_str(old) and not is_absent(old):
        # A string array takes the texts and numbers of a cell array.
        return assign(target, texts_of("string", rhs), names, old)
    # An array of double keeps the number of an object, as MATLAB, and an array of objects takes the number of one.
    if old is not None and is_objects(rhs) and not is_box(old) and not is_char(old) and not is_logical(old):
        return assign(target, handles_ref().numbers_of(names, rhs), names, old)
    if is_objects(old) and rhs is not NOTHING and not is_objects(rhs):
        return assign(target, handles_ref().objects_of(names, rhs, name), names, old)
    if any(is_cell(v) or is_struct(v) for v in (rhs, old)):
        return assign_box(target[2:], rhs, names, old)
    if is_str(rhs) if old is None else is_str(old):
        base = (rhs[:0, :0] if is_absent(rhs) else strings(0, 0, [])) if old is None else old
        remove = rhs is NOTHING
        # A variable that holds missing takes nothing else, as MATLAB.
        if is_absent(base) and not remove and not is_absent(rhs):
            raise EngineError("missingset", name)
        s = None if remove else to_str(rhs)
        n = base.size
        out = _place(target, rhs if remove else (_numbered(s, n) if s.size else np.zeros(s.shape)), names,
                     _numbered(base), fresh=old is None)
        return _strings_at(out, list(base.reshape(-1)) + ([] if remove else list(s.reshape(-1))), base)
    if is_absent(rhs) and not is_char(old) and not is_logical(old) and not (is_typed(old) and old.kind != "single"):
        # x(k) = missing puts NaN in an array of numbers.
        return assign(target, tidy(np.full(rhs.shape, np.nan)), names, old)
    if is_str(rhs):
        if is_logical(old) or is_typed(old):
            raise EngineError("strop", "()")
        # In text a string puts its letters, and in an array of double the number it holds.
        return assign(target, text("char" if is_char(old) else "double", [rhs]), names, old)
    if is_typed(rhs) or is_typed(old):
        return types_ref().assign(target, rhs, names, old, name)
    # Complex values: the result stays complex (real when it is empty).
    if is_complex(rhs) or (old is not None and is_complex(old)):
        if old is not None and (is_char(old) or is_logical(old)):
            raise EngineError("complex", "char" if is_char(old) else "logical")
        value = rhs if rhs is NOTHING else to_double(rhs)
        if is_complex(value) and value.size == 1:
            value = value[0, 0]
        out = _place(target, value, names, np.zeros((0, 0)) if old is None else old, np.complex128, old is None)
        return out if out.size else np.zeros(out.shape)
    char = is_char(rhs) if old is None else is_char(old)
    # Text takes no logical value, as MATLAB.
    if char and is_logical(rhs):
        raise EngineError("logicaltext")
    if char and rhs is not NOTHING:
        rhs = to_char(to_double(rhs))
    logical = not char and (is_logical(rhs) if old is None else is_logical(old))
    out = _place(target, rhs if rhs is NOTHING else to_double(rhs), names, np.zeros((0, 0)) if old is None else to_double(old), fresh=old is None)
    return to_char(out) if char else to_logical(out) if logical else out


def _place(target, rhs, names, old, dtype=np.float64, fresh=False):
    """x(args) = rhs of numbers. fresh: x has no value yet."""
    name, args = target[1], target[2:]
    O = as2d(old)
    r, c = O.shape
    n = r * c
    if not args:
        raise EngineError("assign", name)
    if len(args) > 2:
        raise EngineError("dims", name)
    scalar = not is_mat(rhs)
    remove = rhs is NOTHING
    if remove and fresh:
        raise EngineError("deletenew", name)
    R = as2d(rhs)
    if len(args) == 1:
        k = subscript(args[0], names, np.float64(n))
        flat = O.flatten(order="F")
        if remove:
            if k is None:
                return np.zeros((0, 0))
            gone = set(picks(k, n, "index", name).tolist())
            # Nothing to delete leaves a vector as it is; a matrix becomes a row all the same, as MATLAB.
            if not gone and not (r > 1 and c > 1):
                return old
            kept = np.array([x for p, x in enumerate(flat) if p not in gone], dtype=dtype)
            return tidy(kept.reshape(-1, 1) if c == 1 and r > 1 else kept.reshape(1, -1))
        if k is None and fresh:
            # A new x takes the values of a vector as a row.
            if min(R.shape) > 1:
                raise EngineError("assign", name)
            return tidy(np.array(R.reshape(1, -1), dtype=dtype))
        if k is None:
            where = np.arange(n)
        else:
            values = as2d(k).flatten(order="F")
            if not all(whole(i, 1, np.inf) for i in values):
                raise EngineError("index", name)
            where = values.astype(np.int64) - 1
        most = int(where.max()) + 1 if where.size else 0
        size = (r, c)
        if most > n:
            if r > 1 and c > 1:
                raise EngineError("grow", name)
            if most > MAX:
                raise EngineError("big", name)
            size = (most, 1) if c == 1 and r > 1 else (1, most)
        if not scalar and R.size != where.size:
            raise EngineError("assign", name)
        data = np.zeros(size[0] * size[1], dtype=dtype)
        data[:n] = flat
        src = R.flatten(order="F")
        for q, p in enumerate(where):
            data[p] = rhs if scalar else src[q]
        return tidy(data.reshape(size, order="F"))
    ki = subscript(args[0], names, np.float64(r))
    kj = subscript(args[1], names, np.float64(c))
    if remove:
        rows = None if ki is None else picks(ki, r, "index2", name)
        cols = None if kj is None else picks(kj, c, "index2", name)
        keep_rows, keep_cols = np.arange(r), np.arange(c)
        # A list on both sides is an error, as MATLAB, also when one of them names the whole side.
        if cols is None:
            keep_rows = np.arange(0) if rows is None else np.array([i for i in range(r) if i not in set(rows.tolist())], dtype=np.int64)
        elif rows is None:
            keep_cols = np.array([j for j in range(c) if j not in set(cols.tolist())], dtype=np.int64)
        else:
            raise EngineError("delete", name)
        return tidy(O[np.ix_(keep_rows, keep_cols)])

    def listed(k):
        if k is None:
            return None
        values = as2d(k).reshape(-1)
        if not all(whole(i, 1, np.inf) for i in values):
            raise EngineError("index2", name)
        return values.astype(np.int64) - 1

    rows, cols = listed(ki), listed(kj)
    if r or c:
        # A lone : is the whole side, of size 0 or not.
        rows = np.arange(r) if rows is None else rows
        cols = np.arange(c) if cols is None else cols
    elif rows is None and cols is None:
        rows, cols = (np.arange(x) for x in R.shape)
    elif rows is None or cols is None:
        # In a 0×0 array the : has the size that makes the two sides match.
        given = cols if rows is None else rows
        along = 0 if rows is None else 1
        if given.size == 0:
            free = 0 if scalar else R.shape[along]
        elif given.size == 1 and 1 in R.shape:
            free = R.size
        elif scalar or (given.size > 1 and R.shape[1 - along] == given.size):
            free = R.shape[along]
        else:
            raise EngineError("assign", name)
        rows, cols = (np.arange(free), given) if rows is None else (given, np.arange(free))
    R2 = max([r, *(int(i) + 1 for i in rows)])
    C2 = max([c, *(int(j) + 1 for j in cols)])
    if R2 > MAX or C2 > MAX or R2 * C2 > MAX:
        raise EngineError("big", name)
    if not scalar and R.size != rows.size * cols.size:
        raise EngineError("assign", name)
    sizes = lambda a, b: [x for x in (a, b) if x != 1]  # noqa: E731
    if not scalar and R.size and sizes(rows.size, cols.size) != sizes(*R.shape):
        raise EngineError("assignshape", f"{rows.size}×{cols.size}")
    out = np.zeros((R2, C2), dtype=dtype)
    out[:r, :c] = O
    if scalar:
        out[np.ix_(rows, cols)] = rhs
    else:
        out[np.ix_(rows, cols)] = R.flatten(order="F").reshape((rows.size, cols.size), order="F")
    return tidy(out)


def linspace_ref(a, b, n):
    """linspace by MATLAB's rule, as matrix.js (linspace): see the comment there. Complex ends keep numpy.linspace."""
    if n == 1:
        return np.array([b])
    if np.iscomplexobj(a) or np.iscomplexobj(b):
        return np.linspace(a, b, n)
    if n < 1:
        return np.zeros(0)
    a, b = float(a), float(b)
    n1 = n - 1
    d = b - a
    if a == -b:
        step = b / n1
        y = [(2 * k - n1) * step for k in range(n)]
        if n1 % 2 == 0:
            y[n1 // 2] = 0.0
    elif a == b:
        y = [a] * n
    elif math.isinf(d):
        y = [a + (b / n1) * k - (a / n1) * k for k in range(n)]
    elif math.isinf(d * n1):
        step = d / n1
        y = [a + k * step for k in range(n)]
    else:
        y = [a + (k * d) / n1 for k in range(n)]
    y[0] = a
    y[n1] = b
    return np.array(y, dtype=np.float64)


def point_count(n, name):
    """The count of linspace and logspace, as MATLAB takes it: its whole part, and 0 for a count under 1. None for NaN,
    where MATLAB gives one NaN. Found by typing calls in MATLAB R2026b."""
    if is_mat(n) or is_str(n) or is_fn(n) or is_box(n):
        raise EngineError("count", name)
    if np.isnan(n):
        return None
    k = np.floor(float(n))
    if k > MAX:
        raise EngineError("count", name)
    return np.float64(max(k, 0.0))


def special(name, values, names):
    if name == "linspace":
        # The ends can be complex, as MATLAB (numpy.linspace on complex128); the count cannot.
        def one(v):
            return not is_mat(v) or (is_complex(v) and v.size == 1)
        if not one(values[0]) or not one(values[1]):
            raise EngineError("scalar", name)
        n = values[2] if len(values) > 2 else np.float64(100)
        if is_complex(n):
            raise EngineError("complex", name)
        n = point_count(n, name)
        if n is None:
            # No count: one value, a + NaN * (b - a), and a part of b - a that is 0 stays out, as in MATLAB.
            if not (is_complex(values[0]) or is_complex(values[1])):
                return np.float64(np.nan)
            a, b = (complex(v.reshape(-1)[0]) if is_mat(v) else complex(v) for v in values[:2])
            dr, di = b.real - a.real, b.imag - a.imag
            re, im = (np.nan, a.imag) if di == 0 else (a.real, np.nan) if dr == 0 else (np.nan, np.nan)
            return np.float64(re) if im == 0 else pack_complex(np.array([[re]], dtype=np.float64), np.array([[im]], dtype=np.float64))
        if is_complex(values[0]) or is_complex(values[1]):
            a, b = (v.reshape(-1)[0] if is_mat(v) else v for v in values[:2])
            out = linspace_ref(a, b, int(n)).reshape(1, -1)
            return narrow(out) if out.size else np.zeros((1, 0))
        return tidy(linspace_ref(values[0], values[1], int(n)))
    if name == "size":
        r, c = shape(values[0])
        if len(values) == 1:
            return tidy(np.array([[r, c]], dtype=np.float64))
        # size(A, d), size(A, [d e ...]) and size(A, d, e, ...): 1 from the third dimension on.
        if any(is_complex(v) for v in values[1:]):
            raise EngineError("integer", name)
        dims = list(as2d(values[1]).reshape(-1)) if len(values) == 2 else values[1:]
        if any(is_mat(d) or not whole(d, 1, np.inf) for d in dims):
            raise EngineError("integer", name)
        return tidy(np.array([[r if d == 1 else c if d == 2 else 1 for d in dims]], dtype=np.float64).reshape(1, len(dims)))
    if name == "missing":
        return absent()
    if name == "strings":
        m, n = size_args(name, values)
        return strings(m, n, [""] * (m * n))
    if name == "numel":
        if len(values) == 1:
            return np.float64(numel(values[0]))
        # numel(A, i, j): how many values A(i, j) has, where ':' is all of them along that dimension.
        if is_str(values[0]):
            raise EngineError("arity", name)
        if any(is_fn(v) or is_str(v) or (is_box(v) and not is_typed(v)) for v in values[1:]):
            raise EngineError("integer", name)
        r, c = shape(values[0])
        sides = [r * c] if len(values) == 2 else [r, c] + [1] * len(values)
        return np.float64(np.prod([side if is_char(v) and text_of(v) == ":" else numel(v) for v, side in zip(values[1:], sides)], dtype=np.float64))
    if name == "length":
        return np.float64(max(shape(values[0])) if numel(values[0]) else 0)
    if name in ("zeros", "ones"):
        return tidy(np.full(size_args(name, values), 1.0 if name == "ones" else 0.0))
    if name in CONSTANTS:
        return tidy(np.full(size_args(name, values), CONSTANTS[name]))
    if name == "eye":
        return tidy(np.eye(*size_args(name, values)))
    if name in ("true", "false"):
        return np.full(size_args(name, values), name == "true")
    if name == "randperm":
        # numpy.random.permutation(n) + 1; randperm(n, k) the first k of it (decision 46).
        # No count, or one under 0, is 0, as MATLAB.
        values = [np.float64(0) if (is_mat(v) and not v.size) or (not is_mat(v) and v < 0) else v for v in values]
        n = values[0]
        if is_mat(n) or not whole(n, 0, MAX):
            raise EngineError("count", name)
        if len(values) > 1 and (is_mat(values[1]) or not whole(values[1], 0, n)):
            raise EngineError("count", name)
        p = generator(names).permutation(int(n)).astype(np.float64) + 1
        m = int(values[1]) if len(values) > 1 else int(n)
        return tidy(p[:m].reshape(1, m))
    if name in ("rand", "randn"):
        m, n = size_args(name, values)
        g = generator(names)
        draws = g.random_sample(m * n) if name == "rand" else g.standard_normal(m * n)
        # The draws fill the matrix down its columns, as MATLAB.
        return tidy(np.asarray(draws, dtype=np.float64).reshape(m, n, order="F"))
    A = as2d(values[0])
    r, c = A.shape
    if name == "reshape" and len(values) == 3:
        # One size may be []: numpy.reshape finds it with -1.
        none = [is_mat(v) and not v.size and not is_char(v) and not is_str(v) for v in values[1:]]
        if none[0] != none[1]:
            size = values[2 if none[0] else 1]
            if is_mat(size) or not whole(size, 1, MAX):
                raise EngineError("integer", name)
            if A.size % int(size):
                raise EngineError("reshape", name)
            if not A.size:
                return np.zeros((0, int(size)) if none[0] else (int(size), 0))
            return tidy(np.reshape(A, (-1, int(size)) if none[0] else (int(size), -1), order="F"))
    m, n = size_args(name, [plain(v) for v in values[1:]], square=name == "repmat")
    if name == "reshape":
        if m * n != r * c:
            raise EngineError("reshape", name)
        return tidy(np.reshape(A, (m, n), order="F"))
    if r * m > MAX or c * n > MAX or r * m * c * n > MAX:
        raise EngineError("big", name)
    return tidy(np.tile(A, (m, n)))


def _dim(name, d):
    if is_mat(d) or d not in (1, 2):
        raise EngineError("dim", name)
    return int(d)


def _first_dim(a):
    """MATLAB's default dim: the first size that is not 1."""
    r, c = shape(a)
    return 1 if r != 1 else 2 if c != 1 else 1


def _extreme(a, axis, nanf):
    """[M, I] = max(A, [], dim): numpy.nanmax along axis; I the first place that holds that value (numpy.nanargmax
    points at the NaN in [NaN, -Inf]), 1 in an all-NaN lane, and M the value at I, the first of a tie of 0 and -0.
    An empty lane gives A as it is, twice."""
    if a.shape[axis] == 0:
        return [tidy(a), tidy(a)]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        m = nanf(a, axis=axis, keepdims=True)
    i = np.argmax(a == m, axis=axis, keepdims=True)
    v = np.where(np.isnan(m), m, np.take_along_axis(a, i, axis=axis))
    return [tidy(v), tidy(i + 1.0)]


def _ckeys(z):
    """MATLAB's order of complex values, from NumPy: numpy.isnan (NaN in either part) first, then numpy.abs, then
    numpy.angle. NaN values all tie, so they keep their order."""
    z = np.asarray(z, dtype=np.complex128)
    bad = np.isnan(z)
    return bad, np.where(bad, 0.0, np.abs(z)), np.where(bad, 0.0, angle_ref(z))


def _lanes(a, axis):
    """The lanes of a 2-D array along axis, as rows, and a function that puts rows back."""
    m = a if axis == 1 else a.T
    return m, (lambda rows: rows if axis == 1 else rows.T)


def _sort(a, axis, down=False):
    """[B, I] = sort(A, dim): numpy.sort(kind='stable'); with down, numpy.lexsort on (not NaN, -x, place), so NaN
    comes first, then the largest, and ties keep their order, as MATLAB's 'descend'."""
    if not down:
        return [tidy(np.sort(a, axis=axis, kind="stable")), tidy(np.argsort(a, axis=axis, kind="stable") + 1.0)]
    m, back = _lanes(a, axis)
    order = np.zeros(m.shape, dtype=np.int64)
    for l in range(m.shape[0]):
        nan = np.isnan(m[l])
        order[l] = np.lexsort((np.arange(m.shape[1]), -np.where(nan, 0.0, m[l]), ~nan))
    return [tidy(back(np.take_along_axis(m, order, axis=1))), tidy(back(order + 1.0))]


def _ssort(a, axis, down=False):
    """[B, I] = sort(S, dim) of a string array: Python's order of str (UTF-16 units here, as JavaScript), stable;
    <missing> last, or first with down, as MATLAB."""
    m, back = _lanes(a, axis)
    out = np.empty(m.shape, dtype=object)
    order = np.zeros(m.shape, dtype=np.int64)
    for l in range(m.shape[0]):
        lane = list(m[l])
        # Stable by place: a key that turns the order around for down, with <missing> after the strings when going up.
        def cmp(p, q, lane=lane):
            x, y = lane[p], lane[q]
            c = (x is None) - (y is None) if x is None or y is None else (x > y) - (x < y)
            return -c if down else c
        order[l] = sorted(range(len(lane)), key=functools.cmp_to_key(cmp))
        out[l] = [lane[k] for k in order[l]]
    return [back(out), tidy(back(order + 1.0))]


def _csort(a, axis, down=False):
    """[B, I] = sort(Z, dim) of a complex Z: numpy.lexsort on (NaN, abs, angle, place), so ties keep their order.
    With down, on (not NaN, -abs, -angle, place)."""
    m, back = _lanes(a, axis)
    order = np.zeros(m.shape, dtype=np.int64)
    for l in range(m.shape[0]):
        bad, size, turn = _ckeys(m[l])
        keys = (np.arange(m.shape[1]), -turn, -size, ~bad) if down else (np.arange(m.shape[1]), turn, size, bad)
        order[l] = np.lexsort(keys)
    return [narrow(back(np.take_along_axis(m, order, axis=1))), tidy(back(order + 1.0))]


def _cextreme(a, axis, sign):
    """[M, I] = max(Z, [], dim) (sign 1) or min (sign -1) of a complex Z: the first place with the largest (smallest)
    (abs, angle) of the values that are not NaN; 1 in an all-NaN lane."""
    m, back = _lanes(a, axis)
    best = np.zeros((m.shape[0], 1), dtype=np.complex128)
    where = np.zeros((m.shape[0], 1))
    for l in range(m.shape[0]):
        bad, size, turn = _ckeys(m[l])
        good = [k for k in range(m.shape[1]) if not bad[k]]
        if good:
            keys = [(size[k], turn[k]) for k in good]
            target = max(keys) if sign > 0 else min(keys)
            k = good[keys.index(target)]
        else:
            k = 0
        best[l, 0], where[l, 0] = m[l, k], k + 1
    return [narrow(back(best)), tidy(back(where))]


def _cpick(x, y, sign):
    """max(X, Y) or min(X, Y) with a complex value: in the same order, value by value. NaN gives way, a tie keeps X."""
    x, y = np.broadcast_arrays(as2d(x).astype(np.complex128), as2d(y).astype(np.complex128))
    out = x.copy()
    bx, sx, tx = _ckeys(x)
    by, sy, ty = _ckeys(y)
    for p in np.ndindex(x.shape):
        if bx[p] or by[p]:
            take_y = bx[p] and not by[p]
        else:
            kx, ky = (float(sx[p]), float(tx[p])), (float(sy[p]), float(ty[p]))
            take_y = sign * (int(kx > ky) - int(kx < ky)) < 0
        if take_y:
            out[p] = y[p]
    return narrow(out)


def _cmedian(a, axis, omit=False):
    """median(Z, dim) of a complex Z, as MATLAB: the middle value of each lane in MATLAB's order (numpy.lexsort on NaN,
    abs and angle), or numpy.mean of the two middle values. A lane with NaN gives NaN + 0i, as numpy.median."""
    m, back = _lanes(a, axis)
    out = np.zeros((m.shape[0], 1), dtype=np.complex128)
    for l in range(m.shape[0]):
        lane = m[l]
        bad, size, turn = _ckeys(lane)
        if omit:
            # 'omitnan': the values with a NaN part are left out of the lane first.
            lane = lane[~bad]
            bad, size, turn = _ckeys(lane)
        n = lane.size
        if n == 0 or bad.any():
            out[l, 0] = np.nan
            continue
        order = np.lexsort((np.arange(n), turn, size, bad))
        h = n // 2
        out[l, 0] = np.mean(lane[order[h:h + 1] if n % 2 else order[h - 1:h + 1]])
    return narrow(back(out))


def _find(a, limit, last=False):
    """[k, rows, cols, values]: numpy.flatnonzero down the columns, from 1. A row gives rows, 0×0 gives 0×0, anything
    else columns. One value that is 0 gives 0×0, as MATLAB. The values of a logical array are logical."""
    r, c = a.shape
    k = np.flatnonzero(a.ravel(order="F"))
    # last: the last ones, still in order, as find(X, n, 'last').
    k = k if limit is None else k[max(k.size - limit, 0):] if last else k[:limit]
    flat = a.ravel(order="F")
    parts = [k + 1.0, k % r + 1.0, k // r + 1.0, flat[k]] if r else [k + 1.0] * 4

    def form(v):
        if (r == 0 and c == 0) or (r == 1 and c == 1 and k.size == 0):
            return np.zeros((0, 0))
        shape = (1, -1) if r == 1 else (-1, 1)
        if np.iscomplexobj(v):
            return narrow(np.asarray(v, dtype=np.complex128).reshape(shape))
        return tidy(np.asarray(v, dtype=np.float64).reshape(shape))
    out = [form(v) for v in parts]
    return out[:3] + [to_logical(out[3])] if a.dtype == bool else out


def _running(v, axis, up):
    """numpy.fmax.accumulate, or fmin. On a tie of 0 and -0 NumPy keeps either sign, by the length of the lane; here the
    first one stays, as in max."""
    v = np.asarray(v, dtype=np.float64)
    want = (np.fmax if up else np.fmin).accumulate(v, axis=axis)
    out = np.moveaxis(want.copy(), axis, 0)
    lanes = np.moveaxis(v, axis, 0)
    for k in range(1, lanes.shape[0]):
        zero = (out[k] == 0) & (out[k - 1] == 0)
        out[k][zero] = out[k - 1][zero]
        # A zero that takes the place of another value is the one of this row.
        new = (out[k] == 0) & ~zero
        out[k][new] = lanes[k][new]
    return np.moveaxis(out, 0, axis)


def texts_of(name, c):
    """The texts of a cell array for sort, unique, string and char, as a string array."""
    out = []
    for v in _items(c):
        # str2double of a cell that does not hold char is NaN, as MATLAB.
        if name == "str2double":
            out.append(down_text(v) if is_char(v) else None)
            continue
        while name == "string" and is_cell(v) and v.v.size == 1:
            v = v.v[0, 0]
        ok = is_char(v) or is_str(v) or (name == "string" and not (is_fn(v) or is_cell(v) or is_struct(v)) and numel(v) == 1)
        if not ok or (is_char(v) and v.shape[0] > 1) or (is_str(v) and (name != "string" or v.size != 1)):
            raise EngineError("cellstrings" if name == "string" else "celltext", name)
        out.append(to_str(v).reshape(-1)[0])
    return strings(*c.v.shape, out)


def cell_text(name, values):
    """sort(C) and unique(C, ...) of a cell array of text: the places from the string array, the cells as they are."""
    c, rest = values[0], values[1:]
    s = texts_of(name, c)
    flat = list(c.v.ravel(order="F"))
    if name == "sort":
        if rest:
            raise EngineError("cellsort", name)
        k = data(name, [s])[1]
        return [Cell(np.take_along_axis(c.v, as2d(k).astype(int) - 1, axis=_first_dim(s) - 1) if c.v.size else c.v), k]
    u, ia, ic = data(name, [s, *rest])
    if any(word(name, v) == "rows" for v in rest):
        raise EngineError("uniqueopt", name)
    return [Cell(objects(*u.shape, [flat[int(i) - 1] for i in as2d(ia).reshape(-1)])), ia, ic]


def data(name, values, omit=False, n=1):
    """Every output of a data function, with NumPy, in the same order of checks as engine.js. omit: 'omitnan' in median,
    var and std (flagged)."""
    a = values[0]
    if is_cell(a):
        return cell_text(name, values)
    A = as2d(a)

    def along(v, d):
        """(array, axis) or (array, None) for numpy's axis=None, as MATLAB takes [] with no dim."""
        if d is not None:
            return as2d(v), _dim(name, d) - 1
        if name in REDUCE and is_mat(v) and v.shape == (0, 0):
            return as2d(v), None
        return as2d(v), _first_dim(v) - 1

    def keep(x, axis):
        return tidy(np.reshape(x, (1, 1)) if axis is None else x)
    arg = lambda i: values[i] if len(values) > i else None  # noqa: E731
    empty = lambda v: is_mat(v) and v.shape == (0, 0)  # noqa: E731
    hollow = lambda v: is_mat(v) and not v.size  # noqa: E731
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        if name in ("var", "std"):
            if any(is_complex(x) for x in values[1:]):
                raise EngineError("complex", name)
            w = arg(1)
            w = 0 if w is None or hollow(w) else w
            v, axis = along(a, arg(2))
            length = v.size if axis is None else v.shape[axis]
            if is_mat(w) or w not in (0, 1):
                if not is_mat(w) and length != 1:
                    raise EngineError("weight", name)
                each = as2d(w).reshape(-1).astype(np.float64)
                if 1 not in as2d(w).shape or not np.all(each >= 0) or each.size != length:
                    raise EngineError("weights", name)
                out, m = numeric_ref.weighted(v, each, 0 if axis is None else axis, omit)
                return [tidy(out if name == "var" else np.sqrt(out)), narrow(m) if np.iscomplexobj(m) else tidy(m)]
            # The second output is the mean of each lane. A complex sum is divided by a complex count.
            m = np.asarray((np.nanmean if omit else np.mean)(v, axis=axis, keepdims=axis is not None))
            m = keep(m, axis) if not np.iscomplexobj(m) else narrow(np.reshape(m, (1, 1)) if axis is None else m)
            if omit:
                # numpy.nanvar. One value that is not NaN is divided by 1, as MATLAB: var([NaN 5], 'omitnan') is 0.
                kept = np.sum(~np.isnan(v), axis=axis, keepdims=axis is not None)
                many = np.nanvar(v, axis=axis, ddof=1 - int(w), keepdims=axis is not None)
                one = np.nanvar(v, axis=axis, ddof=0, keepdims=axis is not None)
                out = np.where(kept == 1, one, many)
                return [keep(out if name == "var" else np.sqrt(out), axis), m]
            f = np.var if name == "var" else np.std
            # One value is divided by N, as MATLAB: var(5) is 0, where numpy.var(5, ddof=1) is NaN.
            ddof = 0 if (v.size if axis is None else v.shape[axis]) == 1 else 1 - int(w)
            return [keep(f(v, axis=axis, ddof=ddof, keepdims=axis is not None), axis), m]
        if name in ("max", "min"):
            # Logical values stay logical: max of a logical array, and of two values when both are logical.
            logical = is_logical(a) and (len(values) != 2 or is_logical(values[1]))
            values = [plain(v) for v in values]
            a = values[0]
            if len(values) == 2:
                broadcast(a, values[1])
                if is_complex(a) or is_complex(values[1]):
                    return [_cpick(a, values[1], 1 if name == "max" else -1)]
                out = tidy((np.fmax if name == "max" else np.fmin)(a, values[1]))
                return [to_logical(out) if logical else out]
            if len(values) == 3 and not hollow(values[1]):
                raise EngineError("empty2", name)
            if len(values) == 3 and is_complex(values[2]):
                raise EngineError("complex", name)
            v, axis = along(a, arg(2))
            if is_complex(a):
                return _cextreme(v, axis, 1 if name == "max" else -1)
            best, where = _extreme(v, axis, np.nanmax if name == "max" else np.nanmin)
            return [to_logical(best) if logical else best, where]
        if name == "find":
            limit = arg(1)
            limit = None if limit is not None and not is_mat(limit) and limit == np.inf else limit
            if limit is not None and (is_mat(limit) or not whole(limit, 1, 2 ** 53)):
                raise EngineError("integer", name)
            last = False
            if len(values) > 2:
                w = values[2]
                w = (w.reshape(-1)[0] if w.size == 1 else None) if is_str(w) else text_of(w) if is_char(w) and w.shape[0] == 1 else None
                side = w.lower() if isinstance(w, str) else None
                if side not in ("first", "last"):
                    raise EngineError("findside", name)
                last = side == "last"
            return _find(A, None if limit is None else int(limit), last)
        if name == "diff":
            n = arg(1)
            n = 1 if n is None or hollow(n) else n
            if is_mat(n) or not whole(n, 1, 2 ** 53):
                raise EngineError("integer", name)
            if arg(2) is None and numel(a) == 1:
                # One value and no dimension: 0×0, as MATLAB.
                return [np.zeros((0, 0))]
            v, axis = along(a, arg(2))
            return [narrow(np.diff(v, n=int(min(n, v.shape[axis] + 1)), axis=axis))]
        if name in ("trapz", "cumtrapz"):
            xy = len(values) == 3 or (len(values) == 2 and is_mat(values[1]))
            x, y, d = (values + [None])[:3] if xy else (None, a, arg(1))
            if (x is not None and is_complex(x)) or (d is not None and is_complex(d)):
                raise EngineError("complex", name)
            # trapz([]) is 0, as MATLAB: with no dim, [] is 0×1 there. cumtrapz([]) stays [].
            v, axis = (np.zeros((0, 1)), 0) if name == "trapz" and d is None and empty(y) else along(y, d)
            if is_mat(x):
                # One spacing or a vector as long as y along dim, 1×n or n×1 and so not []: MATLAB takes no matrix here,
                # also one the size of y.
                fits = is_vector(x) and x.shape != (0, 0) and x.size == v.shape[axis]
                if not fits:
                    raise EngineError("trapz", name)
                x = x.reshape(-1) if is_vector(x) else x
            if name == "cumtrapz":
                t = cumtrapz_ref(v, axis, x=x if is_mat(x) else None, dx=1.0 if x is None or is_mat(x) else x)
                return [narrow(t) if np.iscomplexobj(t) else tidy(t)]
            t = trapz_ref(v, axis, x=x if is_mat(x) else None, dx=1.0 if x is None or is_mat(x) else x)
            t = np.expand_dims(t, axis)
            if x is not None and not is_mat(x) and not np.isfinite(x) and not v.shape[axis] and not (d is None and empty(y)):
                # With no value in a lane the sum is 0, and MATLAB multiplies it by the spacing: NaN and Inf give NaN.
                t = np.full(t.shape, np.nan)
            return [narrow(t) if np.iscomplexobj(t) else tidy(t)]
        if name in ("cov", "corrcoef"):
            # A second value that is the single number 0 or 1 is w; a vector is one variable; [] is one variable with
            # no values. The words come last. As engine.js.
            is_word = lambda x: is_char(x) or is_str(x)  # noqa: E731
            how, alpha = "all", 0.05
            if name == "cov" and len(values) > 1 and is_word(values[-1]):
                how = {"includenan": "all", "omitrows": "complete", "partialrows": "pairwise"}.get(word(name, values[-1]))
                if how is None:
                    raise EngineError("covrows", name)
                values = values[:-1]
            elif name == "corrcoef":
                first = next((i for i, x in enumerate(values) if i and is_word(x)), len(values))
                values, pairs = values[:first], values[first:]
                if len(pairs) % 2:
                    raise EngineError("corrrows", name)
                for key, x in zip(pairs[::2], pairs[1::2]):
                    key = word(name, key).lower() if is_word(key) else ""
                    key = next((w for w in ("rows", "alpha") if key and w.startswith(key)), None)
                    if key == "rows" and is_word(x):
                        how = word(name, x)
                        if how not in ("all", "complete", "pairwise"):
                            raise EngineError("corrrows", name)
                    elif key == "alpha" and not is_word(x):
                        if is_mat(x) or is_complex(x) or not 0 < x < 1:
                            raise EngineError("corralpha", name)
                        alpha = float(x)
                    else:
                        raise EngineError("corrrows", name)
            if any(is_word(x) for x in values[1:]):
                raise EngineError("covrows" if name == "cov" else "corrrows", name)
            if len(values) > (3 if name == "cov" else 2):
                raise EngineError("arity", name)
            lone = lambda v: not is_mat(v) and v in (0, 1)  # noqa: E731
            two = (len(values) == 3 or (len(values) == 2 and not lone(values[1]))) if name == "cov" \
                else len(values) == 2
            w = values[-1] if name == "cov" and len(values) == (3 if two else 2) else 0
            if is_mat(w) or is_complex(w) or w not in (0, 1):
                raise EngineError("weight", name)
            if two:
                x, y = (to_double(v) for v in values[:2])
                if numel(x) != numel(y):
                    raise EngineError("samesize", name)
                X = np.column_stack([as2d(x).ravel(order="F"), as2d(y).ravel(order="F")])
                if name == "corrcoef" and X.shape[0] == 1:
                    X = X.T  # two single numbers are the two values of one variable, as MATLAB
            else:
                a0 = to_double(a)
                X = as2d(a0).ravel(order="F").reshape(-1, 1) if is_vector(a0) or empty(a0) else as2d(a0)
            R = related_ref(name, X, int(w), how)
            if name == "cov" or n < 2:
                return [R]
            if is_complex(X):
                raise EngineError("realonly", name)
            return [R, *tested_ref(R, X, how, alpha)]
        if name == "unique":
            group = {"sorted": "order", "stable": "order", "first": "place", "last": "place", "rows": "rows"}
            seen = {}
            for v in values[1:]:
                w = word(name, v)
                if w not in group or group[w] in seen:
                    raise EngineError("uniqueopt", name)
                seen[group[w]] = w
            opts = dict(stable=seen.get("order") == "stable", last=seen.get("place") == "last", rows="rows" in seen)
            if is_str(a) or is_complex(a):
                return unique_ref(a, **opts)
            c, ia, ic = unique_ref(to_double(a), **opts)
            return [to_char(c) if is_char(a) else to_logical(c) if is_logical(a) else c, ia, ic]
        if any(is_complex(x) for x in values[1:]):
            raise EngineError("complex", name)
        if name == "sort":
            rest, down = list(values[1:]), False
            if rest and (is_char(rest[-1]) or is_str(rest[-1])):
                # The first letters are enough, in any case, as MATLAB: sort(x, 'd').
                start = word(name, rest[-1]).lower()
                w = next((full for full in ("ascend", "descend") if start and full.startswith(start)), None)
                if w is None:
                    raise EngineError("sortdir", name)
                down, rest = w == "descend", rest[:-1]
            if rest and (is_char(rest[0]) or is_str(rest[0])):
                raise EngineError("dim", name)
            if len(rest) > 1:
                raise EngineError("sortdir", name)
            d = rest[0] if rest else None
            if is_str(a):
                return _ssort(*along(a, d), down)
            if is_complex(a):
                return _csort(*along(a, d), down)
            v, axis = along(to_double(a), d)
            out, idx = _sort(v, axis, down)
            return [to_char(out) if is_char(a) else to_logical(out) if is_logical(a) else out, idx]
        # Logical values give logical values, as MATLAB: 0.5 is true, and a lane with no value gives false.
        flags = lambda x: to_logical(np.where(np.isnan(as2d(x)), 0.0, as2d(x)))  # noqa: E731
        if name == "mode":
            m, f, c = mode_ref(*along(to_double(a), arg(1)))
            return [flags(m), f, Cell(objects(*c.v.shape, [flags(t) for t in _items(c)]))] if is_logical(a) else [m, f, c]
        if is_complex(a) and name == "median":
            return [_cmedian(*along(a, arg(1)), omit)]
        if is_complex(a) and name in ("any", "all"):
            v, axis = along(a, arg(1))
            # any leaves NaN out, as MATLAB: a value with a NaN part counts as 0.
            v = np.where(np.isnan(v), 0, v) if name == "any" else v
            out = (np.any if name == "any" else np.all)(v, axis=axis, keepdims=axis is not None)
            return [to_logical(keep(np.asarray(out, dtype=np.float64), axis))]
        if is_complex(a):
            # sum, prod, mean, cumsum and cumprod: NumPy on complex128.
            v, axis = along(a, arg(1))
            # A product or a mean with a part that is not finite follows MATLAB's rule (numeric_ref.lined): the products
            # one by one, in NumPy's order, and each part of the sum over the count.
            odd = not np.all(np.isfinite(v.real) & np.isfinite(v.imag))
            if name == "cumsum" or (name == "cumprod" and not odd):
                return [narrow((np.cumsum if name == "cumsum" else np.cumprod)(v, axis=axis))]
            if name in ("prod", "cumprod") and odd:
                lanes = np.moveaxis(np.array(v, dtype=np.complex128), axis if axis is not None else 0, -1) if axis is not None else np.array(v, dtype=np.complex128).reshape(1, -1)
                run = np.empty(lanes.shape, dtype=np.complex128)
                with np.errstate(all="ignore"):
                    acc = np.ones(lanes.shape[:-1], dtype=np.complex128) if name == "prod" else None
                    # The loop of NumPy that data.js follows: see numeric_ref.times.
                    fused = (axis == 0 and v.ndim == 2 and v.shape[1] > 1) if name == "prod" else lanes.shape[-1] == 2
                    for k in range(lanes.shape[-1]):
                        acc = lanes[..., k] if acc is None else numeric_ref.lined("mul", acc, lanes[..., k], numeric_ref.times(acc, lanes[..., k], fused))
                        run[..., k] = acc
                if name == "cumprod":
                    return [narrow(np.moveaxis(run, -1, axis))]
                out = run[..., -1:] if lanes.shape[-1] else np.ones(lanes.shape[:-1] + (1,), dtype=np.complex128)
                return [narrow(out.reshape(1, 1) if axis is None else np.moveaxis(out, -1, axis))]
            f = {"sum": np.sum, "prod": np.prod, "mean": np.mean}[name]
            with np.errstate(all="ignore"):
                out = np.asarray(f(v, axis=axis, keepdims=axis is not None), dtype=np.complex128)
                if name == "mean" and odd:
                    total = np.asarray(np.sum(v, axis=axis, keepdims=axis is not None), dtype=np.complex128)
                    count = v.size if axis is None else v.shape[axis]
                    out = numeric_ref.lined("div", total, complex(count), out)
            return [narrow(out.reshape(1, 1) if axis is None else out)]
        v, axis = along(to_double(a), arg(1))
        if name == "median" and omit:
            # numpy.median of the values of each lane that are not NaN, which is what numpy.nanmedian does with one lane.
            rows = v.reshape(1, -1) if axis is None else v if axis == 1 else v.T
            out = np.array([[np.median(x[~np.isnan(x)]) if np.any(~np.isnan(x)) else np.nan] for x in rows], dtype=np.float64).reshape(-1, 1)
            return [tidy(out.reshape(1, 1) if axis is None else out if axis == 1 else out.T)]
        if name in ("cumsum", "cumprod"):
            return [tidy((np.cumsum if name == "cumsum" else np.cumprod)(v, axis=axis))]
        if name in ("cummax", "cummin"):
            out = tidy(_running(v, axis, name == "cummax"))
            return [to_logical(out) if is_logical(a) else out]
        f = {"sum": np.sum, "prod": np.prod, "mean": np.mean, "median": np.median, "any": np.any, "all": np.all}[name]
        # any leaves NaN out, as MATLAB: any(NaN) is 0, where numpy.any(nan) is True.
        v = np.where(np.isnan(v), 0.0, v) if name == "any" else v
        out = f(v, axis=axis, keepdims=axis is not None)
        out = keep(np.asarray(out, dtype=np.float64), axis)
        if name == "median" and is_logical(a):
            return [flags(out)]
        # any and all give logical arrays, as MATLAB and numpy.any.
        return [to_logical(out) if name in ("any", "all") else out]


def trapezoids(y, axis, x=None, dx=1.0):
    """The trapezoids d * (y[1:] + y[:-1]) / 2.0 of numpy.trapezoid along axis. For a complex y each part on its own,
    since d and 2.0 are real: so trapz(Inf, [1 2i 3]) is Inf + Inf i, as MATLAB, where NumPy's product with d + 0i has
    0 * Inf = NaN."""
    y = np.asarray(y)
    if x is None:
        d = dx
    elif np.ndim(x) == 1:
        d = np.diff(x).reshape([-1, 1] if axis == 0 else [1, -1])
    else:
        d = np.diff(x, axis=axis)
    s1, s2 = [slice(None)] * 2, [slice(None)] * 2
    s1[axis], s2[axis] = slice(1, None), slice(None, -1)
    with np.errstate(all="ignore"):
        total = y[tuple(s1)] + y[tuple(s2)]
        if not np.iscomplexobj(y):
            return d * total / 2.0
        out = np.empty(total.shape, dtype=np.complex128)
        out.real, out.imag = d * total.real / 2.0, d * total.imag / 2.0
    return out


def trapz_ref(y, axis, x=None, dx=1.0):
    """trapz along axis: numpy.trapezoid for a real y; for a complex one the sum of trapezoids() along axis."""
    y = np.asarray(y)
    if not np.iscomplexobj(y):
        return np.trapezoid(y, x=x, dx=dx, axis=axis)
    return np.sum(trapezoids(y, axis, x, dx), axis=axis)


def cumtrapz_ref(y, axis, x=None, dx=1.0):
    """cumtrapz along axis, as SciPy's cumulative_trapezoid(y, x, dx, axis, initial=0)
    (scipy/integrate/_quadrature.py), on NumPy: the trapezoids d * (y[1:] + y[:-1]) / 2.0 of numpy.trapezoid,
    numpy.cumsum along axis, and a 0 in front. A lane of no values stays empty."""
    y = np.asarray(y)
    if y.shape[axis] == 0:
        return y.copy()
    res = np.cumsum(trapezoids(y, axis, x, dx), axis=axis)
    zero = list(y.shape)
    zero[axis] = 1
    return np.concatenate([np.zeros(zero, dtype=res.dtype), res], axis=axis)


def mode_ref(a, axis):
    """[M, F, C] = mode(A, dim): for each lane without its NaN, numpy.unique(lane, return_index=True, return_counts=True)
    and numpy.argmax of the counts, the first, so the smallest value. return_index makes the sort stable, so of 0 and
    -0 the first in the lane stays. Each NaN is a value of its own that comes once, after the numbers, as MATLAB: a
    lane of NaN gives NaN with F = 1. No values: NaN, F = 0. axis None (mode of []) is one lane of no values. C is an
    object array: for each lane, the column of every value with the largest count, 1×0 for a lane with no values and
    0×1 for []."""
    if axis is None:
        return [NAN, np.float64(0), Cell(objects(1, 1, [np.zeros((0, 1))]))]
    lanes = a.T if axis == 0 else a
    vals, freq, ties = [], [], []
    for lane in lanes:
        x = lane[~np.isnan(lane)]
        nans = [NAN] * (lane.size - x.size)
        if x.size == 0:
            vals.append(NAN)
            freq.append(1.0 if nans else 0.0)
            ties.append(tidy(np.array(nans, dtype=np.float64).reshape(-1, 1)) if nans else np.zeros((1, 0)))
            continue
        u, _, counts = np.unique(x, return_index=True, return_counts=True)
        k = int(np.argmax(counts))
        vals.append(u[k])
        freq.append(float(counts[k]))
        tied = list(u[counts == counts.max()]) + (nans if counts.max() == 1 else [])
        ties.append(tidy(np.array(tied, dtype=np.float64).reshape(-1, 1)))
    shape = (1, -1) if axis == 0 else (-1, 1)
    return [tidy(np.array(vals, dtype=np.float64).reshape(shape)), tidy(np.array(freq, dtype=np.float64).reshape(shape)),
            Cell(objects(*((1, len(ties)) if axis == 0 else (len(ties), 1)), ties))]


def unique_ref(a, stable=False, last=False, rows=False):
    """[C, ia, ic] = unique(A, ...). Real values without rows: numpy.unique(A(:), return_index=True,
    return_inverse=True, equal_nan=False), so each NaN stays, as MATLAB. Complex values, strings and rows: a stable
    numpy.lexsort of the units (each value of A(:), or each row) on MATLAB's order of each value: NaN or <missing>
    last; complex values by numpy.abs and then numpy.angle (every zero equal); strings by their UTF-16 codes. Then
    neighbors that are equal (==, so NaN never) make one value. ia is the first place of each value, or the last with
    last; with stable, C is in the order of ia. C is a row for a row and a column otherwise, 0x0 too
    (unique([]) is 0x1, as MATLAB), and with rows the unique rows; ia and ic are columns."""
    strs = is_str(a)
    a = as2d(a)
    r, c = a.shape
    if not (strs or np.iscomplexobj(a) or rows or last):
        f = a.ravel(order="F")
        u, ia, ic = np.unique(f, return_index=True, return_inverse=True, equal_nan=False)
        ic = np.ravel(ic)
        if stable:
            order = np.argsort(ia, kind="stable")
            rank = np.empty_like(order)
            rank[order] = np.arange(order.size)
            u, ia, ic = u[order], ia[order], rank[ic]
        c = u.reshape(1, -1) if a.shape[0] == 1 else u.reshape(-1, 1)
        return [tidy(c.astype(np.float64)), tidy((ia + 1.0).reshape(-1, 1)), tidy((ic + 1.0).reshape(-1, 1))]
    # The units as rows of a table: each value of A(:) alone, or each row of A.
    units = a if rows else a.ravel(order="F").reshape(-1, 1)
    count, width = units.shape
    keys = []  # numpy.lexsort takes its most important key last
    for j in reversed(range(width)):
        col = units[:, j]
        if strs:
            miss = np.array([x is None for x in col])
            codes = [b"" if x is None else x.encode("utf-16-be", "surrogatepass") for x in col]
            # The rank of each string among the column's strings, in UTF-16 order.
            uniq = sorted(set(codes))
            keys += [np.array([uniq.index(x) for x in codes]), miss]
        elif np.iscomplexobj(units):
            bad, size, turn = _ckeys(col)
            keys += [np.where(size == 0, 0.0, turn), size, bad]
        else:
            col = col.astype(np.float64)
            nan = np.isnan(col)
            keys += [np.where(nan, 0.0, col), nan]
    order = np.lexsort(keys) if keys else np.arange(count)
    if not keys:
        order = np.arange(count)

    def equal(u, w):
        x, y = units[u], units[w]
        if strs:
            return all(p is not None and p == q for p, q in zip(x, y))
        with np.errstate(invalid="ignore"):
            return bool(np.all(x == y))
    first, final, group = [], [], np.zeros(count, dtype=int)
    for q, u in enumerate(order):
        if q == 0 or not equal(order[q - 1], u):
            first.append(u)
            final.append(u)
        final[-1] = u
        group[u] = len(first) - 1
    m = len(first)
    ranks = sorted(range(m), key=lambda g: (final if last else first)[g]) if stable else list(range(m))
    rank = np.empty(m, dtype=int)
    rank[ranks] = np.arange(m)
    chosen = [(final if last else first)[g] for g in ranks]
    if rows:
        cmat = units[chosen, :] if m else units[:0, :]
    else:
        vals = units[chosen, 0] if m else units[:0, 0]
        cmat = vals.reshape(1, -1) if r == 1 else vals.reshape(-1, 1)
    if strs:
        out = np.array(cmat, dtype=object).reshape(cmat.shape)
    elif np.iscomplexobj(cmat):
        out = narrow(cmat.astype(np.complex128))
    else:
        out = tidy(cmat.astype(np.float64))
    ia = np.array(chosen, dtype=np.float64).reshape(-1, 1) + 1
    ic = (rank[group] + 1.0).reshape(-1, 1)
    return [out, tidy(ia), tidy(ic)]


def cov_ref(X, w):
    """cov of an n×p array, one variable a column, with the steps of numpy.cov(X, rowvar=False, ddof=1 - w): the mean
    of each column (numpy.mean along axis 0), X minus it, the sum of products of each pair of columns, then the
    product by numpy.true_divide(1, fact), fact = n - 1 + w, or 0 when that is not above 0. numpy.cov sends the sums
    of products to BLAS; here, as in Alisti, each one is Dot2 (dot2)."""
    # numpy.mean adds in the order of memory, and Alisti keeps a matrix row by row: so a C-ordered array.
    X = np.ascontiguousarray(X, dtype=np.float64)
    n, p = X.shape
    with warnings.catch_warnings(), np.errstate(all="ignore"):
        warnings.simplefilter("ignore", RuntimeWarning)
        d = X - np.mean(X, axis=0)
        # One row is divided by 1, as MATLAB: cov(5) is 0, where numpy.cov gives NaN.
        fact = 1 if n == 1 else n - (1 - w)
        scale = np.true_divide(1, fact if fact > 0 else 0.0)
        c = np.array([[dot2(d[:, i], d[:, j]) for j in range(p)] for i in range(p)], dtype=np.float64).reshape(p, p)
        return tidy(c * scale)


def corrcoef_ref(X):
    """corrcoef with the steps of numpy.corrcoef(X, rowvar=False) after cov_ref: each value over the square root of
    c(i, i), then of c(j, j), clipped to [-1, 1]. One variable gives c / c, as NumPy does for a single covariance.
    Then numpy.sign of the diagonal, so it is exactly 1 (NaN stays NaN), as MATLAB's corrcoef sets it."""
    c = cov_ref(X, 0)
    with warnings.catch_warnings(), np.errstate(all="ignore"):
        warnings.simplefilter("ignore", RuntimeWarning)
        if not is_mat(c):
            return np.float64(c / c)
        sd = np.sqrt(np.diag(c))
        c = c / sd[:, None]
        c = np.clip(c / sd[None, :], -1, 1)
        np.fill_diagonal(c, np.sign(np.diag(c)))
        return tidy(c)


def ccov_ref(X, w):
    """cov of a complex X: the conjugate of numpy.cov(X, rowvar=False), as MATLAB defines it, each part of a sum by dot2."""
    X = np.ascontiguousarray(X, dtype=np.complex128)
    n, p = X.shape
    with warnings.catch_warnings(), np.errstate(all="ignore"):
        warnings.simplefilter("ignore", RuntimeWarning)
        m = np.mean(X, axis=0)
        re, im = X.real - m.real, X.imag - m.imag
        fact = 1 if n == 1 else n - (1 - w)
        scale = np.true_divide(1, fact if fact > 0 else 0.0)
        out = np.empty((p, p), dtype=np.complex128)
        for i in range(p):
            a = np.column_stack([re[:, i], im[:, i]]).reshape(-1)
            for j in range(p):
                out.real[i, j] = dot2(a, np.column_stack([re[:, j], im[:, j]]).reshape(-1)) * scale
                out.imag[i, j] = dot2(a, np.column_stack([im[:, j], -re[:, j]]).reshape(-1)) * scale
    return narrow(out)


def ccorrcoef_ref(X):
    """corrcoef of a complex X, with the steps of numpy.corrcoef on each part."""
    c = ccov_ref(X, 0)
    with np.errstate(all="ignore"):
        if X.shape[1] == 1:
            c = as2d(c)[0, 0].real
            return np.float64(c / c)
        c = as2d(c)
        sd = np.sqrt(np.diag(c).real)
        re = np.clip(c.real / sd[:, None] / sd[None, :], -1, 1)
        im = np.clip(np.imag(c) / sd[:, None] / sd[None, :], -1, 1)
        np.fill_diagonal(re, np.sign(np.diag(re)))
        np.fill_diagonal(im, 0.0)
        return narrow(pack_complex(re, im))


def tested_ref(R, X, how, alpha):
    """[P, RL, RU] of MATLAB's corrcoef: the chance of an r at least this far from 0 when there is no relation, from
    Student's t, and the interval that holds the true value with confidence 1 - alpha, from Fisher's z."""
    import numbers_ref
    import stats_ref
    _used.update(("erfinv", "log", "tcdf", "tanh"))
    r, seen = as2d(R), ~np.isnan(X)
    p = X.shape[1]
    whole = int(seen.all(axis=1).sum()) if how == "complete" else X.shape[0]
    width = -float(numbers_ref.run("erfinv", [np.float64(alpha - 1)])) * math.sqrt(2)
    out = np.zeros((3, p, p))
    with np.errstate(all="ignore"):
        for i in range(p):
            for j in range(p):
                v = np.float64(r[i, j])
                if i == j:
                    out[:, i, j] = v
                    continue
                rows = int((seen[:, i] & seen[:, j]).sum()) if how == "pairwise" else whole
                z = 0.5 * np.log((1 + v) / (1 - v))
                around = width / math.sqrt(rows - 3) if rows > 3 else math.nan
                t = v * np.sqrt((rows - 2) / (1 - v * v)) if rows > 2 else math.nan
                below = float(stats_ref.run("tcdf", [np.float64(-abs(t)), np.float64(rows - 2)], 1)[0]) if rows > 2 else math.nan
                out[:, i, j] = 2 * below, numeric_ref.tanh(z - around), numeric_ref.tanh(z + around)
    return [tidy(x) for x in out]


def related_ref(name, X, w, how):
    """cov or corrcoef after the rows with NaN are left out: 'complete' for all columns, 'pairwise' for each pair."""
    def f(Y):
        if name == "cov":
            return ccov_ref(Y, w) if np.iscomplexobj(X) else cov_ref(Y, w)
        return ccorrcoef_ref(Y) if np.iscomplexobj(X) else corrcoef_ref(Y)
    if how == "all":
        return f(X)
    if how == "complete":
        return f(X[~np.isnan(X).any(axis=1)])
    p = X.shape[1]
    out = np.zeros((p, p), dtype=np.complex128)
    for i in range(p):
        out[i, i] = as2d(f(X[~np.isnan(X[:, i])][:, [i]]))[0, 0]
        for j in range(i + 1, p):
            c = as2d(f(X[~np.isnan(X[:, [i, j]]).any(axis=1)][:, [i, j]]))
            for at, v in (((i, j), c[0, 1]), ((j, i), c[1, 0])):
                out.real[at], out.imag[at] = np.real(v), np.imag(v)
    return narrow(out) if np.any(out.imag != 0) else tidy(out.real.copy())


def outputs_of(name, count):
    """How many outputs a call can give, as in MATLAB."""
    if name in ("feval", "deal", "eval"):
        return np.inf
    if name == "zscore":
        return 3
    if name == "polyder":
        return 2 if count == 2 else 1
    if name == "residue":
        return 2 if count == 3 else 3
    if name in ("max", "min"):
        return 1 if count == 2 else 2
    if name == "size":
        return 2 if count == 1 else 1
    return {"sort": 2, "var": 2, "std": 2, "find": 3, "eig": 2, "svd": 3, "meshgrid": 2, "mode": 3,
            "unique": 3, "cellfun": np.inf, "arrayfun": np.inf, "structfun": np.inf, "histcounts": 3, "polyval": 2, "polyfit": 3, "filter": 2, "log2": 2, "corrcoef": 4, "quadgk": 2, "quad": 2, "quadl": 2, "quadv": 2, "strsplit": 2, "evalfis": 5, "plotmf": 2, "gensurf": 3, "lu": 3, "qr": 2, "chol": 2,
            "fminbnd": 4, "fminsearch": 4, "ode45": 2, "ode23": 2, "fzero": 4, "deval": 2,
            "ind2sub": np.inf, "ismember": 2, "union": 3, "intersect": 3, "setdiff": 2, "setxor": 3, "sortrows": 2,
            "step": 2, "impulse": 2, "lsim": 2, "rlocus": 2, "margin": 4, "deconv": 2, "gradient": 2, "xcorr": 2, "freqz": 2, "butter": 3,
            "ode15s": 2, "fsolve": 5, "lsqcurvefit": 5, "lsqnonneg": 6, "linprog": 4, "quadprog": 4,
            "hess": 2, "schur": 2, "sqrtm": 3, "logm": 2, "rref": 2,
            "regexp": 7, "regexpi": 7, "sscanf": 4, "split": 2,
            "strtok": 2, "str2num": 2, "orderfields": 2, "bounds": 2, "ndgrid": 2}.get(name, 1)


# ----- 'all', 'omitnan' and 'includenan' in the data functions (flagged in engine.js) -----
# The place of the dimension in the calls that take these words: sum(A, dim), var(A, w, dim) and max(A, [], dim).
FLAG_AT = {"sum": 1, "prod": 1, "mean": 1, "median": 1, "mode": 1, "any": 1, "all": 1, "cumsum": 1, "cumprod": 1,
           "cummax": 1, "cummin": 1, "var": 2, "std": 2, "max": 2, "min": 2}
NAN_WORDS = {"omitnan": "omit", "omitmissing": "omit", "includenan": "include", "includemissing": "include"}
NO_ALL = {"cumsum", "cumprod", "cummax", "cummin"}
NO_NAN = {"mode", "any", "all"}
TURNS = ("forward", "reverse")
# The options of sort, sortrows, issorted, max and min, after the dimension and the direction.
ORDERS = {"missingplacement": ("first", "last", "auto"), "comparisonmethod": ("abs", "real", "auto")}
ORDERING = {"sort", "sortrows", "issorted", "max", "min"}


def nan_places(v):
    """1.0 where v holds NaN (numpy.isnan: either part of a complex value), in the shape of v. None for a value of a
    class with no NaN: integers, text and logical values."""
    if is_typed(v):
        return tidy(np.isnan(v.v).astype(np.float64)) if v.kind == "single" else None
    if is_mat(v):
        return None if v.dtype.kind not in "fc" else tidy(np.isnan(v).astype(np.float64))
    if isinstance(v, (int, float, complex, np.number)) and not isinstance(v, bool):
        return np.float64(np.isnan(v))
    return None


def nan_filled(v, x):
    """v with x in the place of each NaN, as NumPy's _replace_nan. A complex array stays complex."""
    if is_typed(v):
        return Typed(np.where(np.isnan(v.v), np.float32(x), v.v))
    a = as2d(v)
    out = np.where(np.isnan(a), x, a)
    return out if np.iscomplexobj(a) else tidy(out)


def nan_put(v, on):
    """v with NaN where on, an array of its shape, is not 0."""
    on = as2d(on) != 0
    if is_typed(v):
        out = v.v.copy()
        out[on] = np.nan
        return Typed(out)
    out = np.array(as2d(v))
    if np.iscomplexobj(out):
        out[on] = complex(np.nan, 0.0)
        return narrow(out)
    out[on] = np.nan
    return tidy(out)


def nan_from(out, on, src):
    """out with the value of src in each place where on is true. on and src have the shape of out. For max and min
    with 'includenan': MATLAB gives the value that holds the NaN, so max([NaN + 1i, 3], [], 'includenan') is NaN + 1i."""
    if is_typed(out):
        o = out.v.copy()
        o[on] = np.nan
        return Typed(o)
    o, src = np.array(as2d(out)), np.asarray(src)
    if not np.iscomplexobj(o) and not np.iscomplexobj(src):
        o[on] = np.asarray(src, dtype=np.float64)[on]
        return tidy(o)
    o = o.astype(np.complex128)
    o[on] = src.astype(np.complex128)[on]
    return narrow(o)


def again(name, values, names, n=1, bare=False, omit=False):
    """The outputs of another call on these values."""
    return results(("call", name, *(("value", v) for v in values)), names, n, bare, omit)


def beyond(name, given, place, go):
    """A call along a dimension past the second, where an array has size 1: what the call gives down the columns of the same
    values in one row, back in the size of the array. The array is the first value, or the one before the last in
    trapz(x, y, dim). go: the call on other values."""
    q = 1 if name.endswith("trapz") and len(given) > 2 else 0
    r, c = shape(given[q])

    def sized(v, rows, cols):
        if numel(v) != rows * cols:
            raise EngineError("dims2", name)
        return again("reshape", [v, np.float64(rows), np.float64(cols)], {})[0]
    outs = go([sized(v, 1, r * c) if i == q else np.float64(1) if i == place else v for i, v in enumerate(given)])
    return [sized(v, r, c) for v in outs]


def third(d):
    """Is this value a dimension past the second?"""
    return not (is_mat(d) or is_box(d) or is_fn(d)) and whole(d, 3, np.inf)


def order_keys(v, method):
    """MATLAB's order of the values as arrays for numpy.lexsort: which ones are NaN or <missing>, and two keys for the others."""
    rank = lambda x: np.unique(x, return_inverse=True)[1].reshape(x.shape).astype(np.float64)  # noqa: E731
    if is_str(v):
        gone = np.array([s is None for s in v.reshape(-1)], dtype=bool).reshape(v.shape)
        place = {s: float(k) for k, s in enumerate(sorted({s for s in v.reshape(-1) if s is not None}))}
        return gone, np.array([place.get(s, 0.0) for s in v.reshape(-1)]).reshape(v.shape), np.zeros(v.shape)
    x = v.v if is_typed(v) else as2d(to_double(v))
    if np.iscomplexobj(x) and method != "real":
        return _ckeys(x)
    gone = np.isnan(x)
    if np.iscomplexobj(x):
        return gone, np.where(gone, 0.0, x.real), np.where(gone, 0.0, x.imag)
    if method != "abs":
        return gone, rank(np.where(gone, x.dtype.type(0), x)), np.zeros(x.shape)
    whole_numbers = x.dtype.kind in "iu"
    size = np.array([0 if g else abs(int(t)) if whole_numbers else abs(float(t)) for t, g in zip(x.reshape(-1), gone.reshape(-1))], dtype=object)
    return gone, rank(size.reshape(x.shape)) if x.size else np.zeros(x.shape), np.where(x < 0, 1.0, 0.0)


def order_of(keys, down, place):
    """The places of the values of one lane in order, by numpy.lexsort. NaN goes last upwards and first downwards, or where
    place says. Equal values keep their order."""
    gone, first, second = keys
    last = place == "last" or (place == "auto" and not down)
    way = -1.0 if down else 1.0
    return np.lexsort((np.arange(gone.size), way * second, way * first, gone if last else ~gone))


def ordered(node, names, n):
    """sort, sortrows, issorted, max and min with 'MissingPlacement' and 'ComparisonMethod', MATLAB's words for where NaN goes
    and for what is compared. The errors of the dimension and of the direction are those of the call on zeros of the same size."""
    name = node[1]
    extreme = name in ("max", "min")
    given = evaluate_all(node[2:], names)
    blank = {}
    is_text = lambda v: is_char(v) or is_str(v)  # noqa: E731

    def lower(v):
        w = word_of(v) if is_text(v) else None
        return None if w is None else w.lower()

    def option(v):
        w = lower(v)
        return next((x for x in ORDERS if w and x.startswith(w) and (not extreme or x[0] == "c")), None)

    def call(values, count=1):
        return results(("call", name, *(("value", v) for v in values)), blank, count, listed=True)

    def plain(values):
        return results(("call", name, *(("value", v) for v in values)), names, n, listed=True)
    if extreme:
        at = next((i for i, v in enumerate(given) if i and option(v)), -1)
    else:
        at = next((i for i, v in enumerate(given) if i and is_text(v)), -1)
        w = lower(given[at]) if at > 0 else None
        ways = (*helpers_ref().DIRECTIONS, "rows") if name == "issorted" else ("ascend", "descend")
        fits = [x for x in ways if w and x.startswith(w)]
        if fits:
            at += 1
            if at < len(given) and (fits == ["rows"] or len(fits) > 1):
                raise EngineError("sortedopt", name)
    if at < 1 or at >= len(given) or not option(given[at]) or (at == len(given) - 1 and not extreme):
        return plain(given)
    if extreme and at < 2:
        raise EngineError("flag", name)
    v = given[0]
    if is_cell(v):
        raise EngineError({"sort": "cellsort", "issorted": "sortedopt"}.get(name, "ordertype"), name)
    chosen = {"missingplacement": "auto", "comparisonmethod": "auto"}
    for k in range(at, len(given), 2):
        key = option(given[k])
        w = lower(given[k + 1]) if k + 1 < len(given) else None
        fits = [x for x in ORDERS.get(key, ()) if w and x.startswith(w)]
        if len(fits) != 1:
            raise EngineError("orderopt", name)
        if (is_char(v) and key[0] == "m") or (is_str(v) and key[0] == "c"):
            raise EngineError("ordertype", name)
        chosen[key] = fits[0]
    place, method = chosen["missingplacement"], chosen["comparisonmethod"]
    head = given[:at]
    pair = extreme and not (not is_fn(head[1]) and numel(head[1]) == 0)
    matters = any(method != "auto" and (method == "real") == is_complex(x) for x in given[:2 if extreme else 1])
    if place == "auto" and not matters:
        if pair and not any(is_fn(x) or is_struct(x) or is_absent(x) for x in given[:2]):
            # Of two equal zeros the first one, as MATLAB. NumPy picks either.
            return ordered_pair(name, head, "abs" if any(is_complex(x) for x in given[:2]) else "real", call)
        return plain(head[:1] if extreme and len(head) == 2 and not pair else head)
    if is_fn(v) or is_struct(v) or is_absent(v):
        return call(head, n)
    if pair:
        return ordered_pair(name, head, method, call)
    size = shape(v)
    if extreme and len(head) == 2:
        head = head[:1]
    dims = [w for w in head[2:] if not is_text(w)]
    if extreme and dims and numel(dims[0]) != 1:
        if n > 1:
            raise EngineError("outputs", name)
        near = [d for d in as2d(plain_typed(dims[0])).reshape(-1) if d < 3]
        call(head)
        along = text_value("all") if len(near) == 2 else np.float64(near[0] if near else 3)
        return ordered(("call", name, *(("value", x) for x in (v, head[1], along, *head[3:], text_value("ComparisonMethod"), text_value(method)))), names, 1)
    stand = call([np.zeros(size), *head[1:]], max(n, 2) if extreme else 1 if name == "issorted" else 2)
    keys = order_keys(v, method)
    lane = lambda axis, l: [np.take(k, l, axis=1 - axis) for k in keys]  # noqa: E731
    texts = [lower(w) for w in head[1:] if is_text(w)]
    if extreme:
        every = any(w.startswith("a") for w in texts)
        axis = 0 if every else int(as2d(plain_typed(dims[0]))[0, 0]) - 1 if dims else _first_dim(np.zeros(size)) - 1
        where = as2d(stand[1]).copy()
        lanes = [[np.reshape(k, -1, order="F") for k in keys]] if every else [lane(axis, l) for l in range(size[1 - axis])] if axis < 2 else []
        for l, (gone, first, second) in enumerate(lanes):
            if not gone.size:
                break
            good = [k for k in range(gone.size) if not gone[k]]
            best = (max if name == "max" else min)([(first[k], second[k]) for k in good]) if good else None
            k = next((k for k in good if (first[k], second[k]) == best), 0)
            if gone.any() and any(w.startswith("i") for w in texts):
                k = int(np.argmax(gone))
            where.reshape(-1)[l] = k + 1

        def pick(m):
            if not where.size:
                return m.reshape(-1)[:0].reshape(where.shape)
            if every:
                return m.reshape(-1, order="F")[where.astype(int) - 1]
            return m if axis > 1 else np.take_along_axis(m, where.astype(int) - 1, axis=axis)
        best = sets_ref().moved(to_double(v) if is_char(v) else v, pick)
        return [narrow(best) if is_complex(best) else best, tidy(where)]
    word = texts[0] if texts else "ascend"
    if name == "issorted":
        if not numel(v):
            return stand
        strict, base = word.startswith("s"), word.removeprefix("strict")
        ways = ("ascend", "descend") if "monotonic".startswith(base) else ("descend",) if "descend".startswith(base) else ("ascend",)
        d = head[1] if len(head) > 1 and not is_text(head[1]) else None
        axis = (_first_dim(np.zeros(size)) if d is None else int(as2d(plain_typed(d))[0, 0])) - 1
        if axis > 1:
            return stand

        def fits_way(way, l):
            gone, first, second = lane(axis, l)
            steps = np.arange(gone.size)
            if strict and (gone.any() or len(set(zip(first, second))) < gone.size):
                return False
            return np.array_equal(order_of((gone, first, second), way == "descend", place), steps)
        return [np.array([[any(all(fits_way(way, l) for l in range(size[1 - axis])) for way in ways)]])]
    down = bool(word) and "descend".startswith(word)
    if name == "sort":
        d = head[1] if len(head) > 1 and not is_text(head[1]) else None
        axis = (_first_dim(np.zeros(size)) if d is None else int(as2d(plain_typed(d))[0, 0])) - 1
        if axis > 1:
            return [v, stand[1]]
        places = np.zeros(size, dtype=np.int64)
        for l in range(size[1 - axis]):
            at_ = order_of(lane(axis, l), down, place)
            if axis:
                places[l, :] = at_
            else:
                places[:, l] = at_
        return [sets_ref().moved(v, lambda m: np.take_along_axis(m, places, axis=axis)), tidy(places + 1.0)]
    cols = as2d(plain_typed(head[1])).reshape(-1) if len(head) > 1 and not is_text(head[1]) else np.arange(1.0, size[1] + 1)
    every = [np.arange(size[0])]
    for j in reversed(cols):
        gone, first, second = lane(0, int(abs(j)) - 1)
        turn = down or j < 0
        last = place == "last" or (place == "auto" and not turn)
        every += [(-1.0 if turn else 1.0) * second, (-1.0 if turn else 1.0) * first, gone if last else ~gone]
    rows = np.lexsort(every)
    return [sets_ref().moved(v, lambda m: m[rows]), tidy(rows.reshape(-1, 1) + 1.0)]


def ordered_pair(name, head, method, call):
    """max(x, y) and min(x, y) with 'ComparisonMethod': value by value, the one that MATLAB's order puts last or first."""
    out = call(head)[0]
    # Both in the class of the result.
    a, b = (types_ref().convert(v, out.kind) if is_typed(out) else v for v in head[:2])
    include = any(word_of(w).lower().startswith("i") for w in head[2:])
    lists = [list(v.v.reshape(-1)) if is_typed(v) else list(as2d(to_double(v)).reshape(-1)) for v in (a, b)]
    if any(is_typed(v) for v in (a, b)):
        lists = [[int(t) if isinstance(t, np.integer) else float(t) for t in x] for x in lists]
        gone = [[t != t for t in x] for x in lists]
        keys = [[(abs(t), t < 0) if method == "abs" else (t, False) for t in x] for x in lists]
    elif is_complex(a) or is_complex(b):
        gone, keys = [], []
        for x in lists:
            z = np.array(x, dtype=np.complex128)
            bad, size, turn = _ckeys(z)
            gone.append(list(bad))
            keys.append(list(zip(z.real, z.imag)) if method == "real" else list(zip(size, turn)))
    else:
        gone = [[bool(np.isnan(t)) for t in x] for x in lists]
        keys = [[(abs(t), t < 0) if method == "abs" else (t, False) for t in x] for x in lists]
    # A NaN beside integers is left out too.
    for k, v in enumerate(head[:2]):
        if is_typed(out) and not is_typed(v):
            gone[k] = [g or bool(np.isnan(t)) for g, t in zip(gone[k], as2d(to_double(v)).reshape(-1))]
    i, j = np.broadcast_arrays(*(np.arange(len(x)).reshape(shape(v)) for x, v in zip(lists, (a, b))))

    def one(p, q):
        x, y = lists[0][p], lists[1][q]
        if gone[0][p] or gone[1][q]:
            first = gone[0][p] if include else not gone[0][p] or gone[1][q]
            return x if first else y
        k, m = keys[0][p], keys[1][q]
        return x if (k >= m if name == "max" else k <= m) else y
    picked = [one(p, q) for p, q in zip(i.reshape(-1), j.reshape(-1))]
    if is_typed(out):
        return [Typed(np.array(picked, dtype=out.v.dtype).reshape(out.v.shape))]
    if is_logical(out):
        return [to_logical(np.array(picked, dtype=np.float64).reshape(i.shape))]
    return [narrow(np.array(picked).reshape(i.shape)) if any(np.iscomplexobj(t) for t in picked) else tidy(np.array(picked, dtype=np.float64).reshape(i.shape))]


def flagged(node, names, n):
    """A call of a data function with more than one value: MATLAB's words are read, and the function is called without
    them. 'all', or the vector [1 2], runs it along the column A(:). 'omitnan' follows numpy.nansum, numpy.nanprod,
    numpy.nanmean and numpy.nanvar, and numpy.median of what is not NaN. 'includenan' in max, min, cummax and cummin
    gives NaN for a lane with NaN, as numpy.max does. The steps are those of flagged in engine.js."""
    name = node[1]
    place = FLAG_AT[name]
    extreme = name in ("max", "min")
    given = evaluate_all(node[2:], names)
    blank = {}

    def call(f, vals, count=1, omit=False):
        return results(("call", f, *(("value", v) for v in vals)), blank, count, bare=True, omit=omit)

    def bad():
        raise EngineError("flag", name)
    is_text = lambda v: is_char(v) or is_str(v)  # noqa: E731

    reduces = name in ("sum", "prod")

    def word_in(v):
        """The first letters of a word are enough, as MATLAB, when they fit one meaning: 'a' is 'all', 'o' is 'omitnan'."""
        w = (v.reshape(-1)[0] if v.size == 1 else None) if is_str(v) else text_of(v) if v.shape[0] == 1 else None
        if not w:
            return None
        w = w.lower()
        fits = [x for x in ("all", *NAN_WORDS, *(("default", "double", "native") if reduces else ()), *(TURNS if name in NO_ALL else ())) if x.startswith(w)]
        return fits[0] if len({NAN_WORDS.get(x, x) for x in fits}) == 1 else w

    def dim_list(v):
        """MATLAB's vecdim: whole numbers from 1 up, each one once, or none in a 1x0. None for any other value."""
        if not (is_mat(v) and v.dtype == np.float64 and 1 in v.shape):
            return None
        d = list(v.reshape(-1))
        return d if all(whole(x, 1, np.inf) for x in d) and len(set(d)) == len(d) else None
    t = next((i for i, v in enumerate(given) if i > 0 and is_text(v)), len(given))
    head = given[:t]
    whole_ = False
    if len(head) == place + 1:
        d = head[place]
        if name == "mode" and is_logical(d):
            raise EngineError("dim", name)
        if is_typed(d) or (is_logical(d) and d.size == 1):
            d = to_double(d)
        dims = None if name in NO_ALL else dim_list(d)
        head = [*head[:place], d]
        if dims is not None:
            # An array has two dimensions here. The others have size 1, and nothing changes along them.
            near = [x for x in dims if x < 3]
            whole_ = len(near) == 2
            if extreme and n > 1 and len(dims) != 1:
                raise EngineError("outputs", name)
            head = head[:place] if whole_ else [*head[:place], near[0] if near else np.float64(3)]
        elif reduces and is_mat(d) and not d.size:
            head = head[:place]
        if len(head) > place and third(head[place]):
            return beyond(name, [*head, *given[t:]], place, lambda vals: again(name, vals, blank, n))
    if name in ("var", "std") and len(head) > 1 and is_logical(head[1]) and numel(head[1]) > 1:
        raise EngineError("weights", name)
    if t == len(given) and not whole_:
        return call(name, head, n)
    kept, nan, turn = [], None, None
    for k, v in enumerate(given[t:]):
        if not is_text(v):
            bad()
        w = word_in(v)
        if w == "all":
            if k > 0 or whole_ or name in NO_ALL or t != place:
                bad()
            whole_ = True
        elif w in NAN_WORDS:
            if nan is not None or name in NO_NAN or (extreme and len(head) < 2):
                bad()
            nan = NAN_WORDS[w]
        elif w in TURNS and name in NO_ALL:
            if turn is not None:
                bad()
            turn = w
        elif reduces:
            kept.append(text_value(w) if w else v)
        else:
            bad()
    if turn is not None:
        # From the last value to the first: numpy.flip before and after.
        words = [] if nan is None else [text_value("omitnan" if nan == "omit" else "includenan")]
        a = head[0]
        if turn == "reverse" and not (is_str(a) or is_char(a) or is_cell(a) or is_fn(a) or is_struct(a) or is_absent(a)):
            axis = head[1] if len(head) > 1 else _first_dim(a.v if is_typed(a) else a)
            if not is_mat(axis) and not is_box(axis) and axis in (1, 2):
                flip = lambda v: sets_ref().moved(v, lambda m: np.flip(m, axis=int(axis) - 1))  # noqa: E731
                return [flip(v) for v in again(name, [flip(a), np.float64(axis), *words], blank, n)]
        return again(name, [*head, *words], blank, n)
    empty = lambda v: not is_fn(v) and numel(v) == 0  # noqa: E731
    if whole_ and extreme and not (len(head) > 1 and empty(head[1])):
        bad()
    if whole_ and name in ("var", "std") and len(head) > 1 and numel(head[1]) and not (numel(head[1]) == 1 and to_double(head[1]) in (0, 1)):
        raise EngineError("weights", name)
    vals = list(head)
    if whole_:
        a = head[0]
        array = (is_mat(a) and not is_str(a)) or is_typed(a) or (isinstance(a, (int, float, complex, np.number)) and not isinstance(a, bool))
        vals = [call("reshape", [a, np.float64(numel(a)), np.float64(1)])[0] if array else a, *head[1:], np.float64(1)]
        if array and extreme and numel(a) == 0:
            if n > 2:
                raise EngineError("outputs", name)
            r, c = shape(a)
            size = (0, 0) if r == 0 and c == 0 else (0, 1) if r == 0 else (1, 0)
            return [call("reshape", [call(name, vals)[0], np.float64(size[0]), np.float64(size[1])])[0], np.zeros(size)]
    elif nan is not None and extreme and len(vals) == 2 and empty(vals[1]):
        vals = [*vals, np.float64(_first_dim(vals[0]) if not is_typed(vals[0]) else _first_dim(vals[0].v))]
    full = [*vals, *kept]
    if nan is None:
        return call(name, full, n)
    a = vals[0]
    places = nan_places(a)
    dim_or = lambda d: _dim(name, plain_typed(d))  # noqa: E731
    if nan == "omit":
        if places is None or extreme or name in ("cummax", "cummin"):
            return call(name, full, n)
        if name in ("sum", "cumsum", "prod", "cumprod"):
            return call(name, [nan_filled(a, 0.0 if name.endswith("sum") else 1.0), *full[1:]], n)
        if name == "mean" and len(vals) < 3 and n < 2:
            if len(vals) > 1:
                dim_or(vals[1])
            total = call("sum", [nan_filled(a, 0.0), *vals[1:]])[0]
            count = call("sum", [tidy(1.0 - as2d(places)), *vals[1:]])[0]
            return [evaluate(("./", ("value", total), ("value", count)), blank)]
        return call(name, full, n, omit=name in ("median", "var", "std"))
    some = lambda v: v is not None and bool(np.any(as2d(v) != 0))  # noqa: E731
    if name in ("cummax", "cummin"):
        out = call(name, full, n)
        if not some(places):
            return out
        return [nan_put(out[0], call("cumsum", [places, *vals[1:]])[0])]
    if extreme and len(vals) == 2:
        out = call(name, full, n)
        other = nan_places(vals[1])
        if not some(places) and not some(other):
            return out
        if nan_places(out[0]) is None:
            raise EngineError("typed", name)
        # Where either value is NaN, that value, and the one of the first when both are.
        size_ = (out[0].v if is_typed(out[0]) else as2d(out[0])).shape
        wide = lambda v, p: (np.broadcast_to(as2d(p) != 0, size_),  # noqa: E731
                             np.broadcast_to(np.asarray(v.v if is_typed(v) else as2d(v), dtype=np.complex128), size_))
        pairs = [wide(v, p) for v, p in ((vals[0], places), (vals[1], other)) if some(p)]
        on, src = pairs[-1]
        for on_k, src_k in reversed(pairs[:-1]):
            on, src = on | on_k, np.where(on_k, src_k, src)
        src = src if any(not is_typed(v) and np.iscomplexobj(as2d(v)) for v in vals[:2]) else src.real
        return [nan_from(out[0], on, src)]
    if extreme:
        out = call(name, full, max(n, 2))
        if not some(places):
            return out
        axis = dim_or(vals[2]) - 1
        mask = as2d(places) != 0
        on = mask.any(axis=axis, keepdims=True)
        first = np.argmax(mask, axis=axis, keepdims=True) + 1.0
        lanes = a.v if is_typed(a) else as2d(a)
        held = np.take_along_axis(lanes, np.argmax(mask, axis=axis, keepdims=True), axis=axis)
        return [nan_from(out[0], on, held), tidy(np.where(on, first, as2d(out[1])))]
    return call(name, full, n)


def results(node, names, n, bare=False, omit=False, listed=False):
    """The first n outputs of a call node."""
    name, args = node[1], node[2:]
    if name in names:
        reads(names, name)
        if is_fn(names[name]):
            return call_fn(names[name], evaluate_all(args, names), names, n)
        if n > 1:
            raise EngineError("outputs", name)
        return [index(name, names[name], args, names)]
    if user_fn(names, name):
        outs = scope_of(names)["invoke"](name, evaluate_all(args, names), n, names)
        if not outs:
            raise EngineError("noval", name)
        return outs
    if name in scope_of(names).get("missing", ()):
        raise EngineError("fewargs", name)
    if not known(name):
        raise EngineError("notfn", name)
    if name in INEXACT or name in ANGLES:
        _used.add(name)
    if name == "colormap" and not args and n < 2:
        return [map_now(names)]
    if name in HANDLES:
        outs = handles_ref().call(node, names)
        if not outs:
            raise EngineError("noval", name)
        if n > 1:
            raise EngineError("outputs", name)
        return outs
    if name == "rng":
        if n > 1:
            raise EngineError("outputs", name)
        return [rng(node, names, True)]
    axes = told(node, names, n)
    if axes is not None:
        return axes
    if name == "colormap" or name in handles_ref().GIVES:
        if n > (2 if name in ("contour", "contourf") else 1):
            raise EngineError("outputs", name)
        if name == "colormap":
            return [handles_ref().map_given(node, names)]
        outs = handles_ref().given_by(node, names)
        if len(outs) < n:
            raise EngineError("surfsize", name)
        return outs[:max(n, 1)]
    if name in STATEMENTS:
        raise EngineError("noval", name)
    if name in ("int64", "uint64") and len(args) == 1 and n < 2:
        exact = types_ref().typed_whole(name, args[0])
        if exact is not None:
            return [exact]
    if name in ORDERING and not bare and not listed and len(args) > 1:
        return ordered(node, names, n)[:n]
    if name in FLAG_AT and not bare and len(args) > 1:
        return flagged(node, names, n)
    if name in DIM_AT and not bare and len(args) > 1:
        given = evaluate_all(args, names)
        place = len(given) - 1 if DIM_AT[name] < 0 else DIM_AT[name]
        go = lambda vals: again(name, vals, names, n, bare=True)  # noqa: E731
        far = place and place < len(given) and third(plain_typed(given[place]))
        return beyond(name, given, place, go) if far else go(given)
    values, outs = arguments_of(node, names, n, bare, omit)
    if outs is not None:
        return outs[:n]
    if n > outputs_of(name, len(values)):
        raise EngineError("outputs", name)
    if name in TEXT_FNS:
        return [text(name, values)]
    if name in LOGIC_FNS:
        return [logic_call(name, values)]
    if name in NUMERIC:
        return numeric_call(name, values, names, n)
    if name in ARRAY:
        return array_call(name, values)[:n]
    if name in BITS:
        return [bits_call(name, values)]
    if name in CELLS:
        return cell_call(name, values, names, n)
    if name in STRINGS:
        return string_call(name, values)[:n]
    if name in FUZZY:
        return fuzzy_ref().run(name, values, n)[:n]
    if name in NUMBERS:
        import numbers_ref
        return [numbers_ref.run(name, values)]
    if name in SOLVE:
        import solve_ref
        return solve_ref.run(name, [plain(v) for v in values], n, lambda f, vals: call_fn(f, vals, names, 1)[0])[:n]
    if name in PATTERN:
        import pattern_ref
        return pattern_ref.run(name, [plain(v) for v in values], n)[:n]
    if name in OPTIM:
        import optim_ref
        return optim_ref.run(name, [plain(v) for v in values], n, lambda f, vals: call_fn(f, vals, names, 1)[0])[:n]
    if name in SCHUR:
        import schur_ref
        try:
            return schur_ref.run(name, [plain(v) for v in values], n)[:n]
        except schur_ref.SchurError as e:
            raise EngineError(e.code, name) from None
    if name in INTERP:
        import interp_ref
        return interp_ref.run(name, values)[:n]
    if name in STATS:
        import stats_ref
        return stats_ref.run(name, values, n)[:n]
    if name in SIGNAL:
        import signal_ref
        return signal_ref.run(name, values, n)[:n]
    if name in CONTROL:
        return named(name, control_ref().run, name, values, n)[:n]
    if name in LANGUAGE:
        return language_ref().run(name, values, n, names)[:n]
    if name in HELPERS:
        import helpers_ref
        return helpers_ref.run(name, values, n, names)[:n]
    if name in SETS:
        import sets_ref
        return sets_ref.run(name, values, n, names, lambda f, vals: call_fn(f, vals, names, 1)[0])[:n]
    if name in COMPLEX_FNS:
        return [complex_call(name, values)]
    if name in DATA:
        out = data(name, values, omit, n)
        return out[1:1 + n] if name == "find" and n > 1 else out[:n]
    if name == "size" and n > 1:
        return [np.float64(s) for s in shape(values[0])][:n]
    return [call(name, values, names)]


def _lane_dot(x, y):
    """dot of two lanes by Dot2, as the matrix product: complex values as conj(x) .* y, re = sum(xr yr + xi yi) and
    im = sum(xr yi - xi yr), each part one Dot2 over interleaved values, as engine.js."""
    if np.iscomplexobj(x) or np.iscomplexobj(y):
        x, y = np.asarray(x, dtype=np.complex128), np.asarray(y, dtype=np.complex128)
        xs = [p for z in x for p in (z.real, z.imag)]
        re = dot2(xs, [p for z in y for p in (z.real, z.imag)])
        im = dot2(xs, [p for z in y for p in (z.imag, -z.real)])
        return pack_complex(re, im)
    return dot2(x, y)


def _ramp(j, n):
    """min(j / n, 1) from 0, or 1 when n is 0."""
    return np.clip(j / n, 0, 1) if n else np.ones(j.size)


def _gray(m):
    return np.repeat((np.arange(m) / max(m - 1, 1))[:, None], 3, axis=1)


def _hot(m):
    """Red goes up over the first floor(3 m / 8) rows, green over the next ones, and blue over the rest."""
    n, j = 3 * m // 8, np.arange(1, m + 1, dtype=np.float64)
    return np.stack([_ramp(j, n), _ramp(j - n, n), _ramp(j - 2 * n, m - 2 * n)], axis=1)


def _cool(m):
    red = np.arange(m) / max(m - 1, 1)
    return np.stack([red, 1 - red, np.ones(m)], axis=1)


def _jet(m):
    """The same trapezoid in each channel, built as an array and put at three places: up over n rows, n - 1 rows at 1, and
    down over n rows. Parts past the ends are cut."""
    n = -(-m // 4)
    shape_ = np.concatenate([np.arange(1, n + 1) / max(n, 1), np.ones(max(n - 1, 0)), np.arange(n, 0, -1) / max(n, 1)])
    green = -(-n // 2) - (m % 4 == 1)
    out = np.zeros((m, 3))
    for k, first in enumerate((green + n, green, green - n)):
        for i, v in enumerate(shape_, first):
            if 0 <= i < m:
                out[i, k] = v
    return out


MAPS = {"gray": _gray, "hot": _hot, "jet": _jet, "cool": _cool}


def array_call(name, values):
    """fliplr, flipud, circshift, horzcat, vertcat, meshgrid, logspace, dot, cross, kron and trace, with NumPy, in the
    order of the checks of engine.js."""
    if name in MAPS:
        # A letter counts as its code, as MATLAB.
        m = to_double(values[0]) if values and not is_cell(values[0]) and not is_struct(values[0]) else np.float64(np.nan if values else 256)
        if is_mat(m) or not whole(m, 0, 100000):
            raise EngineError("integer", name)
        return [tidy(MAPS[name](int(m)))]
    a = values[0]
    b = values[1] if len(values) > 1 else None
    r, c = shape(a)
    if name in ("fliplr", "flipud"):
        turn = np.fliplr if name == "fliplr" else np.flipud
        if is_box(a):
            return [_box(a, r, c, list(turn(a.v).reshape(-1)))]
        return [tidy(packed(turn(a), a)) if is_mat(a) else a]
    if name == "circshift":
        if is_complex(b):
            raise EngineError("shift", name)
        if len(values) == 3:
            if is_mat(b) or not integer(b):
                raise EngineError("shift", name)
            if third(values[2]):
                return [a]
            dim = _dim(name, values[2])
            shifts = (b, 0) if dim == 1 else (0, b)
        elif is_mat(b):
            # Shifts after the second move nothing.
            if b.size < 2 or not is_vector(b) or not all(integer(x) for x in b.reshape(-1)):
                raise EngineError("shift", name)
            shifts = tuple(b.reshape(-1)[:2])
        else:
            if not integer(b):
                raise EngineError("shift", name)
            shifts = (b, 0) if r != 1 else (0, b)
        if not is_mat(a) and not is_box(a):
            return [a]
        out = a.v if is_box(a) else a
        for axis, k in enumerate(shifts):
            if (r, c)[axis]:
                out = np.roll(out, int(k), axis=axis)
        if is_box(a):
            return [_box(a, r, c, list(out.reshape(-1)))]
        return [tidy(packed(out, a))]
    if name == "cat":
        # cat(dim, A, B, ...): dim 1 is [A; B] and dim 2 is [A, B].
        if is_mat(a) or is_box(a) or a not in (1, 2):
            raise EngineError("catdim", name)
        rest = values[1:]
        if not rest:
            return [np.zeros((0, 0))]
        # Brackets leave out every empty value. cat leaves out only [], and the other size of the rest must agree.
        if all(is_typed(v) or (is_mat(v) and not is_str(v)) or isinstance(v, (int, float, complex, np.number)) for v in rest):
            sizes = [shape(v)[1 if a == 1 else 0] for v in rest if shape(v) != (0, 0)]
            if any(s != sizes[0] for s in sizes):
                raise EngineError("concat")
        return [join_values([[v] for v in rest] if a == 1 else [rest])]
    if name == "horzcat":
        return [join_values([values])]
    if name == "vertcat":
        return [join_values([[v] for v in values])]
    if name == "meshgrid":
        # A matrix gives its values down the columns, as MATLAB.
        y = b if len(values) > 1 else a
        if numel(a) * numel(y) > MAX:
            raise EngineError("big")
        x_grid, y_grid = np.meshgrid(as2d(a).reshape(-1, order="F"), as2d(y).reshape(-1, order="F"))
        return [tidy(np.ascontiguousarray(x_grid)), tidy(np.ascontiguousarray(y_grid))]
    if name == "logspace":
        if is_mat(a) or is_mat(b):
            raise EngineError("scalar", name)
        n = point_count(values[2] if len(values) > 2 else np.float64(50), name)
        if n is None:
            return [np.float64(np.nan)]
        top = np.log10(np.pi) if b == np.pi else b
        with np.errstate(all="ignore"):
            # numpy.logspace is numpy.power(10, numpy.linspace(...)): here with the power of arithmetic.js.
            return [tidy(numeric_ref.powers(10.0, linspace_ref(a, top, int(n))).reshape(1, -1))]
    if name in ("diag", "triu", "tril"):
        k = plain(values[1]) if len(values) > 1 else np.float64(0)
        if is_mat(k) or is_complex(k) or not (integer(k) or (name != "diag" and np.isinf(k))):
            raise EngineError("integer", name)
        m = as2d(to_double(a))
        # A k past every corner gives the same as one just past it, and keeps NumPy from huge ranges. diag of a vector
        # takes k as it is: it sets the size.
        whole_k = k
        k = int(max(min(k, r + c + 1), -(r + c + 1)))
        if name == "diag":
            if m.shape == (0, 0):
                out = m.copy()
            elif r == 1 or c == 1:
                if (m.size + abs(whole_k)) ** 2 > MAX:
                    raise EngineError("big")
                out = np.diag(m.ravel(), int(whole_k))
            else:
                out = np.diag(m, k).reshape(-1, 1).copy()
        else:
            out = (np.triu if name == "triu" else np.tril)(m, k)
        return [narrow(out) if np.iscomplexobj(out) else to_char(out) if is_char(a) else to_logical(out) if is_logical(a)
                else tidy(out.astype(np.float64))]
    if name == "trace":
        if r != c:
            raise EngineError("square", name)
        t = np.trace(as2d(a))
        return [narrow(as2d(t)) if np.iscomplexobj(t) else tidy(np.float64(t))]
    if name == "kron":
        p, q = shape(b)
        if r * p * c * q > MAX:
            raise EngineError("big")
        with np.errstate(all="ignore"):
            out = np.kron(as2d(a), as2d(b))
            if np.iscomplexobj(out):
                # Each value is one product: with a part that is not finite it follows MATLAB's rule (numeric_ref.lined).
                x = as2d(a).astype(np.complex128).repeat(p, axis=0).repeat(q, axis=1)
                y = np.tile(as2d(b).astype(np.complex128), (r, c))
                out = numeric_ref.lined("mul", x, y, out)
        return [narrow(out) if np.iscomplexobj(out) else tidy(out)]
    # dot and cross.
    dim = None
    if name == "dot" and len(values) < 3 and is_vector(a) and is_vector(b) and (is_mat(a) or is_mat(b)):
        if numel(a) != numel(b):
            raise EngineError("samesize", name)
    else:
        if name == "cross" and len(values) < 3 and numel(a) == numel(b) == 3 and is_vector(a) and is_vector(b) and shape(a) != shape(b):
            # A row and a column of 3 values each: a row, as MATLAB.
            return array_call(name, [as2d(v).reshape(1, 3) for v in (a, b)])
        if shape(a) != shape(b):
            raise EngineError("samesize", name)
        if len(values) > 2:
            # A dimension above 2 has one place in every array here, so each value of dot is a product.
            dim = 3 if name == "dot" and third(values[2]) else _dim(name, values[2])
    x, y = as2d(a), as2d(b)
    if name == "cross":
        if dim is None:
            dim = (1 if r == 3 else 2) if is_vector(a) and numel(a) == 3 else 1 if r == 3 else 2 if c == 3 else 0
        if (r if dim == 1 else c) != 3:
            raise EngineError("cross3", name)
        with np.errstate(all="ignore"):
            out = np.cross(x, y, axis=dim - 1)
        return [narrow(out) if np.iscomplexobj(out) else tidy(np.ascontiguousarray(out))]
    if dim is None and is_vector(a):
        lanes, out_shape = [(x.reshape(-1), y.reshape(-1))], (1, 1)
    elif dim is None and r == 0 and c == 0:
        lanes, out_shape = [([], [])], (1, 1)
    elif dim == 3:
        lanes, out_shape = [([p], [q]) for p, q in zip(x.reshape(-1), y.reshape(-1))], x.shape
    else:
        d = dim or _first_dim(a)
        if d == 1:
            lanes, out_shape = [(x[:, j], y[:, j]) for j in range(c)], (1, c)
        else:
            lanes, out_shape = [(x[i, :], y[i, :]) for i in range(r)], (r, 1)
    complex_ = is_complex(a) or is_complex(b)
    with np.errstate(all="ignore"):
        parts = [_lane_dot(np.asarray(p, dtype=np.complex128 if complex_ else np.float64),
                           np.asarray(q, dtype=np.complex128 if complex_ else np.float64)) for p, q in lanes]
    if complex_:
        return [narrow(np.array(parts, dtype=np.complex128).reshape(out_shape))]
    return [tidy(np.array(parts, dtype=np.float64).reshape(out_shape))]


def bits_call(name, values):
    """bitand, bitor, bitxor and bitshift on NumPy uint64, value by value with broadcasting; dec2bin and dec2hex by
    numpy.binary_repr and numpy.base_repr, one row for each value in column order, padded with 0 to the widest;
    bin2dec and hex2dec by Python's int(text, base), rounded once to a double."""
    top = 2 ** 53 - 1

    def ok(v):
        return all(math.isfinite(x) and float(x).is_integer() and 0 <= x <= top for x in np.asarray(as2d(v), dtype=np.float64).reshape(-1))
    if name in ("bin2dec", "hex2dec"):
        base = 2 if name == "bin2dec" else 16
        v = values[0]
        if base == 16 and is_mat(v) and not is_complex(v) and not v.size:
            return np.zeros((0, 0))  # hex2dec([]) is [], as MATLAB
        if is_cell(v):
            # A cell array of texts gives a column.
            v = texts_of(name, v).reshape(-1, 1, order="F")
        if is_str(v):
            if any(t is None for t in v.reshape(-1)):
                raise EngineError("missing", name)
            if v.size == 1 and not v[0, 0]:
                return np.zeros((0, 0))
            items, shp = list(v.reshape(-1)), v.shape
        elif is_char(v):
            items = ["".join(ch or "\0" for ch in row) for row in v]
            shp = (v.shape[0], 1) if v.shape[0] else (0, 0)
        else:
            raise EngineError("needtext", name)
        digits = re.compile("[01]{1,64}" if base == 2 else "[0-9A-Fa-f]{1,16}")
        out = []
        for t in items:
            t = t.replace(" ", "")
            if not digits.fullmatch(t):
                raise EngineError("bindigits" if base == 2 else "hexdigits", name)
            out.append(float(int(t, base)))
        return tidy(np.array(out, dtype=np.float64).reshape(shp))
    if name in ("dec2bin", "dec2hex"):
        d = values[0]
        # dec2bin rounds down, and dec2hex asks for whole numbers. A count that is not whole is rounded down too.
        count = values[1] if len(values) > 1 else np.float64(0)
        count = count if is_mat(count) else np.floor(count)
        if is_mat(count) or not whole(count, 0, 1000):
            raise EngineError("integer", name)
        vals = as2d(d).flatten(order="F")
        if is_complex(d) or not np.all(np.isfinite(vals)):
            raise EngineError("baseint", name)
        vals = np.floor(vals) if name == "dec2bin" else vals
        if not all(integer(x) and x >= -2.0 ** 63 for x in vals):
            raise EngineError("baseint", name)
        vals = [int(x) for x in vals]
        if not vals:
            return np.zeros((0, 0), dtype="<U1")
        # With a negative number, every one takes the bits of the smallest signed integer class that holds it.
        low = min(vals)
        bits = next(k for k in (8, 16, 32, 64) if low >= -2 ** (k - 1)) if low < 0 else 0
        plus = [x if x >= 0 else x + 2 ** bits for x in vals]
        texts = [format(x, "b" if name == "dec2bin" else "X").rjust(bits if name == "dec2bin" else bits // 4, "0") for x in plus]
        assert all(x > 2 ** 63 - 1 or t.lstrip("0") == (np.binary_repr(x) if name == "dec2bin" else np.base_repr(x, 16)).lstrip("0")
                   for t, x in zip(texts, plus)), name
        width = max([int(count)] + [len(t) for t in texts])
        if len(vals) * width > MAX:
            raise EngineError("big")
        fill = "1" if name == "dec2bin" else "F"
        return text_rows([t.rjust(width, fill if x < 0 else "0") for t, x in zip(texts, vals)], width)
    a, b = values
    if not ok(a):
        raise EngineError("bitint", name)
    if name == "bitshift":
        if not all(math.isfinite(x) and float(x).is_integer() for x in np.asarray(as2d(b), dtype=np.float64).reshape(-1)):
            raise EngineError("integer", name)
    elif not ok(b):
        raise EngineError("bitint", name)
    broadcast(a, b)
    x = np.asarray(a, dtype=np.float64).astype(np.uint64)
    if name == "bitshift":
        k = np.asarray(b, dtype=np.float64)
        def shift(xv, kv):
            if kv >= 64 or kv <= -64:
                return 0.0
            xv = int(xv)
            return float((xv << int(kv)) & (2 ** 64 - 1) if kv >= 0 else xv >> int(-kv))
        out = np.vectorize(shift, otypes=[np.float64])(x, k)
        # The same shifts by NumPy's uint64 operators, for shifts below 64, where C defines them.
        small = np.abs(k) < 64
        if np.any(small):
            kk = np.where(small, np.abs(k), 0).astype(np.uint64)
            with np.errstate(all="ignore"):
                by_numpy = np.where(k >= 0, np.left_shift(x, kk), np.right_shift(x, kk)).astype(np.float64)
            assert np.array_equal(np.where(small, by_numpy, out), out), "bitshift: Python int and NumPy uint64 differ"
    else:
        y = np.asarray(b, dtype=np.float64).astype(np.uint64)
        out = {"bitand": np.bitwise_and, "bitor": np.bitwise_or, "bitxor": np.bitwise_xor}[name](x, y).astype(np.float64)
    return tidy(out) if is_mat(a) or is_mat(b) else np.float64(out)


def upper_side(x, y):
    """The bases x of x ^ y: a negative real one takes the upper side of the cut, whatever the sign of its zero
    imaginary part, unless the power is whole."""
    cut = (x.imag == 0) & (x.real < 0) & ~((y.imag == 0) & (y.real == np.floor(y.real)))
    x = np.broadcast_to(x, cut.shape)
    return pack_complex(x.real, np.where(cut, 0.0, x.imag))


def cpower_ref(x, y):
    """numpy.power on complex128, but z^0 is NaN + NaNi when a part of z is NaN, as MATLAB: NumPy gives 1."""
    return np.where((y == 0) & np.isnan(x), complex(np.nan, np.nan), np.power(x, y))


def angle_ref(z):
    """numpy.angle, and 0 for a zero whatever the signs of its parts, as MATLAB's angle."""
    z = np.asarray(z)
    return np.where(z == 0, 0.0, np.angle(z))


def abs_ref(z):
    """numpy.abs of complex values, and NaN where a part is NaN, as MATLAB: C's hypot gives inf beside an infinite
    part."""
    with np.errstate(all="ignore"):
        return np.where(np.isnan(z), np.nan, np.abs(z))


def complex_call(name, values):
    """real, imag, conj, angle, complex and isreal, with NumPy."""
    a = values[0]
    if name == "isreal":
        return np.array([[not is_complex(a)]])
    if name == "complex":
        b = values[1] if len(values) > 1 else np.float64(0)
        broadcast(a, b)
        re, im = np.broadcast_arrays(as2d(a), as2d(b))
        return tidy(pack_complex(re, im))
    if name == "angle":
        return tidy(angle_ref(a))
    if not is_complex(a):
        return tidy(np.zeros(as2d(a).shape)) if name == "imag" else a
    if name == "real":
        return tidy(np.ascontiguousarray(a.real))
    if name == "imag":
        return tidy(np.ascontiguousarray(a.imag))
    return np.conj(a)


def _numeric_out(out):
    if np.iscomplexobj(out):
        return narrow(as2d(out))
    return tidy(np.asarray(out, dtype=np.float64)) if isinstance(out, np.ndarray) else np.float64(out)


def known(name):
    return (name in HANDLES or name in FUNCTIONS or name in SPECIAL or name in DATA or name in TEXT_FNS or name in FIGURE or name in LOGIC_FNS
            or name in NUMERIC or name in COMPLEX_FNS or name in ARRAY or name in BITS
            or name in CELLS or name in STRINGS or name in FUZZY or name in NUMBERS or name in SOLVE or name in INTERP
            or name in SETS or name in LANGUAGE or name in STATS or name in SIGNAL or name in CONTROL or name in OPTIM or name in PATTERN
            or name in SCHUR or name in TYPES or name in HELPERS)


# Numerical methods (numeric_ref.py), as (fewest, most) values. interp1 and norm
# take a word at the place in WORD_AT.
NUMERIC = {"polyval": (2, 4), "polyfit": (3, 3), "interp1": (2, 5), "conv": (2, 3), "filter": (3, 5), "det": (1, 1),
           "inv": (1, 1), "norm": (1, 2), "fft": (1, 3), "ifft": (1, 4),
           "eig": (1, 1), "roots": (1, 1), "svd": (1, 2), "rank": (1, 2), "pinv": (1, 2), "expm": (1, 1),
           "conv2": (2, 3), "lu": (1, 2), "qr": (1, 2), "chol": (1, 2), "cond": (1, 2), "null": (1, 2), "orth": (1, 2)}
WORD_AT = {"interp1": 3, "norm": 1, "svd": 1, "conv": 2, "conv2": 2, "lu": 1, "qr": 1, "chol": 1, "cond": 1}


def word_at(name, i):
    """May a word stand at place i of the call? WORD_AT, or after the first value of sort ('descend') and unique."""
    return (WORD_AT.get(name) == i or (name in ("sort", "unique") and i > 0) or (name == "interp1" and i == 4)
            or (name in ("cov", "corrcoef") and i > 0)
            or (name == "interp2" and i > 2) or (name == "ifft" and i > 0) or (name == "find" and i == 2))


def numeric_call(name, values, names, n):
    """A call of numeric.js, through numeric_ref.py. Results are tidied, as matrix.js tidy does."""
    def word(v):
        if is_str(v):
            return v.reshape(-1)[0]
        return text_of(v) if is_char(v) else v

    v = values + [None] * (4 - len(values))
    if name in ("eig", "roots", "svd"):
        try:
            if name == "eig":
                out = eigen_ref.eig(values[0], n)
            elif name == "svd":
                out = eigen_ref.svd(values[0], n, word(values[1]) if len(values) > 1 else None)
            else:
                out = [eigen_ref.roots(values[0])]
        except eigen_ref.EigenError as e:
            raise EngineError(e.code, name) from None
        return [tidy(x) for x in out]
    if name in ("lu", "qr", "chol"):
        if len(values) > 1 and is_mat(values[1]) and not is_char(values[1]) and not is_str(values[1]):
            raise EngineError(name + "opt", name)
        try:
            out = getattr(linalg_ref, name)(values[0], n, word(values[1]) if len(values) > 1 else None)
        except linalg_ref.LinalgError as e:
            raise EngineError(e.code, name) from None
        return [tidy(np.asarray(x)) for x in out][:max(n, 1)]
    if name == "cond":
        values = [values[0], *(word(x) for x in values[1:])]
    if name in ("rank", "pinv", "expm", "cond", "null", "orth"):
        try:
            out = getattr(linalg_ref, name)(*values)
        except linalg_ref.LinalgError as e:
            raise EngineError(e.code, name) from None
        return [tidy(out) if isinstance(out, np.ndarray) else np.float64(out)]
    if name in ("fft", "ifft"):
        try:
            out = fourier_ref.fourier(name, values)
        except fourier_ref.FourierError as e:
            raise EngineError(e.code, name) from None
        return [tidy(out) if isinstance(out, np.ndarray) else np.float64(out)]
    try:
        if name == "polyval":
            refuse(name, v[1], *([v[3]] if len(values) > 3 else []))
            if len(values) > 3 and not numel(v[3]):
                raise EngineError("polymu", name)
            fields = {k: plain_typed(x) for k, x in v[2].v.reshape(-1)[0].items()} if is_struct(v[2]) and v[2].v.size == 1 else None
            return [_numeric_out(x) for x in numeric_ref.polyval_all(v[0], v[1], fields, v[3], n)]
        if name == "polyfit":
            def column(f):
                return lambda x: float(np.asarray(again(f, [tidy(x)], names, 1, False, False)[0]).reshape(-1)[0])
            out = numeric_ref.polyfit_all(v[0], v[1], v[2], n, column("mean"), column("std"), lambda V: np.asarray(linalg_ref.qr(V, 2, 0.0)[1]))
            if n > 1:
                import solve_ref
                out[1] = solve_ref.one(**{k: _numeric_out(x) for k, x in out[1].items()})
            return [x if is_struct(x) else _numeric_out(x) for x in out]
        if name == "interp1":
            import interp_ref
            out = interp_ref.interp1(v[0], v[1], v[2], word(v[3]) if len(values) > 3 else "linear",
                                     word(values[4]) if len(values) > 4 else None, lambda code: EngineError(code, name))
        elif name in ("conv", "conv2") and len(values) > 2 and is_mat(v[2]) and not is_char(v[2]) and not is_str(v[2]):
            raise EngineError("convshape", name)
        elif name == "conv":
            out = numeric_ref.conv(v[0], v[1], word(v[2]) if len(values) > 2 else "full")
        elif name == "conv2":
            out = numeric_ref.conv2(v[0], v[1], word(v[2]) if len(values) > 2 else "full")
        elif name == "filter":
            out = numeric_ref.filter_(v[0], v[1], v[2], v[3], values[4] if len(values) > 4 else None)
            return [narrow(x) if np.iscomplexobj(x) else _numeric_out(x) for x in out][:max(n, 1)]
        elif name == "det":
            out = numeric_ref.det(v[0])
        elif name == "inv":
            out = numeric_ref.inv(v[0])
        else:
            p = word(v[1]) if len(values) > 1 else None
            if is_complex(p):
                raise EngineError("complex", name)
            if is_mat(p):
                raise EngineError("normp", name)
            out = numeric_ref.norm(v[0], float(p) if p is not None and not isinstance(p, str) else p)
    except numeric_ref.NumericError as e:
        raise EngineError(e.code, name) from None
    return [_numeric_out(out)]


def arguments(node, names, draws=False):
    return arguments_of(node, names, 1, draws=draws)[0]


# Where MATLAB R2026b stops with a logical value, and with text (matlab_refused.json). Each name has its places, from
# 0: "k" is place k in any call, "n:k" is place k of a call with n values, and a letter at the end keeps it to one
# value (s) or to an array (a).
NO_LOGICAL = {
    "fprintf": ["0"], "sin": ["0"], "cos": ["0"], "tan": ["0"], "sind": ["0"], "cosd": ["0"], "tand": ["0"], "deg2rad": ["0"],
    "rad2deg": ["0"], "asin": ["0"], "acos": ["0"], "atan": ["0"], "atan2": ["0", "1"], "sinh": ["0"], "cosh": ["0"],
    "tanh": ["0"], "asinh": ["0"], "acosh": ["0"], "atanh": ["0"], "exp": ["0"], "expm1": ["0"], "log": ["0"],
    "log10": ["0"], "log2": ["0"], "log1p": ["0"], "sqrt": ["0"], "round": ["1", "2:0"], "hypot": ["0", "1"],
    "eps": ["0"], "gamma": ["0"], "gammaln": ["0"], "beta": ["0", "1"], "erf": ["0"], "erfc": ["0"], "erfinv": ["0"],
    "factorial": ["0"], "isprime": ["0"], "randperm": ["1"], "circshift": ["2:1"], "sort": ["1"], "sortrows": ["1"],
    "zscore": ["0"], "normpdf": ["2"], "norminv": ["0", "2"], "char": ["0"], "pad": ["1"], "join": ["1", "2"],
    "sscanf": ["2"], "extractBefore": ["1"], "extractAfter": ["1"], "extractBetween": ["1", "2"], "cell": ["1:0"],
    "bitshift": ["0", "1"], "dec2bin": ["1"], "dec2hex": ["1"], "polyval": ["0", "1", "3"], "residue": ["3:1a"],
    "quantile": ["2"], "prctile": ["2"], "iqr": ["1"], "dot": ["2"], "split": ["2"], "lsim": ["3"], "linprog": ["5", "6"],
    "lsqcurvefit": ["1", "4", "5"], "lsqnonneg": ["0", "1"],
    "hess": ["0"], "schur": ["0"], "sqrtm": ["0"], "logm": ["0"], "rref": ["0"],
    "interp1": ["2"], "spline": ["2"], "pchip": ["2"], "interp2": ["3:1", "3:2", "4:1", "4:2", "5:0", "5:1", "5:3", "5:4", "6:0", "6:1", "6:3", "6:4"],
    "ode45": ["1"], "ode23": ["1"], "det": ["0"], "inv": ["0"],
    "norm": ["0", "1"], "eig": ["0"], "svd": ["0"], "rank": ["0", "1"], "pinv": ["0", "1"], "expm": ["0"], "lu": ["0"],
    "qr": ["0"], "chol": ["0"], "cond": ["0", "1"], "null": ["0", "1"], "orth": ["0", "1"], "fzero": ["1"], "fsolve": ["1"],
    "fminbnd": ["1", "2"], "fminsearch": ["1"], "quadprog": ["1", "6", "7", "8"], "integral": ["1", "2"], "quadgk": ["1", "2"], "del2": ["0"], "polyfit": ["0", "1"], "butter": ["0", "3:1"],
    "freqz": ["0", "1", "2"], "filtfilt": ["0", "1"], "xcorr": ["2", "2:1s", "3:1"], "hann": ["0"], "hamming": ["0"],
    "detrend": ["0"], "unwrap": ["0", "2"], "tf": ["0", "1", "2"], "ss": ["2"], "feedback": ["0", "1"], "series": ["0", "1"],
    "parallel": ["0", "1"], "evalfr": ["1"], "c2d": ["1"], "step": ["1"], "impulse": ["1"],
}
NO_TEXT = {
    "sin": ["0"], "cos": ["0"], "tan": ["0"], "asin": ["0"], "acos": ["0"], "atan": ["0"], "sinh": ["0"],
    "cosh": ["0"], "tanh": ["0"], "asinh": ["0"], "acosh": ["0"], "atanh": ["0"], "exp": ["0"], "expm1": ["0"],
    "log": ["0"], "log10": ["0"], "log2": ["0"], "log1p": ["0"], "sqrt": ["0"], "round": ["2:0"], "max": ["1"],
    "min": ["1"],
}


def refused_at(table, name, values, kind):
    """Does a value of that kind sit in a place where the function does not take it?"""
    for entry in table.get(name, ()):
        count, place, only = re.fullmatch(r"(?:(\d+):)?(\d+)([sa]?)", entry).groups()
        if (count and int(count) != len(values)) or int(place) >= len(values):
            continue
        v = values[int(place)]
        if kind(v) and (not only or (only == "s") == (numel(v) == 1)):
            return True
    return False


def refused_for(name, given):
    """Where MATLAB R2026b stops for the size of a value or for a text that others take: the error, or None. MATLAB takes []
    in many places where it stops at zeros(0, 3)."""
    a, b = (list(given) + [None, None])[:2]
    n, last = len(given), given[-1] if given else None

    def flat(v):
        return is_mat(v) and 1 not in v.shape

    def odd(v):
        return flat(v) and v.size == 0 and v.shape != (0, 0)

    def blank(v):
        return is_char(v) and v.shape == (0, 0)

    def whole(v):
        x = to_double(v)
        return not isinstance(x, (int, float)) or float(x).is_integer()

    def integers(v):
        return is_typed(v) and v.v.dtype.kind in "iu"

    def below(v):
        x = to_double(v)
        return isinstance(x, (int, float)) and x < 0

    stops = {
        "median": lambda: is_char(a) and a.size == 0 and "text",
        "cov": lambda: blank(a) and "text",
        "var": lambda: n < 3 and blank(a) and "text",
        "trapz": lambda: n < 3 and any(map(blank, given)) and "text",
        "meshgrid": lambda: any(map(blank, given)) and "text",
        "randperm": lambda: n > 1 and ("text" if is_char(a) else (numel(b) == 0 or below(b)) and "count"),
        "repmat": lambda: n > 1 and any(numel(v) == 0 or not whole(v) for v in given[1:]) and "integer",
        "size": lambda: n == 2 and flat(b) and b.shape != (0, 0) and "vector",
        "diff": lambda: is_char(b) and b.size > 0 and "integer",
        "cell": lambda: n == 1 and is_char(a) and a.size > 0 and "text",
        "normcdf": lambda: n > 1 and is_char(last) and text_of(last).lower() != "upper" and "upperopt",
        "strfind": lambda: "nological" if is_logical(b) else odd(b) and "textrow",
        "dec2hex": lambda: n > 1 and not whole(b) and "integer",
        "quantile": lambda: n > 2 and numel(given[2]) == 0 and "dim",
        "iqr": lambda: n > 1 and numel(b) == 0 and "dim",
        "integral": lambda: any(i > 3 and is_logical(v) and is_char(given[i - 1]) and text_of(given[i - 1]).lower() in ("abstol", "reltol")
                                for i, v in enumerate(given)) and "nological",
        "quadgk": lambda: any(i > 3 and is_logical(v) and is_char(given[i - 1]) and text_of(given[i - 1]).lower() in ("abstol", "reltol")
                              for i, v in enumerate(given)) and "nological",
        "accumarray": lambda: n > 4 and (is_str(given[4]) or is_fn(given[4]) or is_struct(given[4])) and "accfill",
        "fft2": lambda: n > 2 and any(numel(v) == 0 for v in given[1:]) and "fft2size",
        "ismember": lambda: any(map(is_logical, (a, b))) and any(map(is_char, (a, b))) and "setkind",
        # No row with a column here: the two are of one size, or one of them is a number.
        "gcd": lambda: n == 2 and numel(a) != 1 and numel(b) != 1 and shape(a) != shape(b) and "distsize",
        "polyint": lambda: is_mat(a) and a.shape[0] == 0 and a.shape[1] > 0 and "rowvec",
        "deconv": lambda: ("vector" if odd(a) else "text" if is_char(a) and a.size and a.size >= numel(b)
                           else integers(a) and numel(a) < numel(b) and "floatonly"),
        "gradient": lambda: any(integers(v) and numel(v) == 1 for v in given[1:]) and "intmix",
        "freqz": lambda: odd(b) and "vector",
        "xcorr": lambda: (n > 1 and numel(b) != 1 and not is_char(b) and not is_str(b)
                          and any(flat(v) and v.size == 0 for v in (a, b)) and "vector"),
    }
    same = {"lcm": "gcd", "bitshift": "gcd", "complex": "gcd", "prctile": "quantile", "zscore": "quantile", "integral2": "integral", "ifft2": "fft2", "mode": "median", "corrcoef": "cov", "std": "var", "skewness": "var", "kurtosis": "var"}
    test = stops.get(same.get(name, name))
    return (test and test()) or None


def shorter(name, given):
    """The values of a function that ends in sizes, without the sizes of 1 after the second."""
    end = next((i for i, v in enumerate(given) if i > 0 and (is_char(v) or is_str(v))), len(given))
    sizes, most = given[:end], SIZED[name]
    lone = lambda v: not (is_mat(v) or is_box(v) or is_fn(v))  # noqa: E731
    while len(sizes) > most and lone(sizes[-1]) and sizes[-1] == 1:
        sizes = sizes[:-1]
    if len(sizes) > most and all(lone(v) for v in sizes[most:]):
        raise EngineError("dims2", name)
    return [*sizes, *given[end:]]


def char_rows(given):
    """char(a, b, ...): each value a row, or its rows, with spaces after the short ones. '' is a row of spaces."""
    rows = []
    for v in given:
        v = plain_typed(v)
        if is_fn(v) or is_box(v) or is_str(v) or is_logical(v) or is_complex(v):
            raise EngineError("charrows")
        w = to_char(v)
        rows += [text_of(row.reshape(1, -1)) for row in w] if w.size else [""]
    cols = max(len(s) for s in rows)
    return text_rows([s.ljust(cols) for s in rows], cols) if cols else np.zeros((len(rows), 0), dtype="<U1")


def degrees(name, z):
    """sind, cosd and tand of a complex angle: sind(a + bi) = sind(a) cosh(b) + i cosd(a) sinh(b), with b in radians."""
    b = z.imag * np.pi / 180
    s, c = as2d(FUNCTIONS["sind"](z.real)), as2d(FUNCTIONS["cosd"](z.real))
    with np.errstate(all="ignore"):
        sine, cosine = pack_complex(s * np.cosh(b), c * np.sinh(b)), pack_complex(c * np.cosh(b), -(s * np.sinh(b)))
        return narrow(sine if name == "sind" else cosine if name == "cosd" else sine / cosine)


def by_size(a):
    """Complex values by their order, the absolute value and then the angle: (ranks from 1 in the shape of a, NaN where a part
    is NaN, and the first value of each rank)."""
    flat = a.reshape(-1)
    keys = np.stack([abs_ref(flat), angle_ref(flat)], axis=1) + 0.0
    good = ~np.isnan(keys[:, 0])
    ranks, firsts = np.full(flat.size, np.nan), np.zeros(0, dtype=np.complex128)
    if good.any():
        _, first, back = np.unique(keys[good], axis=0, return_index=True, return_inverse=True)
        ranks[good], firsts = back.reshape(-1) + 1.0, flat[good][first]
    return ranks.reshape(a.shape), firsts


def simple(name, given, names, n, bare, omit):
    """The outputs of a call that needs no more than a look at its values, as simple of engine.js, or None: calls with no value, a
    function handle, a cell array with no texts, and complex values in the functions made of real ones."""
    call_ = lambda vals, f=name, count=1: again(f, vals, names, count, bare, omit)  # noqa: E731
    if not given:
        return {"horzcat": [np.zeros((0, 0))], "vertcat": [np.zeros((0, 0))], "char": [np.zeros((0, 0), dtype="<U1")],
                "string": [strings(1, 1, [""])]}.get(name)
    a = given[0]
    if name == "log2" and n == 2 and len(given) == 1:
        # [f, e] = log2(x): x is f .* 2.^e, with the size of f from 0.5 to 1. e is 0 for 0, NaN and Inf.
        single = is_typed(a) and a.kind == "single"
        for stop, code in ((is_typed(a) and not single, "floatonly"), (is_logical(a), "nological"), (is_char(a), "text"), (is_str(a), "strop")):
            if stop:
                raise EngineError(code, name)
        refuse(name, a)
        if is_complex(a):
            raise EngineError("realonly", name)
        f, e = np.frexp(as2d(plain_typed(a)))
        out = [tidy(f), tidy(e.astype(np.float64))]
        return [types_ref().convert(x, "single") for x in out] if single else out
    if name == "isreal" and len(given) == 1:
        return [np.array([[not is_fn(a) and not is_str(a) and (is_typed(a) or not is_box(a)) and not is_complex(a)]])]
    if is_fn(a):
        # A function handle is one value.
        if name in ("fliplr", "flipud", "flip"):
            return [a]
        if name in ("size", "numel", "length", "isempty", "islogical"):
            return call_([np.float64(0), *given[1:]], count=n)
        if name == "char":
            return call_([a], "func2str")
        if name == "num2cell" and len(given) == 1:
            return [Cell(objects(1, 1, [a]))]
    if name == "char" and len(given) > 1:
        return [char_rows(given)]
    if is_cell(a) and not numel(a):
        if name == "num2str":
            return [text_value("")]
        if name == "strlength" and len(given) == 1:
            return [np.zeros(shape(a))]
        if name in ("bin2dec", "hex2dec") and len(given) == 1:
            return [np.zeros((0, 0))]
    if name == "num2str" and is_str(a) and not is_absent(a) and a.size < 2:
        return [text_value((a.reshape(-1)[0] if a.size else None) or "")]
    if name == "num2cell" and len(given) > 1 and not is_fn(a):
        if (is_box(given[1]) and not is_typed(given[1])) or is_fn(given[1]) or is_str(given[1]) or is_char(given[1]) or is_complex(given[1]):
            raise EngineError("dim", name)
        # num2cell(A, 1) gives a cell for each column, num2cell(A, 2) one for each row, and num2cell(A, [1 2]) one in all.
        dims = list(as2d(plain_typed(given[1])).reshape(-1))
        if (not dims or 1 not in shape(given[1]) or len(set(dims)) < len(dims)
                or not all(whole(d, 1, np.inf) for d in dims)):
            raise EngineError("dim", name)
        m = a.v if is_box(a) else as2d(a)
        back = lambda v: _box(a, *v.shape, list(v.reshape(-1))) if is_box(a) else v if is_str(a) else tidy(v)  # noqa: E731
        down = [slice(None)] if 1 in dims else [slice(i, i + 1) for i in range(m.shape[0])]
        across = [slice(None)] if 2 in dims else [slice(j, j + 1) for j in range(m.shape[1])]
        return [Cell(objects(len(down), len(across), [back(np.array(m[i, j])) for i in down for j in across]))]
    if not any(is_complex(v) for v in given):
        return None
    letters = lambda v: text_of(v).lower() if is_char(v) else ""  # noqa: E731
    if name in ("cummax", "cummin", "mode") and n < 3 and is_complex(a):
        # The function runs on the places of the values in their order.
        ranks, firsts = by_size(a)
        out, *more = call_([tidy(ranks), *given[1:]], count=n)
        at = as2d(out)
        found = np.array([complex(np.nan, 0) if np.isnan(k) else firsts[int(k) - 1] for k in at.reshape(-1)], dtype=np.complex128)
        gone = np.isnan(at.reshape(-1))
        return [narrow(pack_complex(found.real, np.where(gone, np.nan, found.imag)).reshape(at.shape)), *more]
    if name == "deconv" and len(given) == 2:
        y, h = given
        if is_vector(y) and is_vector(h) and numel(h) and as2d(h).reshape(-1)[0] != 0:
            if numel(y) < numel(h):
                return [np.float64(0), y]
            one = np.zeros((1, numel(y) - numel(h) + 1))
            one[0, 0] = 1
            q = call_([y, h, tidy(one)], "filter")[0]
            return [q, evaluate(("-", ("value", y), ("value", call_([h, q], "conv")[0])), {})]
        return None
    if name in ("sind", "cosd", "tand") and len(given) == 1:
        return [degrees(name, a)]
    if name == "eps" and len(given) == 1:
        return call_([tidy(abs_ref(a))])
    if name == "logspace":
        with np.errstate(all="ignore"):
            return [narrow(np.power(np.complex128(10), as2d(call_(given, "linspace")[0]).astype(np.complex128)))]
    if name == "polyder" and len(given) == 2 and n < 2:
        return call_(call_(given, "conv"))
    if name == "sortrows" and is_complex(a):
        # By absolute value and then by angle, as sort: each column gives these two.
        keys = np.empty((a.shape[0], 2 * a.shape[1]))
        keys[:, 0::2], keys[:, 1::2] = abs_ref(a), angle_ref(a)
        cols = [v if is_char(v) or is_str(v) else tidy(np.array([[t for j in as2d(v).reshape(-1) for t in (np.sign(j) * (2 * abs(j) - 1), 2 * j)]]))
                for v in given[1:]]
        at = call_([tidy(keys), *cols], count=2)[1]
        return [a[as2d(at).reshape(-1).astype(int) - 1, :], at]
    if name not in LINEAR or (name == "accumarray" and len(given) > 3 and not is_none(given[3])):
        return None
    if name == "xcorr":
        # Always as x, y and the most lags: one number after x is the lags, and never a second array.
        word_ = word_of(given[-1]) if len(given) > 1 else None
        nums = given if word_ is None else given[:-1]
        if len(nums) > 3 or not any(is_complex(v) for v in given) or re.match("nor|c", (word_ or "").lower()):
            return None
        pair = len(nums) == 3 or (len(nums) == 2 and numel(nums[1]) != 1)
        x, y, lags = (*nums, None)[:3] if pair else (a, a, nums[1] if len(nums) > 1 else None)
        if min(shape(x)) > 1 or is_complex(lags):
            return None
        if len(nums) < 3:
            return call_([x, y, np.float64(max(numel(x), numel(y)) - 1) if lags is None else lags, *given[len(nums):]], count=n)
    at = next((i for i in LINEAR[name] if i < len(given) and is_complex(given[i])), None)
    if at is None:
        return None
    # A constant in polyint is a value of its own, 0 beside the other part.
    zero = lambda v: tidy(np.zeros(shape(v)))  # noqa: E731
    parts = [call_([tidy(part.copy()) if i == at else zero(w) if k and name == "polyint" else w for i, w in enumerate(given)], count=n)
             for k, part in enumerate((given[at].real, given[at].imag))]
    turn = -1 if name == "xcorr" and at == 1 else 1  # xcorr takes the conjugate of its second value

    def total(x, y):
        """x + y i, or x - y i."""
        x, y = as2d(x), as2d(y)
        yr, yi = np.real(y), np.imag(y)
        return narrow(pack_complex(np.where(yi != 0, np.real(x) - turn * yi, np.real(x)), np.imag(x) + turn * yr))
    return [x if name == "xcorr" and k else total(x, y) for k, (x, y) in enumerate(zip(*parts))]


ONOFF_TEXT = {"char", "string", "strcmp", "strcmpi", "strncmp", "strncmpi"}


def arguments_of(node, names, n, bare=False, omit=False, draws=False):
    """(values, None) of a call, after its count is checked, or (None, outputs) when simple or types_ref.py has them. Text only goes
    where the function takes it."""
    name, args = node[1], node[2:]
    fewest, most = (SPECIAL.get(name) or DATA.get(name) or TEXT_FNS.get(name) or LOGIC_FNS.get(name) or NUMERIC.get(name)
                    or COMPLEX_FNS.get(name) or ARRAY.get(name) or BITS.get(name) or CELLS.get(name) or STRINGS.get(name) or FUZZY.get(name)
                    or NUMBERS.get(name) or SOLVE.get(name) or INTERP.get(name) or SETS.get(name) or LANGUAGE.get(name) or STATS.get(name) or SIGNAL.get(name) or CONTROL.get(name) or OPTIM.get(name) or SCHUR.get(name) or PATTERN.get(name) or TYPES.get(name) or HELPERS.get(name) or ARITY[name])
    extra = TYPES_EXTRA.get(name, 0)
    # c{:} may give any number of values: with one, the count is checked after the values.
    late = any(a[0] == "get" for a in args)
    long = name in SIZED and len(args) > SIZED[name]
    if not late and not long and not fewest <= len(args) <= most + extra:
        raise EngineError("arity", name)
    values = evaluate_all(args, names)
    if long:
        values = shorter(name, values)
    if (late or long) and not fewest <= len(values) <= most + extra:
        raise EngineError("arity", name)
    # Visible and the like are 'on' or 'off' for the functions of text.
    if name in ONOFF_TEXT or (name in ("isequal", "isequaln") and any(is_char(v) or is_str(v) for v in values)):
        values = [handles_ref().word_on(v) for v in values]
    if name == "double" and is_objects(values[0]):
        return None, [handles_ref().numbers_of(names, values[0])]
    quick = simple(name, values, names, n, bare, omit)
    if quick is not None:
        return None, quick
    if name in QUADS and (is_char(values[0]) or (is_str(values[0]) and values[0].size == 1)):
        # quad('sin', a, b) and quad('x.^2', a, b), as MATLAB: the name of a function, or an expression in x, or in the one
        # name that it has.
        said = word(name, values[0]).strip()
        if not re.fullmatch(r"[A-Za-z]\w*", said, re.ASCII):
            own = [w for w in re.findall(r"(?<![\w.])[A-Za-z]\w*(?!\w|\s*\()", said, re.ASCII) if not known(w) and w not in UNITS and w not in CONSTANTS]
            said = f"@({'x' if 'x' in own or not own else own[0]}) {said}"
        values = [again("str2func", [text_value(said)], names, 1, bare, omit)[0], *values[1:]]
    if name == "interp1" and len(values) < 5 and (len(values) == 2 or is_char(values[2]) or is_str(values[2])):
        # interp1(v, xq) and interp1(v, xq, method, ...), as MATLAB: the points are 1, 2 and so on.
        if is_logical(values[0]):
            raise EngineError("nological", name)
        count = numel(values[0]) if is_vector(values[0]) else shape(values[0])[0]
        values = [tidy(np.arange(1.0, count + 1.0).reshape(1, -1)), *values]
    if refused_at(NO_LOGICAL, name, values, is_logical):
        raise EngineError("nological", name)
    if refused_at(NO_TEXT, name, values, is_char):
        raise EngineError("text", name)
    stop = refused_for(name, values)
    if stop:
        raise EngineError(stop, name)
    # An option of optimset takes no logical value here: MATLAB keeps it logical.
    if name == "optimset" and any(is_logical(v) for v in values[1:]):
        raise EngineError("optvalue", name)
    if types_ref().asks(name, values):
        if n > outputs_of(name, len(values)):
            raise EngineError("outputs", name)

        def arity():
            raise EngineError("arity", name)
        what, got = types_ref().run(name, values, n, arity, names, bare, omit, draws)
        if what == "outs":
            return None, got
        values = got
    elif len(values) > most:
        raise EngineError("arity", name)
    if name in NO_ABSENT and any(is_absent(v) for v in values) and not (name == "ismember" and all(is_absent(v) for v in values)):
        raise EngineError("needtext", name)
    if (name in CELLS and name != "cell") or name in STRINGS or name in FUZZY or name in NUMBERS or name in SOLVE or name in SETS or name in LANGUAGE or name in STATS or name in SIGNAL or name in CONTROL or name in OPTIM or name in SCHUR or name in PATTERN or name in HELPERS:
        return values, None
    if name == "num2str" and len(values) > 1 and is_logical(values[1]):
        # The n of num2str(x, n) is a number: MATLAB refuses a logical value there.
        raise EngineError("integer", name)
    if name not in KEEP_LOGICAL:
        # sort, max, min, cummax and cummin give logical values back for logical ones, as MATLAB.
        values = [v if (i == 0 and name in LOGICAL_FIRST) or (i == 1 and name in ("max", "min"))
                  else plain(v) for i, v in enumerate(values)]
    if name in TEXT_CODES:
        values = [tidy(codes(v)) if is_char(v) and i <= (name in TEXT_PAIR) else v for i, v in enumerate(values)]
    if any(is_fn(v) for v in values):
        raise EngineError("fnop", name)
    refuse(name, *(v for i, v in enumerate(values) if not is_fn(v) and name not in (BOX_ANY if i else BOX_FIRST)
                   and not (i == 0 and is_cell(v) and name in CELL_TEXT)))
    if name not in COMPLEX_OK and any(is_complex(v) for v in values):
        raise EngineError("realonly" if name in ("atan2", "nthroot", "complex", "mod", "rem", "gcd", "lcm") else "complexlogic" if name in LOGIC_FNS else "complex",
                          name)
    for i, v in enumerate(values):
        if is_str(v) and name not in TEXT_ANY and not (i == 0 and name in STR_FIRST) and not word_at(name, i):
            raise EngineError("strop", name)
    ok = lambda v, i: (not is_char(v) or name in TEXT_ANY or (i == 0 and name in TEXT_FIRST)  # noqa: E731
                       or (name == "num2str" and i == 1) or word_at(name, i))
    if not all(ok(v, i) for i, v in enumerate(values)):
        raise EngineError("text", name)
    return values, None


def scalar_truth(v, op):
    """One value as True or False, for && || if and while: a single value, not NaN."""
    if is_str(v):
        raise EngineError("strop", op)
    refuse(op, v)
    if numel(v) != 1:
        raise EngineError("scalarlogic", op)
    return bool(to_logical(v)[0, 0])


def logic_call(name, values):
    """logical, not, and, or, xor, isnan, isinf, isfinite, isempty and islogical, with NumPy's bool."""
    a = values[0]
    if name == "logical":
        return to_logical(a)
    if name == "not":
        return np.logical_not(to_logical(a))
    if name in ("and", "or", "xor"):
        b = values[1]
        if is_str(a) or is_str(b):
            raise EngineError("strop", name)
        x, y = to_logical(a), to_logical(b)
        broadcast(x, y)
        return {"and": np.logical_and, "or": np.logical_or, "xor": np.logical_xor}[name](x, y)
    if name in ("isnan", "isinf", "isfinite"):
        return getattr(np, name)(as2d(codes(a)))
    if name == "isempty":
        return np.array([[numel(a) == 0]])
    return np.array([[is_logical(a)]])


def row_text(s):
    """The text a function writes: 1×n, and 1×0 when empty, as MATLAB's sprintf."""
    return text_value(s) if s else np.zeros((1, 0), dtype="<U1")


def text(name, values):
    """double, str2double, char, num2str, sprintf and the text of fprintf, with printf.py."""
    a = values[0]
    if name in ("double", "str2double"):
        # The number each text holds, NaN when none, as MATLAB's str2double; double of a char array gives its codes.
        # A text with both parts, such as '1+0i', makes the result of a char array or a cell array complex, as MATLAB.
        def read(texts, shape, keep=False):
            one = printf.text_number if name == "double" else printf.str2double
            pairs = [(math.nan, 0.0) if t is None else one(t) for t in texts]
            z = np.zeros(shape, dtype=np.complex128)
            z.real = np.array([p[0] for p in pairs], dtype=np.float64).reshape(shape)
            z.imag = np.array([p[1] for p in pairs], dtype=np.float64).reshape(shape)
            return z if keep and any(p[2:] == (True,) for p in pairs) else narrow(z)
        if is_cell(a):
            a = texts_of(name, a)
            return read(list(a.reshape(-1)), a.shape, True)
        if is_str(a):
            return read(list(a.reshape(-1)), a.shape)
        if name == "double":
            return to_double(a)
        if not is_char(a):
            # str2double of a value that is not text is NaN, as MATLAB.
            return np.float64(np.nan)
        return read([down_text(a)], (1, 1), True)
    if is_cell(a):
        s = texts_of(name, a)
        return s if name == "string" else text(name, [s])
    if name == "string":
        # string(missing) is a string with no text. missing alone has a class of its own.
        return to_str(a)
    if name == "strlength":
        if is_str(a) and not is_absent(a):
            return tidy(np.array([[np.nan if s is None else len(s) for s in row] for row in a], dtype=np.float64)
                        .reshape(a.shape))
        if not is_char(a):
            raise EngineError("needtext", name)
        if a.shape[0] > 1:
            raise EngineError("textrow", name)
        return np.float64(a.size)
    if name == "char":
        if is_char(a):
            return a
        if is_str(a):
            items = list(a.reshape(-1, order="F"))
            if None in items:
                raise EngineError("missing", name)
            cols = max((len(s) for s in items), default=0)
            if len(items) == 1 and not cols:
                return np.zeros((0, 0), dtype="<U1")  # char("") is 0 x 0, as MATLAB
            return text_rows([s.ljust(cols) for s in items], cols)
        return to_char(a)

    def form(fmt, rest, passes=None):
        one = is_str(fmt) and fmt.size == 1 and fmt[0, 0] is not None
        if not one and (not is_char(fmt) or (fmt.size and fmt.shape[0] != 1)):
            raise EngineError("fmtarg", name)
        items = [("strings", list(v.reshape(-1, order="F"))) if is_str(v) else ("text", text_of(v.T), v.shape[0])[:2 + (v.shape[0] > 1)] if is_char(v)
                 else [float(x) if v.kind == "single" else int(x) for x in v.v.reshape(-1, order="F")] if is_typed(v)
                 else [float(x) for x in np.real(as2d(v)).reshape(-1, order="F")] for v in rest]
        try:
            return printf.sprintf(fmt[0, 0] if one else text_of(fmt), items, passes)
        except printf.FormatError:
            raise EngineError("format", name) from None
        except printf.StarError:
            raise EngineError("formatstar", name) from None
        except printf.IdError:
            raise EngineError("formatid", name) from None
        except printf.StrNum:
            raise EngineError("strnum", name) from None
        except printf.Missing:
            raise EngineError("missing", name) from None
    if name in ("sprintf", "fprintf"):
        out = form(a, values[1:])
        return strings(1, 1, [out]) if is_str(a) else row_text(out)
    if is_char(a):
        return a

    def digits(n):
        """n of num2str(x, n), rounded: a number up to 100. As MATLAB, [] is 0 and a number below 0 is the 6 digits of %g."""
        if is_mat(n) and not is_char(n) and not is_str(n) and not n.size and numel(a) == 1:
            return 0
        if is_mat(n) or not np.floor(n + 0.5) <= 100:
            raise EngineError("integer", name)
        return 6 if n < 0 else int(np.floor(n + 0.5))
    if len(values) > 1 and not is_mat(values[1]) and (np.isnan(values[1]) or values[1] == np.inf):
        return np.zeros((0, 0), dtype="<U1")
    if is_complex(a) and a.size == 1:
        z = a.reshape(-1)[0]
        if len(values) == 1:
            return row_text(printf.cnum2str(z.real, z.imag))
        n = values[1]
        if is_char(n) or is_str(n):
            raise EngineError("complex", name)
        return row_text(printf.cnum2str(z.real, z.imag, digits(n)))
    # A matrix: the rows of a char matrix, in the layouts of printf.num2str_rows and printf.num2str_format. A number
    # with n or with a format goes the same way, as a matrix of one value.
    if is_complex(a):
        raise EngineError("scalar", name)
    m = as2d(a).astype(np.float64)
    if m.size == 0:
        return np.zeros((0, 0), dtype="<U1")
    if len(values) == 1:
        if m.size == 1:
            return row_text(printf.num2str(m[0, 0]))
        lines = printf.num2str_rows(m)
    elif is_char(values[1]):
        fmt = values[1]
        if fmt.size and fmt.shape[0] != 1:
            raise EngineError("fmtarg", name)
        # A format with no % writes no value: MATLAB refuses it.
        if "%" not in text_of(fmt):
            raise EngineError("fmtvalue", name)
        try:
            lines = printf.num2str_format(m, text_of(fmt), lambda vals, passes: form(fmt, [np.array([vals])], passes))
        except printf.LeftError:
            raise EngineError("fmtleft", name) from None
    else:
        lines = printf.num2str_rows(m, digits(values[1]))
    if not lines or not lines[0]:
        return np.zeros((0, 0), dtype="<U1")
    return text_rows([units(r) for r in lines], len(units(lines[0])))


def call(name, values, names):
    """The value of a function of functions.js or of the engine, from its values."""
    if name in ("reshape", "repmat") and is_box(values[0]):
        return _box_at(special(name, [_numbered(values[0].v), *values[1:]], names), _items(values[0]), values[0])
    if name in ("reshape", "repmat") and is_str(values[0]):
        v = values[0]
        m, n = shape(special(name, [np.zeros(v.shape), *values[1:]], names))
        if name == "reshape":
            return np.reshape(v, (m, n), order="F")
        return np.tile(v, (m // v.shape[0], n // v.shape[1])) if v.size else strings(m, n, [])
    if name in ("reshape", "repmat") and is_char(values[0]):
        return to_char(special(name, [codes(values[0]), *values[1:]], names))
    if name in ("reshape", "repmat") and is_logical(values[0]):
        return to_logical(special(name, [codes(values[0]), *values[1:]], names))
    if name in SPECIAL:
        return special(name, values, names)
    # gcd takes whole numbers and lcm whole numbers from 1 up, as MATLAB.
    if name in ("gcd", "lcm"):
        ok = integer if name == "gcd" else (lambda x: integer(x) and x >= 1)
        if not all(ok(float(x)) for v in values for x in as2d(v).reshape(-1)):
            raise EngineError("integer" if name == "gcd" else "posint", name)
    # hypot of complex values is the hypot of their sizes, as MATLAB: numpy.hypot(numpy.abs(a), numpy.abs(b)).
    if name == "hypot" and any(is_complex(v) for v in values):
        return call(name, [tidy(abs_ref(v)) if is_complex(v) else v for v in values], names)
    # Complex values, and a real value out of the domain of sqrt, log, asin...: NumPy on complex128, as numpy.emath.
    outside = (name in OUTSIDE and not is_complex(values[0])
               and any(OUTSIDE[name](float(x)) for x in as2d(values[0]).reshape(-1)))
    if outside:
        re = as2d(values[0]).astype(np.float64)
        lower = np.array([[ZERO_SIDE[name](float(x)) if name in ZERO_SIDE else False for x in row] for row in re],
                         dtype=bool).reshape(re.shape)
        with np.errstate(all="ignore"):
            z = pack_complex(re, np.where(lower, -0.0, 0.0))
            return narrow(complex_fn(name, z))
    if is_complex(values[0]):
        if name == "round" and len(values) == 2 and (is_mat(values[1]) or not whole(values[1], -INT_MAX, INT_MAX)):
            raise EngineError("integer", name)
        with np.errstate(all="ignore"):
            if name == "abs":
                return tidy(abs_ref(values[0]))
            if name in CFN:
                z = as2d(values[0]).astype(np.complex128)
                return narrow(complex_fn(name, z))
            z = values[0]
            f = (lambda x: numeric_ref.round_away(x, values[1])) if name == "round" and len(values) == 2 else FUNCTIONS[name]
            return narrow(pack_complex(f(z.real), f(z.imag)))
    # The digits of round are a C int, as numpy.round takes them: TypeError for 2.5, OverflowError past INT_MAX.
    if name == "round" and len(values) == 2:
        if is_mat(values[1]) or not whole(values[1], -INT_MAX, INT_MAX):
            raise EngineError("integer", name)
        return tidy(FUNCTIONS[name](values[0], values[1]))
    if len(values) == 2:
        broadcast(values[0], values[1])
        # nthroot of a negative number has a real value only for an odd whole n: with any other n MATLAB stops.
        if name == "nthroot":
            x, n = np.broadcast_arrays(as2d(values[0]).astype(np.float64), as2d(values[1]).astype(np.float64))
            with np.errstate(invalid="ignore"):
                if np.any((x < 0) & ~(np.isfinite(n) & (np.mod(n, 2) == 1))):
                    raise EngineError("oddroot", name)
    return tidy(FUNCTIONS[name](*values))


def empty_join(sizes, down):
    """The size of a join of pieces that are all empty, side by side, or one under the other with down: emptyJoin of
    matrix.js, the rule that fits what MATLAB R2026b gives (matlab_values.json, "empty pieces in [ ]"). The pieces are
    read in order and 0×0 never counts. The same number of rows adds the columns. A 1×0 or 0×1 piece gives way to any
    other size, and two of them that differ give 0×0, which the next piece can replace. Two pieces with no columns
    keep the larger number of rows. Any other pair that does not fit gives 0×0, and that stays."""
    slight = lambda r, c: (r, c) in ((1, 0), (0, 1))  # noqa: E731
    at = None
    for size in sizes:
        r, c = (size[1], size[0]) if down else (size[0], size[1])
        if r == 0 and c == 0:
            continue
        weak = slight(r, c)
        if at is None:
            at = [r, c, weak, False]
        elif at[3]:
            continue
        elif r == at[0]:
            at[1] += c
            at[2] = slight(at[0], at[1])
        elif weak and not at[2]:
            continue
        elif at[2] and not weak:
            at = [r, c, False, False]
        elif at[2] and weak:
            at = [0, 0, True, False]
        elif at[1] == 0 and c == 0:
            at[0] = max(at[0], r)
        else:
            at = [0, 0, False, True]
    if at is None:
        return (0, 0)
    return (at[1], at[0]) if down else (at[0], at[1])


def cell_str(c):
    """A cell array as strings, for [ ] with a string in it, as MATLAB: each cell holds one text, one number, one
    logical value or one string. A text of several rows, a matrix, [] or a cell inside is the error cellstring."""
    out = []
    for x in _items(c):
        s = None if is_cell(x) or is_struct(x) or is_fn(x) else to_str(x)
        if s is None or s.size != 1 or (is_char(x) and x.shape[0] > 1):
            raise EngineError("cellstring")
        out.append(s.reshape(-1)[0])
    return strings(*c.v.shape, out)


def join_values(values, names=None):
    """[a b; c d] of values, as matrix.js: side by side, then one under the other. With any text the result is text,
    and each number is the letter of that code. Empty pieces are left out, and when every piece is empty the
    result has the size of empty_join. With a string, a cell array becomes strings."""
    every = [v for items in values for v in items]
    if any(is_objects(v) for v in every):
        if any(is_cell(v) or is_fn(v) for v in every):
            raise EngineError("handleop", "[]")
        return _join_boxes([[v if is_objects(v) else handles_ref().objects_of(names, v, "") for v in items if not is_none(v)] for items in values])
    if any(is_char(v) or is_str(v) for v in every):
        values = [[handles_ref().word_on(v) for v in items] for items in values]
        every = [v for items in values for v in items]
    if any(is_cell(v) for v in every) and any(is_absent(v) for v in every):
        raise EngineError("missing", "[]")
    if any(is_cell(v) for v in every) and any(is_str(v) for v in every):
        values = [[cell_str(v) if is_cell(v) else v for v in items] for items in values]
    if any(is_cell(v) or is_struct(v) for items in values for v in items):
        return _join_boxes(values)
    # missing is <missing> beside strings and NaN beside numbers. It goes with no letters, logical values or integers.
    if any(is_absent(v) for v in every) and not any(is_str(v) and not is_absent(v) for v in every):
        rest = [v for v in every if not is_absent(v) and numel(v)]
        if any(is_char(v) or is_logical(v) or (is_typed(v) and v.kind != "single") for v in rest):
            raise EngineError("missing", "[]")
        if rest:
            return join_values([[tidy(np.full(v.shape, np.nan)) if is_absent(v) else v for v in items] for items in values])
        return join_values([[np.array(v, dtype=object) for v in items if is_absent(v)] for items in values]).view(Absent)
    # Text and logical values do not go in one [ ], as MATLAB: [true 'a'] is an error there, also with an empty piece.
    if (not any(is_str(v) for items in values for v in items) and any(is_char(v) for items in values for v in items)
            and any(is_logical(v) for items in values for v in items)):
        raise EngineError("logicaltext")
    # Single and integer values: with text the result is text, else one class (types_ref.py).
    if any(is_typed(v) for items in values for v in items) and not any(is_str(v) for items in values for v in items):
        if not any(is_char(v) for items in values for v in items):
            return types_ref().join(values)
        values = [[plain_typed(v) for v in items] for items in values]
    # With a string, every piece becomes strings first.
    string = any(is_str(v) for items in values for v in items)
    if string:
        values = [[to_str(v) for v in items] for items in values]
    char = not string and any(is_char(v) for items in values for v in items)
    if char and any(is_complex(v) for items in values for v in items):
        raise EngineError("complextext")
    if char:
        values = [[to_char(v) for v in items] for items in values]
    rows = []
    for sides in [[v if string else as2d(codes(v)) for v in items] for items in values]:
        parts = [p for p in sides if p.size]
        if parts and len({p.shape[0] for p in parts}) > 1:
            raise EngineError("concat")
        if parts and parts[0].shape[0] * sum(p.shape[1] for p in parts) > MAX:
            raise EngineError("big")
        rows.append(np.hstack(parts) if parts else np.zeros(empty_join([p.shape for p in sides], False)))
        rows[-1] = rows[-1] if rows[-1].dtype.kind in "cU" or string else rows[-1].astype(np.float64)
    hollow = empty_join([x.shape for x in rows], True)
    rows = [x for x in rows if x.size]
    if rows and len({x.shape[1] for x in rows}) > 1:
        raise EngineError("concat")
    if rows and sum(x.shape[0] for x in rows) * rows[0].shape[1] > MAX:
        raise EngineError("big")
    out = tidy(np.vstack(rows)) if rows else strings(*hollow, []) if string else np.zeros(hollow)
    # Only logical pieces give a logical array. An empty piece counts too: [[] true] is numbers, as MATLAB.
    pieces = [v for items in values for v in items]
    if not string and not char and pieces and all(is_logical(v) for v in pieces):
        return to_logical(out)
    return to_char(out) if char else out


def with_end(node, names, end):
    """A call node with the value of end in the place of each end of its inputs, as engine.js withEnd: x(min(end, 3)).
    An index of a variable keeps its own end, and so does c{end}. The body of a handle is outside the index."""
    def swap(n):
        kind = n[0]
        if kind == "name":
            return ("value", end) if n[1] in KEYWORDS else n
        if kind in ("num", "char", "string", "handle", "lambda", "get", "value", "all"):
            return n
        if kind == "call":
            return n if n[1] in names else (kind, n[1], *(swap(a) for a in n[2:]))
        if kind in ("matrix", "cell"):
            return (kind, *([swap(a) for a in row] for row in n[1:]))
        return (kind, *(swap(a) for a in n[1:]))
    return ("call", node[1], *(swap(a) for a in node[2:]))


def evaluate(node, names, end=None):
    """The value of a tree, with NumPy doubles and 2-D arrays. names: the workspace, as a dict. end: the value of end
    inside an index."""
    kind = node[0]
    if kind == "value":
        return node[1]
    if kind == "get":
        values = reach(node, names, 1)
        if len(values) != 1:
            raise EngineError("list", node[1])
        return values[0]
    if kind == "cell":
        # Each value in a place of its own. A row that gives no value is left out.
        rows = [row for row in (evaluate_all(items, names, end) for items in node[1:]) if row]
        if len({len(row) for row in rows}) > 1:
            raise EngineError("concat")
        return Cell(objects(len(rows), len(rows[0]) if rows else 0, [v for row in rows for v in row]))
    if kind == "num":
        if BASED.fullmatch(node[1]):
            return types_ref().literal(node[1])
        number = node[1].replace("d", "e").replace("D", "e")  # 1d3 is 1e3
        if number[-1] in "ij":
            return pack_complex([[0.0]], [[float(number[:-1])]])
        return np.float64(float(number))
    if kind == "char":
        return text_value(literal(node[1]))
    if kind == "string":
        return strings(1, 1, [units(node[1][1:-1].replace('""', '"'))])
    if kind == "handle":
        return Fn(name=node[1], text="@" + node[1])
    if kind == "lambda":
        kept = {k: names[k] for k in names_in(node[2]) if k not in node[1] and k in names and not k.startswith("#")}
        fn = Fn(params=node[1], body=node[2], captured=kept, text=node[3])
        fn.came = frozenset().union(*(came_from(names, k) for k in kept))
        return fn
    if kind == "name":
        name = node[1]
        if name in KEYWORDS:
            if end is None:
                raise EngineError("endidx", name)
            return end
        if name in names:
            reads(names, name)
            return names[name]
        if user_fn(names, name):
            return results(("call", name), names, 1)[0]
        if name in CONSTANTS:
            return CONSTANTS[name]
        if name in UNITS:
            return pack_complex([[0.0]], [[1.0]])
        if name in handles_ref().BARE or name in handles_ref().ALONE:
            return results(("call", name), names, 1)[0]
        if name in BARE:
            if name in INEXACT:
                _used.add(name)
            return special(name, [], names)
        if name in MAPS:
            return array_call(name, [])[0]
        if name == "colormap":
            return map_now(names)
        if name == "rng":
            return rng(("call", name), names, True)
        if name in axes_ref().READS and name != "view":
            return told(("call", name), names)[0]
        if name in ("eps", "realmax", "realmin", "nargin", "nargout", "tic", "toc", "intmax", "intmin", "flintmax", "newline", "iskeyword"):
            return results(("call", name), names, 1)[0]
        if name in ("mamfis", "sugfis"):
            return fuzzy_ref().run(name, [], 1)[0]
        if name == "struct":
            return cell_call(name, [], names, 1)[0]
        if name in scope_of(names).get("missing", ()):
            raise EngineError("fewargs", name)
        raise EngineError("fn" if known(name) else "name", name)
    if kind == "all":
        raise EngineError("colon")
    if kind == "matrix":
        # Every value first, then the joins, as matrix.js. With any text the result is text.
        values = [evaluate_all(items, names, end) for items in node[1:]]
        if any(is_fn(v) for items in values for v in items):
            raise EngineError("fnop", "[]")
        return join_values(values, names)
    if kind == "range":
        parts = [evaluate(n, names, end) for n in node[1:]]
        refuse(":", *parts)
        if any(is_str(p) for p in parts):
            raise EngineError("strop", ":")
        # With an empty value in it, a range has no values: 1:[] is 1 × 0, in the class it would have.
        if any(numel(p) == 0 for p in parts) and not any(is_complex(p) for p in parts) and any(is_char(p) for p in parts) == (is_char(parts[0]) and is_char(parts[-1])):
            one = lambda p: _box(p, 1, 1, [1]) if is_typed(p) else text_value("a") if is_char(p) else np.float64(1)  # noqa: E731
            out = evaluate(("range", *(("value", p if numel(p) else one(p)) for p in parts)), names)
            return _box(out, 1, 0, []) if is_typed(out) else as2d(out)[:1, :0].reshape(1, 0)
        if any(is_typed(p) for p in parts):
            return types_ref().colon(parts)
        # 'a':'e' and 'a':2:'k' are text: both ends one char each, and the step, if any, a whole double.
        if any(is_char(p) for p in parts):
            first, step, last = parts if len(parts) == 3 else (parts[0], np.float64(1), parts[1])
            if not (is_char(first) and is_char(last)) or is_char(step) or is_logical(step):
                raise EngineError("colontext", ":")
            if is_complex(step):
                raise EngineError("complex", ":")
            if first.size != 1 or last.size != 1 or is_mat(step):
                raise EngineError("scalar", ":")
            if np.isnan(step) or (np.isfinite(step) and step != np.floor(step)):
                raise EngineError("integer", ":")
            return to_char(colon(codes(first)[0, 0], step, codes(last)[0, 0]))
        if any(is_complex(p) for p in parts):
            raise EngineError("complex", ":")
        parts = [plain(p) for p in parts]
        if any(is_mat(p) for p in parts):
            raise EngineError("scalar", ":")
        a, s, b = parts if len(parts) == 3 else (parts[0], np.float64(1), parts[1])
        return colon(a, s, b)
    if kind == "call":
        return results(node if end is None or node[1] in names else with_end(node, names, end), names, 1)[0]
    if kind in ("neg", "pos"):
        v = evaluate(node[1], names, end)
        if control_ref().is_system(v):
            return named("-" if kind == "neg" else "+", control_ref().operate, kind, v)
        refuse("-" if kind == "neg" else "+", v)
        if is_str(v):
            raise EngineError("strop", "-" if kind == "neg" else "+")
        if is_typed(v):
            return types_ref().negate(v) if kind == "neg" else v
        return tidy((np.negative if kind == "neg" else np.positive)(to_double(v)))
    if kind in ("'", ".'"):
        v = evaluate(node[1], names, end)
        if is_fn(v):
            raise EngineError("fnop", kind)
        if control_ref().is_system(v):
            raise EngineError("systemop", kind)
        if is_box(v):
            return _box(v, *v.v.T.shape, list(v.v.T.reshape(-1)))
        # ' also negates the imaginary parts, as MATLAB's ctranspose and numpy.conj.
        if is_complex(v) and kind == "'":
            return tidy(np.conj(v.T))
        return tidy(v.T) if is_mat(v) else v
    if kind == "not":
        v = evaluate(node[1], names, end)
        refuse("~", v)
        if is_str(v):
            raise EngineError("strop", "~")
        if handles_ref().is_onoff(v):
            return handles_ref().on_off(not v[0, 0])
        return np.logical_not(to_logical(v))
    if kind in ("&&", "||"):
        # The right side only when the left one does not decide.
        left = scalar_truth(evaluate(node[1], names, end), kind)
        if left == (kind == "||"):
            return np.array([[left]])
        return np.array([[scalar_truth(evaluate(node[2], names, end), kind)]])
    a, b = evaluate(node[1], names, end), evaluate(node[2], names, end)
    if kind == ".\\":
        # A .\ B is B ./ A, value by value. An error names .\.
        try:
            return evaluate(("./", ("value", b), ("value", a)), names)
        except EngineError as e:
            raise EngineError(e.code, ".\\" if e.name == "./" else e.name) from None
    if (control_ref().is_system(a) or control_ref().is_system(b)) and kind not in COMPARE:
        return named(kind, control_ref().operate, kind, a, b)
    if kind in ("==", "~=") and (is_objects(a) or is_objects(b)):
        a, b = handles_ref().same(names, kind, a, b)
    refuse(kind, a, b)
    if kind in COMPARE and any(map(handles_ref().is_onoff, (a, b))) and any(is_char(v) or is_str(v) for v in (a, b)):
        # h.Visible == 'on'
        sides = [v[0, 0] if handles_ref().is_onoff(v) else {"on": True, "off": False}.get((word_of(v) or "").lower()) for v in (a, b)]
        if None in sides:
            raise EngineError("onoff", kind)
        a, b = map(np.float64, sides if handles_ref().is_onoff(a) else sides[::-1])
    if kind in COMPARE:
        if is_str(a) or is_str(b):
            # A string compares with text only, as MATLAB: "1" == 1 is an error there, and so is a char matrix.
            other = b if is_str(a) else a
            if (is_absent(a) or is_absent(b)) and not is_box(other) and not is_str(other) and not is_char(other) and kind in ("==", "~="):
                return np.full(shape(other), kind == "~=")  # missing == 1 is false, as MATLAB
            if not is_str(other) and not (is_char(other) and other.shape[0] <= 1) or is_char(other) and (is_absent(a) or is_absent(b)):
                raise EngineError("strcompare", kind)
            sa, sb = to_str(a), to_str(b)
            broadcast(sa, sb)
            # < <= > >= go by the UTF-16 units, which is how Python orders these strs, one letter a unit. <missing>
            # is not below, above or equal to anything: only ~= is true with it.
            order = {"==": operator.eq, "~=": operator.ne, "<": operator.lt, "<=": operator.le, ">": operator.gt, ">=": operator.ge}[kind]
            f = np.frompyfunc(lambda x, y: (kind == "~=") if x is None or y is None else order(x, y), 2, 1)
            return np.asarray(f(sa, sb), dtype=bool).reshape(np.broadcast_shapes(sa.shape, sb.shape))
        if is_typed(a) or is_typed(b):
            return types_ref().compare(kind, a, b)
        x, y = as2d(to_double(a)), as2d(to_double(b))
        broadcast(x, y)
        # Complex values: == and ~= compare both parts, as numpy.equal; the order compares the real parts, as MATLAB.
        if (is_complex(x) or is_complex(y)) and kind not in ("==", "~="):
            return COMPARE[kind](x.real, y.real)
        return COMPARE[kind](x, y)
    if kind in ("&", "|"):
        if is_str(a) or is_str(b):
            raise EngineError("strop", kind)
        x, y = to_logical(a), to_logical(b)
        broadcast(x, y)
        return (np.logical_and if kind == "&" else np.logical_or)(x, y)
    if is_str(a) or is_str(b):
        # + joins strings, each pair with NumPy broadcasting; <missing> with anything is <missing>.
        if kind != "+":
            raise EngineError("strop", kind)
        if is_absent(a) or is_absent(b):
            raise EngineError("missing", kind)
        sa, sb = to_str(a), to_str(b)
        broadcast(sa, sb)
        join = np.frompyfunc(lambda x, y: None if x is None or y is None else x + y, 2, 1)
        out = join(sa, sb)
        return out.reshape(np.broadcast_shapes(sa.shape, sb.shape)).astype(object)
    if is_typed(a) or is_typed(b):
        return types_ref().operate(kind, a, b)
    a, b = to_double(a), to_double(b)
    one = lambda v: numel(v) == 1  # noqa: E731
    if kind == "*" and is_mat(a) and is_mat(b) and not one(a) and not one(b):
        return matmul(a, b)
    complex_ = is_complex(a) or is_complex(b)
    if complex_ and kind == "\\" and one(a):
        broadcast(a, b)
        with np.errstate(all="ignore"):
            return narrow(numeric_ref.lined("div", as2d(b), as2d(a), np.divide(as2d(b), as2d(a))))
    try:
        if kind == "/" and is_mat(b) and not one(b):
            return _numeric_out(numeric_ref.mrdivide(a, b))
        if kind == "\\":
            return _numeric_out(numeric_ref.mldivide(a, b))
    except numeric_ref.NumericError as e:
        raise EngineError(e.code, kind) from None
    if kind == "^" and ((is_mat(a) and not (complex_ and one(a))) or (is_mat(b) and not (complex_ and one(b)))):
        try:
            return tidy(np.asarray(linalg_ref.mpower(a, b)))
        except linalg_ref.LinalgError as e:
            raise EngineError(e.code, kind) from None
    broadcast(a, b)
    # A negative number to a power that is not whole is complex, as MATLAB: then numpy.power on complex128.
    if kind in ("^", ".^") and not complex_:
        x, y = np.broadcast_arrays(as2d(a), as2d(b))
        if np.any((x < 0) & np.isfinite(y) & (y != np.floor(np.where(np.isfinite(y), y, 0)))):
            complex_ = True
    if complex_:
        f = {"+": np.add, "-": np.subtract, "*": np.multiply, ".*": np.multiply, "/": np.divide, "./": np.divide,
             "^": cpower_ref, ".^": cpower_ref}[kind]
        # A product, quotient or power with a part that is not finite follows MATLAB's rule (numeric_ref.lined).
        op = {"*": "mul", ".*": "mul", "/": "div", "./": "div", "^": "pow", ".^": "pow"}.get(kind)
        with np.errstate(all="ignore"):
            x, y = as2d(a).astype(np.complex128), as2d(b).astype(np.complex128)
            if op == "pow":
                x = upper_side(x, y)
            out = f(x, y)
            return narrow(numeric_ref.lined(op, x, y, out, numeric_ref.powers) if op else out)
    return tidy(ARITHMETIC[kind](a, b))


# Figure statements, as (fewest, most) values. They give no value: ('draw', what) or ('figure', change).
FIGURE = {"plot": (1, 27), "semilogy": (1, 27), "loglog": (1, 27), "scatter": (2, 6), "bar": (1, 3), "histogram": (1, 2),
          "title": (1, 1), "xlabel": (1, 1), "ylabel": (1, 1), "legend": (0, np.inf), "grid": (0, 1), "hold": (0, 1), "box": (0, 1),
          "axis": (1, 5), "subplot": (1, 3), "plot3": (3, 36), "surf": (1, 4), "mesh": (1, 4), "imagesc": (1, 4),
          "text": (3, 4), "colorbar": (0, 1), "view": (1, 2), "zlabel": (1, 1), "semilogx": (1, 27), "stairs": (1, 3),
          "stem": (1, 3), "fill": (3, 27), "quiver": (2, 6), "contour": (1, 5), "contourf": (1, 5), "errorbar": (2, 6),
          "area": (1, 3), "polarplot": (1, 27), "colormap": (1, 1), "shading": (1, 1), "xlim": (1, 1), "ylim": (1, 1), "zlim": (1, 1),
          "clim": (1, 1), "rlim": (1, 1), "thetalim": (1, 1), "xline": (1, 3), "yline": (1, 3), "barh": (1, 3), "pie": (1, 3), "scatter3": (3, 7), "fplot": (1, 5),
          "boxplot": (1, 2), "patch": (3, 4), "xticks": (1, 1), "yticks": (1, 1), "xticklabels": (1, 1), "yticklabels": (1, 1), "xscale": (1, 1),
          "yscale": (1, 1), "zscale": (1, 1), "sgtitle": (1, 1), "yyaxis": (1, 1),
          "figure": (0, 1), "close": (0, 1), "clf": (0, 0), "drawnow": (0, 1), "pause": (0, 1)}
# The most plots of the page.
MAX_FIGURE = 999
# The statements of plots.js (plots_ref.py). Text with a size, a weight and a color, and plots with a face color.
NEW_PLOTS = {"pie", "fplot", "boxplot", "patch", "xticks", "yticks", "xticklabels", "yticklabels", "xscale", "yscale", "zscale", "yyaxis"}
WRITTEN = {"title", "xlabel", "ylabel", "zlabel", "text", "sgtitle"}
FILLED = {"bar", "barh", "area", "histogram"}
EXTRA = {**dict.fromkeys(WRITTEN, 10), **dict.fromkeys(FILLED, 6), "boxplot": 4}
LIMITS = {"xlim": "x", "ylim": "y", "zlim": "z", "clim": "c", "rlim": "r", "thetalim": "theta"}
# The plots that take options after their values, up to 5 pairs over the counts above.
LINED = {"plot", "semilogy", "loglog", "semilogx", "polarplot", "plot3", "stairs", "stem", "errorbar", "quiver", "xline", "yline", "fplot"}
LINE_NAMES = {"linewidth", "color", "linestyle", "marker", "displayname"}
COLOR_WORDS = {"red": "r", "green": "g", "blue": "b", "cyan": "c", "magenta": "m", "yellow": "y", "black": "k", "white": "w"}
MARKER_WORDS = {"square": "s", "diamond": "d", "pentagram": "p", "hexagram": "h"}
PLOTS = {"plot", "semilogy", "loglog", "semilogx", "polarplot"}
MAX_LINES, MAX_LEVELS = 9, 100
MAX_FACES = 10000
# A MATLAB line spec: a line, a marker and a color, each at most once, in any order.
SPEC_PART = re.compile(r"(--|-\.|-|:)|([o+*.xsd^v<>ph])|([rgbcmykw])")
COMMAND = re.compile(r"^(\s*)(rng|hold|grid|box|axis|legend|colorbar|colormap|shading|xlim|ylim|zlim|clim|rlim|thetalim|warning|yyaxis|xscale|yscale|zscale|xticks|yticks|xticklabels|yticklabels|close|drawnow|cla)(\s+)([A-Za-z]+)(\s*;?\s*(?:%.*)?)$")


# axis takes some words, as axis equal tight.
AXIS_COMMAND = re.compile(r"^(\s*)axis((?:\s+[A-Za-z][A-Za-z0-9]*)+)(\s*;?\s*(?:%.*)?)$")


def command(text):
    """MATLAB's command syntax for rng and the figure words: hold on is hold('on'), rng default is rng('default')."""
    m = AXIS_COMMAND.match(text)
    if m:
        return f"{m[1]}axis({', '.join(chr(39) + w + chr(39) for w in m[2].split())}){m[3]}"
    m = COMMAND.match(text)
    return f"{m[1]}{m[2]}('{m[4]}'){m[5]}" if m else text


def line_spec(text):
    spec, pos = {"line": None, "marker": None, "color": None}, 0
    while pos < len(text):
        m = SPEC_PART.match(text, pos)
        key = m and ("line" if m[1] else "marker" if m[2] else "color")
        if not m or spec[key] is not None:
            return None
        spec[key] = m[0]
        pos = m.end()
    return {"line": spec["line"] or ("none" if spec["marker"] else "-"), "marker": spec["marker"] or "none",
            "color": spec["color"]}


def word(name, v):
    """One row of char or one string, as text."""
    if is_str(v):
        if v.size != 1:
            raise EngineError("textrow", name)
        if v[0, 0] is None:
            raise EngineError("missing", name)
        return v[0, 0]
    if not is_char(v):
        raise EngineError("needtext", name)
    if v.shape[0] > 1:
        raise EngineError("textrow", name)
    return text_of(v)


def in_label(x):
    """A number as %g writes it, with 6 digits, as MATLAB writes the numbers of a label."""
    return "NaN" if math.isnan(x) else ("-Inf" if x < 0 else "Inf") if math.isinf(x) else "%g" % (x + 0.0)


def lines_in(name, v, inside=False):
    """The lines of a label, as MATLAB: the rows of a char array, the strings of an array, the numbers of a row or column (a matrix of
    them has no text), or those of each part of a cell array."""
    v = plain_typed(v)
    if is_str(v):
        return [s or "" for s in v.reshape(-1, order="F")]
    if is_char(v):
        return [text_of(row) for row in v] if v.size else [""]
    if is_cell(v) and not inside:
        return [line for part in _items_f(v) for line in lines_in(name, part, True)]
    if is_box(v) or is_fn(v) or is_logical(v):
        raise EngineError("needtext", name)
    return [in_label(float(x)) for x in np.real(as2d(v)).reshape(-1)] if numel(v) and is_vector(v) else [""]


def label_of(name, v):
    return "\n".join(lines_in(name, v))


def labels_of(name, v, n):
    """The labels of n places: one for all, or a list with one for each, when v is a cell array, a string array or, for text, a char
    array with as many parts as places."""
    parts = numel(v) if is_cell(v) or is_str(v) else v.shape[0] if is_char(v) else 1
    if n == 1 or parts <= 1 or (is_char(v) and name != "text"):
        return {"label": label_of(name, v)}
    if parts != n:
        raise EngineError("size", name)
    return {"label": "", "labels": ["\n".join(lines_in(name, p, True)) for p in _items_f(v)] if is_cell(v) else lines_in(name, v)}


def vector(name, v):
    if is_char(v) or is_str(v):
        raise EngineError("text", name)
    if is_complex(v):
        raise EngineError("complexplot" if name in PLOTS else "complex", name)
    if not is_vector(v) and numel(v):
        raise EngineError("plotvec", name)
    return as2d(v).reshape(-1).astype(np.float64)


def points_of(name, values):
    """The coordinates of points: a single value goes with every point, as MATLAB."""
    at = [vector(name, v) for v in values]
    try:
        return [v.copy() for v in np.broadcast_arrays(*at)]
    except ValueError:
        raise EngineError("size", name) from None


def drawable(name, v):
    """A real value to draw, as engine.js drawable."""
    if is_char(v) or is_str(v):
        raise EngineError("text", name)
    if is_complex(v):
        raise EngineError("complexplot" if name in PLOTS else "complex", name)
    return v


def line_pairs(name, xv, yv):
    """The (x, y) lines of plot(x, y), as MATLAB: a vector against a matrix goes along its columns when the vector's
    length is its number of rows, else along its rows; two matrices of one size go column by column."""
    flat = lambda v: as2d(v).reshape(-1).astype(np.float64)  # noqa: E731
    if is_vector(xv) and is_vector(yv):
        x, y = flat(xv), flat(yv)
        if x.size != y.size:
            raise EngineError("size", name)
        return [(x, y)]
    if is_vector(xv) or is_vector(yv):
        v, m = (xv, yv) if is_vector(xv) else (yv, xv)
        t = flat(v)
        if t.size == m.shape[0]:
            lines = [m[:, j].astype(np.float64) for j in range(m.shape[1])]
        elif t.size == m.shape[1]:
            lines = [m[i, :].astype(np.float64) for i in range(m.shape[0])]
        else:
            raise EngineError("size", name)
        return [(t, w) if is_vector(xv) else (w, t) for w in lines]
    if xv.shape != yv.shape:
        raise EngineError("size", name)
    return [(xv[:, j].astype(np.float64), yv[:, j].astype(np.float64)) for j in range(xv.shape[1])]


def _round_step(span, count):
    """figure.js roundStep: 1, 2 or 5 times a power of ten near span / count."""
    raw = span / count
    power = 10.0 ** math.floor(math.log10(raw))
    m = raw / power
    return (1 if m <= 1 else 2 if m <= 2 else 5 if m <= 5 else 10) * power


def axis_ticks(lo, hi, count=5):
    """The ticks of figure.js axis(lo, hi, count), the same steps in Python doubles."""
    big = np.finfo(np.float64).max
    step = _round_step(hi / 2 - lo / 2, count / 2)
    if lo == hi or not step > 0 or not math.isfinite(step) or (hi - lo) / step > 100:
        wide = max(abs(lo), abs(hi)) / 10
        room = wide if wide > 1e-300 else 1.0
        lo, hi = max(lo - room, -big), min(hi + room, big)
        step = _round_step(hi / 2 - lo / 2, count / 2)
    first, last = math.floor(lo / step), math.ceil(hi / step)
    if first * step > lo:
        first -= 1
    if last * step < hi:
        last += 1
    if not math.isfinite(first * step):
        first += 1
    if not math.isfinite(last * step):
        last -= 1
    ticks = []
    k = first
    while k <= last and len(ticks) < 50:
        t = k * step
        ticks.append(t if t != 0 else 0.0)
        k += 1
    return ticks


def levels_of(name, z, v):
    """The levels of contour and contourf, as engine.js levelsOf (decision 48)."""
    fin = z[np.isfinite(z)]
    lo, hi = (float(fin.min()), float(fin.max())) if fin.size else (math.nan, math.nan)
    first = [lo] if name == "contourf" else []
    if v is None:
        return np.array(first + [t for t in axis_ticks(lo, hi, 10) if lo < t <= hi] if lo < hi else [], dtype=np.float64)
    t = None if is_char(v) or is_str(v) or is_complex(v) or is_fn(v) else [float(x) for x in as2d(to_double(v)).reshape(-1)]
    # The levels are one number or a vector, as MATLAB: a matrix is an error. [] gives none.
    if t is None or (is_mat(v) and min(v.shape) > 1) or not all(math.isfinite(x) for x in t):
        raise EngineError("levels", name)
    if len(t) == 1:
        count = math.floor(t[0])
        if not 0 <= count <= MAX_LEVELS:
            raise EngineError("levels", name)
        if not lo < hi or not count:
            return np.zeros(0)
        return np.concatenate([first, np.linspace(lo, hi, count + 2)[1:-1]])
    out = []
    for x in sorted(t):
        if not out or x != out[-1]:
            out.append(x)
    if len(out) > MAX_LEVELS:
        raise EngineError("levels", name)
    return np.array([x + 0.0 for x in out], dtype=np.float64)


def lower_of(v):
    """One row of text in lower case, or None."""
    if is_str(v):
        return v[0, 0].lower() if v.size == 1 and v[0, 0] is not None else None
    return text_of(v).lower() if is_char(v) and v.shape[0] == 1 else None


def color_of(v):
    """A color as a letter of rgbcmykw or a code #rrggbb, from a letter, a name, a code or [r g b]. None for anything else."""
    if is_char(v) or is_str(v):
        w = v[0, 0] if is_str(v) and v.size == 1 else text_of(v) if is_char(v) and v.shape[0] == 1 else None
        if w is None:
            return None
        if w.lower() in COLOR_WORDS or w in list("rgbcmykw"):
            return COLOR_WORDS.get(w.lower(), w)
        if not re.fullmatch("#([0-9a-fA-F]{3}){1,2}", w):
            return None
        code = (w if len(w) == 7 else "#" + "".join(c * 2 for c in w[1:])).lower()
    else:
        if is_fn(v) or is_box(v) or is_complex(v) or as2d(v).shape != (1, 3):
            return None
        rgb = as2d(to_double(v))[0].astype(np.float64)
        if not np.all((rgb >= 0) & (rgb <= 1)):
            return None
        code = "#%02x%02x%02x" % tuple(int(math.floor(t * 255 + 0.5)) for t in rgb)
    return {"#000000": "k", "#ffffff": "w"}.get(code, code)


def rgb_in(v):
    """The numbers of a color [r g b], which h.Color gives back as they were. None for a color with a name."""
    return None if is_char(v) or is_str(v) else [float(x) for x in as2d(to_double(v)).reshape(-1)]


def color_kept(more, key, v):
    """The last color of the options, by the name of its property."""
    more.pop("tones", None)
    if rgb_in(v):
        more["tones"] = {key: rgb_in(v)}


def text_options(name, values):
    """The values of title, text and the like without their options, and the style, or None."""
    k = 1
    if name == "text":
        k = next((i + 1 for i, v in enumerate(values) if i >= 2 and (is_char(v) or is_str(v) or is_cell(v))), len(values))
    pairs, style = values[k:], {}
    if not pairs:
        return values, None
    if len(pairs) % 2:
        raise EngineError("fontopt", name)
    for key, v in zip(map(lower_of, pairs[::2]), pairs[1::2]):
        if key == "fontsize":
            ok = not (is_char(v) or is_str(v) or is_box(v) or is_fn(v) or is_logical(v) or is_complex(v)) and as2d(v).size == 1
            style["size"] = float(as2d(v)[0, 0]) if ok else math.nan
            if not 0 < style["size"] <= 72:
                raise EngineError("fontopt", name)
            continue
        part, good = {"fontweight": ("weight", ("normal", "bold")), "color": ("color", None),
                      "horizontalalignment": ("align", ("left", "center", "right") if name == "text" else ())}.get(key, (None, ()))
        style[part] = color_of(v) if good is None else lower_of(v)
        if style[part] is None or (good is not None and style[part] not in good):
            raise EngineError("fontopt", name)
        if good is None:
            style.pop("rgb", None)
            style.update({"rgb": rgb_in(v)} if rgb_in(v) else {})
    return values[:k], style


def fill_options(name, values):
    """The values of bar, barh, area and histogram without their options, and (stacked, color, more), or None."""
    said = lambda v: is_char(v) or is_str(v)  # noqa: E731
    k = next((i for i, v in enumerate(values) if said(v)), None)
    if k is None:
        return values, None
    if k == 0:
        raise EngineError("text", name)
    rest, stacked, color, more = list(values[k:]), None, None, {}
    while rest and name in ("bar", "barh") and said(rest[0]):
        w, c = lower_of(rest[0]), color_of(rest[0])
        if w in ("stacked", "grouped") and stacked is None:
            stacked = w == "stacked"
        elif c and not color:
            color = c
        else:
            break
        rest.pop(0)
    if len(rest) % 2:
        raise EngineError("baropt", name)
    for key, v in zip(map(lower_of, rest[::2]), rest[1::2]):
        if key == "facecolor":
            more.pop("flat", None)
            if name in ("bar", "barh") and lower_of(v) == "flat":
                # The color of each bar comes from its CData.
                more["flat"], color = True, None
                more.pop("tones", None)
                continue
            color = "none" if lower_of(v) == "none" else color_of(v)
            if color is not None:
                color_kept(more, "FaceColor", v)
        if key not in ("facecolor", "displayname") or (color is None if key == "facecolor" else not said(v)):
            raise EngineError("baropt", name)
        if key == "displayname":
            more["name"] = word(name, v)
    return values[:k], (bool(stacked), color, more)


def bars_of(name, values, stacked):
    """bar and barh: one series for each column. Stacked, each goes from y0 to y."""
    more = {}
    if len(values) == 3 or (len(values) == 2 and numel(values[1]) == 1 and numel(values[0]) != 1):
        # One more number at the end is the width of the bars.
        w = as2d(to_double(drawable(name, values[-1]))).reshape(-1)
        if w.size != 1 or not 0 <= w[0] < np.inf:
            raise EngineError("barwidth", name)
        more, values = {"wide": float(w[0])}, values[:-1]
    y = as2d(drawable(name, values[-1])).astype(np.float64)
    if len(values) == 1 and y.shape == (0, 0):
        return []
    # bar(x, y) with one x and a row y is one group.
    lone = is_vector(values[-1]) and not (len(values) == 2 and numel(values[0]) == 1 and y.shape[0] == 1 and y.shape[1] > 1)
    if lone:
        y = y.reshape(-1, 1)
    x = vector(name, values[0]) if len(values) == 2 else np.arange(1, y.shape[0] + 1, dtype=np.float64)
    if x.size != y.shape[0] or not y.shape[1]:
        raise EngineError("size", name)
    # The bars go from the left to the right, each at its own x. One with an x that is NaN or Inf is not drawn.
    at = np.flatnonzero(np.isfinite(x))
    at = at[np.argsort(x[at], kind="stable")]
    x, y = x[at], y[at]
    if np.any(np.diff(x) == 0):
        raise EngineError("barx", name)
    if y.shape[1] > MAX_LINES:
        raise EngineError("lines9", name)
    spec = {"line": "none", "marker": "none", "color": None}
    if lone:
        return [{"x": x, "y": y[:, 0], "spec": spec, **more}]
    if not stacked:
        return [{"x": x, "y": y[:, j], "spec": spec, "group": [j, y.shape[1]], **more} for j in range(y.shape[1])]
    # The bars above 0 add up, and so do those below.
    out = []
    for j in range(y.shape[1]):
        v, before = y[:, j], np.where(np.isfinite(y[:, :j]), y[:, :j], 0.0)
        low = np.zeros(x.size)
        for t in before.T:
            low = np.where(np.where(v < 0, t < 0, t >= 0), low + t, low)
        out.append({"x": x, "y": low + v, "y0": low, "v": v, "spec": spec, **more})
    return out


def line_options(name, values):
    """(values, None), or the values before the options with the changes to the spec and the other keys of each series."""
    k = next((i for i, v in enumerate(values) if lower_of(v) in LINE_NAMES), None)
    if k is None:
        return values, None
    pairs, spec, more = values[k:], {}, {}
    if len(pairs) % 2:
        raise EngineError("lineopt", name)
    for key, v in zip(map(lower_of, pairs[::2]), pairs[1::2]):
        said = is_char(v) or is_str(v)
        if key == "color":
            spec["color"] = color_of(v)
            if spec["color"] is None:
                raise EngineError("lineopt", name)
            color_kept(more, "Color", v)
            continue
        if key not in LINE_NAMES or said == (key == "linewidth"):
            raise EngineError("lineopt", name)
        if key == "linewidth":
            w = math.nan if is_box(v) or is_fn(v) or is_logical(v) or is_complex(v) or as2d(v).size != 1 else float(as2d(v)[0, 0])
            if not 0 < w <= 50:
                raise EngineError("lineopt", name)
            more["width"] = w
            continue
        t = word(name, v)
        if key == "displayname":
            more["name"] = t
        elif key == "linestyle":
            spec["line"] = t
            if t not in ("-", "--", ":", "-.", "none"):
                raise EngineError("lineopt", name)
        else:
            spec["marker"] = MARKER_WORDS.get(t, t)
            if spec["marker"] not in ["none", *"o+*.xsd^v<>ph"]:
                raise EngineError("lineopt", name)
    return values[:k], (spec, more)


def limits_of(name, v):
    """The limits of one axis: a word, or two numbers with None for an end left to the data."""
    room = name in ("xlim", "ylim", "zlim")
    if is_char(v) or is_str(v):
        w = word(name, v)
        if w != "auto" and not (room and w == "tight"):
            raise EngineError("limits", name)
        return w
    t = [] if is_complex(v) else [float(x) for x in as2d(to_double(v)).reshape(-1)]
    if len(t) != 2 or not t[0] < t[1] or (not room and not all(map(math.isfinite, t))) or (name == "thetalim" and t[1] - t[0] > 360):
        raise EngineError("limits", name)
    return [x if math.isfinite(x) else None for x in t]


def legend_of(name, values):
    """The names of legend, 'show', or None for off."""
    # The options were taken out before (handles_ref.statement).
    if any(lower_of(v) in ("location", "orientation", "fontsize") for v in values):
        raise EngineError("legendopt", name)
    if not values:
        return "show"
    if len(values) == 1 and is_cell(values[0]):
        return list(texts_of(name, values[0]).reshape(-1))
    refuse(name, *values)
    out = []
    for v in values:
        if is_str(v):
            items = list(v.reshape(-1, order="F"))
            if None in items:
                raise EngineError("missing", name)
            out.extend(items)
        else:
            out.append(word(name, v))
    if len(out) == 1:
        if out[0] in ("off", "hide"):
            return None
        if out[0] == "show":
            return "show"
        if out[0] in ("toggle", "boxon", "boxoff"):
            raise EngineError("legendopt", name)
    return out


def quiver_of(name, values, grid):
    """quiver as engine.js quiverOf: the tails, and the arrows scaled so the longest is 0.9 of the step, times s."""
    spec, off = line_spec(""), False
    if is_char(values[-1]) or is_str(values[-1]):
        t, values = word(name, values[-1]), values[:-1]
        off = t == "off" and len(values) % 2 == 0
        spec = spec if off else line_spec(t)
        if spec is None or spec["marker"] != "none":
            raise EngineError("linespec2", name)
    n = len(values)
    if not 2 <= n <= 5:
        raise EngineError("arity", name)
    U, V = (grid(v) for v in (values[2:4] if n >= 4 else values[0:2]))
    if U.shape != V.shape:
        raise EngineError("size", name)
    rows, cols = U.shape
    N = rows * cols
    s = 0.0 if off else 1.0
    if n in (3, 5):
        t = values[-1]
        if is_mat(t) or not math.isfinite(t) or t < 0:
            raise EngineError("quiverscale", name)
        s = float(t)

    def axis_of(v, along):
        g = grid(v)
        if g.shape == (rows, cols):
            return g.reshape(-1)
        if (g.shape[0] == 1 or g.shape[1] == 1) and g.size == (cols if along == "x" else rows) and rows > 1 and cols > 1:
            t = g.reshape(-1)
            return (np.tile(t, rows) if along == "x" else np.repeat(t, cols)).astype(np.float64)
        raise EngineError("size", name)
    if n >= 4:
        x, y = axis_of(values[0], "x"), axis_of(values[1], "y")
    else:
        x = np.tile(np.arange(1, cols + 1, dtype=np.float64), rows)
        y = np.repeat(np.arange(1, rows + 1, dtype=np.float64), cols)
    u, v = U.reshape(-1), V.reshape(-1)
    factor = 1.0
    if s > 0:
        m = k = math.sqrt(N) if rows == 1 or cols == 1 else None
        if m is None:
            m, k = rows, cols

        def span(t):
            f = t[np.isfinite(t)]
            return float(f.max()) - float(f.min()) if f.size else 0.0
        dx, dy = span(x) / k, span(y) / m
        step = dx * dx + dy * dy
        longest = 0.0
        if step > 0:
            for a, b in zip(u, v):
                with np.errstate(all="ignore"):
                    ln = float(np.sqrt((np.float64(a) * a + np.float64(b) * b) / step))
                if ln > longest:
                    longest = ln
        factor = s * 0.9 / longest if longest > 0 and math.isfinite(longest) else s * 0.9
    if factor != 1:
        with np.errstate(all="ignore"):
            u, v = u * factor, v * factor
    return {"x": x, "y": y, "u": u.astype(np.float64), "v": v.astype(np.float64),
            "ug": U.reshape(-1).astype(np.float64), "vg": V.reshape(-1).astype(np.float64), "spec": spec}


def errorbars_of(name, values):
    """errorbar as engine.js errorbarsOf: the points of each line and how far its bars go on each side, or None."""
    text = lambda v: is_char(v) or is_str(v)  # noqa: E731
    n = len(values)
    while n and text(values[n - 1]):
        n -= 1
    words = values[n:]
    if n not in (2, 3, 4, 6) or len(words) > 2:
        raise EngineError("arity", name)
    way, spec = "vertical", line_spec("")
    if words and word(name, words[0]) in ("vertical", "horizontal", "both"):
        if n == 6:
            raise EngineError("arity", name)
        way, words = word(name, words[0]), words[1:]
    if words:
        spec = line_spec(word(name, words[0])) if len(words) == 1 else None
        if spec is None:
            raise EngineError("linespec", name)
    first = 1 if n == 2 else 2
    nums = [None if k >= first and is_mat(v) and not text(v) and not is_complex(v) and v.size == 0 else drawable(name, v)
            for k, v in enumerate(values[:n])]
    # Everything as columns: a vector y is one column.
    y = as2d(nums[first - 1]).astype(np.float64)
    vec = is_vector(nums[first - 1])

    def column(v):
        a = as2d(v).astype(np.float64)
        if vec:
            if not is_vector(v) or a.size != y.size:
                raise EngineError("size", name)
            return a.reshape(-1, 1)
        if is_vector(v) or a.shape != y.shape:
            raise EngineError("size", name)
        return a
    size = (y.size, 1) if vec else y.shape
    if n == 2:
        x = np.tile(np.arange(1, size[0] + 1, dtype=np.float64)[:, None], (1, size[1]))
    elif not vec and is_vector(nums[0]):
        t = as2d(nums[0]).astype(np.float64).reshape(-1, 1)
        if t.size != size[0]:
            raise EngineError("size", name)
        x = np.tile(t, (1, size[1]))
    else:
        x = column(nums[0])
    y = y.reshape(size)
    lens = [None if v is None else column(v) for v in nums[first:]]
    if size[1] > MAX_LINES:
        raise EngineError("lines9", name)
    pair, none = (lens * 2)[:2], [None, None]
    if len(lens) == 4:
        bars = lens
    else:
        bars = (none if way == "horizontal" else pair) + (none if way == "vertical" else pair)
    return [{"x": x[:, j], "y": y[:, j], "spec": spec,
             **{k: None if b is None else b[:, j] for k, b in zip(("yneg", "ypos", "xneg", "xpos"), bars)}} for j in range(size[1])]


def areas_of(name, values):
    """area as engine.js areasOf: the columns stacked by np.cumsum, with the rows in the order of x."""
    nums = [drawable(name, v) for v in values]
    base = 0.0
    if len(nums) == 3 or (len(nums) == 2 and numel(nums[1]) == 1 and numel(nums[0]) != 1):
        b = nums.pop()
        if numel(b) != 1:
            raise EngineError("scalar", name)
        base = float(as2d(b).astype(np.float64)[0, 0])
        if not math.isfinite(base):
            raise EngineError("areax", name)
    y = as2d(nums[-1]).astype(np.float64)
    if is_vector(nums[-1]):
        y = y.reshape(-1, 1)
    if y.shape[1] > MAX_LINES:
        raise EngineError("lines9", name)
    x = np.arange(1, y.shape[0] + 1, dtype=np.float64)
    if len(nums) == 2:
        x = vector(name, nums[0])
        if x.size != y.shape[0]:
            raise EngineError("size", name)
        if not np.all(np.isfinite(x)):
            raise EngineError("areax", name)
        order = np.argsort(x, kind="stable")
        x, y = x[order], y[order]
    top = np.cumsum(y, axis=1)
    low = np.concatenate([np.full((y.shape[0], 1), base), top[:, :-1]], axis=1)
    return [{"x": x, "y": top[:, j], "y0": low[:, j], "v": y[:, j], "spec": line_spec(""), "base": base} for j in range(y.shape[1])]


def real_call(name, f, v, names):
    """One real value of a handle, as engine.js caller."""
    out = call_fn(f, [v], names, 1)[0]
    refuse(name, out)
    if is_complex(out):
        raise EngineError("realonly", name)
    return out


def formula(name, text, names):
    """The function of a text of fplot, such as 'x^2', in the one variable it has, or one with that name, such as 'sin'. None for a
    text that is not one."""
    if re.fullmatch(r"[A-Za-z]\w*", text, re.ASCII) and ((known(text) and text not in FREE) or text in KEYWORDS):
        return Fn(name=text, text="@" + text)
    found = {w for w in re.findall(r"(?<![\w.])[A-Za-z]\w*(?![\w(])", text, re.ASCII)
             if w not in ("pi", "i", "j", "Inf", "inf", "NaN", "nan", "eps")}
    if len(found) > 1 or not text.strip():
        return None
    made = tree(f"@({next(iter(found), 'x')}) {text}")
    return evaluate(made, names) if made and made[0] == "lambda" else None


# Where MATLAB R2026b stops with a logical value in a plot (matlab_refused.json). patch stops at a logical color, its
# last value.
PLOT_NO_LOGICAL = {"xline": [0], "yline": [0], "pie": [0], "boxplot": [0], "text": [0, 1], "xticks": [0], "yticks": [0],
                   "xticklabels": [0], "yticklabels": [0]}


def page_call(name, values):
    """figure, close, clf, drawnow and pause, which the page carries out. The number of a plot is one double, a whole
    number from 1 to MAX_FIGURE, as MATLAB R2026b takes it. drawnow and pause give no value, as rng."""
    v = values[0] if values else None
    one = isinstance(v, (float, np.float64)) and not isinstance(v, (bool, np.bool_))
    if name == "drawnow":
        if values and not (is_char(v) and np.shape(v)[0] == 1 and text_of(v) == "limitrate"):
            raise EngineError("drawnow", name)
        return "rng", None
    if name == "pause":
        s = 0.0 if not values else float(plain_typed(v)) if is_typed(v) and numel(plain_typed(v)) == 1 else float(v) if one else np.nan
        if not np.isfinite(s):
            raise EngineError("pause", name)
        return "rng", None
    if name == "clf":
        return "figure", {"clf": True}
    if not values:
        return "figure", {"open": None} if name == "figure" else {"close": None}
    if name == "close" and is_char(v) and np.shape(v)[0] == 1 and text_of(v) == "all":
        return "figure", {"close": "all"}
    if not (one and float(v).is_integer() and 1 <= v <= MAX_FIGURE):
        raise EngineError("fignum", name)
    return "figure", {"open": float(v)} if name == "figure" else {"close": float(v)}


def figure_call(node, names):
    """What engine.js gives for a figure statement: ('draw', {kind, series}) or ('figure', {key: value})."""
    name, args = node[1], node[2:]
    fewest, most = FIGURE[name]
    values = evaluate_all(args, names) if any(a[0] == "get" for a in args) else None
    n = len(args) if values is None else len(values)
    if not fewest <= n <= most + 10 * (name in LINED) + EXTRA.get(name, 0) or (name == "subplot" and n == 2):
        raise EngineError("arity", name)
    if values is None:
        values = [evaluate(a, names) for a in args]
    if any(k < len(values) and is_logical(values[k]) for k in PLOT_NO_LOGICAL.get(name, [len(values) - 1] if name == "patch" else [])):
        raise EngineError("nological", name)
    if name in ("figure", "close", "clf", "drawnow", "pause"):
        return page_call(name, values)
    # view takes doubles, as MATLAB: no logical value, and a single or an integer only as the one number of view(3).
    if name == "view" and (any(is_logical(v) for v in values)
                           or (any(is_typed(v) for v in values) and not (len(values) == 1 and numel(plain_typed(values[0])) == 1))):
        raise EngineError("view", name)
    values = [plain_typed(v) for v in values]
    if name == "legend":
        return "figure", {"legend": legend_of(name, values)}
    if name not in NEW_PLOTS and name not in WRITTEN and name not in ("xline", "yline"):
        refuse(name, *values)
    if name == "subplot" and n == 3 and any(is_logical(v) for v in values[:2]):
        raise EngineError("nological", name)
    if name in WRITTEN:
        values, style = text_options(name, values)
        if not fewest <= len(values) <= most:
            raise EngineError("arity", name)
        if name == "text":
            # The text of text is text or a cell array, as MATLAB: a number alone is an error there.
            last = values[-1]
            if not is_char(last) and not is_str(last) and not is_cell(last):
                raise EngineError("needtext", name)
            refuse(name, *values[:-1])
            at = [vector(name, v) for v in values[:-1]]
            if any(v.size != at[0].size for v in at):
                raise EngineError("size", name)
            return "draw", {"kind": name, "series": [{**dict(zip("xyz", at)), **labels_of(name, last, at[0].size), **({"style": style} if style else {})}]}
        return "figure", {name: label_of(name, values[0]), **({name + "Style": style} if style else {})}
    if name in FILLED:
        values, look = fill_options(name, values)
        if not fewest <= len(values) <= most:
            raise EngineError("arity", name)
        series = (areas_of(name, values) if name == "area" else figure_draw(name, values, names)[1]["series"] if name == "histogram"
                  else bars_of(name, values, look is not None and look[0]))
        if look:
            series = [{**sr, "spec": {**sr["spec"], "color": look[1]}, **look[2]} for sr in series]
        return "draw", {"kind": name, "series": series}
    if name in LINED:
        values, options = line_options(name, values)
        if not fewest <= len(values) <= most:
            raise EngineError("arity", name)
        if options:
            kind, out = figure_draw(name, values, names)
            series = [{**sr, "spec": {**sr["spec"], **options[0]}, **options[1]} for sr in out["series"]]
            return kind, {"kind": name, "series": series}
    return figure_draw(name, values, names)


def figure_draw(name, values, names):
    """figure_call with the values of the call, without options."""
    n = len(values)
    text = lambda v: is_char(v) or is_str(v)  # noqa: E731
    if name in NEW_PLOTS:
        import plots_ref
        return plots_ref.run(name, values, lambda f, v: real_call(name, f, v, names), lambda text: formula(name, text, names))
    if name in LIMITS:
        return "figure", {"limits": [LIMITS[name], limits_of(name, values[0])]}
    if name in ("xline", "yline"):
        refuse(name, *values[:2])
        at = vector(name, values[0])
        if not at.size:
            raise EngineError("crossat", name)
        spec = line_spec(word(name, values[1]) if n > 1 else "")
        if spec is None or spec["marker"] != "none":
            raise EngineError("linespec2", name)
        return "draw", {"kind": name, "series": [{"at": at, "spec": spec, **(labels_of(name, values[2], at.size) if n > 2 else {"label": ""})}]}
    if name in ("scatter", "scatter3"):
        k = 2 if name == "scatter" else 3
        at = points_of(name, values[:k])
        rest, more, color = list(values[k:]), {}, None

        def bad():
            raise EngineError("scatteropt", name)
        # The size of the markers, in points squared: one for all, one for each, or []. Then their color, or a value for each.
        if rest and not text(rest[0]):
            v = rest.pop(0)
            size = None if is_complex(v) else as2d(to_double(v)).reshape(-1).astype(np.float64)
            if size is None or size.size not in (0, 1, at[0].size) or not np.all(np.isnan(size) | ((size > 0) & np.isfinite(size))):
                bad()
            if size.size:
                more["size"] = size
            if rest and not text(rest[0]):
                tone = rest.pop(0)
                color = color_of(tone)
                if color is None:
                    each = None if is_complex(tone) else as2d(to_double(tone)).astype(np.float64)
                    if each is not None and each.shape == (at[0].size, 3) and np.all((each >= 0) & (each <= 1)):
                        # One color for each point.
                        more["tints"] = each.reshape(-1)
                    elif each is None or not each.size or each.size != at[0].size:
                        bad()
                    else:
                        more["c"] = each.reshape(-1)
                else:
                    color_kept(more, "CData", tone)
        mark, filled = None, {}
        for v in rest:
            if not text(v):
                bad()
            w = word(name, v)
            if w == "filled" and not filled:
                filled = {"filled": True}
                continue
            if w in COLOR_WORDS and not color and "c" not in more and "tints" not in more:
                color = COLOR_WORDS[w]
                continue
            spec = line_spec(w) if w and not re.search("[-:]", w) else None
            if spec is None or mark or (spec["color"] and (color or "c" in more or "tints" in more)):
                bad()
            mark = spec
        mark = mark or {"marker": "none", "color": None}
        spec = {"line": "none", "marker": mark["marker"] if mark["marker"] != "none" else "o", "color": color or mark["color"]}
        return "draw", {"kind": name, "series": [{**dict(zip("xyz", at)), "spec": spec, **filled, **more}]}
    if name in PLOTS or name in ("stairs", "stem"):
        series, i = [], 0
        while i < n:
            if i + 1 < n and not text(values[i + 1]):
                lines = line_pairs(name, drawable(name, values[i]), drawable(name, values[i + 1]))
                i += 2
            else:
                if i > 0:
                    raise EngineError("arity", name)
                v = values[i]
                # plot(z) of complex z draws its imaginary parts against its real parts, as MATLAB; a matrix, by columns.
                if is_complex(v) and name == "polarplot":
                    t, r = angle_ref(v), np.abs(v)
                    lines = ([(t.reshape(-1), r.reshape(-1))] if is_vector(v) else [(t[:, j], r[:, j]) for j in range(v.shape[1])])
                elif is_complex(v):
                    lines = ([(v.real.reshape(-1).copy(), v.imag.reshape(-1).copy())] if is_vector(v)
                             else [(v[:, j].real.copy(), v[:, j].imag.copy()) for j in range(v.shape[1])])
                else:
                    drawable(name, v)
                    a = as2d(v).astype(np.float64)
                    at = ((lambda k: linspace_ref(0, 2 * np.pi, k)) if name == "polarplot"
                          else (lambda k: np.arange(1, k + 1, dtype=np.float64)))
                    lines = [(at(a.size), a.reshape(-1))] if is_vector(v) else [(at(a.shape[0]), a[:, j]) for j in range(a.shape[1])]
                i += 1
            spec = line_spec("")
            if i < n and text(values[i]):
                spec = line_spec(word(name, values[i]))
                # stairs and stem take no empty style, as MATLAB, where plot does.
                if spec is None or (not word(name, values[i]) and name in ("stairs", "stem")):
                    raise EngineError("linespec", name)
                i += 1
            series.extend({"x": x, "y": y, "spec": spec} for x, y in lines)
        if len(series) > MAX_LINES:
            raise EngineError("lines9", name)
        # stem draws a circle at each value unless the spec names a marker.
        if name == "stem":
            series = [{**sr, "spec": {**sr["spec"], "marker": "o"}} if sr["spec"]["marker"] == "none" else sr for sr in series]
        return "draw", {"kind": name, "series": series}
    if name == "histogram":
        if text(values[0]):
            raise EngineError("text", name)
        if is_complex(values[0]):
            raise EngineError("complex", name)
        bins = values[1] if n > 1 else None
        if bins is not None:
            # A count of bins, or their edges.
            t = np.zeros(0) if is_complex(bins) or not is_vector(bins) else as2d(to_double(bins)).reshape(-1).astype(np.float64)
            rising = 1 < t.size <= 1001 and np.all(np.isfinite(t)) and np.all(np.diff(t) >= 0)
            if not rising and not (t.size == 1 and whole(t[0], 1, 1000)):
                raise EngineError("bins", name)
            bins = t if rising else int(t[0])
        v = as2d(to_double(values[0])).reshape(-1)
        got = (np.histogram(v[np.isfinite(v)], bins=bins) if isinstance(bins, np.ndarray)
               else numeric_ref.histogram(v, bins))  # the edges by MATLAB's rule
        if got is None:
            raise EngineError("histrange", name)
        counts, edges = got
        x = edges[:-1] / 2 + edges[1:] / 2
        spec = {"line": "none", "marker": "none", "color": None}
        return "draw", {"kind": name, "series": [{"x": x, "y": counts.astype(np.float64), "edges": edges, "spec": spec}]}
    if name == "fill":
        if n % 3:
            raise EngineError("arity", name)
        series = []
        for a, b, tone in zip(values[::3], values[1::3], values[2::3]):
            x, y, more = vector(name, a), vector(name, b), {}
            if x.size != y.size:
                raise EngineError("size", name)
            c = color_of(tone)
            if c is None:
                raise EngineError("fillcolor", name)
            color_kept(more, "FaceColor", tone)
            series.append({"x": x, "y": y, "spec": {"line": "-", "marker": "none", "color": c}, **more})
        return "draw", {"kind": name, "series": series}
    if name == "plot3":
        series, i = [], 0
        while i < n:
            if i + 2 >= n or any(text(v) for v in values[i:i + 3]):
                raise EngineError("arity", name)
            x, y, z = (vector(name, v) for v in values[i:i + 3])
            if not x.size == y.size == z.size:
                raise EngineError("size", name)
            i += 3
            spec = line_spec("")
            if i < n and text(values[i]):
                spec = line_spec(word(name, values[i]))
                if spec is None:
                    raise EngineError("linespec", name)
                i += 1
            series.append({"x": x, "y": y, "z": z, "spec": spec})
        if len(series) > MAX_LINES:
            raise EngineError("lines9", name)
        return "draw", {"kind": name, "series": series}

    def grid(v):
        drawable(name, v)
        return as2d(to_double(v)).astype(np.float64)
    def surfaced(Z, values, tone):
        """The grid of surf, mesh and contour. tone: the values that give the colors, or None."""
        rows, cols = Z.shape
        if tone is not None and tone.shape != Z.shape:
            raise EngineError("size", name)
        if rows < 2 or cols < 2:
            raise EngineError("surfsize", name)
        if (rows - 1) * (cols - 1) > MAX_FACES:
            raise EngineError("cells", name)

        def axis_grid(v, along):
            if is_mat(v) and not is_vector(v):
                g = grid(v)
                if g.shape != Z.shape:
                    raise EngineError("size", name)
                return g.reshape(-1)
            t = vector(name, v)
            if t.size != (cols if along == "x" else rows):
                raise EngineError("size", name)
            return (np.tile(t, rows) if along == "x" else np.repeat(t, cols)).astype(np.float64)
        if len(values) == 3:
            x, y = axis_grid(values[0], "x"), axis_grid(values[1], "y")
        else:
            x = np.tile(np.arange(1, cols + 1, dtype=np.float64), rows)
            y = np.repeat(np.arange(1, rows + 1, dtype=np.float64), cols)
        return {"x": x, "y": y, "z": Z.reshape(-1), "rows": rows, "cols": cols, **({} if tone is None else {"c": tone.reshape(-1)})}
    if name in ("surf", "mesh"):
        # An even count of values has the values that give the colors at the end, as many as Z.
        toned = n % 2 == 0
        inner = values[:-1] if toned else values
        Z = grid(inner[-1])
        if Z.shape == (0, 0):
            return "draw", {"kind": name, "series": []}
        return "draw", {"kind": name, "series": [surfaced(Z, inner, grid(values[-1]) if toned else None)]}
    if name in ("contour", "contourf"):
        # The grid as surf takes it, then the levels (levels_of), and at the end a line and a color.
        lined = n > 1 and text(values[-1])
        given = values[:-1] if lined else values
        if len(given) > 4:
            raise EngineError("arity", name)
        spec = line_spec(word(name, values[-1])) if lined else {"line": "-", "marker": "none", "color": None}
        if spec is None or spec["marker"] != "none":
            raise EngineError("linespec2", name)
        inner = given[:3] if len(given) >= 3 else given[:1]
        Z = grid(inner[-1])
        if Z.shape == (0, 0) or (len(given) < 3 and not Z.size):
            return "draw", {"kind": name, "series": []}
        out = surfaced(Z, inner, None)
        return "draw", {"kind": name, "series": [{**out, "levels": levels_of(name, Z.reshape(-1), None if len(given) % 2 else given[-1]), "spec": spec}]}
    if name == "quiver":
        return "draw", {"kind": name, "series": [quiver_of(name, values, grid)]}
    if name == "errorbar":
        return "draw", {"kind": name, "series": errorbars_of(name, values)}
    if name == "colormap":
        v = values[0]
        if text(v):
            w = word(name, v)
            if w == "default":
                names[MAP] = names.get(MAP) or [None]
                names[MAP][0] = figures(names).map = None
                return "figure", {"colormap": None}
            if w not in MAPS:
                raise EngineError("colormap", name)
            rgb = MAPS[w](256)
        else:
            if is_fn(v) or is_complex(v) or not is_mat(v) or v.shape[1] != 3 or not 1 <= v.shape[0] <= 1024:
                raise EngineError("colormap", name)
            rgb = to_double(v)
            if not np.all((rgb >= 0) & (rgb <= 1)):
                raise EngineError("colormap", name)
        names.setdefault(MAP, [None])[0] = figures(names).map = np.array(rgb, dtype=np.float64)
        return "figure", {"colormap": np.floor(rgb * 255 + 0.5).astype(int).tolist()}
    if name == "shading":
        w = word(name, values[0])
        if w not in ("flat", "interp", "faceted"):
            raise EngineError("shading", name)
        return "figure", {"shading": w}
    if name == "imagesc":
        C = grid(values[2 if n >= 3 else 0])
        if C.shape == (0, 0):
            return "draw", {"kind": name, "series": []}

        def ends(v, count):
            if v is None:
                return np.array([1.0, float(max(count, 1))])
            t = vector(name, v)
            if not t.size or not (np.isfinite(t[0]) and np.isfinite(t[-1])):
                raise EngineError("imagexy", name)
            return np.array([t[0], t[-1]], dtype=np.float64)
        x = ends(values[0] if n >= 3 else None, C.shape[1])
        y = ends(values[1] if n >= 3 else None, C.shape[0])
        clim = None
        if n in (2, 4):
            v = values[-1]
            t = None if text(v) or is_complex(v) or is_fn(v) else as2d(to_double(v)).reshape(-1).astype(np.float64)
            if t is None or t.size != 2 or not np.all(np.isfinite(t)) or not t[0] < t[1]:
                raise EngineError("clim", name)
            clim = t
        return "draw", {"kind": name, "series": [{"c": C.reshape(-1), "rows": C.shape[0], "cols": C.shape[1], "x": x, "y": y,
                                                  "clim": clim}]}
    if name == "colorbar":
        if not n:
            return "figure", {"colorbar": True}
        w = word(name, values[0])
        if w not in ("on", "off"):
            raise EngineError("onoff", name)
        return "figure", {"colorbar": w == "on"}
    if name == "view":
        nums = [None if text(v) or is_complex(v) or is_fn(v) else as2d(to_double(v)).reshape(-1).astype(np.float64)
                for v in values]
        ae = None
        if n == 2 and all(v is not None and v.size == 1 for v in nums):
            ae = [nums[0][0], nums[1][0]]
        elif n == 1 and nums[0] is not None and nums[0].size == 2 and as2d(values[0]).shape[0] == 1:
            ae = list(nums[0])
        elif n == 1 and nums[0] is not None and nums[0].size == 1 and nums[0][0] in (2, 3):
            ae = [0.0, 90.0] if nums[0][0] == 2 else [-37.5, 30.0]
        elif n == 1 and nums[0] is not None and nums[0].size == 3 and np.any(nums[0] != 0):
            # view([x y z]) looks from that point to the center.
            x, y, z = (float(t) for t in nums[0])
            turn = math.atan2(y, x) * 180 / math.pi + 90
            ae = [(turn - 360 if turn > 180 else turn) if x or y else 0.0, math.atan2(z, math.sqrt(x * x + y * y)) * 180 / math.pi]
        if ae is None or not all(np.isfinite(t) for t in ae):
            raise EngineError("view", name)
        return "figure", {"view": [float(t) for t in ae]}
    if name in ("grid", "hold", "box"):
        if not n:
            return "figure", {name: "toggle"}
        w = word(name, values[0])
        w = w if name == "hold" else w.lower()
        if name == "grid" and w == "minor":
            return "figure", {"grid": "minor"}
        if name == "hold" and w == "all":
            return "figure", {"hold": True}
        if w not in ("on", "off"):
            raise EngineError("onoff", name)
        return "figure", {name: w == "on"}
    if name == "axis":
        parts = []
        for v in values:
            if text(v):
                w = word(name, v).lower()
                if not re.fullmatch("tight|auto|equal|image|square|normal|on|off|ij|xy|manual|vis3d|auto (x|y|z|xy|xz|yz)", w):
                    raise EngineError("axis", name)
                parts.append(w)
                continue
            # [] and one number leave the axes as they are, as MATLAB.
            if not is_complex(v) and numel(v) < 2 and not np.isnan(as2d(v)).any():
                continue
            lim = as2d(v).reshape(-1).astype(np.float64) if is_mat(v) and not is_complex(v) and v.size in (4, 6, 8) else None
            if lim is None or np.isnan(lim).any() or not np.all(np.isfinite(lim[6:])) or not np.all(lim[::2] < lim[1::2]):
                raise EngineError("axis", name)
            parts.append([float(x) if np.isfinite(x) else None for x in lim])
        return ("figure", {"axis": parts}) if parts else ("rng", None)
    if n == 1:
        # subplot(mnp) takes the three as one number, such as 211, or as that text.
        v = values[0]
        digits = word(name, v) if text(v) else printf.num2str(as2d(to_double(v))[0, 0]) if numel(v) == 1 and not is_complex(v) else ""
        m, k, place = (np.float64(int(t)) for t in (digits if re.fullmatch("[0-9]{3}", digits, re.ASCII) else "000"))
    else:
        m, k, place = (np.float64(0) if text(v) or is_complex(v) or numel(v) != 1 else np.float64(as2d(to_double(v))[0, 0]) for v in values)
    if not (whole(m, 1, 4) and whole(k, 1, 4) and whole(place, 1, m * k)):
        raise EngineError("subplot", name)
    return "figure", {"subplot": [float(m), float(k), float(place)]}


def run(node, names):
    """What _run gives, as a Result: with the functions of INEXACT and ANGLES that the values of the line came from,
    its own calls and the ones behind each variable it read."""
    if scope_of(names)["depth"] == 0:
        _used.clear()
    out = _run(node, names)
    return Result(out, _used)


def _run(node, names):
    """What _line gives, as execute of engine.js. When no program runs, what goes out before the result comes in a list with it,
    ("#acts", [...]). The changes of objects are left out, and then one thing that is left stands alone."""
    if scope_of(names).get("emit"):
        return _line(node, names)
    before, acts = names.get(SCOPE), []
    names[SCOPE] = {**scope_of(names), "emit": acts.append}
    try:
        kind, what = _line(node, names)
    finally:
        names.pop(SCOPE)
        if before is not None:
            names[SCOPE] = before
    if not acts:
        return ("rng", None) if kind == "object" else (kind, what)
    quiet = node[0] == "quiet"
    every = acts + ([] if kind == "rng" else [("quiet", (kind, what)) if quiet else (kind, what)])
    left = [one for one in every if one[0] != "object"]
    if len(left) == len(every) or len(left) > 1:
        return "#acts", left
    return ("rng", None) if not left else left[0][1] if quiet and left[0][0] == "quiet" else left[0]


def drawn(names, name, kind, what):
    """A plot goes to the figures of the workspace, for r = xlim and the others."""
    bad = figures(names).apply(kind, what)
    if bad:
        raise EngineError(bad, name)
    return kind, what


def _line(node, names):
    """Runs one line in a workspace, as engine.evaluate. Returns (name, value), ('draw', what) for plot and the other
    plots, ('#parts', [(kind, what)]) for bode and margin, which draw two plots, ('figure', change) for title, hold and the other figure statements, ('rng', None),
    ('multi', [(name, value)]) for [a, b] = f(x), without the outputs skipped with ~, ('disp', value) for disp(x),
    or ('print', text) for fprintf(...)."""
    quiet = node[0] == "quiet"
    if quiet:
        node = node[1]
    readonly = lambda name: (known(name) and name not in FREE) or name in CONSTANTS or name in KEYWORDS  # noqa: E731
    with np.errstate(all="ignore"):
        if node[0] == "call" and node[1] in ("ode45", "ode23") and node[1] not in names and not user_fn(names, node[1]):
            raise EngineError("ode45out", node[1])
        alone = node[0] == "name" and node[1] in ("hold", "grid", "box", "colorbar", "legend", "figure", "close", "clf", "drawnow", "pause")
        asks = node == ("call", "colormap")
        if node[0] in ("call", "name") and node[1] in axes_ref().READS and node[1] not in names and not user_fn(names, node[1]):
            axes = told(("call", node[1]) if node[0] == "name" else node, names)
            if axes is not None:
                keep(names, "ans", axes[0])
                return "ans", axes[0]
        if (node[0] == "call" or alone) and not asks and node[1] in FIGURE and node[1] not in names and not user_fn(names, node[1]):
            return handles_ref().plotted(("call", node[1]) if alone else node, names, quiet)
        # set and delete give no value. axes(a) and cla alone show none.
        if node[0] in ("call", "name") and node[1] in handles_ref().SILENT and node[1] not in names and not user_fn(names, node[1]):
            handles_ref().call(("call", *node[1:]), names)
            return "rng", None
        if node[0] == "call" and node[1] in FUZZY_PLOTS and node[1] not in names and not user_fn(names, node[1]):
            return drawn(names, node[1], *fuzzy_ref().draw(node[1], arguments(node, names, True)))
        if node[0] == "call" and node[1] in CONTROL_PLOTS and node[1] not in names and not user_fn(names, node[1]):
            if node[1] in ANGLES:
                _used.add(node[1])
            return drawn(names, node[1], *named(node[1], control_ref().plot, node[1], arguments(node, names, True)))
        if node[0] == "call" and node[1] in ("disp", "fprintf") and node[1] not in names and not user_fn(names, node[1]):
            values = arguments(node, names)
            if node[1] == "disp":
                return "disp", values[0]
            # fprintf(1, fmt, ...) and fprintf(2, fmt, ...) write to the screen. Any other number is an error.
            if len(values) > 1 and isinstance(values[0], (float, np.floating)):
                if values[0] not in (1.0, 2.0):
                    raise EngineError("fid", "fprintf")
                values = values[1:]
            out = text("fprintf", values)
            return "print", out[0, 0] if is_str(out) else text_of(out)
        if (node[0] in ("call", "name") and node[1] in ACTIONS | {"tic", "toc"} and node[1] not in names
                and not user_fn(names, node[1])):
            return language_ref().act(node[1], arguments(("call", *node[1:]), names), names)
        if node[0] in ("call", "name") and user_fn(names, node[1]) and node[1] not in names:
            outs = scope_of(names)["invoke"](node[1], evaluate_all(node[2:], names), 0, names)
            if not outs:
                return "rng", None
            keep(names, "ans", outs[0])
            return "ans", outs[0]
        if is_eval(node, names):
            evals = scope_of(names).get("evals") or runner({}, [], 100000)["evals"]
            evals(node, names, lambda out, said=(): emit(names, ("quiet", tuple(out)) if said[:1] == ("quiet",) else tuple(out)))
            return "rng", None
        # A handle alone on its line, and cellfun, arrayfun, structfun or feval: a call for no output.
        handled = node[0] == "call" and node[1] in names and is_fn(names[node[1]])
        if handled or (node[0] == "call" and node[1] in CALLERS and node[1] not in names and not user_fn(names, node[1])):
            if handled:
                reads(names, node[1])
                kind, what = do_fn(names[node[1]], evaluate_all(node[2:], names), names)
            else:
                kind, what = do_caller(node, names, quiet)
            if kind != "value":
                return kind, what
            keep(names, "ans", what)
            return "ans", what
        if node[0] == "call" and node[1] == "rng" and len(node) > 2:
            rng(node, names)
            return "rng", None
        if node[0] == "multi":
            _, targets, value, _ = node
            for t in targets:
                if t is not None and readonly(t[1]):
                    raise EngineError("readonly", t[1])
            targets = [(k, one) for k, t in enumerate(targets) for one in unfold(t, names)]
            if value[0] == "name" and len(targets) > 1 and value[1] not in names:
                value = ("call", value[1])
            alone = value[0] not in ("call", "get")
            if alone and len(targets) != 1:
                raise EngineError("multi")
            outs = ([evaluate(value, names)] if alone else results(value, names, max(len(targets), 1)) if value[0] == "call"
                    else reach(value, names, len(targets)))
            if value[0] == "get" and len(outs) < len(targets):
                raise EngineError("listfew", value[1])
            # From left to right, as MATLAB: an index sees the outputs before it, and an error leaves them set.
            shown = {}
            for (k, t), v in zip(targets, outs):
                if t is not None:
                    old = names.get(t[1])
                    v = v if t[0] == "name" else assign(t, v, names, old) if t[0] == "call" else put_in(t[1], old, t[2:], v, names)
                    keep(names, t[1], v, t[0] != "name")
                    shown[k] = t[1]
            # Each item on the left shows its variable once, as it is at the end, as MATLAB.
            return "multi", [(name, names[name]) for name in shown.values()]
        if node[0] == "get":
            # c{:} alone on a line: each value goes to ans in turn.
            outs = reach(node, names, 1)
            if not outs:
                return "rng", None
            keep(names, "ans", outs[-1])
            return ("ans", outs[0]) if len(outs) == 1 else ("multi", [("ans", v) for v in outs])
        if node[0] in ("set", "setindex", "setget"):
            name = node[1] if node[0] == "set" else node[1][1]
            if readonly(name):
                raise EngineError("readonly", name)
            to_places = node[0] == "setindex" or node[0] == "setget" and node[1][-1][0] == "()"
            rhs = empty_literal(node[2]) if to_places else None
            if rhs is None:
                # Of the values of c{:}, or of a field of a struct array, the first one, as MATLAB.
                got = reach(node[2], names, 1) if node[2][0] == "get" else [evaluate(node[2], names)]
                if not got:
                    raise EngineError("list")
                rhs = got[0]
            old = names.get(name)
            value = (rhs if node[0] == "set" else assign(node[1], rhs, names, old) if node[0] == "setindex"
                     else put_in(name, old, node[1][2:], rhs, names))
            keep(names, name, value, node[0] != "set")
            return name, value
        if node[0] == "name" and node[1] in names:
            reads(names, node[1])
            return node[1], names[node[1]]
        value = evaluate(node, names)
        keep(names, "ans", value)
        return "ans", value


# ---- Programs: if, for, while, break, continue, return and functions, as program.js.
KEYWORD_LINE = re.compile(r"^(\s*)(if|elseif|else|end|for|while|break|continue|function|return|switch|case|otherwise|try|catch)(?![A-Za-z0-9_])")
HEADER = re.compile(r"^\s*(?:(?:\[([^\]]*)\]|([A-Za-z][A-Za-z0-9_]*))\s*=\s*)?([A-Za-z][A-Za-z0-9_]*)\s*"
                    r"(?:\(([^)]*)\))?\s*;?\s*$")
WORD = re.compile(r"[A-Za-z][A-Za-z0-9_]*")


class ProgramError(Exception):
    """An error of a program: its code and the line of the statement where it happened."""

    def __init__(self, code, line):
        super().__init__(f"{code} at line {line}")
        self.code, self.line = code, line
        self.now, self.frames, self.stack = line, [], None  # for err.stack: the line of the function, and those left
        self.identifier = self.message = ""  # of an error with the code user


def at_line(e, line):
    """An error of a statement, with its line."""
    out = ProgramError(e.code, line)
    if e.code == "user":
        out.identifier, out.message, out.stack = e.identifier, e.message, e.stack
    return out


def statements(line):
    """The statements of a line, split at ; and , outside ( ), [ ], { } and text, as syntax.statements."""
    text, out, depth, start = uncomment(line), [], 0, 0
    inside = {k for a, b in texts(text) for k in range(a, b)}

    def cut(end, nxt):
        piece = text[start:end]
        if piece.removesuffix(";").strip():
            out.append(piece)
        return nxt
    for i, c in enumerate(text):
        if i in inside:
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}" and depth > 0:
            depth -= 1
        elif depth == 0 and c == ";":
            start = cut(i + 1, i + 1)
        elif depth == 0 and c == ",":
            start = cut(i, i + 1)
    cut(len(text), len(text))
    return out


def program(source):
    """(body, functions) of a script. body: a list of ('stmt', tree, line) | ('if', [(cond, body, line)], otherwise)
    | ('for', name, tree, body) | ('while', cond, body) | (word, line) for break, continue and return. Raises
    ProgramError, with 'syntax' for a line Alisti must reject."""
    root = {"kind": "root", "body": [], "line": 0}
    stack, functions, ended = [root], {}, False

    def expr(rest, line, partial=False):
        """The value after a keyword. partial: a statement may follow it with no comma, as in if x > 2 r = 1; end:
        then (tree, the text of that statement or None)."""
        if not rest.removesuffix(";").strip() and not rest.rstrip().removesuffix(";").strip():
            raise ProgramError("syntax", line)
        got = tree(rest, True)
        if got is None:
            raise ProgramError("syntax", line)
        node, stop = got
        node = node[1] if node[0] == "quiet" else node
        if node[0] in ("set", "setindex", "setget", "multi") or (stop is not None and not partial):
            raise ProgramError("syntax", line)
        return (node, None if stop is None else uncomment(rest)[stop:]) if partial else node

    def closing(text, at):
        """The ) that closes the ( at a place of a text, or -1."""
        inside = {k for a, b in texts(text) for k in range(a, b)}
        depth = 0
        for i in range(at, len(text)):
            if i in inside:
                continue
            if text[i] in "([{":
                depth += 1
            elif text[i] in ")]}":
                depth -= 1
                if depth == 0:
                    return i
        return -1

    def in_loop():
        for frame in reversed(stack[1:]):
            if frame["kind"] in ("for", "while"):
                return True
            if frame["kind"] == "function":
                return False
        return False

    def statement(text, line):
        nonlocal ended
        m = KEYWORD_LINE.match(text)
        frame = stack[-1]
        if frame["kind"] == "switch" and frame["body"] is None and not (m and m[2] in ("case", "otherwise")):
            raise ProgramError("switchbody", line)
        if not m:
            if ended and len(stack) == 1:
                raise ProgramError("fnend", line)
            node = tree(command(text))
            if node is None:
                raise ProgramError("syntax", line)
            frame["body"].append(("stmt", node, line, text))
            return
        word, rest = m[2], text[m.end():]
        blank = not rest.strip().removesuffix(";").strip()
        if ended and len(stack) == 1 and word != "function":
            raise ProgramError("fnend", line)
        if word in ("if", "while"):
            cond, more = expr(rest, line, True)
            if word == "if":
                node = ["if", [(cond, [], line)], None]
                frame["body"].append(node)
                stack.append({"kind": "if", "node": node, "body": node[1][0][1], "line": line})
            else:
                node = ("while", cond, [], line)
                frame["body"].append(node)
                stack.append({"kind": "while", "node": node, "body": node[2], "line": line})
            # if x > 2 r = 1: the statement after the condition, on the same line.
            if more is not None:
                statement(more, line)
        elif word == "try":
            node = ["try", [], None, None, line]
            frame["body"].append(node)
            stack.append({"kind": "try", "node": node, "body": node[1], "line": line})
            if not blank:
                statement(rest, line)
        elif word == "catch":
            if frame["kind"] != "try" or frame["node"][3] is not None:
                raise ProgramError("block", line)
            if not blank:
                name = rest.strip().removesuffix(";").strip()
                if not WORD.fullmatch(name):
                    raise ProgramError("catchname", line)
                frame["node"][2] = name
            frame["body"] = frame["node"][3] = []
        elif word in ("elseif", "else"):
            if frame["kind"] != "if" or frame["node"][2] is not None:
                raise ProgramError("block", line)
            if word == "elseif":
                cond, more = expr(rest, line, True)
                clause = (cond, [], line)
                frame["node"][1].append(clause)
                frame["body"] = clause[1]
                if more is not None:
                    statement(more, line)
            else:
                frame["node"][2] = []
                frame["body"] = frame["node"][2]
                if not blank:
                    statement(rest, line)
        elif word == "switch":
            node = ["switch", expr(rest, line), [], None, line]
            frame["body"].append(node)
            stack.append({"kind": "switch", "node": node, "body": None, "line": line})
        elif word in ("case", "otherwise"):
            if frame["kind"] != "switch" or frame["node"][3] is not None:
                raise ProgramError("block", line)
            if word == "case":
                frame["node"][2].append((expr(rest, line), [], line))
                frame["body"] = frame["node"][2][-1][1]
            else:
                if not blank:
                    raise ProgramError("syntax", line)
                frame["body"] = frame["node"][3] = []
        elif word == "for":
            # for (k = 1:3) is for k = 1:3. A statement may follow on the same line with no comma: after the ), or
            # after the values, as in for k = 1:3 s = s + k; end.
            more = None
            if re.match(r"\s*\(", rest):
                open_ = rest.index("(")
                close = closing(rest, open_)
                if close < 0:
                    raise ProgramError("syntax", line)
                node = tree(rest[open_ + 1:close])
                if rest[close + 1:].rstrip().removesuffix(";").strip():
                    more = rest[close + 1:]
            else:
                node, stop = tree(rest, True) or (None, None)
                if stop is not None:
                    more = uncomment(rest)[stop:]
            if node is None:
                raise ProgramError("syntax", line)
            node = node[1] if node[0] == "quiet" else node
            if node[0] != "set":
                raise ProgramError("forvar", line)
            loop_node = ("for", node[1], node[2], [], line)
            frame["body"].append(loop_node)
            stack.append({"kind": "for", "node": loop_node, "body": loop_node[3], "line": line})
            if more is not None:
                statement(more, line)
        elif word == "end":
            if not blank:
                raise ProgramError("syntax", line)
            if len(stack) == 1:
                raise ProgramError("block", line)
            stack.pop()
        elif word == "function":
            if len(stack) != 1:
                raise ProgramError("fnnest", line)
            h = HEADER.match(rest)
            if not h:
                raise ProgramError("header", line)
            outs = [s for s in re.split(r"[\s,]+", h[1]) if s] if h[1] is not None else [h[2]] if h[2] else []
            params = [s.strip() for s in h[4].split(",") if s.strip()] if h[4] is not None else []
            # ~ is an input that is not used: function f(~, x).
            if not all(WORD.fullmatch(s) for s in outs) or not all(s == "~" or WORD.fullmatch(s) for s in params):
                raise ProgramError("header", line)
            named_ = [s for s in params if s != "~"]
            if len(set(named_)) != len(named_) or len(set(outs)) != len(outs):
                raise ProgramError("nametwice", line)
            if h[3] in functions:
                raise ProgramError("fndup", line)
            body = []
            functions[h[3]] = (params, outs, body)
            ended = True
            stack.append({"kind": "function", "body": body, "line": line})
        else:
            if not blank:
                raise ProgramError("syntax", line)
            if word != "return" and not in_loop():
                raise ProgramError("loop", line)
            frame["body"].append((word, line))

    joined, left = logical_lines(source)
    for whole_line, parts, _ in joined:
        at = 0
        for text in statements(whole_line):
            at = whole_line.index(text, at)
            statement(text, place(parts, at + len(text) - len(text.lstrip())))
            at += len(text)
    if left:
        raise ProgramError(*left)
    if len(stack) > 1:
        raise ProgramError("noend", stack[-1]["line"])
    return root["body"], functions


class _Signal(Exception):
    def __init__(self, kind):
        super().__init__(kind)
        self.kind = kind


def condition(node, names):
    """if and while: true when every value is not 0 and there is one at least. NaN gives nanlogic."""
    v = plain_typed(evaluate(node, names))
    if is_str(v) or is_fn(v) or is_box(v):
        raise EngineError("condition")
    if is_complex(v):
        raise EngineError("complexlogic")
    d = as2d(codes(v)).astype(np.float64).reshape(-1)
    if np.isnan(d).any():
        raise EngineError("nanlogic")
    return d.size > 0 and bool(np.all(d != 0))


def chosen(v):
    """The value of switch: one number, or text of any size."""
    if is_fn(v) or is_cell(v) or is_struct(v) or (not is_str(v) and not is_char(v) and numel(v) != 1):
        raise EngineError("switchvalue")
    return v


def matches(a, v):
    """Is the value of a case the one of the switch, or any value of a cell array: the same by isequal, as MATLAB, with
    strings beside text only and missing beside anything but char."""
    def same(b):
        if is_fn(b) or is_struct(b):
            raise EngineError("casevalue")
        if is_cell(b):
            return False
        both, texts = (a, b), [is_str(x) or is_char(x) for x in (a, b)]
        if any(map(is_absent, both)):
            if any(map(is_char, both)):
                raise EngineError("casemix")
            return False
        if any(map(is_str, both)) and not all(texts):
            raise EngineError("casemix")
        return same_value(a, b)
    return any(same(x) for x in v.v.reshape(-1, order="F")) if is_cell(v) else same(v)


def loop_values(node, names):
    """The values of a for loop: one for each column, as MATLAB. a:s:b one at a time, each a + k * s, also inside
    parentheses or brackets: MATLAB's loop does not build the row (engine.js, loop). The count is the row's."""
    whole_node = node
    while node[0] == "matrix" and len(node) == 2 and len(node[1]) == 1:
        node = node[1][0]
    if node[0] == "range":
        parts = [plain(evaluate(n, names)) for n in node[1:]]
        # With NaN or Inf in it the loop takes the values of the row: k is NaN in for k = 1:NaN, as MATLAB.
        if all(not is_mat(p) and not is_str(p) and not is_fn(p) and not is_box(p) and np.isfinite(p) for p in parts):
            a, s, b = parts if len(parts) == 3 else (parts[0], np.float64(1), parts[1])
            count = colon_count(a, s, b)
            return count, lambda i: a if i == 0 else a + i * s
    node = whole_node
    v = evaluate(node, names)
    if is_fn(v):
        raise EngineError("fnop")
    if is_box(v):
        return v.v.shape[1], lambda j: _box(v, v.v.shape[0], 1, list(v.v[:, j]))
    if not is_mat(v):
        return 1, lambda i: v
    def column(j):
        if is_str(v):
            return v[:, j:j + 1].copy()
        col = v[:, j:j + 1]
        return col if is_char(v) or is_logical(v) else tidy(col)
    return v.shape[1], column


def bare_of(node):
    """A statement without the ; at its end."""
    return node[1] if node[0] == "quiet" else node


def is_eval(node, names):
    return node[0] == "call" and node[1] == "eval" and "eval" not in names and not user_fn(names, "eval")


def eval_program(value):
    """The lines of a text of eval. An error in them is one of the call."""
    text = language_ref().line(value)
    if text is None:
        raise EngineError("evaltext", "eval")
    try:
        body, functions = program(text)
    except ProgramError as e:
        raise EngineError(e.code, "eval") from None
    if functions:
        raise EngineError("evalfn", "eval")
    return body


def eval_values(values, names, n):
    """[a, b] = eval(text): the text is one expression."""
    def go(value):
        body = eval_program(value)
        tree_ = bare_of(body[0][1]) if len(body) == 1 and body[0][0] == "stmt" else None
        if tree_ is None or tree_[0] in ("set", "setindex", "setget", "multi"):
            raise EngineError("evalvalue", "eval")
        if n > 1 and tree_[0] == "name" and tree_[1] not in names:
            tree_ = ("call", tree_[1])
        if tree_[0] == "call" and n > 1:
            return results(tree_, names, n)
        if tree_[0] == "get":
            outs = reach(tree_, names, n)
            if len(outs) < n:
                raise EngineError("listfew", "eval")
            return outs[:max(n, 1)]
        if n > 1:
            raise EngineError("outputs", "eval")
        return [evaluate(tree_, names)]
    try:
        return go(values[0])
    except (EngineError, ProgramError):
        if len(values) < 2:
            raise
        return go(values[1])


def run_program(source, max_steps=100000):
    """Runs a script as program.js: (log, error, names). log: (statement text, tree, result of run) for each
    statement that ran. error: None or (code, line)."""
    log, names = [], {}
    try:
        body, functions = program(source)
    except ProgramError as e:
        return log, (e.code, e.line), names
    parts = runner(functions, log, max_steps)
    names[SCOPE] = {"functions": functions, "depth": 0, "invoke": parts["invoke"], "evals": parts["evals"], "emit": parts["emit"]}
    try:
        parts["exec"](body, names)
    except _Signal:
        pass
    except ProgramError as e:
        return log, (e.code, e.line), names
    return log, None, names


def runner(functions, log, max_steps):
    """What runs the statements of a program, as runner of program.js. show: for the lines that eval runs, what gets the
    result of each one and its tree. An error in them has no line of its own."""
    steps, now = [0], [None]

    def emit_(out):
        """What a plot or a change inside the statement running now gives, before the value of the statement."""
        if out[0] != "object":
            now[0](Result(out, _used))

    def evals(node, w, show):
        texts = arguments(node, w)
        outer = now[0]

        def shown(out, said=()):
            """What an inner statement gives goes to the statement that has the eval, not to itself."""
            inner, now[0] = now[0], outer
            try:
                show(out, said)
            finally:
                now[0] = inner

        def go(value):
            try:
                exec_(eval_program(value), w, shown if show else None)
            except _Signal as s:
                if s.kind != "return":
                    raise
        try:
            go(texts[0])
        except (EngineError, ProgramError):
            if len(texts) < 2:
                raise
            go(texts[1])

    def exec_(block, w, show=None):
        for node in block:
            steps[0] += 1
            if steps[0] > max_steps:
                raise RuntimeError("steps")
            line = node[-1] if node[0] in ("break", "continue", "return") else node[2] if node[0] == "stmt" else node[-1] if node[0] in ("while", "for", "switch", "try") else None
            try:
                step(node, w, show)
            except EngineError as e:
                if show:
                    raise
                raise at_line(e, line) from None
            except ProgramError as e:
                if not show and e.now is None:
                    e.now = line
                raise

    def told(e, line, show):
        """An error in the condition of an if or in the value of a case, which have lines of their own."""
        if isinstance(e, ProgramError):
            if not show and e.now is None:
                e.now = line
            return e
        return e if show else at_line(e, line)

    def step(node, w, show):
        kind = node[0]
        with np.errstate(all="ignore"):
            if kind == "stmt":
                def tell(out, said=node[1]):
                    log.append((node[3], said, Result(("value", *out), out.used)))
                tell = show or tell
                outer, now[0] = now[0], tell
                try:
                    if is_eval(bare_of(node[1]), w):
                        evals(bare_of(node[1]), w, tell)
                    else:
                        tell(run(node[1], w), node[1])
                finally:
                    now[0] = outer
            elif kind == "if":
                for cond, block, line in node[1]:
                    try:
                        yes = condition(cond, w)
                    except (EngineError, ProgramError) as e:
                        raise told(e, line, show) from None
                    if yes:
                        exec_(block, w, show)
                        return
                if node[2] is not None:
                    exec_(node[2], w, show)
            elif kind == "switch":
                a = chosen(evaluate(node[1], w))
                for value, block, line in node[2]:
                    try:
                        yes = matches(a, evaluate(value, w))
                    except (EngineError, ProgramError) as e:
                        raise told(e, line, show) from None
                    if yes:
                        exec_(block, w, show)
                        return
                if node[3] is not None:
                    exec_(node[3], w, show)
            elif kind == "try":
                _, block, name, handler, line = node
                if name and ((known(name) and name not in FREE) or name in CONSTANTS or name in KEYWORDS):
                    raise EngineError("readonly", name)
                try:
                    exec_(block, w, show)
                except (EngineError, ProgramError) as e:
                    if name:
                        w[name] = language_ref().caught(e)
                        marks(w, name, used=())
                    if handler is not None:
                        exec_(handler, w, show)
            elif kind == "for":
                _, name, value, block, line = node
                if (known(name) and name not in FREE) or name in CONSTANTS or name in KEYWORDS:
                    raise EngineError("readonly", name)
                if scope_of(w)["depth"] == 0:
                    _used.clear()
                count, at = loop_values(value, w)
                came = frozenset(_used)  # what made the values of the loop made its variable
                if not count:
                    w[name] = np.zeros((0, 0))
                    marks(w, name, used=())
                for i in range(count):
                    w[name] = at(i)
                    marks(w, name, used=came)
                    try:
                        exec_(block, w, show)
                    except _Signal as s:
                        if s.kind == "break":
                            break
                        if s.kind != "continue":
                            raise
            elif kind == "while":
                while condition(node[1], w):
                    try:
                        exec_(node[2], w, show)
                    except _Signal as s:
                        if s.kind == "break":
                            break
                        if s.kind != "continue":
                            raise
            else:
                raise _Signal(kind)

    def invoke(name, args, n, w):
        params, outs, block = functions[name]
        more = variadic(outs, "varargout")
        if len(args) > len(params) and not variadic(params, "varargin"):
            raise EngineError("fnargs", name)
        if n > max(1, len(outs)) and not more:
            raise EngineError("outputs", name)
        inner = child(w)
        enter(inner, params, args, name)
        inner[SCOPE].update(nargin=len(args), nargout=n)
        try:
            exec_(block, inner)
        except _Signal as s:
            if s.kind != "return":
                raise
        except ProgramError as e:
            e.frames.append((name, e.now))
            e.now = None
            raise
        fixed = outs[:-1] if more else outs

        def rest():
            if "varargout" not in inner:
                return []
            if not is_cell(inner["varargout"]):
                raise EngineError("varargout", name)
            return _items_f(inner["varargout"])
        if n == 0:
            if not fixed:
                return rest()[:1] if more else []
            return [inner[fixed[0]]] if fixed[0] in inner else []
        missing = [o for o in fixed[:n] if o not in inner]
        if missing:
            raise EngineError("unset", missing[0])
        given = [inner[o] for o in fixed[:n]]
        if n <= len(fixed) or not more:
            return given
        others = rest()
        if len(others) < n - len(fixed):
            raise EngineError("varargout", name)
        return given + others[:n - len(fixed)]

    return {"exec": exec_, "invoke": invoke, "evals": evals, "emit": emit_}
