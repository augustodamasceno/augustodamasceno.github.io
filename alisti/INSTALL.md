# Run Alisti offline

Alisti is a static page: HTML, CSS and JavaScript, with no server code and no libraries. You can build it once and run
it on your own computer with no internet. These steps were tested on Debian 13 with Jekyll 4.3.4.

## 1. Get the code

With git:

```sh
git clone https://github.com/augustodamasceno/augustodamasceno.github.io.git
cd augustodamasceno.github.io
```

Or download the ZIP from the repository page on GitHub (Code, then Download ZIP) and unzip it.

## 2. Install Jekyll

The site is built with Jekyll, which needs Ruby.

- Debian and Ubuntu: `sudo apt install jekyll`
- macOS: install Ruby (`brew install ruby`), then `gem install jekyll`
- Windows: install Ruby with RubyInstaller (with the Devkit), then `gem install jekyll`

`jekyll -v` shows the version.

## 3. Run it

The easy way, from the repository folder:

```sh
jekyll serve
```

Then open http://localhost:4000/alisti/ (Portuguese: http://localhost:4000/pt/alisti/). Ctrl+C stops it.

Or build once and serve the files with Python:

```sh
jekyll build
cd _site
python3 -m http.server 8000
```

Then open http://localhost:8000/alisti/. The `_site` folder is the whole site. You can copy it to another computer and
serve it with any static web server, with no Jekyll there.

## Why it needs a local server

Opening `index.html` straight from the disk (`file://`) does not work. Alisti runs your code in a Web Worker and loads
its files from the root of the site, and browsers block both for `file://` pages. `jekyll serve` and
`python3 -m http.server` serve the files on `localhost`, which browsers allow.

## No internet needed

After the build, the page makes no request to the internet. The fonts are in the repository. The analytics script is
added only to the published site (`JEKYLL_ENV=production`), so a local build has none. Links to GitHub and to
augustodamasceno.org still need the internet, but Alisti does not.

## Update

```sh
git pull
jekyll build
```

## Tests (optional)

The tests check every Alisti function against NumPy. They need Python 3 with NumPy, SciPy, mpmath and gmpy2, and Chromium.
See [Tests in the README](README.md#tests).

## License

Alisti is BSD-2-Clause, except `src/complex.js`, which is LGPL-2.1-or-later because it follows the GNU C Library
step by step, `src/special.js`, which keeps the notices of fdlibm and FreeBSD (Sun's notice and BSD-3-Clause),
`src/fourier.js`, which keeps Sun's notice for two functions of fdlibm, and `src/schur.js`, which keeps the notice of LAPACK (BSD-3-Clause). The example scripts in `examples/` are
BSD-2-Clause. [`REFERENCES.md`](REFERENCES.md) lists every source.
