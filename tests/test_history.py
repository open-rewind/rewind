# Copyright 2026 Sanjeever
# SPDX-License-Identifier: GPL-3.0-only
import unittest

from rewind_history import History


class HistoryTests(unittest.TestCase):
    def test_round_trip(self):
        history = History("")
        history.push("a")
        history.push("ab")
        self.assertEqual(history.undo(), "a")
        self.assertEqual(history.undo(), "")
        self.assertFalse(history.can_undo)
        self.assertEqual(history.redo(), "a")
        self.assertEqual(history.redo(), "ab")
        self.assertFalse(history.can_redo)
        self.assertEqual(history.current, "ab")

    def test_new_edit_discards_future(self):
        history = History(0)
        history.push(1)
        history.undo()
        self.assertTrue(history.can_redo)
        history.push(2)
        with self.assertRaises(IndexError):
            history.redo()
        self.assertEqual(history.current, 2)
        self.assertEqual(history.undo(), 0)

    def test_limit_discards_oldest_state(self):
        history = History(0, limit=1)
        history.push(1)
        history.push(2)
        self.assertEqual(history.undo(), 1)
        with self.assertRaises(IndexError):
            history.undo()
        self.assertEqual(history.current, 1)
        self.assertEqual(history.redo(), 2)

    def test_zero_limit(self):
        history = History("old", limit=0)
        history.push("new")
        self.assertFalse(history.can_undo)
        self.assertEqual(history.current, "new")

    def test_negative_limit(self):
        with self.assertRaises(ValueError):
            History(None, limit=-1)
