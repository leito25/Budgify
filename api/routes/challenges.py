from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import Row

from api.challenges import (
    CHALLENGE_COUNT,
    CORRECT_OPTIONS,
    Attempts,
    apply_answer,
    can_answer,
    is_challenge_number,
    next_unfinished,
)
from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.queries import (
    load_challenge_rows,
    lock_challenge_row,
    save_challenge_row,
)
from api.shared.schemas import (
    AnswerIn,
    AnswerOut,
    ChallengeEntry,
    ChallengeProgressOut,
)

router = APIRouter(prefix="/api/challenges")


def _entry(number: int, attempts: Attempts) -> ChallengeEntry:
    return ChallengeEntry(
        number=number,
        wrong_attempts=attempts.wrong_attempts,
        finished=attempts.finished,
        revealed=attempts.revealed,
        correct_option=CORRECT_OPTIONS[number] if attempts.finished else None,
        explanation_key=f"quest.mastery.{number}.explanation"
        if attempts.finished
        else None,
    )


def _attempts(row: Row | None) -> Attempts:
    if row is None:
        return Attempts()
    return Attempts(row.wrong_attempts, row.finished, row.revealed)


@router.get("")
def read_progress(request: Request, person: CurrentPerson) -> ChallengeProgressOut:
    with transaction(request.app.state.engine) as connection:
        rows = {
            r.challenge_number: r for r in load_challenge_rows(connection, person.id)
        }
    entries = [
        _entry(number, _attempts(rows.get(number)))
        for number in range(1, CHALLENGE_COUNT + 1)
    ]
    finished = {entry.number for entry in entries if entry.finished}
    return ChallengeProgressOut(
        challenges=entries,
        finished_count=len(finished),
        next_challenge=next_unfinished(finished),
    )


@router.post("/{number}/answer")
def answer(
    number: int, body: AnswerIn, request: Request, person: CurrentPerson
) -> AnswerOut:
    if not is_challenge_number(number):
        raise HTTPException(status_code=404, detail="Challenge not found.")
    now: str = request.app.state.now()
    with transaction(request.app.state.engine) as connection:
        finished = {
            r.challenge_number
            for r in load_challenge_rows(connection, person.id)
            if r.finished
        }
        if number not in finished and not can_answer(number, finished):
            raise HTTPException(
                status_code=409, detail="Finish the earlier challenges first."
            )
        row = lock_challenge_row(connection, person.id, number)
        updated, result = apply_answer(number, _attempts(row), body.option)
        if result != "finished":
            save_challenge_row(
                connection,
                person.id,
                number,
                {
                    "wrong_attempts": updated.wrong_attempts,
                    "finished": updated.finished,
                    "revealed": updated.revealed,
                    "finished_at": now if updated.finished else None,
                },
            )
    return AnswerOut(result=result, challenge=_entry(number, updated))
