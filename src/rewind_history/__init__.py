# Copyright 2026 Sanjeever
# SPDX-License-Identifier: GPL-3.0-only
"""Undo and redo for immutable state."""

from collections import deque
from typing import Generic, TypeVar

__all__ = ["History"]
T = TypeVar("T")


class History(Generic[T]):
    """Store state references and up to limit previous values."""

    def __init__(self, initial: T, *, limit: int = 100) -> None:
        if limit < 0:
            raise ValueError("limit must be non-negative")
        self._past: deque[T] = deque(maxlen=limit)
        self._future: list[T] = []
        self._current = initial

    @property
    def current(self) -> T:
        return self._current

    @property
    def can_undo(self) -> bool:
        return bool(self._past)

    @property
    def can_redo(self) -> bool:
        return bool(self._future)

    def push(self, value: T) -> None:
        """Record a new state and discard any redo history."""
        self._past.append(self._current)
        self._current = value
        self._future.clear()

    def undo(self) -> T:
        """Restore the previous state or raise IndexError."""
        if not self._past:
            raise IndexError("nothing to undo")
        self._future.append(self._current)
        self._current = self._past.pop()
        return self._current

    def redo(self) -> T:
        """Restore the next state or raise IndexError."""
        if not self._future:
            raise IndexError("nothing to redo")
        self._past.append(self._current)
        self._current = self._future.pop()
        return self._current
