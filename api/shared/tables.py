from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
)

metadata = MetaData()

# Dates and timestamps are ISO text, so SQLite and Postgres read them the same way.
people = Table(
    "people",
    metadata,
    Column("id", String, primary_key=True),
    Column("email", String, nullable=False),
    Column("name", String),
    Column("updated_at", String, nullable=False),
)

workspace_settings = Table(
    "workspace_settings",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("region", String, nullable=False),
    Column("base_currency", String, nullable=False),
)


def _audit_columns() -> list[Column]:
    return [
        Column("added_by", String, ForeignKey("people.id"), nullable=False),
        Column("added_at", String, nullable=False),
        Column("changed_by", String, ForeignKey("people.id"), nullable=False),
        Column("changed_at", String, nullable=False),
    ]


loans = Table(
    "loans",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", Text, nullable=False),
    Column("description", Text, nullable=False),
    Column("principal_minor", BigInteger, nullable=False),
    Column("term_months", Integer, nullable=False),
    Column("rate", Float, nullable=False),
    Column("rate_basis", String, nullable=False),
    Column("interest_type", String, nullable=False),
    Column("penalty_rate_annual", Float, nullable=False),
    Column("first_due_date", String, nullable=False),
    *_audit_columns(),
)

payments = Table(
    "payments",
    metadata,
    Column("loan_id", String, ForeignKey("loans.id"), primary_key=True),
    Column("installment_index", Integer, primary_key=True),
    Column("paid_date", String, nullable=False),
    Column("scheduled_amount_minor", BigInteger, nullable=False),
    Column("penalty_minor", BigInteger, nullable=False),
    Column("total_paid_minor", BigInteger, nullable=False),
    *_audit_columns(),
    Column("settled_by", String, ForeignKey("people.id"), nullable=False),
    Column("settled_at", String, nullable=False),
)

income = Table(
    "income",
    metadata,
    Column("id", String, primary_key=True),
    Column("source", Text, nullable=False),
    Column("description", Text, nullable=False),
    Column("amount_minor", BigInteger, nullable=False),
    Column("date_received", String, nullable=False),
    Column("frequency", String, nullable=False),
    *_audit_columns(),
)

business_settings = Table(
    "business_settings",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("company_name", Text, nullable=False),
    Column("address", Text, nullable=False),
    Column("email", Text, nullable=False),
    Column("phone", Text, nullable=False),
    Column("tax_rate", Float, nullable=False),
    Column("tax_label", Text, nullable=False),
    Column("payment_terms", Integer, nullable=False),
    Column("quote_prefix", String, nullable=False),
    Column("invoice_prefix", String, nullable=False),
    Column("changed_by", String, ForeignKey("people.id")),
    Column("changed_at", String),
)

business_settings_changes = Table(
    "business_settings_changes",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("changed_by", String, ForeignKey("people.id"), nullable=False),
    Column("changed_at", String, nullable=False),
    Column("field", String, nullable=False),
    Column("old_value", Text, nullable=False),
    Column("new_value", Text, nullable=False),
)

profiles = Table(
    "profiles",
    metadata,
    Column("person_id", String, ForeignKey("people.id"), primary_key=True),
    Column("name", String, nullable=False),
    Column("address", Text, nullable=False),
    Column("email", String, nullable=False),
    Column("phone", String, nullable=False),
    Column("updated_at", String, nullable=False),
)

# The account's saved choices. The values are those of PreferencesIn.
preferences = Table(
    "preferences",
    metadata,
    Column("person_id", String, ForeignKey("people.id"), primary_key=True),
    Column("workspace", String, nullable=False),
    Column("currency", String, nullable=False),
    Column("language", String, nullable=False),
    Column("updated_at", String, nullable=False),
    CheckConstraint(
        "workspace IN ('personal', 'business')", name="ck_preferences_workspace"
    ),
    CheckConstraint("currency IN ('COP', 'USD')", name="ck_preferences_currency"),
    CheckConstraint("language IN ('en', 'es')", name="ck_preferences_language"),
)

# `changes` is JSON text, {field: {"from": old, "to": new}}, so SQLite and Postgres agree.
profile_history = Table(
    "profile_history",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("person_id", String, ForeignKey("people.id"), nullable=False),
    Column("changed_at", String, nullable=False),
    Column("changes", Text, nullable=False),
    Index("ix_profile_history_person_time", "person_id", "changed_at"),
)

# One row per person and challenge. The score is counted from finished rows.
challenge_progress = Table(
    "challenge_progress",
    metadata,
    Column("person_id", String, ForeignKey("people.id"), primary_key=True),
    Column("challenge_number", Integer, primary_key=True),
    Column("wrong_attempts", Integer, nullable=False, default=0),
    Column("finished", Boolean, nullable=False, default=False),
    Column("revealed", Boolean, nullable=False, default=False),
    Column("finished_at", String),
    Column("is_sample", Boolean, nullable=False, default=False),
)


# Personal records have tables of their own, so they cannot reach a Small Business
# query. Every row names its owner.
def _owner(primary_key: bool = False) -> Column:
    return Column(
        "person_id",
        String,
        ForeignKey("people.id"),
        nullable=False,
        index=not primary_key,
        primary_key=primary_key,
    )


personal_workspaces = Table(
    "personal_workspaces",
    metadata,
    _owner(primary_key=True),
    Column("base_currency", String, nullable=False),
    CheckConstraint(
        "base_currency IN ('COP', 'USD')", name="ck_personal_workspaces_currency"
    ),
)

# `position` keeps the order stable when records share a timestamp.
personal_loans = Table(
    "personal_loans",
    metadata,
    Column("id", String, primary_key=True),
    _owner(),
    Column("position", Integer, nullable=False),
    Column("name", Text, nullable=False),
    Column("description", Text, nullable=False),
    Column("principal_minor", BigInteger, nullable=False),
    Column("term_months", Integer, nullable=False),
    Column("rate", Float, nullable=False),
    Column("rate_basis", String, nullable=False),
    Column("interest_type", String, nullable=False),
    Column("penalty_rate_annual", Float, nullable=False),
    Column("first_due_date", String, nullable=False),
    Column("created_at", String, nullable=False),
    UniqueConstraint("id", "person_id", name="uq_personal_loans_owner"),
)

personal_payments = Table(
    "personal_payments",
    metadata,
    Column("loan_id", String, primary_key=True),
    Column("installment_index", Integer, primary_key=True),
    _owner(),
    Column("paid_date", String, nullable=False),
    Column("scheduled_amount_minor", BigInteger, nullable=False),
    Column("penalty_minor", BigInteger, nullable=False),
    Column("total_paid_minor", BigInteger, nullable=False),
    ForeignKeyConstraint(
        ["loan_id", "person_id"], ["personal_loans.id", "personal_loans.person_id"]
    ),
)

personal_income = Table(
    "personal_income",
    metadata,
    Column("id", String, primary_key=True),
    _owner(),
    Column("position", Integer, nullable=False),
    Column("source", Text, nullable=False),
    Column("description", Text, nullable=False),
    Column("amount_minor", BigInteger, nullable=False),
    Column("date_received", String, nullable=False),
    Column("frequency", String, nullable=False),
)

# The device copies already taken, so a retry adds nothing.
personal_copies = Table(
    "personal_copies",
    metadata,
    _owner(primary_key=True),
    Column("copy_id", String, primary_key=True),
)
