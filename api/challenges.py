"""The Money Mastery rules. Pure functions: no database and no web code."""

from dataclasses import dataclass
from typing import Literal

Option = Literal["a", "b", "c", "d"]
Result = Literal["correct", "wrong", "revealed", "finished"]

CHALLENGE_COUNT = 10
ATTEMPTS_BEFORE_REVEAL = 2
# Held only here, so the page can't know an answer before the person earns it.
CORRECT_OPTIONS: dict[int, Option] = {
    1: "b",
    2: "a",
    3: "c",
    4: "c",
    5: "b",
    6: "c",
    7: "b",
    8: "c",
    9: "a",
    10: "c",
}


@dataclass(frozen=True)
class Attempts:
    wrong_attempts: int = 0
    finished: bool = False
    revealed: bool = False


def is_challenge_number(number: int) -> bool:
    return 1 <= number <= CHALLENGE_COUNT


def next_unfinished(finished_numbers: set[int]) -> int | None:
    for number in range(1, CHALLENGE_COUNT + 1):
        if number not in finished_numbers:
            return number
    return None


def can_answer(number: int, finished_numbers: set[int]) -> bool:
    """Only the next unfinished challenge takes answers; finished ones are read-only."""
    return number == next_unfinished(finished_numbers)


def apply_answer(
    number: int, current: Attempts, option: Option
) -> tuple[Attempts, Result]:
    if current.finished:
        return current, "finished"
    if option == CORRECT_OPTIONS[number]:
        return Attempts(current.wrong_attempts, finished=True), "correct"
    wrong = current.wrong_attempts + 1
    if wrong >= ATTEMPTS_BEFORE_REVEAL:
        return Attempts(wrong, finished=True, revealed=True), "revealed"
    return Attempts(wrong), "wrong"
