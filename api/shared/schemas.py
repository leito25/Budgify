import json
import re
from datetime import date
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
    ValidationInfo,
    field_validator,
    model_validator,
)
from pydantic.alias_generators import to_camel
from pydantic_core import ErrorDetails
from sqlalchemy import Row

from api.shared.auth import Person

MAX_MINOR = 10**15
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Minor = Annotated[int, Field(ge=0, le=MAX_MINOR)]


class ApiModel(BaseModel):
    """Camel-case on the wire, to match the frontend's own field names."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class PersonRef(ApiModel):
    id: str
    name: str | None
    email: str


class Audit(ApiModel):
    added_by: PersonRef
    added_at: str
    changed_by: PersonRef
    changed_at: str


class LoanIn(ApiModel):
    name: Name
    description: str = ""
    principal_minor: Annotated[int, Field(gt=0, le=MAX_MINOR)]
    term_months: Annotated[int, Field(gt=0, le=600)]
    rate: Annotated[float, Field(ge=0, le=100)]
    rate_basis: Literal["monthly_nominal", "effective_annual", "apr"]
    interest_type: Literal["simple", "compound"]
    penalty_rate_annual: Annotated[float, Field(ge=0, le=100)]
    first_due_date: date


class LoanOut(Audit):
    id: str
    name: str
    description: str
    principal_minor: int
    term_months: int
    rate: float
    rate_basis: str
    interest_type: str
    penalty_rate_annual: float
    first_due_date: str
    created_at: str


class PaymentIn(ApiModel):
    installment_index: Annotated[int, Field(ge=0, le=1000)]
    paid_date: date
    scheduled_amount_minor: Minor
    penalty_minor: Minor
    total_paid_minor: Minor


class PaymentOut(Audit):
    loan_id: str
    installment_index: int
    paid_date: str
    scheduled_amount_minor: int
    penalty_minor: int
    total_paid_minor: int
    settled_by: PersonRef
    settled_at: str


class IncomeIn(ApiModel):
    source: Name
    description: str = ""
    amount_minor: Minor
    date_received: date
    frequency: Literal["one_time", "recurring"]


class IncomeOut(Audit):
    id: str
    source: str
    description: str
    amount_minor: int
    date_received: str
    frequency: str


Address = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Email = Annotated[str, StringConstraints(strip_whitespace=True, max_length=254)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
TaxLabel = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]
CompanyName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Prefix = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{1,10}$")]
PREFIX_CLASH = (
    "Quote and invoice prefixes must differ, and neither can start with the other."
)


class BusinessSettingsIn(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, strict=True
    )

    company_name: CompanyName
    address: Address = ""
    email: Email = ""
    phone: Phone = ""
    tax_rate: Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]
    tax_label: TaxLabel = ""
    payment_terms: Annotated[int, Field(ge=0, le=365)]
    quote_prefix: Prefix
    invoice_prefix: Prefix

    @field_validator("invoice_prefix")
    @classmethod
    def _prefixes_must_not_clash(cls, value: str, info: ValidationInfo) -> str:
        quote = info.data.get("quote_prefix")
        if quote is not None:
            a, b = quote.lower(), value.lower()
            if a.startswith(b) or b.startswith(a):
                raise ValueError(PREFIX_CLASH)
        return value


class BusinessSettingsOut(ApiModel):
    company_name: str
    address: str
    email: str
    phone: str
    tax_rate: float
    tax_label: str
    payment_terms: int
    quote_prefix: str
    invoice_prefix: str
    changed_by: PersonRef | None
    changed_at: str | None


class BusinessSettingsResponse(ApiModel):
    settings: BusinessSettingsOut
    people: list[PersonRef]


class WorkspaceOut(ApiModel):
    region: str
    base_currency: str
    loans: list[LoanOut]
    payments: list[PaymentOut]
    income: list[IncomeOut]


class MeOut(ApiModel):
    id: str
    email: str
    name: str | None


class SearchResult(ApiModel):
    kind: Literal["loan", "income"]
    id: str
    name: str


People = dict[str, PersonRef]


def business_settings_out(row: Row[Any], people: People) -> BusinessSettingsOut:
    return BusinessSettingsOut(
        company_name=row.company_name,
        address=row.address,
        email=row.email,
        phone=row.phone,
        tax_rate=row.tax_rate,
        tax_label=row.tax_label,
        payment_terms=row.payment_terms,
        quote_prefix=row.quote_prefix,
        invoice_prefix=row.invoice_prefix,
        changed_by=people.get(row.changed_by) if row.changed_by else None,
        changed_at=row.changed_at,
    )


def person_ref(person: Person) -> PersonRef:
    return PersonRef(id=person.id, name=person.name, email=person.email)


def _audit(row: Row[Any], people: People) -> dict[str, Any]:
    return {
        "added_by": people[row.added_by],
        "added_at": row.added_at,
        "changed_by": people[row.changed_by],
        "changed_at": row.changed_at,
    }


def loan_out(row: Row[Any], people: People) -> LoanOut:
    return LoanOut(
        id=row.id,
        name=row.name,
        description=row.description,
        principal_minor=row.principal_minor,
        term_months=row.term_months,
        rate=row.rate,
        rate_basis=row.rate_basis,
        interest_type=row.interest_type,
        penalty_rate_annual=row.penalty_rate_annual,
        first_due_date=row.first_due_date,
        created_at=row.added_at,
        **_audit(row, people),
    )


def payment_out(row: Row[Any], people: People) -> PaymentOut:
    return PaymentOut(
        loan_id=row.loan_id,
        installment_index=row.installment_index,
        paid_date=row.paid_date,
        scheduled_amount_minor=row.scheduled_amount_minor,
        penalty_minor=row.penalty_minor,
        total_paid_minor=row.total_paid_minor,
        settled_by=people[row.settled_by],
        settled_at=row.settled_at,
        **_audit(row, people),
    )


def income_out(row: Row[Any], people: People) -> IncomeOut:
    return IncomeOut(
        id=row.id,
        source=row.source,
        description=row.description,
        amount_minor=row.amount_minor,
        date_received=row.date_received,
        frequency=row.frequency,
        **_audit(row, people),
    )


NAME_MAX = 100
ADDRESS_MAX = 300
EMAIL_MAX = 254
PHONE_MAX = 30
PHONE_MIN_DIGITS = 7
PHONE_MAX_DIGITS = 15
PROFILE_FIELDS = ("name", "address", "email", "phone")
HISTORY_PAGE_MAX = 100

_EMAIL = re.compile(r"[^@\s]+@[^@\s.]+(\.[^@\s.]+)+")
_PHONE_CHARACTERS = re.compile(r"[0-9 +\-().]*")

# Messages never repeat the value that was sent.
PROFILE_MESSAGES = {
    "name.required": "Name is required.",
    "name.tooLong": f"Name must be at most {NAME_MAX} characters.",
    "address.tooLong": f"Address must be at most {ADDRESS_MAX} characters.",
    "email.invalid": "Email must look like name@example.com.",
    "email.tooLong": f"Email must be at most {EMAIL_MAX} characters.",
    "phone.invalid": "Phone may only have digits, spaces and + - ( ) .",
    "phone.tooLong": f"Phone must be at most {PHONE_MAX} characters.",
    "phone.tooFewDigits": f"Phone needs at least {PHONE_MIN_DIGITS} digits.",
    "phone.tooManyDigits": f"Phone can have at most {PHONE_MAX_DIGITS} digits.",
    "field.invalid": "This value is not valid.",
    "field.unknown": "This field is not allowed.",
}

Trimmed = Annotated[str, StringConstraints(strip_whitespace=True)]


def _phone_problem(phone: str) -> str | None:
    if not _PHONE_CHARACTERS.fullmatch(phone):
        return "phone.invalid"
    if len(phone) > PHONE_MAX:
        return "phone.tooLong"
    digits = sum(character.isdigit() for character in phone)
    if digits < PHONE_MIN_DIGITS:
        return "phone.tooFewDigits"
    return "phone.tooManyDigits" if digits > PHONE_MAX_DIGITS else None


class ProfileIn(ApiModel):
    """A person's own settings. Unknown fields are refused, values are trimmed."""

    model_config = ConfigDict(extra="forbid", strict=True)

    name: Trimmed
    address: Trimmed = ""
    email: Trimmed = ""
    phone: Trimmed = ""

    @field_validator("name")
    @classmethod
    def _check_name(cls, name: str) -> str:
        if not name:
            raise ValueError("name.required")
        if len(name) > NAME_MAX:
            raise ValueError("name.tooLong")
        return name

    @field_validator("address")
    @classmethod
    def _check_address(cls, address: str) -> str:
        if len(address) > ADDRESS_MAX:
            raise ValueError("address.tooLong")
        return address

    @field_validator("email")
    @classmethod
    def _check_email(cls, email: str) -> str:
        if len(email) > EMAIL_MAX:
            raise ValueError("email.tooLong")
        if email and not _EMAIL.fullmatch(email):
            raise ValueError("email.invalid")
        return email

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, phone: str) -> str:
        problem = _phone_problem(phone) if phone else None
        if problem:
            raise ValueError(problem)
        return phone


class ProfileFieldError(ApiModel):
    field: str
    key: str
    message: str


def _error_key(error: ErrorDetails) -> str:
    kind = error["type"]
    if kind == "value_error":
        return str(error["msg"]).removeprefix("Value error, ")
    if kind == "missing":
        return "name.required"
    return "field.unknown" if kind == "extra_forbidden" else "field.invalid"


def profile_errors(error: ValidationError) -> list[ProfileFieldError]:
    """The field messages for a refused body, with no submitted values in them."""
    found: list[ProfileFieldError] = []
    for detail in error.errors(include_input=False, include_url=False):
        key = _error_key(detail)
        field = str(detail["loc"][0]) if detail["loc"] else ""
        found.append(
            ProfileFieldError(field=field, key=key, message=PROFILE_MESSAGES[key])
        )
    return found


class ProfileOut(ApiModel):
    name: str
    address: str
    email: str
    phone: str
    updated_at: str | None


class FieldChange(BaseModel):
    """What one field was before and after a save; "" means blank."""

    model_config = ConfigDict(populate_by_name=True)

    before: str = Field(alias="from")
    after: str = Field(alias="to")


class HistoryEntryOut(ApiModel):
    id: int
    changed_at: str
    changes: dict[str, FieldChange]


class HistoryPageOut(ApiModel):
    entries: list[HistoryEntryOut]
    total: int


def profile_out(row: Row[Any] | None) -> ProfileOut:
    if row is None:
        return ProfileOut(name="", address="", email="", phone="", updated_at=None)
    return ProfileOut(
        name=row.name,
        address=row.address,
        email=row.email,
        phone=row.phone,
        updated_at=row.updated_at,
    )


def history_entry_out(row: Row[Any]) -> HistoryEntryOut:
    return HistoryEntryOut(
        id=row.id,
        changed_at=row.changed_at,
        changes=json.loads(row.changes),
    )


WorkspaceChoice = Literal["personal", "business"]
CurrencyChoice = Literal["COP", "USD"]
LanguageChoice = Literal["en", "es"]


class PreferencesIn(ApiModel):
    """The choices being saved. Only the ones sent are changed."""

    model_config = ConfigDict(extra="forbid", strict=True)

    workspace: WorkspaceChoice | None = None
    currency: CurrencyChoice | None = None
    language: LanguageChoice | None = None

    @model_validator(mode="after")
    def _needs_a_choice_and_no_nulls(self) -> PreferencesIn:
        sent = self.model_dump(exclude_unset=True)
        if not sent or None in sent.values():
            raise ValueError("Send at least one choice, and no null values.")
        return self


class PreferencesOut(ApiModel):
    workspace: WorkspaceChoice
    currency: CurrencyChoice
    language: LanguageChoice


class PreferencesResponse(ApiModel):
    preferences: PreferencesOut | None


def preferences_out(row: Row[Any]) -> PreferencesOut:
    return PreferencesOut(
        workspace=row.workspace, currency=row.currency, language=row.language
    )


class ChallengeEntry(ApiModel):
    number: int
    wrong_attempts: int
    finished: bool
    revealed: bool
    # Only for a finished challenge, so the answer is never given early.
    correct_option: str | None = None
    explanation_key: str | None = None


class ChallengeProgressOut(ApiModel):
    challenges: list[ChallengeEntry]
    finished_count: int
    next_challenge: int | None


class AnswerIn(ApiModel):
    option: Literal["a", "b", "c", "d"]


class AnswerOut(ApiModel):
    result: Literal["correct", "wrong", "revealed", "finished"]
    challenge: ChallengeEntry


class PersonalLoanOut(ApiModel):
    id: str
    name: str
    description: str
    principal_minor: int
    term_months: int
    rate: float
    rate_basis: str
    interest_type: str
    penalty_rate_annual: float
    first_due_date: str
    created_at: str


class PersonalPaymentOut(ApiModel):
    loan_id: str
    installment_index: int
    paid_date: str
    scheduled_amount_minor: int
    penalty_minor: int
    total_paid_minor: int


class PersonalIncomeOut(ApiModel):
    id: str
    source: str
    description: str
    amount_minor: int
    date_received: str
    frequency: str


class PersonalWorkspaceOut(ApiModel):
    base_currency: CurrencyChoice
    loans: list[PersonalLoanOut]
    payments: list[PersonalPaymentOut]
    income: list[PersonalIncomeOut]


class PersonalWorkspaceIn(ApiModel):
    base_currency: CurrencyChoice


def personal_loan_out(row: Row[Any]) -> PersonalLoanOut:
    return PersonalLoanOut.model_validate(row._mapping, by_name=True)


def personal_payment_out(row: Row[Any]) -> PersonalPaymentOut:
    return PersonalPaymentOut.model_validate(row._mapping, by_name=True)


def personal_income_out(row: Row[Any]) -> PersonalIncomeOut:
    return PersonalIncomeOut.model_validate(row._mapping, by_name=True)


# A copy is checked by the app's own rules (shared/domain/validation.ts), which
# allow more than the edit forms' API does. The limits only bound the request.
COPY_TERM_MAX = 100_000
COPY_RATE_MAX = 10**9
COPY_LOANS_MAX = 1_000
COPY_INCOME_MAX = 5_000
COPY_PAYMENTS_MAX = 20_000
LongText = Annotated[str, StringConstraints(max_length=10_000)]
CopyName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10_000)
]
DeviceId = Annotated[str, StringConstraints(min_length=1, max_length=100)]
PositiveMinor = Annotated[int, Field(gt=0, le=MAX_MINOR)]
CopyRate = Annotated[float, Field(ge=0, le=COPY_RATE_MAX, allow_inf_nan=False)]


class CopyLoan(ApiModel):
    id: DeviceId
    name: CopyName
    description: LongText = ""
    principal_minor: PositiveMinor
    term_months: Annotated[int, Field(gt=0, le=COPY_TERM_MAX)]
    rate: CopyRate
    rate_basis: Literal["monthly_nominal", "effective_annual", "apr"]
    interest_type: Literal["simple", "compound"]
    penalty_rate_annual: CopyRate
    first_due_date: date
    created_at: date


class CopyPayment(ApiModel):
    loan_id: DeviceId
    installment_index: Annotated[int, Field(ge=0, le=COPY_TERM_MAX)]
    paid_date: date
    scheduled_amount_minor: Minor
    penalty_minor: Minor
    total_paid_minor: Minor


class CopyIncome(ApiModel):
    source: CopyName
    description: LongText = ""
    amount_minor: PositiveMinor
    date_received: date
    frequency: Literal["one_time", "recurring"]


class CopyIn(ApiModel):
    copy_id: DeviceId
    base_currency: CurrencyChoice
    loans: Annotated[list[CopyLoan], Field(max_length=COPY_LOANS_MAX)]
    payments: Annotated[list[CopyPayment], Field(max_length=COPY_PAYMENTS_MAX)]
    income: Annotated[list[CopyIncome], Field(max_length=COPY_INCOME_MAX)]

    @model_validator(mode="after")
    def _payments_fit_the_loans(self) -> CopyIn:
        loan_ids = {loan.id for loan in self.loans}
        settled = {(p.loan_id, p.installment_index) for p in self.payments}
        if (
            len(loan_ids) != len(self.loans)
            or len(settled) != len(self.payments)
            or any(payment.loan_id not in loan_ids for payment in self.payments)
        ):
            raise ValueError("Each payment must settle one copied loan once.")
        return self
