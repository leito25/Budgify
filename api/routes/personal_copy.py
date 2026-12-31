import uuid

from fastapi import APIRouter, HTTPException, Request, Response

from api.shared import personal_queries as queries
from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.schemas import CopyIn

router = APIRouter(prefix="/api/personal")


@router.post("/copies", status_code=204)
def copy_device_records(
    body: CopyIn, request: Request, person: CurrentPerson
) -> Response:
    """Add one device's records, all or none. A repeat of the same copy adds nothing."""
    new_ids = {loan.id: str(uuid.uuid4()) for loan in body.loans}
    loans = [
        {**loan.model_dump(mode="json"), "id": new_ids[loan.id]} for loan in body.loans
    ]
    payments = [
        {**payment.model_dump(mode="json"), "loan_id": new_ids[payment.loan_id]}
        for payment in body.payments
    ]
    income = [
        {**entry.model_dump(mode="json"), "id": str(uuid.uuid4())}
        for entry in body.income
    ]
    with transaction(request.app.state.engine) as connection:
        currency = queries.find_currency(connection, person.id)
        if currency is None:
            raise HTTPException(status_code=409, detail="Open Personal first.")
        if queries.record_copy(connection, person.id, body.copy_id):
            if body.base_currency != currency:
                raise HTTPException(
                    status_code=409, detail="The account uses another currency."
                )
            queries.insert_loans(connection, person.id, loans)
            queries.insert_payments(connection, person.id, payments)
            queries.insert_income(connection, person.id, income)
    return Response(status_code=204)
