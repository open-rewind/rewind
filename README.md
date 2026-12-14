# Rewind

Rewind adds undo and redo to Python applications. It keeps a bounded history of
states, requires Python 3.10 or later, and has no runtime dependencies.

## Installation

Run this command in an active virtual environment with Git and uv installed.

```sh
uv pip install git+https://github.com/open-rewind/rewind.git@main
```

## Quick start

```python
from rewind_history import History

draft = History("", limit=20)
draft.push("Hello")
draft.push("Hello, world!")

assert draft.undo() == "Hello"
assert draft.redo() == "Hello, world!"

draft.undo()
draft.push("Hello, spring!")
assert draft.current == "Hello, spring!"
assert not draft.can_redo
```

## API reference

`History(initial, *, limit=100)` starts with `initial` as the current state.
The limit counts previous states. When the history fills up, the oldest state
drops out. Set `limit=0` to disable undo. A negative limit raises `ValueError`.

| Member | Behavior |
| --- | --- |
| `current` | Returns the current state. |
| `push(value)` | Makes `value` current and clears the redo history. |
| `can_undo` | Indicates whether a previous state is available. |
| `can_redo` | Indicates whether an undone state is available. |
| `undo()` | Restores and returns the previous state. |
| `redo()` | Restores and returns the next state. |

If there is no state to restore, `undo()` and `redo()` raise `IndexError`
and leave the current state unchanged.

## Working with mutable objects

Rewind stores references. Use immutable values or make an independent copy
before editing a list or dictionary. For example, `items.push([*items.current, "tea"])`
preserves the previous list for undo.

## Testing

From the repository root, run the test suite with uv.

```sh
uv run python -m unittest discover -s tests
```

## License

[GPL-3.0-only](LICENSE)
