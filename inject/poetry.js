/* bits-ghost-poetry v1.2 — rewrite Ghost language-poem code cards on the published page. */
(function () {
  "use strict";

  if (/^\/ghost(?:\/|$)/.test(location.pathname)) {
    return;
  }

  var ROOT_SELECTOR = ".gh-content, .post-content, article";
  /* A poem is block code: Ghost emits <pre><code class="language-poem">, and some themes move the class to <pre>. */
  var SOURCE_SELECTOR = "pre code.language-poem, pre.language-poem";

  /* The post body roots, outermost only, so a .gh-content inside an article is scanned and observed once. */
  function roots() {
    var all = Array.prototype.slice.call(document.querySelectorAll(ROOT_SELECTOR));
    return all.filter(function (root) {
      return !all.some(function (other) {
        return other !== root && other.contains(root);
      });
    });
  }

  /* Count leading whitespace in space-units. Tab = 4 spaces. */
  function leadingIndent(line) {
    var spaces = 0;
    var i = 0;
    var ch;
    while (i < line.length) {
      ch = line.charAt(i);
      if (ch === " ") {
        spaces += 1;
        i += 1;
      } else if (ch === "\t") {
        spaces += 4;
        i += 1;
      } else {
        break;
      }
    }
    return { spaces: spaces, text: line.slice(i) };
  }

  function isAttrib(line) {
    return /^\s*(?:—|--|---)\s+\S/.test(line);
  }

  function parsePoem(source) {
    var text = String(source).replace(/\r\n/g, "\n").replace(/^\n/, "").replace(/\n$/, "");
    var rawLines = text.split("\n");
    var stanzas = [];
    var current = [];
    var i;
    var line;

    function flush() {
      if (current.length) {
        stanzas.push(current);
        current = [];
      }
    }

    for (i = 0; i < rawLines.length; i += 1) {
      line = rawLines[i];
      if (line.trim() === "") {
        flush();
      } else {
        current.push(line);
      }
    }
    flush();
    return stanzas;
  }

  /* Split off a closing attribution line; return { stanzas, attrib }. Does not change its input. */
  function splitAttrib(stanzas) {
    var lastStanza;
    var lastLine;
    var rest;

    if (!stanzas.length) {
      return { stanzas: stanzas, attrib: "" };
    }
    lastStanza = stanzas[stanzas.length - 1];
    lastLine = lastStanza[lastStanza.length - 1];
    if (!isAttrib(lastLine) || (stanzas.length === 1 && lastStanza.length === 1)) {
      return { stanzas: stanzas, attrib: "" };
    }
    rest = stanzas.slice(0, -1);
    if (lastStanza.length > 1) {
      rest.push(lastStanza.slice(0, -1));
    }
    return { stanzas: rest, attrib: lastLine.replace(/^\s+/, "") };
  }

  /*
    Build the poem with DOM calls, never an HTML string: poem text only ever reaches the page as a text node, and
    the indent is set through the CSSOM, which a Content-Security-Policy without 'unsafe-inline' styles allows.
  */
  function render(parts) {
    var poem = document.createElement("div");
    poem.className = "poem";
    poem.setAttribute("data-bits-poem", "1");

    parts.stanzas.forEach(function (stanza) {
      var p = document.createElement("p");
      p.className = "stanza";
      stanza.forEach(function (line) {
        var parsed = leadingIndent(line);
        var span = document.createElement("span");
        span.className = "line";
        span.style.setProperty("--poem-indent", parsed.spaces + "ch");
        span.textContent = parsed.text;
        p.appendChild(span);
      });
      poem.appendChild(p);
    });

    if (parts.attrib) {
      var attrib = document.createElement("span");
      attrib.className = "attrib";
      attrib.textContent = parts.attrib;
      poem.appendChild(attrib);
    }
    return poem;
  }

  /* The <pre> that holds a matched node. */
  function blockOf(el) {
    return el.tagName === "PRE" ? el : el.closest("pre");
  }

  /* The source text: the inner <code> when there is one, else the <pre>. textContent drops highlighter markup. */
  function sourceText(pre) {
    var code = pre.querySelector("code");
    return (code || pre).textContent || "";
  }

  /* What the poem replaces: a caption-less code card figure whole, otherwise only the <pre>. */
  function replaceable(pre) {
    var figure = pre.parentElement;
    if (
      figure &&
      figure.tagName === "FIGURE" &&
      figure.classList.contains("kg-code-card") &&
      !figure.querySelector("figcaption")
    ) {
      return figure;
    }
    return pre;
  }

  function convert(pre) {
    if (!pre.isConnected || pre.closest("[data-bits-poem]")) {
      return;
    }
    var parts = splitAttrib(parsePoem(sourceText(pre)));
    if (!parts.stanzas.length && !parts.attrib) {
      /* An empty fence: leave the card as written rather than replace it with nothing. */
      return;
    }
    var poem = render(parts);
    var target = replaceable(pre);
    target.parentNode.replaceChild(poem, target);
  }

  function run() {
    roots().forEach(function (root) {
      var blocks = [];
      Array.prototype.forEach.call(root.querySelectorAll(SOURCE_SELECTOR), function (el) {
        var pre = blockOf(el);
        if (pre && blocks.indexOf(pre) === -1) {
          blocks.push(pre);
        }
      });
      blocks.forEach(function (pre) {
        try {
          convert(pre);
        } catch (err) {
          /* Fail closed: leave the original code card in place. */
        }
      });
    });
  }

  function observe() {
    roots().forEach(function (root) {
      if (root.getAttribute("data-bits-poem-observed") === "1") {
        return;
      }
      root.setAttribute("data-bits-poem-observed", "1");
      var observer = new MutationObserver(function () {
        run();
      });
      observer.observe(root, { childList: true, subtree: true });
    });
  }

  function start() {
    run();
    observe();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
