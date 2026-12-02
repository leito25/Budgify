from typing import Annotated, Any

from fastapi import APIRouter, Body, HTTPException, Query, Request
from pydantic import ValidationError

from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.queries import get_profile, list_history, save_profile
from api.shared.schemas import (
    HISTORY_PAGE_MAX,
    HistoryPageOut,
    ProfileIn,
    ProfileOut,
    history_entry_out,
    profile_errors,
    profile_out,
)

# The person comes from the sign-in only. No route here takes a person id.
router = APIRouter(prefix="/api/profile")

DEFAULT_PAGE = 50


def _read_body(body: dict[str, Any]) -> ProfileIn:
    try:
        return ProfileIn.model_validate(body)
    except ValidationError as error:
        problems = [
            problem.model_dump(by_alias=True) for problem in profile_errors(error)
        ]
        raise HTTPException(status_code=422, detail=problems) from None


@router.get("")
def read_profile(request: Request, person: CurrentPerson) -> ProfileOut:
    with transaction(request.app.state.engine) as connection:
        return profile_out(get_profile(connection, person.id))


@router.put("")
def update_profile(
    body: Annotated[dict[str, Any], Body()], request: Request, person: CurrentPerson
) -> ProfileOut:
    profile = _read_body(body)
    state = request.app.state
    return profile_out(save_profile(state.engine, person.id, profile, state.now()))


@router.get("/history")
def read_history(
    request: Request,
    person: CurrentPerson,
    limit: Annotated[int, Query(ge=1, le=HISTORY_PAGE_MAX)] = DEFAULT_PAGE,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> HistoryPageOut:
    with transaction(request.app.state.engine) as connection:
        rows, total = list_history(connection, person.id, limit, offset)
    return HistoryPageOut(entries=[history_entry_out(row) for row in rows], total=total)
