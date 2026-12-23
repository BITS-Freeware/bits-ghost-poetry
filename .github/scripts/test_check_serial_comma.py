#!/usr/bin/env python3
"""Tests for check_serial_comma.py. Standard library only:

    python3 -I -m unittest discover -s .github/scripts -p 'test_*.py'
"""
import contextlib
import importlib.util
import io
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent
SCRIPT = HERE / "check_serial_comma.py"
spec = importlib.util.spec_from_file_location("check_serial_comma", SCRIPT)
csc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(csc)


def hits(text, markdown=True):
    """(line, certain) for each finding."""
    return [(n, sure) for n, _, _, sure in csc.check_text(text, "t", markdown=markdown)]


class Findings(unittest.TestCase):
    def assertFails(self, text):
        self.assertEqual(hits(text), [(1, True)], text)

    def assertWarns(self, text):
        self.assertEqual(hits(text), [(1, False)], text)

    def assertClean(self, text):
        self.assertEqual(hits(text), [], text)

    def test_missing_comma_fails(self):
        self.assertFails("Pick red, white and blue.")
        self.assertFails("Pick red, white or blue.")
        self.assertFails("Use apples, pears, plums and figs.")

    def test_serial_comma_passes(self):
        self.assertClean("Pick red, white, and blue.")
        self.assertClean("Use apples, pears, plums, and figs.")
        self.assertClean("Pick red and blue.")

    def test_three_items_with_a_longer_item_only_warns(self):
        self.assertWarns("See page 32, shared sync and backup.")

    def test_introductory_words_are_not_lists(self):
        self.assertClean("However, A and B agree.")
        self.assertClean("If it fails, retry and report.")
        self.assertClean("In 2026, A and B shipped.")

    def test_dates_are_not_lists(self):
        self.assertClean("December 7, 2026 and later.")
        self.assertClean("Ada, 2026-11-15 and 2026-11-16.")

    def test_coordinate_adjectives_are_not_lists(self):
        self.assertClean("Write a dependency-free, byte-exact parser and writer.")

    def test_a_list_that_goes_on_is_left_alone(self):
        self.assertClean("Bring bread, salt and pepper, oil.")

    def test_an_item_opening_with_a_clause_word_is_an_aside(self):
        self.assertClean("We shipped it, which helped and stuck.")

    def test_non_prose_is_skipped(self):
        self.assertClean("Run `red, white and blue` now.")
        self.assertClean("See [here](https://x.test/red, white and blue).")
        self.assertClean("Visit https://x.test/a,b and c.")
        self.assertClean("Note <!-- red, white and blue --> here.")
        self.assertClean("He said “red, white and blue” once.")
        self.assertClean('He said "red, white and blue" once.')
        self.assertClean("> red, white and blue")

    def test_link_text_stays_prose(self):
        self.assertFails("Pick [red](https://x.test), white and blue.")

    def test_the_ignore_mark_skips_one_line(self):
        self.assertClean("Pick red, white and blue. <!-- serial-comma: not a list -->")

    def test_fenced_and_indented_code_is_skipped(self):
        self.assertEqual(hits("```\nred, white and blue\n```\nPick red, white and blue."), [(4, True)])
        self.assertEqual(hits("~~~~\nred, white and blue\n~~~~"), [])
        self.assertEqual(hits("    red, white and blue"), [])
        self.assertEqual(hits("    - red, white and blue"), [(1, True)])

    def test_front_matter_checks_only_prose_fields(self):
        text = "---\ntitle: red, white and blue\ntags: red, white and blue\n---\nbody"
        self.assertEqual(hits(text), [(2, True)])

    def test_plain_text_mode_reads_fences_as_prose(self):
        self.assertEqual(hits("```\nred, white and blue\n```", markdown=False), [(2, True)])

    def test_lists_do_not_cross_sentences_cells_or_parentheses(self):
        self.assertClean("Pick red, white. And blue.")
        self.assertClean("| red, white | and blue |")
        self.assertClean("Pick red (white and blue).")

    def test_finding_names_the_line_and_text(self):
        (_, message, fix, _), = csc.check_text("x\nPick red, white and blue.", "doc.md")
        self.assertEqual(message, "doc.md:2: no serial comma: “Pick red, white and blue.”")
        self.assertEqual(fix, ("white", "and", "blue."))


class FixLine(unittest.TestCase):
    def test_inserts_the_comma(self):
        self.assertEqual(csc.fix_line("red, white and blue", "white", "and", "blue"), "red, white, and blue")

    def test_keeps_closing_markup_before_the_comma(self):
        self.assertEqual(csc.fix_line("red, **white** and blue", "**white**", "and", "blue"),
                         "red, **white**, and blue")
        self.assertEqual(csc.fix_line("red, [white](u) and blue", "white", "and", "blue"),
                         "red, [white](u), and blue")

    def test_leaves_a_line_it_cannot_place(self):
        self.assertEqual(csc.fix_line("nothing here", "white", "and", "blue"), "nothing here")


class SkipFile(unittest.TestCase):
    def test_globs_and_directories(self):
        globs = ["vendor/*", "third_party/", "docs/copy.md"]
        self.assertTrue(csc.is_skipped("vendor/a.md", globs))
        self.assertTrue(csc.is_skipped("third_party/deep/a.md", globs))
        self.assertTrue(csc.is_skipped("docs/copy.md", globs))
        self.assertFalse(csc.is_skipped("docs/own.md", globs))


class CommandLine(unittest.TestCase):
    """Run the script the way the workflow does, in a scratch git repository."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "user.name", "test")
        self.git("config", "commit.gpgsign", "false")

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.dir, check=True, capture_output=True)

    def write(self, name, text):
        path = pathlib.Path(self.dir, name)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def run_script(self, *args, stdin=None, env=None):
        full_env = {k: v for k, v in os.environ.items() if k != "GITHUB_ACTIONS"}
        full_env.update(env or {})
        return subprocess.run([sys.executable, "-I", str(SCRIPT), *args], cwd=self.dir, input=stdin, text=True,
                              capture_output=True, env=full_env)

    def test_tracked_markdown_only(self):
        self.write("a.md", "Pick red, white and blue.\n")
        self.write("b.txt", "Pick red, white and blue.\n")
        self.git("add", ".")
        result = self.run_script()
        self.assertEqual(result.returncode, 1)
        self.assertIn("a.md:1:", result.stdout)
        self.assertNotIn("b.txt", result.stdout)

    def test_clean_exits_zero(self):
        self.write("a.md", "Pick red, white, and blue.\n")
        self.git("add", ".")
        self.assertEqual(self.run_script().returncode, 0)

    def test_maybe_passes_unless_strict(self):
        self.write("a.md", "See page 32, shared sync and backup.\n")
        self.git("add", ".")
        result = self.run_script()
        self.assertEqual(result.returncode, 0)
        self.assertIn("maybe a.md:1:", result.stdout)
        self.assertEqual(self.run_script("--strict").returncode, 1)

    def test_skip_file(self):
        self.write("vendor/a.md", "Pick red, white and blue.\n")
        self.write(".serial-comma-skip", "# copied text\nvendor/\n")
        self.git("add", ".")
        self.assertEqual(self.run_script().returncode, 0)

    def test_changed_checks_only_added_lines(self):
        self.write("a.md", "Old red, white and blue.\n")
        self.git("add", ".")
        self.git("commit", "-q", "-m", "base")
        self.git("checkout", "-q", "-b", "topic")
        self.write("a.md", "Old red, white and blue.\nNew\n")
        self.git("commit", "-q", "-am", "clean line")
        self.assertEqual(self.run_script("--changed", "main").returncode, 0)
        self.write("a.md", "Old red, white and blue.\nNew\nPick one, two and three.\n")
        self.git("commit", "-q", "-am", "bad line")
        result = self.run_script("--changed", "main")
        self.assertEqual(result.returncode, 1)
        self.assertIn("a.md:3:", result.stdout)
        self.assertNotIn("a.md:1:", result.stdout)

    def test_changed_needs_a_base(self):
        result = self.run_script("--changed")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("--changed needs a base", result.stderr)

    def test_pr_event(self):
        event = pathlib.Path(self.dir, "event.json")
        event.write_text(json.dumps({"pull_request": {"title": "Add red, white and blue",
                                                       "body": "```\nred, white and blue\n```\nFine."}}))
        result = self.run_script("--pr-event", env={"GITHUB_EVENT_PATH": str(event), "GITHUB_ACTIONS": "true"})
        self.assertEqual(result.returncode, 1)
        self.assertIn("::error::pull request title:1:", result.stdout)
        self.assertNotIn("pull request body", result.stdout)

    def test_pr_event_with_empty_body(self):
        event = pathlib.Path(self.dir, "event.json")
        event.write_text(json.dumps({"pull_request": {"title": "Fine", "body": None}}))
        self.assertEqual(self.run_script("--pr-event", env={"GITHUB_EVENT_PATH": str(event)}).returncode, 0)

    def test_stdin(self):
        self.assertEqual(self.run_script("--stdin", stdin="Pick red, white and blue.\n").returncode, 1)
        self.assertEqual(self.run_script("--stdin", stdin="Pick red, white, and blue.\n").returncode, 0)

    def test_fix_rewrites_certain_findings_only(self):
        self.write("a.md", "Pick red, white and blue.\nSee page 32, shared sync and backup.\n")
        result = self.run_script("--fix", "a.md")
        self.assertEqual(result.returncode, 0)
        self.assertEqual(pathlib.Path(self.dir, "a.md").read_text(encoding="utf-8"),
                         "Pick red, white, and blue.\nSee page 32, shared sync and backup.\n")

    def test_rule_text_can_be_overridden(self):
        result = self.run_script("--stdin", stdin="ok\n", env={"SERIAL_COMMA_RULE": "House rule."})
        self.assertTrue(result.stdout.rstrip().endswith("House rule."))


if __name__ == "__main__":
    unittest.main()
