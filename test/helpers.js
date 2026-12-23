"use strict";

/*
 * Load inject/poetry.js, unchanged, into a jsdom page shaped like a published Ghost post.
 * The script is the exact text a site owner pastes into Code Injection, so the tests run that text.
 */

const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const SCRIPT = fs.readFileSync(path.join(__dirname, "..", "inject", "poetry.js"), "utf8");
const STYLES = fs.readFileSync(path.join(__dirname, "..", "inject", "poetry.css"), "utf8");

/* A Ghost code card for `language` holding `source` as text. */
function codeCard(source, language = "poem", { caption } = {}) {
  const dom = new JSDOM("");
  const doc = dom.window.document;
  const figure = doc.createElement("figure");
  figure.className = "kg-card kg-code-card";
  const pre = doc.createElement("pre");
  const code = doc.createElement("code");
  code.className = "language-" + language;
  code.textContent = source;
  pre.appendChild(code);
  figure.appendChild(pre);
  if (caption !== undefined) {
    const figcaption = doc.createElement("figcaption");
    figcaption.textContent = caption;
    figure.appendChild(figcaption);
  }
  return figure.outerHTML;
}

/* A page whose post body is `body`, with the script run once (or `times` times). */
function page(body, { url = "https://example.com/a-post/", times = 1, readyState } = {}) {
  const dom = new JSDOM(
    "<!DOCTYPE html><html><head></head><body><article class=\"gh-article\">" +
      "<section class=\"gh-content gh-canvas\">" +
      body +
      "</section></article></body></html>",
    { url, runScripts: "outside-only", pretendToBeVisual: true }
  );
  const errors = [];
  dom.window.addEventListener("error", (event) => errors.push(event.error || event.message));
  if (readyState) {
    Object.defineProperty(dom.window.document, "readyState", { configurable: true, get: () => readyState });
  }
  for (let i = 0; i < times; i += 1) {
    dom.window.eval(SCRIPT);
  }
  return { dom, window: dom.window, document: dom.window.document, errors };
}

/* Let queued MutationObserver callbacks run. */
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/* The rendered poems as plain data: stanzas of { indent, text }, plus the attribution. */
function poems(document) {
  return Array.from(document.querySelectorAll(".poem")).map((poem) => ({
    stanzas: Array.from(poem.querySelectorAll(".stanza")).map((stanza) =>
      Array.from(stanza.querySelectorAll(".line")).map((line) => ({
        indent: line.style.getPropertyValue("--poem-indent").trim(),
        text: line.textContent,
      }))
    ),
    attrib: poem.querySelector(".attrib") ? poem.querySelector(".attrib").textContent : null,
  }));
}

module.exports = { SCRIPT, STYLES, codeCard, page, settle, poems };
