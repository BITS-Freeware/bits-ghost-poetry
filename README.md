# bits-ghost-poetry

Support for poetry markup in Markdown under Ghost.

First deployed on [coreyjmahler.com](https://coreyjmahler.com/) (Ghost 6). It does not patch Ghost core and it does not target newsletters.

License: [MIT](LICENSE).

## Status

v1.2. Usable. Authors write a fenced `poem` block; Ghost stores it as a code card; the published page rewrites that card into typeset verse.

The editor may still look like a code card. Email rendering is out of scope; readers who care use the canonical URL.

## Install

No Ghost plugin is involved. You paste two files into Code Injection.

1. Open Ghost Admin → **Settings** → **Code injection**.
2. In **Site header**, add a `<style>` block whose contents are [`inject/poetry.css`](inject/poetry.css).
3. In **Site footer**, add a `<script>` block whose contents are [`inject/poetry.js`](inject/poetry.js).
4. Save.

The header should look like this:

```html
<style>
/* paste inject/poetry.css here */
</style>
```

The footer should look like this:

```html
<script>
/* paste inject/poetry.js here */
</script>
```

Leave any existing injection in place. Append these blocks; do not replace unrelated CSS or analytics.

If you previously pasted an earlier draft of these files, replace that draft with the current files. v1 flattened two-space indents; v1.1 does not. v1.2 changes nothing an author writes: it builds the poem without HTML strings, works under a Content-Security-Policy that blocks inline styles, keeps an empty `poem` fence as written, and ignores inline `code` that merely carries the `language-poem` class.

### Authoring

In the Ghost editor, create a code card whose language is `poem`, or type:

````markdown
```poem
I said, I will guard my ways,
  so as not to sin with my tongue;

I set a watch for my mouth
  when the sinner stood opposite me.
```
````

A newline is a verse line. A blank line is a stanza break. Leading spaces are indent (a tab counts as four spaces). Ordinary prose elsewhere in the post is unchanged.

Publish or preview on the **website**, not in the editor canvas and not in a newsletter send.

### After install

- A ` ```javascript ` (or any non-`poem`) code card must still look like code.
- Hard-refresh once after saving Code Injection.
- If the poem block sits hard left instead of centering on its longest line, the theme is winning the margin cascade. See [`PLAN.md`](PLAN.md) section 9.

## Development

The two files in `inject/` stay dependency-free; they are what a site owner pastes. The tests need Node.js 22.22.2 or later and use [jsdom](https://github.com/jsdom/jsdom) to run `inject/poetry.js`, unchanged, against Ghost-shaped post markup, including the Psalm 38 fixture from [`PLAN.md`](PLAN.md) section 10.

```sh
npm ci
npm test
```

The serial comma checker in `.github/scripts/` has its own tests, standard library only:

```sh
python3 -I -m unittest discover -s .github/scripts -p 'test_*.py'
```

Both suites run on every pull request (the **Test** workflow). A change to `inject/` comes with a test that shows it.

The tests stop short of a real browser: layout (centering, hanging wraps) is still checked by eye on a draft post, as in PLAN.md section 9.

## Web Pages

No public product pages yet. Besides this repository on GitHub, no site has a page for bits-ghost-poetry: the [Bristlecone IT Services Freeware hub](https://bristleconeit.com/freeware/) does not list it (checked 2026-12-24).

When a page is added, list it here, site by site. Then, under the fleet rule in [Documentation page 53](https://github.com/Zyniker13/Documentation/blob/main/cursor-and-bots/53-keeping-websites-current.md), bring every listed page current in the same session that a release or visible change goes public, with release notes taken from that release's `CHANGELOG.md` section.

## Documents

| File | Role |
| --- | --- |
| [`PLAN.md`](PLAN.md) | Goal, non-goals, authoring contract, transform rules, deployment, acceptance |
| [`inject/poetry.css`](inject/poetry.css) | Published-page styles |
| [`inject/poetry.js`](inject/poetry.js) | Published-page rewriter |
| [`test/`](test) | Automated tests for the two `inject/` files |
| [`LICENSE`](LICENSE) | MIT |

Vendor: Bristlecone IT Services. Repository slug uses the lowercase `bits-` helper bucket.
