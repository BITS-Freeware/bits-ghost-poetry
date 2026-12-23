"use strict";

/* PLAN.md section 7: every rule is scoped to .poem, and nothing sets white-space: pre on bare paragraphs. */

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { STYLES } = require("./helpers");

function styleRules() {
  const dom = new JSDOM(`<style>${STYLES}</style>`);
  const out = [];
  (function walk(rules) {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) {
        walk(rule.cssRules);
      } else if (rule.selectorText) {
        out.push(rule);
      }
    }
  })(dom.window.document.styleSheets[0].cssRules);
  return out;
}

test("the stylesheet parses into rules", () => {
  assert.ok(styleRules().length >= 5);
});

test("every selector is scoped to .poem", () => {
  for (const rule of styleRules()) {
    for (const selector of rule.selectorText.split(",")) {
      assert.match(selector.trim(), /(^|\s)\.poem(\s|$|[.:[])/, selector.trim());
    }
  }
});

test("nothing outside .poem .line keeps typed whitespace", () => {
  for (const rule of styleRules()) {
    const whiteSpace = rule.style.getPropertyValue("white-space");
    if (whiteSpace && whiteSpace !== "normal") {
      for (const selector of rule.selectorText.split(",")) {
        assert.match(selector.trim(), /\.poem \.line$/, selector.trim());
      }
    }
  }
});

test("the poem centers as a block while its lines stay left aligned", () => {
  const block = styleRules().find((rule) => rule.selectorText.split(",").every((s) => /\.poem$/.test(s.trim())));
  assert.ok(block);
  assert.equal(block.style.getPropertyValue("width"), "fit-content");
  assert.equal(block.style.getPropertyValue("justify-self"), "center");
  assert.equal(block.style.getPropertyValue("text-align"), "left");
  assert.match(block.style.getPropertyValue("margin"), /auto/);
});

test("a line hangs its wrap and adds the author indent", () => {
  const rule = styleRules().find((r) => r.selectorText.split(",").every((s) => /\.poem \.line$/.test(s.trim())));
  assert.ok(rule);
  assert.equal(rule.style.getPropertyValue("display"), "block");
  assert.equal(rule.style.getPropertyValue("text-indent"), "-1.25em");
  assert.match(rule.style.getPropertyValue("padding-left"), /calc\(1\.25em \+ var\(--poem-indent/);
});
