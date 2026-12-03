from sqlalchemy import Connection, select

from api.shared.tables import (
    business_settings,
    business_settings_changes,
    metadata,
)

BLANK_SETTINGS = {
    "id": 1,
    "company_name": "",
    "address": "",
    "email": "",
    "phone": "",
    "tax_rate": 0.0,
    "tax_label": "",
    "payment_terms": 30,
    "quote_prefix": "QUO-",
    "invoice_prefix": "INV-",
}


def upgrade(connection: Connection) -> None:
    # m0001 builds from the current metadata, so a new database may have these already.
    metadata.create_all(
        connection, tables=[business_settings, business_settings_changes]
    )
    if connection.execute(select(business_settings.c.id)).first() is None:
        connection.execute(business_settings.insert().values(**BLANK_SETTINGS))
