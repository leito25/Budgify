from typing import Any

from fastapi import APIRouter, Request
from sqlalchemy import Connection

from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.queries import (
    load_attached_people,
    load_business_settings,
    load_people,
)
from api.shared.schemas import (
    BusinessSettingsIn,
    BusinessSettingsResponse,
    business_settings_out,
)
from api.shared.tables import business_settings, business_settings_changes

router = APIRouter(prefix="/api/business-settings")


def _as_text(value: object) -> str:
    return f"{value:g}" if isinstance(value, float) else str(value)


def _changed_fields(row: Any, values: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in values.items() if getattr(row, key) != value}


def _record_changes(
    connection: Connection,
    row: Any,
    changed: dict[str, Any],
    person_id: str,
    now: str,
) -> None:
    connection.execute(
        business_settings_changes.insert(),
        [
            {
                "changed_by": person_id,
                "changed_at": now,
                "field": field,
                "old_value": _as_text(getattr(row, field)),
                "new_value": _as_text(value),
            }
            for field, value in changed.items()
        ],
    )


def _response(connection: Connection) -> BusinessSettingsResponse:
    return BusinessSettingsResponse(
        settings=business_settings_out(
            load_business_settings(connection), load_people(connection)
        ),
        people=load_attached_people(connection),
    )


@router.get("")
def read_business_settings(
    request: Request, _person: CurrentPerson
) -> BusinessSettingsResponse:
    with transaction(request.app.state.engine) as connection:
        return _response(connection)


@router.put("")
def update_business_settings(
    body: BusinessSettingsIn, request: Request, person: CurrentPerson
) -> BusinessSettingsResponse:
    now = request.app.state.now()
    values = body.model_dump()
    with transaction(request.app.state.engine) as connection:
        row = load_business_settings(connection, lock=True)
        changed = _changed_fields(row, values)
        if changed:
            _record_changes(connection, row, changed, person.id, now)
            connection.execute(
                business_settings.update()
                .where(business_settings.c.id == 1)
                .values(**values, changed_by=person.id, changed_at=now)
            )
        return _response(connection)
