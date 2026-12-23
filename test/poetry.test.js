"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { codeCard, page, settle, poems } = require("./helpers");

/* The PLAN.md section 10 reference fixture: Psalm 38, with 0, 2, 4, 6, and 8 space indents in the last stanza. */
const PSALM_38 = [
  "I said, I will guard my ways,",
  "  so as not to sin with my tongue;",
  "",
  "I set a watch for my mouth",
  "  when the sinner stood opposite me.",
  "",
  "I was dumb and humbled myself,",
  "  and kept silence from good things,",
  "    and my sorrow was renewed.",
  "      My heart grew hot within me,",
  "        and in my meditation a fire was kindled.",
].join("\n");

const line = (text, indent = 0) => ({ indent: indent + "ch", text });

test("a poem card becomes stanzas of verse lines, not a code slab", () => {
  const { document } = page(codeCard(PSALM_38));
  assert.equal(document.querySelector("pre"), null);
  assert.equal(document.querySelector("code"), null);
  assert.deepEqual(poems(document), [
    {
      stanzas: [
        [line("I said, I will guard my ways,"), line("so as not to sin with my tongue;", 2)],
        [line("I set a watch for my mouth"), line("when the sinner stood opposite me.", 2)],
        [
          line("I was dumb and humbled myself,"),
          line("and kept silence from good things,", 2),
          line("and my sorrow was renewed.", 4),
          line("My heart grew hot within me,", 6),
          line("and in my meditation a fire was kindled.", 8),
        ],
      ],
      attrib: null,
    },
  ]);
});

test("the poem keeps the markup PLAN.md section 6 promises", () => {
  const { document } = page(codeCard("one\n  two"));
  const poem = document.querySelector(".poem");
  assert.equal(poem.tagName, "DIV");
  assert.equal(poem.getAttribute("data-bits-poem"), "1");
  const stanza = poem.firstElementChild;
  assert.equal(stanza.tagName, "P");
  assert.equal(stanza.className, "stanza");
  for (const span of stanza.children) {
    assert.equal(span.tagName, "SPAN");
    assert.equal(span.className, "line");
  }
});

test("every leading space is one indent unit, and a tab is four", () => {
  const source = ["zero", " one", "  two", "   three", "\tfour", "\t  six", "  \tsix again"].join("\n");
  const { document } = page(codeCard(source));
  assert.deepEqual(poems(document)[0].stanzas, [
    [
      line("zero"),
      line("one", 1),
      line("two", 2),
      line("three", 3),
      line("four", 4),
      line("six", 6),
      line("six again", 6),
    ],
  ]);
});

test("the indent prefix is stripped from the text and inner spacing is kept", () => {
  const { document } = page(codeCard("    words  with   gaps  "));
  assert.deepEqual(poems(document)[0].stanzas, [[line("words  with   gaps  ", 4)]]);
});

test("blank lines collapse to one stanza break and outer blank lines are dropped", () => {
  const { document } = page(codeCard("\n\n\none\n\n\n\ntwo\n   \nthree\n\n\n"));
  assert.deepEqual(poems(document)[0].stanzas, [[line("one")], [line("two")], [line("three")]]);
});

test("Windows line endings are read as plain newlines", () => {
  const { document } = page(codeCard("one\r\n  two\r\n\r\nthree"));
  assert.deepEqual(poems(document)[0].stanzas, [[line("one"), line("two", 2)], [line("three")]]);
});

test("a closing dash line after the last stanza becomes the attribution", () => {
  for (const dash of ["—", "--", "---"]) {
    const { document } = page(codeCard(`one\ntwo\n  ${dash} Coverdale`));
    assert.deepEqual(poems(document), [
      { stanzas: [[line("one"), line("two")]], attrib: `${dash} Coverdale` },
    ]);
  }
});

test("an attribution alone in the last stanza leaves no empty stanza behind", () => {
  const { document } = page(codeCard("one\n\n— Coverdale"));
  assert.deepEqual(poems(document), [{ stanzas: [[line("one")]], attrib: "— Coverdale" }]);
  assert.equal(document.querySelectorAll(".stanza").length, 1);
});

test("a dash line is verse when nothing comes before it or when it is not last", () => {
  let result = poems(page(codeCard("— a whole poem")).document);
  assert.deepEqual(result, [{ stanzas: [[line("— a whole poem")]], attrib: null }]);

  result = poems(page(codeCard("— first\nsecond")).document);
  assert.deepEqual(result, [{ stanzas: [[line("— first"), line("second")]], attrib: null }]);

  result = poems(page(codeCard("one\n—no space after the dash")).document);
  assert.deepEqual(result, [{ stanzas: [[line("one"), line("—no space after the dash")]], attrib: null }]);
});

test("text that looks like HTML stays text", () => {
  const hostile = '<img src=x onerror="window.pwned=1"> & "quotes" \'single\'';
  const { window, document } = page(codeCard(`${hostile}\n— <script>window.pwned=2</script>`));
  assert.equal(document.querySelector(".poem img"), null);
  assert.equal(document.querySelector(".poem script"), null);
  assert.deepEqual(poems(document), [
    { stanzas: [[line(hostile)]], attrib: "— <script>window.pwned=2</script>" },
  ]);
  assert.equal(window.pwned, undefined);
});

test("the source is the code text, not highlighter markup", () => {
  const { document } = page(
    '<pre><code class="language-poem"><span class="token">one</span>\n  <span class="token">two</span></code></pre>'
  );
  assert.deepEqual(poems(document)[0].stanzas, [[line("one"), line("two", 2)]]);
});

test("a figure with only the poem is replaced whole", () => {
  const { document } = page(codeCard("one"));
  assert.equal(document.querySelector("figure"), null);
  assert.equal(document.querySelector(".gh-content > .poem") !== null, true);
});

test("a figure with a caption keeps the figure and caption and replaces only the pre", () => {
  const { document } = page(codeCard("one", "poem", { caption: "Psalm 38" }));
  const figure = document.querySelector("figure.kg-code-card");
  assert.ok(figure);
  assert.equal(figure.querySelector("pre"), null);
  assert.equal(figure.children[0].className, "poem");
  assert.equal(figure.querySelector("figcaption").textContent, "Psalm 38");
});

test("language-poem on the pre alone is accepted", () => {
  const { document } = page('<pre class="language-poem">one\n  two</pre>');
  assert.equal(document.querySelector("pre"), null);
  assert.deepEqual(poems(document)[0].stanzas, [[line("one"), line("two", 2)]]);
});

test("language-poem on both the pre and the code makes one poem", () => {
  const { document, errors } = page('<pre class="language-poem"><code class="language-poem">one</code></pre>');
  assert.equal(document.querySelectorAll(".poem").length, 1);
  assert.equal(document.querySelector("pre"), null);
  assert.deepEqual(errors, []);
});

test("other code cards and prose are untouched", () => {
  const prose = "<p>Ordinary   prose,\n  with a <code>poem</code> word and <em>emphasis</em>.</p>";
  const js = codeCard("const  x = 1;\n  return x;", "javascript");
  const plain = "<pre><code>no language</code></pre>";
  const body = prose + js + codeCard("verse") + plain;
  const { document } = page(body);
  const content = document.querySelector(".gh-content");
  assert.equal(content.children.length, 4);
  assert.equal(content.children[0].outerHTML, prose);
  assert.equal(content.children[1].outerHTML, js);
  assert.equal(content.children[2].className, "poem");
  assert.equal(content.children[3].outerHTML, plain);
});

test("several poems on one page each render in place", () => {
  const { document } = page(codeCard("first") + "<p>between</p>" + codeCard("second"));
  const content = document.querySelector(".gh-content");
  assert.deepEqual(
    Array.from(content.children).map((el) => el.className || el.tagName),
    ["poem", "P", "poem"]
  );
  assert.deepEqual(poems(document).map((p) => p.stanzas[0][0].text), ["first", "second"]);
});

test("running the script twice changes nothing more", () => {
  const once = page(codeCard(PSALM_38)).document.querySelector(".gh-content").innerHTML;
  const twice = page(codeCard(PSALM_38), { times: 2 }).document.querySelector(".gh-content").innerHTML;
  assert.equal(twice, once);
  assert.equal((twice.match(/class="poem"/g) || []).length, 1);
});

test("Ghost Admin is left alone", () => {
  for (const url of ["https://example.com/ghost/", "https://example.com/ghost", "https://example.com/ghost/#/posts"]) {
    const { document } = page(codeCard("one"), { url });
    assert.equal(document.querySelector(".poem"), null, url);
    assert.ok(document.querySelector("code.language-poem"), url);
  }
});

test("a post whose slug starts with ghost is still rewritten", () => {
  const { document } = page(codeCard("one"), { url: "https://example.com/ghosts-of-christmas/" });
  assert.equal(document.querySelectorAll(".poem").length, 1);
});

test("the fallback roots are used when the theme has no .gh-content", () => {
  for (const wrapper of ['<div class="post-content">', "<article>"]) {
    const { JSDOM } = require("jsdom");
    const { SCRIPT } = require("./helpers");
    const dom = new JSDOM(`<body>${wrapper}${codeCard("one")}</div></body>`, {
      url: "https://example.com/p/",
      runScripts: "outside-only",
    });
    dom.window.eval(SCRIPT);
    assert.equal(dom.window.document.querySelectorAll(".poem").length, 1, wrapper);
  }
});

test("a poem outside the post body is not touched", async () => {
  const { JSDOM } = require("jsdom");
  const { SCRIPT } = require("./helpers");
  const dom = new JSDOM(`<body><aside>${codeCard("one")}</aside></body>`, {
    url: "https://example.com/p/",
    runScripts: "outside-only",
  });
  dom.window.eval(SCRIPT);
  assert.equal(dom.window.document.querySelector(".poem"), null);
});

test("a poem the theme adds after load is rewritten", async () => {
  const { document } = page("<p>first</p>");
  document.querySelector(".gh-content").insertAdjacentHTML("beforeend", codeCard("late\n  arrival"));
  await settle();
  assert.deepEqual(poems(document)[0].stanzas, [[line("late"), line("arrival", 2)]]);
});

test("the script waits for DOMContentLoaded while the page is still loading", () => {
  const { window, document } = page(codeCard("one"), { readyState: "loading" });
  assert.equal(document.querySelector(".poem"), null);
  window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  assert.equal(document.querySelectorAll(".poem").length, 1);
});

test("the script defines no globals", () => {
  const { JSDOM } = require("jsdom");
  const { SCRIPT } = require("./helpers");
  const dom = new JSDOM("<body></body>", { url: "https://example.com/p/", runScripts: "outside-only" });
  const before = new Set(Object.getOwnPropertyNames(dom.window));
  dom.window.eval(SCRIPT);
  const added = Object.getOwnPropertyNames(dom.window).filter((name) => !before.has(name));
  assert.deepEqual(added, []);
});

test("inline code marked language-poem inside prose is left alone", () => {
  const prose = '<p>Write <code class="language-poem">one</code> in a fence.</p>';
  const { document } = page(prose);
  assert.equal(document.querySelector(".gh-content").innerHTML, prose);
});

test("an empty poem fence keeps its card instead of vanishing", () => {
  for (const source of ["", "\n", "\n\n   \n"]) {
    const card = codeCard(source);
    const { document } = page(card);
    assert.equal(document.querySelector(".poem"), null, JSON.stringify(source));
    assert.equal(document.querySelector(".gh-content").innerHTML, card, JSON.stringify(source));
  }
});

test("the poem is built as DOM nodes, never parsed from an HTML string", () => {
  const { SCRIPT } = require("./helpers");
  assert.doesNotMatch(SCRIPT, /insertAdjacentHTML|innerHTML|outerHTML|document\.write|DOMParser|createContextualFragment/);
  assert.doesNotMatch(SCRIPT, /setAttribute\(\s*["']style["']/);
});

test("a failed rewrite leaves the original card in place", () => {
  const { JSDOM } = require("jsdom");
  const { SCRIPT } = require("./helpers");
  const card = codeCard("one");
  const dom = new JSDOM(`<body><section class="gh-content">${card}</section></body>`, {
    url: "https://example.com/p/",
    runScripts: "outside-only",
  });
  dom.window.document.querySelector(".gh-content").replaceChild = () => {
    throw new Error("theme interference");
  };
  dom.window.eval(SCRIPT);
  assert.equal(dom.window.document.querySelector(".gh-content").innerHTML, card);
});

test("nested post roots are observed once and a late poem is rewritten once", async () => {
  const { window, document } = page("<p>first</p>");
  const article = document.querySelector("article");
  const content = document.querySelector(".gh-content");
  assert.equal(article.getAttribute("data-bits-poem-observed"), "1");
  assert.equal(content.hasAttribute("data-bits-poem-observed"), false);

  let replacements = 0;
  const original = window.Node.prototype.replaceChild;
  window.Node.prototype.replaceChild = function (...args) {
    replacements += 1;
    return original.apply(this, args);
  };
  content.insertAdjacentHTML("beforeend", codeCard("late"));
  await settle();
  window.Node.prototype.replaceChild = original;
  assert.equal(replacements, 1);
  assert.equal(document.querySelectorAll(".poem").length, 1);
});

test("the attribution is not counted as a stanza when the poem is read again", () => {
  const { document } = page(codeCard("one\ntwo\n— Anon") + codeCard("three\n— Anon"));
  assert.deepEqual(
    poems(document).map((p) => [p.stanzas.length, p.attrib]),
    [
      [1, "— Anon"],
      [1, "— Anon"],
    ]
  );
});
