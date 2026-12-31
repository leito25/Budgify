import math
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import Connection, Row

from api.personal_sample import write_samples
from api.search import search_workspace
from api.shared import personal_queries as queries
from api.shared.auth import CurrentPerson
from api.shared.db import transaction
from api.shared.schemas import (
    IncomeIn,
    LoanIn,
    PaymentIn,
    PersonalIncomeOut,
    PersonalLoanOut,
    PersonalPaymentOut,
    PersonalWorkspaceIn,
    PersonalWorkspaceOut,
    SearchResult,
    personal_income_out,
    personal_loan_out,
    personal_payment_out,
)

# The person comes from the sign-in only. No route here takes a person id.
router = APIRouter(prefix="/api/personal")

LOCKED_NUMBERS = ("principal_minor", "term_months", "rate", "penalty_rate_annual")
LOCKED_CHOICES = ("rate_basis", "interest_type", "first_due_date")


def _values(record: LoanIn | IncomeIn | PaymentIn) -> dict[str, Any]:
    """The column values, with dates as ISO text."""
    return record.model_dump(mode="json", by_alias=False)


def _missing(what: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} not found.")


def _require_workspace(connection: Connection, person_id: str) -> str:
    currency = queries.find_currency(connection, person_id)
    if currency is None:
        raise HTTPException(status_code=409, detail="Open Personal first.")
    return currency


def _workspace(connection: Connection, person_id: str) -> PersonalWorkspaceOut | None:
    currency = queries.find_currency(connection, person_id)
    if currency is None:
        return None
    return PersonalWorkspaceOut.model_validate(
        {
            "base_currency": currency,
            "loans": [
                personal_loan_out(row)
                for row in queries.list_loans(connection, person_id)
            ],
            "payments": [
                personal_payment_out(row)
                for row in queries.list_payments(connection, person_id)
            ],
            "income": [
                personal_income_out(row)
                for row in queries.list_income(connection, person_id)
            ],
        },
        by_name=True,
    )


@router.get("")
def read_personal(
    request: Request, person: CurrentPerson
) -> PersonalWorkspaceOut | None:
    with transaction(request.app.state.engine) as connection:
        return _workspace(connection, person.id)


@router.post("")
def create_personal(
    body: PersonalWorkspaceIn, request: Request, person: CurrentPerson
) -> PersonalWorkspaceOut:
    """Make the workspace with its samples, once. Later calls only read it."""
    with transaction(request.app.state.engine) as connection:
        if queries.create_workspace(connection, person.id, body.base_currency):
            write_samples(connection, person.id, request.app.state.now())
        workspace = _workspace(connection, person.id)
    assert workspace is not None
    return workspace


@router.post("/reset")
def reset_personal(request: Request, person: CurrentPerson) -> PersonalWorkspaceOut:
    with transaction(request.app.state.engine) as connection:
        _require_workspace(connection, person.id)
        queries.delete_records(connection, person.id)
        write_samples(connection, person.id, request.app.state.now())
        workspace = _workspace(connection, person.id)
    assert workspace is not None
    return workspace


@router.get("/search")
def search_personal(
    request: Request,
    person: CurrentPerson,
    q: Annotated[str, Query(max_length=100)] = "",
) -> list[SearchResult]:
    with transaction(request.app.state.engine) as connection:
        return search_workspace(connection, q, owner=person.id)


@router.post("/loans", status_code=201)
def create_loan(
    loan: LoanIn, request: Request, person: CurrentPerson
) -> PersonalLoanOut:
    loan_id = str(uuid.uuid4())
    values = {**_values(loan), "id": loan_id, "created_at": request.app.state.now()}
    with transaction(request.app.state.engine) as connection:
        _require_workspace(connection, person.id)
        queries.insert_loans(connection, person.id, [values])
        row = queries.find_loan(connection, person.id, loan_id)
    assert row is not None
    return personal_loan_out(row)


def _changes_terms(stored: Row[Any], values: dict[str, Any]) -> bool:
    # The form's percentages do not round-trip exactly, so numbers are compared closely.
    return any(
        not math.isclose(getattr(stored, field), values[field], rel_tol=1e-12)
        for field in LOCKED_NUMBERS
    ) or any(getattr(stored, field) != values[field] for field in LOCKED_CHOICES)


@router.put("/loans/{loan_id}")
def update_loan(
    loan_id: str, loan: LoanIn, request: Request, person: CurrentPerson
) -> PersonalLoanOut:
    values = _values(loan)
    with transaction(request.app.state.engine) as connection:
        stored = queries.find_loan(connection, person.id, loan_id, lock=True)
        if stored is None:
            raise _missing("Loan")
        if queries.has_payments(connection, person.id, loan_id):
            if _changes_terms(stored, values):
                raise HTTPException(
                    status_code=409,
                    detail="Financial terms cannot change after a payment.",
                )
            values = {key: values[key] for key in ("name", "description")}
        queries.update_loan(connection, person.id, loan_id, values)
        row = queries.find_loan(connection, person.id, loan_id)
    assert row is not None
    return personal_loan_out(row)


@router.delete("/loans/{loan_id}", status_code=204)
def delete_loan(loan_id: str, request: Request, person: CurrentPerson) -> Response:
    with transaction(request.app.state.engine) as connection:
        if queries.find_loan(connection, person.id, loan_id, lock=True) is None:
            raise _missing("Loan")
        queries.delete_loan_row(connection, person.id, loan_id)
    return Response(status_code=204)


@router.post("/loans/{loan_id}/payments", status_code=201)
def settle_installment(
    loan_id: str, payment: PaymentIn, request: Request, person: CurrentPerson
) -> PersonalPaymentOut:
    index = payment.installment_index
    with transaction(request.app.state.engine) as connection:
        if queries.find_loan(connection, person.id, loan_id, lock=True) is None:
            raise _missing("Loan")
        # The lock on the loan makes a second settlement wait and then see this one.
        if queries.find_payment(connection, person.id, loan_id, index):
            raise HTTPException(status_code=409, detail="Already settled.")
        values = {**_values(payment), "loan_id": loan_id}
        queries.insert_payments(connection, person.id, [values])
        row = queries.find_payment(connection, person.id, loan_id, index)
    assert row is not None
    return personal_payment_out(row)


@router.post("/income", status_code=201)
def create_income(
    entry: IncomeIn, request: Request, person: CurrentPerson
) -> PersonalIncomeOut:
    income_id = str(uuid.uuid4())
    with transaction(request.app.state.engine) as connection:
        _require_workspace(connection, person.id)
        queries.insert_income(
            connection, person.id, [{**_values(entry), "id": income_id}]
        )
        row = queries.find_income(connection, person.id, income_id)
    assert row is not None
    return personal_income_out(row)


@router.put("/income/{income_id}")
def update_income(
    income_id: str, entry: IncomeIn, request: Request, person: CurrentPerson
) -> PersonalIncomeOut:
    with transaction(request.app.state.engine) as connection:
        if queries.find_income(connection, person.id, income_id) is None:
            raise _missing("Income entry")
        queries.update_income(connection, person.id, income_id, _values(entry))
        row = queries.find_income(connection, person.id, income_id)
    assert row is not None
    return personal_income_out(row)


@router.delete("/income/{income_id}", status_code=204)
def delete_income(income_id: str, request: Request, person: CurrentPerson) -> Response:
    with transaction(request.app.state.engine) as connection:
        if queries.find_income(connection, person.id, income_id) is None:
            raise _missing("Income entry")
        queries.delete_income_row(connection, person.id, income_id)
    return Response(status_code=204)
