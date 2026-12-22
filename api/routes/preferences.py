from fastapi import APIRouter, HTTPException, Request

from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.queries import (
    IncompletePreferencesError,
    get_preferences,
    save_preferences,
)
from api.shared.schemas import (
    PreferencesIn,
    PreferencesOut,
    PreferencesResponse,
    preferences_out,
)

# The person comes from the sign-in only. No route here takes a person id.
router = APIRouter(prefix="/api/preferences")


@router.get("")
def read_preferences(request: Request, person: CurrentPerson) -> PreferencesResponse:
    with transaction(request.app.state.engine) as connection:
        row = get_preferences(connection, person.id)
    return PreferencesResponse(preferences=preferences_out(row) if row else None)


@router.patch("")
def update_preferences(
    body: PreferencesIn, request: Request, person: CurrentPerson
) -> PreferencesOut:
    state = request.app.state
    choices = body.model_dump(exclude_unset=True)
    try:
        row = save_preferences(state.engine, person.id, choices, state.now())
    except IncompletePreferencesError:
        raise HTTPException(
            status_code=422, detail="A first save needs all three choices."
        ) from None
    return preferences_out(row)
